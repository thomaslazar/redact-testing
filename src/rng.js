// Seeded randomness (from Kiln). No Math.random anywhere in src/.
export function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const mix=n=>{n=(n^61)^(n>>>16);n=n+(n<<3)|0;n=n^(n>>>4);n=Math.imul(n,0x27d4eb2d);n=n^(n>>>15);return n>>>0};
export const hash=(...ns)=>ns.reduce((h,n)=>mix(h^n),0x9e3779b9);
export const rngFor=(...ns)=>mulberry32(hash(...ns));
export const pick=(r,arr)=>arr[Math.floor(r()*arr.length)];
