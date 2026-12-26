/* Calculator's math and number entry, with no page code: index.html loads it as Core, calculator/test/calc.test.js as a module.
   Exact arithmetic on fractions. No floating point, so nothing drifts. */
const Core=(()=>{
const abs=a=>a<0n?-a:a, gcd=(a,b)=>{a=abs(a);b=abs(b);while(b)[a,b]=[b,a%b];return a};
const R=(n,d=1n)=>{n=BigInt(n);d=BigInt(d);if(d<0n){n=-n;d=-d}const g=gcd(n,d)||1n;return{n:n/g,d:d/g}};
const add=(a,b)=>R(a.n*b.d+b.n*a.d,a.d*b.d),neg=a=>({n:-a.n,d:a.d}),mul=(a,b)=>R(a.n*b.n,a.d*b.d),div=(a,b)=>R(a.n*b.d,a.d*b.n);
const roundTo=(v,p)=>{p=BigInt(p);const q=abs(v.n)*p,r=(2n*q+v.d)/(2n*v.d);return R(v.n<0n?-r:r,p)}; // half away from zero
const tok=()=>({w:'',n:'',d:''}), entry=()=>({neg:false,cur:tok()});
const blank=t=>!t.n&&!t.d&&(t.w===''||t.w==='.');
const tokVal=t=>{let[i,f='']=(t.w||'0').split('.');let v=R(BigInt((i||'0')+f),10n**BigInt(f.length));return t.n&&t.d?add(v,R(t.n,t.d)):v};
const tokErr=t=>t.n&&!t.d?'Add a denominator':t.d&&!t.n?'Add a numerator':t.d&&BigInt(t.d)===0n?'The denominator can’t be 0':'';
const MAX=10n**12n;
/* A state: chain is the calculation so far, [{v, op}] (each number with the operator after it), e the number being typed or the
   answer, at the pad a keyboard digit goes to, expr the finished calculation shown over its answer, {chain, b}. */
const fresh=()=>({chain:[],e:entry(),expr:null,at:'w'});
const pending=s=>s.chain.length?s.chain[s.chain.length-1].op:null;
const isEmpty=e=>!e.val&&blank(e.cur);
function read(e){
 if(e.val)return{v:e.val.v};
 if(isEmpty(e))return{err:'Enter a number first'};
 const x=tokErr(e.cur);if(x)return{err:x};
 const v=tokVal(e.cur);return{v:e.neg?neg(v):v};
}
function step(a,op,b){
 if(op==='÷'&&b.n===0n)return{err:'Can’t divide by 0'};
 const v={'+':add,'−':(x,y)=>add(x,neg(y)),'×':mul,'÷':div}[op](a,b);
 return abs(v.n)>MAX*v.d?{err:'That answer is too large'}:{v};
}
/* The chain and then b, × and ÷ before + and −. Returns {v} or {err}. */
function evaluate(chain,b){
 let sum=null,run=null,op=null; // sum: what + and − have closed. run: the × ÷ group being worked out. op: the operator before it
 for(const[i,x]of[...chain,{v:b,op:null}].entries()){
  const before=i?chain[i-1].op:null;
  if(before==='×'||before==='÷'){const r=step(run,before,x.v);if(r.err)return r;run=r.v;continue}
  if(sum){const r=step(sum,op,run);if(r.err)return r;sum=r.v}else if(run)sum=run;
  op=before;run=x.v;
 }
 return sum?step(sum,op,run):{v:run};
}
/* One key press. Returns {s} for a new state, {err} for a refusal, or null when the key does nothing. */
function press(s,k){
 s=structuredClone(s);
 const start=()=>{if(s.e.val){s.e=entry();s.at='w';if(!s.chain.length)s.expr=null}};
 const t=k[0],x=k.slice(1);
 if('wnd'.includes(t)&&/^[0-9]$/.test(x)){
  start();const c=s.e.cur;s.at=t;
  if(t!=='w'&&c.w.includes('.'))return{err:'Use a decimal or a fraction, not both'};
  const[i,f]=c[t].split('.');
  if(f!==undefined?f.length>=6:i.length>=(t==='w'?7:4))return{err:'That’s as many digits as fit'};
  c[t]=c[t]==='0'?x:c[t]+x;return{s};
 }
 if(k==='.'){start();const c=s.e.cur;s.at='w';if(c.n||c.d)return{err:'Use a decimal or a fraction, not both'};if(c.w.includes('.'))return null;c.w=(c.w||'0')+'.';return{s}}
 if(k==='±'){const e=s.e;if(e.val){e.val.v=neg(e.val.v);s.expr=null}else e.neg=!e.neg;return{s}}
 if(k==='='){
  const b=read(s.e);if(!s.chain.length)return b.err&&!isEmpty(s.e)?b:null;
  if(b.err)return b;const r=evaluate(s.chain,b.v);if(r.err)return r;
  return{s:{...fresh(),expr:{chain:s.chain,b:s.e},e:{val:r}},rec:{chain:s.chain,b,r}};
 }
 if('+−×÷'.includes(k)){
  if(isEmpty(s.e)){
   if(s.chain.length){const l=s.chain[s.chain.length-1];if(l.op===k&&!s.e.neg)return null;l.op=k;s.e=entry();return{s}}
   if(k==='−'){s.e.neg=!s.e.neg;return{s}}
   return{err:'Enter a number first'};
  }
  const b=read(s.e);if(b.err)return b;
  const r=evaluate(s.chain,b.v);if(r.err)return r; // a zero divisor is refused here, not at the end
  return{s:{...fresh(),chain:[...s.chain,{v:b.v,op:k}]}};
 }
 /* laptop typing: Space moves to the numerator, / moves to the denominator */
 if(k===' '){if(s.e.val||s.at!=='w'||s.e.cur.w.includes('.'))return null;s.at='n';return{s}}
 if(k==='/'){if(s.e.val)return null;const c=s.e.cur;
  if(s.at==='w'&&c.w&&!c.n&&!c.w.includes('.')){if(c.w.length>4)return{err:'That’s as many digits as fit'};c.n=c.w;c.w='';}
  if(!c.n)return null;s.at='d';return{s}}
 return null;
}
/* value -> pieces to draw */
function pieces(v){const n=abs(v.n);return{neg:v.n<0n,w:n/v.d,n:n%v.d,d:v.d}}
function decimal(v,places){const p=10n**BigInt(places),r=roundTo(v,p),q=abs(r.n)*(p/r.d);
 let f=(q%p).toString().padStart(places,'0').replace(/0+$/,'');
 return{text:(r.n<0n?'−':'')+(q/p).toLocaleString('en-US')+(f?'.'+f:''),exact:r.n*v.d===v.n*r.d}}
return{R,add,neg,mul,div,roundTo,read,evaluate,pending,press,pieces,decimal,fresh,entry,blank,isEmpty,tokVal};
})();
if(typeof module!=='undefined')module.exports=Core;
