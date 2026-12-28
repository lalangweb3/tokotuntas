// Tracing hook: every agent step emits a structured trace event.
// Local mode: appended to store + data/traces.jsonl (screenshot-able evidence).
// Future AGI mode: set FUTURE_AGI_API_KEY (+ FUTURE_AGI_PROJECT) and events are
// also POSTed to the Future AGI tracing endpoint; failures never block orders.
import fs from 'node:fs';
export function makeTracer(store, file){
  return async function trace(orderId, step, detail){
    const ev={ts:new Date().toISOString(),order_id:orderId,step,...detail};
    store.data.traces.push(ev); store.save();
    if(file){ try{fs.appendFileSync(file,JSON.stringify(ev)+'\n');}catch{} }
    if(process.env.FUTURE_AGI_API_KEY){
      try{ await fetch('https://api.futureagi.com/tracer/v1/traces/',{method:'POST',
        headers:{'Content-Type':'application/json','X-Api-Key':process.env.FUTURE_AGI_API_KEY},
        body:JSON.stringify({project_name:process.env.FUTURE_AGI_PROJECT||'tokotuntas',...ev}),
        signal:AbortSignal.timeout(3000)}); }catch{ /* tracing must not break the job */ }
    }
    return ev;
  };
}
