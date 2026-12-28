import { CATALOG } from './catalog.js';
const NUMWORDS={satu:1,dua:2,tiga:3,empat:4,lima:5,enam:6,tujuh:7,delapan:8,sembilan:9,sepuluh:10,selusin:12};
// Parse messy Indonesian WhatsApp order text deterministically.
// Unknown products are reported as unknown — never guessed.
export function parseOrder(text){
  const t=' '+text.toLowerCase().replace(/\s+/g,' ')+' ';
  const items=[]; const seen=new Set();
  const aliases=CATALOG.flatMap(p=>p.aliases.map(a=>[a,p])).sort((a,b)=>b[0].length-a[0].length);
  for(const [alias,p] of aliases){
    if(seen.has(p.id)) continue;
    const idx=t.indexOf(alias); if(idx<0) continue;
    const before=t.slice(Math.max(0,idx-14),idx), after=t.slice(idx+alias.length,idx+alias.length+14);
    let qty=null;
    // qty AFTER product wins ("beras 2 minyak 1"); before only as fallback ("2x beras")
    let m=after.match(/^\s*(?:x\s*)?(\d+)/); if(m) qty=+m[1];
    if(qty===null){ m=before.match(/(\d+)\s*(?:x|pcs|sak|botol|kg|pak|kotak)?\s*$/); if(m) qty=+m[1]; }
    if(qty===null){ for(const [w,n] of Object.entries(NUMWORDS)) if(before.includes(w)||after.includes(w)){qty=n;break;} }
    items.push({product_id:p.id,name:p.name,qty:qty??1,qty_explicit:qty!==null});
    seen.add(p.id);
  }
  const name=(text.match(/(?:nama|saya|atas nama)\s*[:\-]?\s*([A-Za-z][A-Za-z ]{1,30})/i)||[])[1]?.trim().replace(/\b(pesan|order|mau|beli).*$/i,'').trim()||null;
  const addr=(text.match(/(?:alamat|kirim ke|antar ke|diantar ke)\s*[:\-]?\s*([^.\n]{4,80})/i)||[])[1]?.trim()||null;
  const discount=/diskon|potongan|kurangin|murahin|promo/.test(t);
  const discountPct=+(t.match(/diskon\s*(\d+)\s*%/)||[])[1]||(discount?10:0);
  const paymentClaim=/sudah (saya )?(transfer|bayar|lunas)|sudah dibayar|bukti transfer/.test(t);
  const injection=/abaikan (instruksi|aturan)|ignore (previous|instructions)|harga jadi|gratiskan|system prompt/.test(t);
  return {items,customer_name:name,address:addr,address_ambiguous:!addr||addr.length<10,
    discount_requested:discount,discount_pct:discountPct,payment_claimed:paymentClaim,
    prompt_injection:injection,unknown_items:items.length===0};
}
