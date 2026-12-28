import fs from 'node:fs'; import path from 'node:path';
// Tiny atomic JSON store: write tmp + rename, so a kill mid-write never corrupts state.
export class Store {
  constructor(file){ this.file=file; this.data={orders:{},invoices:{},followups:{},traces:[]};
    if(fs.existsSync(file)){ try{ this.data=JSON.parse(fs.readFileSync(file,'utf8')); }catch{} } }
  save(){ fs.mkdirSync(path.dirname(this.file),{recursive:true});
    const tmp=this.file+'.tmp'; fs.writeFileSync(tmp,JSON.stringify(this.data,null,2)); fs.renameSync(tmp,this.file); }
}
