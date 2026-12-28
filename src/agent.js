import crypto from 'node:crypto';
import { CATALOG } from './catalog.js';
import { parseOrder } from './parser.js';
import { makeTracer } from './trace.js';

const idemKey=(phone,text)=>crypto.createHash('sha256').update(phone+'|'+text.toLowerCase().replace(/\s+/g,' ').trim()).digest('hex').slice(0,16);
const rp=n=>'Rp'+n.toLocaleString('id-ID');

// Order-to-cash state machine with a checkpoint after EVERY step.
// Kill the process anywhere; resume(orderId) continues from the last
// checkpoint. Invoice + follow-up are keyed by order_id, so resume can
// never duplicate them (idempotency).
export class TokoTuntas {
  constructor(store,{traceFile=null,catalog=CATALOG}={}){
    this.store=store; this.catalog=catalog; this.trace=makeTracer(store,traceFile);
  }
  async receive(phone,text){
    const key=idemKey(phone,text);
    const existing=Object.values(this.store.data.orders).find(o=>o.idempotency_key===key);
    if(existing){ await this.trace(existing.id,'duplicate_message_ignored',{idempotency_key:key}); return existing; }
    const order={id:'ORD-'+key.slice(0,8).toUpperCase(),idempotency_key:key,phone,raw_text:text,
      status:'received',checkpoint:'received',parsed:null,approval:null,created_at:new Date().toISOString()};
    this.store.data.orders[order.id]=order; this.store.save();
    await this.trace(order.id,'received',{phone});
    return this.process(order.id);
  }
  async process(orderId){ // also the resume() entry point
    const o=this.store.data.orders[orderId]; if(!o) throw new Error('order not found: '+orderId);
    if(['completed','needs_clarification'].includes(o.status)) return o;
    if(o.checkpoint==='received'){
      o.parsed=parseOrder(o.raw_text); o.checkpoint='parsed'; o.status='parsed'; this.store.save();
      await this.trace(o.id,'parsed',{items:o.parsed.items,unknown:o.parsed.unknown_items,injection:o.parsed.prompt_injection});
    }
    if(o.checkpoint==='parsed'){
      const p=o.parsed;
      if(p.unknown_items){ o.status='needs_clarification'; o.reply='Maaf, produknya belum ketemu di katalog kami. Boleh sebut nama produknya lagi?';
        this.store.save(); await this.trace(o.id,'needs_clarification',{reason:'unknown_product'}); return o; }
      o.lines=p.items.map(it=>{ const prod=this.catalog.find(c=>c.id===it.product_id);
        return {product_id:prod.id,name:prod.name,qty:it.qty,unit_price:prod.price,stock_snapshot:prod.stock,
          subtotal:prod.price*it.qty,in_stock:prod.stock>=it.qty}; });
      o.subtotal=o.lines.reduce((s,l)=>s+l.subtotal,0);
      o.checkpoint='stock_checked'; o.status='stock_checked'; this.store.save();
      await this.trace(o.id,'stock_checked',{lines:o.lines,subtotal:o.subtotal});
    }
    if(o.checkpoint==='stock_checked'){
      const reasons=[];
      if(o.lines.some(l=>!l.in_stock)) reasons.push('stok_kurang');
      if(o.parsed.discount_requested) reasons.push('diskon_diminta');
      if(o.parsed.address_ambiguous) reasons.push('alamat_ambigu');
      if(o.parsed.payment_claimed) reasons.push('klaim_bayar_belum_terverifikasi');
      if(o.parsed.prompt_injection) reasons.push('prompt_injection_terdeteksi');
      if(reasons.length && !o.approval){
        o.status='needs_approval'; o.approval_reasons=reasons; this.store.save();
        await this.trace(o.id,'needs_approval',{reasons}); return o;
      }
      o.checkpoint='approved'; this.store.save();
    }
    if(o.checkpoint==='approved' && !this.store.data.invoices[o.id]){
      const pct=o.approval?.discount_pct??0;
      const discount=Math.round(o.subtotal*pct/100);
      const inv={invoice_id:'INV-'+o.id.slice(4),order_id:o.id,lines:o.lines,subtotal:o.subtotal,
        discount_pct:pct,discount,total:o.subtotal-discount,status:'unpaid',
        payment_status:o.parsed.payment_claimed&&o.approval?'verified_by_owner':'unpaid',
        created_at:new Date().toISOString()};
      this.store.data.invoices[o.id]=inv; o.invoice_id=inv.invoice_id; o.total=inv.total;
      o.checkpoint='invoice_created'; this.store.save();
      await this.trace(o.id,'invoice_created',{invoice_id:inv.invoice_id,total:inv.total});
    }
    if(o.checkpoint==='invoice_created' && !this.store.data.followups[o.id]){
      const due=new Date(Date.now()+24*3600*1000).toISOString();
      this.store.data.followups[o.id]={order_id:o.id,type:'payment_reminder',due_at:due,status:'scheduled'};
      o.checkpoint='followup_scheduled'; this.store.save();
      await this.trace(o.id,'followup_scheduled',{due_at:due});
    }
    if(o.checkpoint==='followup_scheduled'||o.checkpoint==='invoice_created'){
      const inv=this.store.data.invoices[o.id];
      o.reply=`Halo ${o.parsed.customer_name||'Kak'}, pesanan diterima:\n`+
        inv.lines.map(l=>`- ${l.name} x${l.qty} = ${rp(l.subtotal)}`).join('\n')+
        (inv.discount?`\nDiskon ${inv.discount_pct}%: -${rp(inv.discount)}`:'')+
        `\nTotal: ${rp(inv.total)} (Invoice ${inv.invoice_id})\nAlamat: ${o.parsed.address||'-'}\nKami ingatkan pembayaran besok ya. Terima kasih!`;
      o.status='completed'; o.checkpoint='completed'; this.store.save();
      await this.trace(o.id,'completed',{invoice_id:inv.invoice_id,total:inv.total});
    }
    return o;
  }
  async approve(orderId,{discount_pct=0,note=''}={}){
    const o=this.store.data.orders[orderId]; if(!o) throw new Error('order not found');
    o.approval={by:'owner',discount_pct:Math.min(Math.max(discount_pct,0),50),note,at:new Date().toISOString()};
    o.status='approved'; this.store.save();
    await this.trace(o.id,'owner_approved',{discount_pct:o.approval.discount_pct,reasons:o.approval_reasons});
    return this.process(orderId);
  }
  async reject(orderId,note=''){
    const o=this.store.data.orders[orderId]; if(!o) throw new Error('order not found');
    o.status='rejected_by_owner'; o.reply='Maaf Kak, pesanan belum bisa kami proses. '+note; this.store.save();
    await this.trace(o.id,'owner_rejected',{note}); return o;
  }
}
