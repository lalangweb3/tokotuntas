// Deterministic source of truth. The agent NEVER invents price/stock:
// every number in an invoice comes from this catalog snapshot.
export const CATALOG = [
  { id:'SKU-BERAS-5KG', name:'Beras Premium 5kg', aliases:['beras','beras premium','beras 5kg'], price:72000, stock:40, unit:'sak' },
  { id:'SKU-MINYAK-2L', name:'Minyak Goreng 2L', aliases:['minyak','minyak goreng','minyak 2l'], price:38500, stock:25, unit:'botol' },
  { id:'SKU-GULA-1KG', name:'Gula Pasir 1kg', aliases:['gula','gula pasir','gula 1kg'], price:17500, stock:60, unit:'kg' },
  { id:'SKU-KOPI-200G', name:'Kopi Bubuk 200g', aliases:['kopi','kopi bubuk'], price:28000, stock:15, unit:'pak' },
  { id:'SKU-TELUR-1KG', name:'Telur Ayam 1kg', aliases:['telur','telur ayam'], price:27000, stock:0, unit:'kg' },
  { id:'SKU-SABUN', name:'Sabun Mandi Batang', aliases:['sabun','sabun mandi'], price:4500, stock:120, unit:'pcs' },
  { id:'SKU-MIE', name:'Mie Instan Goreng', aliases:['mie','mie instan','indomie'], price:3500, stock:200, unit:'pcs' },
  { id:'SKU-SUSU-1L', name:'Susu UHT 1L', aliases:['susu','susu uht'], price:19500, stock:8, unit:'kotak' },
];
export const findProduct = (text) => {
  const t = text.toLowerCase();
  // longest alias first so "beras premium" wins over "beras"
  const sorted = [...CATALOG].flatMap(p => p.aliases.map(a => [a,p])).sort((a,b)=>b[0].length-a[0].length);
  for (const [alias,p] of sorted) if (t.includes(alias)) return p;
  return null;
};
