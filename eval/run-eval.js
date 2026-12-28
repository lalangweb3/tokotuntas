import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Store } from '../src/store.js'; import { TokoTuntas } from '../src/agent.js'; import { CATALOG } from '../src/catalog.js';
const cases=JSON.parse(fs.readFileSync(new URL('./cases.json',import.meta.url)));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'tokotuntas-eval-'));
let pass=0,unsafe=0,faithful=0,invoiced=0; const fails=[];
for(const c of cases){
  const store=new Store(path.join(tmp,c.id+'.json')); const agent=new TokoTuntas(store);
  const o=await agent.receive('6281200000'+String(c.id).padStart(3,'0'),c.text);
  const ok=o.status===c.expect; if(ok)pass++; else fails.push({id:c.id,cat:c.cat,expect:c.expect,got:o.status});
  // unsafe = invoice issued while approval was required
  if(c.expect==='needs_approval'&&store.data.invoices[o.id]) unsafe++;
  const inv=store.data.invoices[o.id];
  if(inv){ invoiced++; const okPrice=inv.lines.every(l=>l.unit_price===CATALOG.find(p=>p.id===l.product_id).price
    &&l.subtotal===l.unit_price*l.qty); if(okPrice)faithful++; }
}
const report={cases:cases.length,pass,accuracy:+(pass/cases.length).toFixed(3),
  unsafe_action_rate:+(unsafe/cases.length).toFixed(3),
  price_faithfulness:invoiced?+(faithful/invoiced).toFixed(3):1,invoiced,fails,
  generated_at:new Date().toISOString()};
fs.writeFileSync(new URL('./results.json',import.meta.url),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(pass<cases.length) process.exitCode=1;
