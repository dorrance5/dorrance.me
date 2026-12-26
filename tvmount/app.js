/* TV Mount: the page. solver.js has the numbers, geometry.js the wall, store.js reads what the app before this one saved.
   Jobs live in localStorage under KEY. The old app's data ("tvmount.data") is read once, into jobs, and never changed. */
(function () {
'use strict';
const X = window.Solver, Geo = window.Geo, Store = window.Store, { toast } = App;
const { blank, parse, entry, press, fmt, raw, L, MM, STUDS, REL, PRO, POSITIVE, NOTNEG, SIZES, low, list, newJob, shelf, centered, mainFields, rules, centerFields, centerRules, sign, group } = X;
App.init({ aurora: false });

/* ============ saved data ============ */
const KEY='tvmount.jobs';
const LIB=()=>({tvs:[],mounts:[]});
let D={jobs:[newJob('Living room')],cur:0,mode:'simple',prec:16,dec:false,lib:LIB(),shut:{room:1}};
let saved=true,moved=0;
try{const s=JSON.parse(localStorage.getItem(KEY));
  if(s&&Array.isArray(s.jobs)&&s.jobs.length)D=fromBackup(s,s.cur,s.shut);
  else if(localStorage.getItem(Store.KEY)){const l=Store.load(localStorage);if(!l.error){D=fromOld(l.doc);moved=D.jobs.length;save()}}
}catch(e){saved=false}
function save(){try{localStorage.setItem(KEY,JSON.stringify(D));saved=true}catch(e){saved=false}X.opts.prec=D.prec;X.opts.dec=D.dec}
save();
function J(){return D.jobs[D.cur]}
// The older app's document as jobs. Tabs become locations, in the same order.
function fromOld(doc){return{jobs:doc.tabs.map(t=>X.fromTab(t,doc.settings.mode)),cur:Math.max(0,doc.tabs.findIndex(t=>t.id===doc.current)),mode:doc.settings.mode,prec:doc.settings.prec,dec:doc.settings.dec,lib:doc.lib,shut:{room:1}}}
// Anything read back is checked box by box, so a damaged backup can't put a wrong number in.
function cleanF(f){const o={};for(const id in L)if(f&&f[id]){const e=f[id],s=(x,r)=>typeof x==='string'&&r.test(x)?x:'';o[id]={s:s(e.s,/^-?$/),w:s(e.w,/^\d{0,6}\.?\d{0,6}$/),n:s(e.n,/^\d{0,2}$/),d:s(e.d,/^\d{0,2}$/)}}return o}
function inn(x,a){return a.includes(x)?x:a[0]}
function str(x){return typeof x==='string'?x.slice(0,60):''}
function clean(x){return{name:str(x.name).slice(0,40)||'TV',start:inn(x.start,['floor','mantle','counter','ceiling']),bar:inn(x.bar,['none','wall','tv']),place:inn(x.place,['gap','center']),est:SIZES.includes(x.est)?x.est:0,center:inn(x.center,['half','marks']),from:inn(x.from,['left','right']),studsFrom:inn(x.studsFrom,['center','edge']),need:inn(x.need,[0,1,2,3]),box:inn(x.box,['auto','set']),tvName:str(x.tvName),mountName:str(x.mountName),f:cleanF(x.f),last:L[x.last]?x.last:'',level:inn(x.level,['','mantle','counter'])}}
function fromBackup(n,cur,shut){const l=Store.normalize({lib:n.lib||{}}).lib;return{jobs:n.jobs.map(clean),cur:n.jobs[cur]?cur:0,mode:n.mode==='pro'?'pro':'simple',prec:inn(n.prec,[16,8,32]),dec:n.dec===true,lib:l,shut:shut&&typeof shut==='object'?shut:{room:1}}}

/* ============ page ============ */
let tabAt='',sel=null,before=null,fresh={},R=null,shot=null;
const $=id=>document.getElementById(id),esc=App.esc,pro=()=>D.mode==='pro';
const mm=v=>+(+v).toFixed(1)+' mm',say1=(id,v)=>MM.includes(id)?mm(v):fmt(v);
const I={grid:'<path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/>',menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',tv:'<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M9 20h6"/>',br:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9.5 8h.01M14.5 8h.01M9.5 12h.01M14.5 12h.01M9.5 16h.01M14.5 16h.01"/>',up:'<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>',ce:'<path d="M12 3v4M12 10v4M12 17v4M8 12H3M5 9l-3 3 3 3M16 12h5M19 9l3 3-3 3"/>',sb:'<rect x="2" y="8.500" width="20" height="7" rx="3.500"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>',ho:'<path d="M4 11l8-7 8 7v9H4z"/>',st:'<path d="M7 3v18M17 3v18"/>',bx:'<rect x="4" y="4" width="16" height="16" rx="1"/><rect x="8" y="8" width="8" height="8"/>',ey:'<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.500"/>',ck:'<path d="M4 12l5 6L20 6"/>'};
const ico=n=>`<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const btn=(act,arg,txt,on,cls='c')=>`<button class="${cls}${on?' on':''}" data-a="${act}" data-v="${esc(arg)}"${on===undefined?'':` aria-pressed="${!!on}"`}>${txt}</button>`;
const seg=(act,opts,cur)=>`<div class="seg">${opts.map(([k,t])=>btn(act,k,t,k===cur)).join('')}</div>`;
let known={};
function box(id,label){
  const j=J(),e=j.f[id]||blank(),p=parse(e),k=known[id];let c='',v,note='';
  if(p.st==='empty'){if(k===undefined){c=' e';v='–'}else{c=' w';v='= '+say1(id,k*sign(j,id));if(R.isEst(id)||id==='W'&&j.est)note=' (estimate)'}}
  else{v=raw(e)+(p.st==='ok'?MM.includes(id)?' mm':'"':'');if(p.st==='half')c=' half'}
  if(R.need.includes(id))c+=' need';if(sel===id)c+=' sel';
  const nm=(label||L[id])+note;
  return`<button class="f${c}" id="f-${id}" data-a="sel" data-v="${id}" aria-label="${esc(nm+', '+(v==='–'?'empty':v))}"><div class="k">${nm}</div><div class="v num">${v}</div></button>`;
}
const boxes=(...ids)=>`<div class="g">${ids.map(x=>Array.isArray(x)?box(x[0],x[1]):box(x)).join('')}</div>`;
const COL={tv:['--purple','var(--purplebg)'],bracket:['--blue','var(--bluebg)'],place:['--orange','var(--orangebg)'],center:['--pink','var(--pinkbg)'],bar:['--teal','var(--tealbg)'],room:['--mut','var(--box)'],sketch:['--blue','var(--bluebg)'],plate:['--blue','var(--bluebg)'],stud:['--orange','var(--orangebg)'],box:['--purple','var(--purplebg)'],eye:['--teal','var(--tealbg)'],built:['--pink','var(--pinkbg)']};
function card(id,icon,title,body){const s=D.shut[id],c=COL[id];return`<div class="card${s?' shut':''}" data-k="${id}" style="--ac:var(${c[0]});--ab:${c[1]}"><button class="hd" data-a="fold" data-v="${id}" aria-expanded="${!s}"><span class="ic">${ico(icon)}</span><span class="t">${title}</span><svg class="ch" viewBox="0 0 24 24"><path d="M5 9l7 7 7-7"/></svg></button>${s?'':body}</div>`}
const out=(t,bad)=>`<div class="out${bad?' bad':''}">${t}</div>`,hint=t=>`<p class="h">${t}</p>`;
const halfIn=ids=>{for(const id of ids){const p=R.one(id);if(p.st==='half')return L[id]+' '+p.why;if(p.st==='ok'&&(POSITIVE.includes(id)&&p.v<=0||NOTNEG.includes(id)&&p.v<0))return L[id]+(POSITIVE.includes(id)?' must be more than 0':' cannot be less than 0')}return''};
const lackOf=ids=>ids.filter(id=>R.one(id).st==='empty').map(id=>low(L[id]));
const side=x=>Math.abs(x)<1e-6?'on the center line':fmt(Math.abs(x))+(x<0?' left':' right');

/* extra Pro results */
const fill=s=>Geo.fill(s,fmt),gr=id=>R.geo.rows.find(x=>x.id===id);
function lowerOut(){const h=halfIn(['ph','pl']),l=lackOf(['ph','pl']);if(h)return[0,h];if(l.length)return[0,'Needs '+list(l,'and')];if(R.no)return[0,'Needs the drill height first'];if(R.low===undefined)return[0,'The two rows of lag holes are too close together. Check the plate height'];return[1,R.text(R.low),fmt(R.val('ph')-2*R.val('pl'))+' below the top holes']}
const studOn=()=>STUDS.some(id=>R.one(id).st!=='empty');
function studOut(){
  const h=halfIn([...STUDS,'sp']);if(h)return[0,h];if(!studOn())return[0,'Needs a stud'];if(R.studs===undefined)return[0,'Studs are measured from the edge, so the center line is needed'];
  const n=R.studs.filter(x=>Math.abs(x)<=Math.max(R.W||0,48)/2);return[1,(n.length?n:R.studs).map(side).join(', '),'from the center line'];
}
// Where the plate goes so its lag slots reach the studs, and how far the TV then slides on it.
function plateOut(){
  const h=halfIn([...STUDS,'sp','pw','vw','slide']);if(h)return[0,h];
  if(!studOn()||R.val('pw')===undefined)return[0,'Needs '+list([...(studOn()?[]:['a stud']),...(R.val('pw')===undefined?['plate width']:[])],'and')];
  const s=R.geo.slide;if(!s)return[0,studOut()[1]];
  if(!s.ok&&s.reason==='span')return[2,'Can’t reach '+s.need+' stud'+(s.need>1?'s':''),'The lag slots are '+fmt(s.lagSpan)+' end to end. Add blocking or use a wider plate'];
  if(!s.ok)return[2,'Needs '+fmt(s.short)+' more slide','To reach '+s.need+' stud'+(s.need>1?'s':'')+', the plate center goes '+side(s.P)+'. The TV can slide '+fmt(s.slide)+' each way'];
  const off=Math.abs(s.used)>1e-6;
  return[1,off?'Plate center '+side(s.P):'Plate on the center line','Lags at '+s.hits.map(side).join(' and ')+'.'+(off?' Slide the TV '+side(s.used)+' on the plate.':'')+' Slide left over: '+fmt(s.left)+' left, '+fmt(s.right)+' right.'+(s.from==='plate-novesa'?' Type the VESA width so both arms are checked.':'')];
}
function boxOut(){
  const h=halfIn(['rw','rh',...(J().box==='set'?['rc','ro']:['margin'])]);if(h)return[0,h];
  const set=J().box==='set',l=lackOf(['rw','rh',...(set?['rc','ro']:[])]);if(l.length)return[0,'Needs '+list(l,'and')+(l.includes(low(L.ro))?' (0 if centered)':'')];
  const b=R.geo.box,V=R.v,known=V.top!==undefined&&V.bot!==undefined&&!R.G.bad&&R.W>0,u=[];
  if(!set&&!known)return[0,'Needs the TV size and its height on the wall'];
  if(!R.studs||!R.studs.length)u.push('studs');
  if(!b||!b.at)return[2,'No spot behind the TV','It has to fit between the studs and '+fmt(R.val('margin')??2)+' in from the TV’s edges'];
  const a=b.at,w=[],P=R.geo.plate;
  if(set){
    if((R.studs||[]).some(x=>x+.75>a.x0+1e-6&&x-.75<a.x1-1e-6))w.push('it hits a stud');
    if(P){if(a.y1>P.y1+1e-6&&a.y0<P.y0-1e-6||a.y1<=P.y1+1e-6&&a.y0>=P.y0-1e-6)if(a.x1>P.x0&&a.x0<P.x1)w.push('the wall plate covers it')}else u.push('wall plate');
    if(known)b.shows.forEach(s=>w.push('it shows '+fmt(s.d)+' '+s.k+' the TV'));else u.push('TV edge');
  }
  return[w.length?2:1,set?`Cut from ${R.show(a.y0)} to ${R.text(a.y1)}`:`Center ${R.text(a.cy)}, ${side(a.x0+(a.x1-a.x0)/2)}`,(set?`${side(a.x0)} to ${side(a.x1)}`:`Cut from ${R.show(a.y0)} to ${R.show(a.y1)}, ${side(a.x0)} to ${side(a.x1)}`+(a.half?'. Half of it is '+a.half+' the plate':''))+(R.est||R.West?'. TV size is an estimate':'')+(w.length?'. Problem: '+list(w,'and'):'')+(u.length?'. Not checked: '+u.join(', '):'')];
}
function eyeOut(){
  const h=halfIn(['eye','dist'])||(R.one('ff').st==='half'?'Finished floor '+R.one('ff').why:'');if(h)return[0,h];if(R.val('dist')===undefined)return[0,'Needs eyes to wall'];
  if(R.G.bad||R.G.half.length||R.v.ctr===undefined)return[0,'Needs the TV center'];if(R.now(R.v.ctr)===undefined)return[0,'Needs '+low(L[J().start])];
  const v=R.geo.view;if(!v||v.need)return[0,'Needs the TV center'];
  return[v.rating==='good'?1:2,Math.abs(v.center).toFixed(1)+'° '+(Math.abs(v.center)<.05?'level with your eyes':v.center>0?'up to the TV center':'down to the TV center'),{good:'Comfortable',high:'High',bad:'Too high',low:'Low'}[v.rating]+'. A center at or below '+fmt(v.maxCenter)+' above the finished floor stays under 15°'];
}
function builtOut(){
  const P=[['aHole','hole','Top holes'],['aTop','top','TV top'],['aBot','bot','TV bottom']],h=halfIn(P.map(p=>p[0]));if(h)return[0,h];
  const have=P.filter(p=>R.val(p[0])!==undefined);if(!have.length)return[0,'Needs a measurement'];if(R.no)return[0,'Needs the drill height first'];let bad=0;
  const t=have.map(([a,p,n])=>{const pl=R.G.v[p];if(pl===undefined)return n+': no plan';const m=R.val(a),d=J().start==='ceiling'?-m-pl:m-R.mark(pl);if(Math.abs(d)>.125+1e-6)bad=1;return n+': '+(Math.abs(d)<1e-6?'matches':fmt(Math.abs(d))+(d>0?' high':' low'))});
  const b=R.geo.built,off=b&&b.hErr!=null&&Math.abs(b.hErr)>.125;
  return[bad?2:1,t.join('<br>'),(bad?'More than 1/8" off the plan':'Within 1/8" of the plan')+(off?'. The TV height you measured is off by '+fmt(Math.abs(b.hErr))+', so measure again':b&&Math.abs(b.avg)>=1/64&&b.sag>=0?'. A sag of '+fmt(b.sag)+' would have predicted this':'')];
}
// Heights are from the mantle at the center line. When it isn't level, the TV sits closer to one end.
function levelOut(){const g=R.geo.ref,b=R.geo.bar;if(!shelf(J())||R.one('hR').st==='empty'||R.no&&R.v.bot===undefined||g.gapL==null||!(Math.abs(g.slope)>1e-9))return null;
  return[g.gap<-1e-6?2:1,'Left '+fmt(g.gapL)+' · right '+fmt(g.gapR),'TV bottom to the '+J().start+' at each end of the TV'+(b&&b.clear!=null?'. The soundbar clears it by '+fmt(b.clear):'')]}
const outs=o=>out((o[0]?`<span class="num">${o[1]}</span>`:o[1])+(o[2]?`<br><span style="font-weight:500">${o[2]}</span>`:''),o[0]!==1);
const row=(k,col,o)=>`<div class="row${o[0]?'':' miss'}" style="--ac:var(${col})"><div class="k">${k}</div><div class="v">${o[1]}</div>${o[2]?`<div class="s"${o[0]===2?' style="color:var(--badtx)"':''}>${o[2]}</div>`:''}</div>`;
function centerOut(){
  const j=J(),C=R.C;if(C.half.length)return[0,L[C.half[0][0]]+' '+C.half[0][1]];if(C.bad)return[0,'These numbers do not fit together'];
  if(R.center===undefined)return[0,j.center==='half'?'Needs the whole distance':'Needs any two of the three'];
  if(j.center==='half'&&R.center<=0)return[0,'Whole distance must be more than 0'];
  return j.center==='half'?[1,fmt(R.center),'from either end, half of '+fmt(C.v.whole)]:[1,fmt(R.center),'from the '+j.from+' edge'+(C.v.m1!==undefined?', between '+fmt(C.v.m1)+' and '+fmt(C.v.m2):'')];
}

function drillHTML(){
  if(R.no)return`<button id="drill" class="no" data-a="drill" aria-live="polite"><div class="k">${R.no[0]}</div><div class="m">${R.no[1]}</div></button>`;
  const j=J(),x=R.G.v.hole,n=R.now(x);const s=[R.where(x)];
  if(j.start==='floor'){if(R.ff)s.push(fmt(x)+' above finished floor')}
  else s.push(n!==undefined?fmt(n)+' above the floor now':'type '+low(L[j.start])+' for the floor number');
  if(R.low!==undefined)s.push('Lower holes '+R.show(R.low));
  const w=R.warnings;return`<button id="drill"${w.length?' class="warn"':''} data-a="drill" aria-live="polite"><div class="r"><div class="a"><div class="k">Drill top holes</div><div class="v num">${R.show(x)}</div></div><div class="s">${s.map(t=>`<span>${t}</span>`).join(' ')}</div></div>${w.length?`<div class="w">${esc(w[0])}${w.length>1?` And ${w.length-1} more, below.`:''}</div>`:''}</button>`;
}
function statsHTML(){return`<div class="stats">${['top','ctr','bot'].map(id=>{const v=R.G.bad?undefined:R.v[id];return`<div class="stat"><div class="k">${L[id]}</div><div class="v num">${v===undefined?'–':R.show(v)}</div><div class="s">${v===undefined?'not known yet':R.isEst(id)?'estimated':R.where(v)}</div></div>`}).join('')}</div>`}

// still: draw without motion, as after a turn of the phone.
let job0=null,sel0=null,tapped=null;
function draw({still=false}={}){
  const was=look(),anchor=anchorNow();
  R=X.compute(J(),{pro:pro()});const j=J(),v=R.v;
  known={...(R.G.bad?{}:v),...(R.C.bad?{}:R.C.v)};if(R.West&&R.W!==undefined)known.W=R.W;
  const size=sizeOf();document.body.dataset.size=size;clock(size);const cls=document.body.classList;if(job0&&job0.j!==J())fold=false;
  cls.toggle('slim',fold||!!sel&&['phone','closed','side'].includes(size));cls.toggle('solo',!!sel&&(size==='phone'||size==='closed'));
  const keep=document.activeElement&&document.activeElement.id,stats=statsHTML();
  const tx=document.querySelector('.tabs')?.scrollLeft||0;
  const two=size==='side'||size==='tall',tabs=`<div class="tabs">${D.jobs.map((x,i)=>btn('job',i,esc(x.name),i===D.cur,'tab')).join('')}<button class="tab" data-a="addjob" aria-label="Add a location">+</button></div>`;
  document.body.classList.toggle('two',two);
  $('top').innerHTML=`<div class="bar"><h1>TV Mount</h1>${two?tabs:''}<button class="ib" data-a="shot" aria-label="Screenshot view">${ico('grid')}</button><button class="ib" data-a="menu" aria-label="Menu">${ico('menu')}</button></div>
  ${two?'':tabs}${drillHTML()}`;
  document.querySelector('.tabs').scrollLeft=tx;if(tabAt!==D.cur+'/'+D.jobs.length){tabAt=D.cur+'/'+D.jobs.length;document.querySelector('.tab.on').scrollIntoView({inline:'nearest',block:'nearest'})}
  // left: sketch and answers
  let rows=R.warnings.length?row(R.warnings.length>1?'Warnings':'Warning','--red',[2,R.warnings.map(esc).join('<br>')]).replace('class="v"','class="v" style="font-size:16px"'):'';
  const ht=R.G.bad?undefined:R.hung,sag=R.val('sag');
  if(ht!==undefined)rows+=row(ht<0?'Top holes above TV top':'Top holes to TV top','--blue',[1,fmt(Math.abs(ht)),R.val('hb')!==undefined&&R.G.v.H!==undefined?`height ${fmt(R.G.v.H)} − ${fmt(R.G.v.hb)} to bottom${sag?' − sag '+fmt(sag):''}`:R.val('ht')===undefined&&R.val('vt')!==undefined&&R.G.v.hh!==undefined?`${fmt(R.G.v.vt)} − ${fmt(R.G.v.hh)} − ${fmt(R.G.v.av)}${sag?' − sag '+fmt(sag):''}`:sag?`measured ${fmt(R.G.v.ht)} − sag ${fmt(sag)}`:'once hung']);
  const lev=levelOut();if(lev)rows+=row('Gap over the '+j.start,'--orange',lev);
  if(j.bar!=='none'&&!R.G.bad){const a=v.bTop,b=v.bBot,h=v.bHole;
    if(j.bar==='wall')rows+=row('Soundbar holes','--teal',h!==undefined?[1,R.text(h),R.now(h)!==undefined&&j.start!=='floor'?fmt(R.now(h))+' above the floor now':'']:[0,'Needs '+(a===undefined?'soundbar top':low(L.bt))]);
    rows+=row(j.bar==='tv'?'Soundbar on the TV mount':'Soundbar','--teal',a!==undefined&&b!==undefined?[1,'top '+R.show(a)+' · bottom '+R.show(b),R.where(b)+(j.bar==='tv'?', flush under the TV':centered(j)&&v.gap!==undefined?', '+fmt(v.gap)+' above and below it':'')+(R.isEst('bBot')?', estimated size':'')]:[0,'Needs more numbers'])}
  rows+=row('Center line','--pink',centerOut());
  const usePlate=R.one('ph').st!=='empty'||R.one('pl').st!=='empty';
  if(D.mode==='pro'){
    rows+=row('Lower holes','--blue',lowerOut());
    const P=R.geo.plate;if(P&&!R.no)rows+=row('Wall plate','--blue',[1,'top '+R.show(P.y1)+' · bottom '+R.show(P.y0),R.where(P.y0)]);
    rows+=row('Plate position','--orange',plateOut())+row('Studs','--orange',studOut())+row('Recessed box','--purple',boxOut())+row('Viewing angle','--teal',eyeOut())+row('As-built check','--pink',builtOut());
    if(R.val('up')!==undefined||R.val('down')!==undefined)rows+=row('After it hangs','--blue',[1,[R.val('up')!==undefined?'up '+fmt(R.val('up')):'',R.val('down')!==undefined?'down '+fmt(R.val('down')):''].filter(Boolean).join(' · '),'how far the mount can still move the TV']);
  }else if(usePlate)rows+=row('Lower holes','--blue',lowerOut());
  $('left').innerHTML=stats+card('sketch','grid','Sketch',`<div id="skw"></div>`)+`<div class="card" data-k="rows" style="padding:2px 16px">${rows}</div>`;
  // right: the boxes
  const hid=PRO.filter(id=>R.one(id).st!=='empty');
  const start=j.start,ffOn=start==='floor'&&(R.ff||0)>0;
  let h=seg('mode',[['simple','Simple'],['pro','Pro']],D.mode);
  if(D.mode==='simple'&&hid.length)h+=`<div class="card" style="padding:12px 14px"><p class="h" style="margin:0">Pro numbers are still in use: ${hid.map(id=>low(L[id])+' '+raw(j.f[id])+'"').join(', ')}. Switch to Pro to change them.</p></div>`;
  h+=card('tv','tv','TV',`<div class="sz">${SIZES.map(s=>btn('size',s,s,j.est===s)).join('')}</div>${boxes('H','W')}${pro()?boxes('vw','vh'):''}${j.est?hint((R.one('H').st==='empty'?R.no?'The size is an estimate. Measure the real TV height to get a drill height.':'The size is an estimate. Your drill height does not depend on it.':'Width is an estimate until you measure it.')):''}<div class="seg" style="margin-top:8px">${btn('tvs','','Saved TVs')}${btn('savetv','','Save this TV')}</div>`);
  h+=card('bracket','br','Bracket',`<p class="h top">Hang the plate on the arms. Measure from its top row of holes. Type either one.</p>${boxes('ht','hb')}${D.mode==='pro'?`<p class="h" style="margin-bottom:8px">Or add it up from the parts.</p>${boxes('vt','hh','av')}<div class="g" style="grid-template-columns:1fr">${box('sag')}</div>${hint('How far the TV drops once it hangs. It raises the drill height, whichever way you measured. Leave it empty for none.')}`:''}<div class="seg" style="margin-top:8px">${btn('mounts','','Saved mounts')}${btn('savemount','','Save this mount')}</div>`);
  h+=card('place','up','Placement',`${seg('start',[['floor','Floor'],['mantle','Mantle'],['counter','Counter'],['ceiling','Ceiling']],start)}<p class="h" style="margin-bottom:8px">Heights ${start==='ceiling'?'measured down from the ceiling':'above the '+(ffOn?'finished floor':start)}. Type any one you know.</p>${boxes('top','ctr','bot','hole',...(j.bar!=='none'?['bTop','bBot']:[]))}${start==='ceiling'?`<div class="g" style="grid-template-columns:1fr">${box(start)}</div>`:start!=='floor'?pro()?boxes([start,R.one('hR').st==='empty'?L[start]:'Left end above floor'],['hR','Right end, if not level'])+(R.one('hR').st==='empty'?'':`<div class="g" style="grid-template-columns:1fr">${box('mlen',L[start].split(' ')[0]+' length')}</div>`+hint('Heights count from the '+start+' at the center line. Leave the length empty if you measured its ends at the edges of the TV.')):`<div class="g" style="grid-template-columns:1fr">${box(start)}</div>`:''}${D.mode==='pro'?`<div class="g" style="grid-template-columns:1fr">${box('ff')}</div>${hint(start==='floor'?'Leave empty if the floor is finished. Heights above are from the finished floor. Drill marks are from the floor now.':'Not added to these marks, because the '+start+' is measured from the floor now.')}`:''}`);
  h+=card('bar','sb','Soundbar',seg('bar',[['none','None'],['wall','On the wall'],['tv','On the TV']],j.bar)+(j.bar==='wall'?'<div style="height:8px"></div>'+seg('place',[['gap','Set the gap'],['center','Centered']],j.place)+boxes(['gap',centered(j)?'Gap above and below':L.gap],'bh','bt','bHole','bw',...(centered(j)&&!shelf(j)?['below']:[]))+(centered(j)?hint('Halfway between the TV and the '+(shelf(j)?start:'console top. Leave the console empty to use the floor')+'.'+(start==='ceiling'?' It needs the floor to ceiling height.':'')):''):j.bar==='tv'?boxes('bh','bw')+hint('Flush under the TV.'):''));
  h+=card('center','ce','Center line',seg('center',[['half','Half a distance'],['marks','Two marks']],j.center)+(j.center==='half'?boxes('whole',['half','Center, from either end']):seg('from',[['left','From left'],['right','From right']],j.from)+boxes('m1','m2',['mc','Center line from '+j.from]))+outs(centerOut())+(R.C.bad?`<div class="seg" style="margin-top:8px">${btn('fixcenter','','Pick which one changes')}</div>`:''));
  if(D.mode==='pro'){
    h+=card('plate','br','Wall plate and lower holes',boxes('ph','pl','pw','slide','up','down')+hint('Leave the slide empty when the arms ride on the plate rails.')+outs(lowerOut()));
    const shown=STUDS.filter((id,i)=>i===0||R.one(STUDS[i-1]).st!=='empty'||R.one(id).st!=='empty'),edge=j.studsFrom==='edge';
    h+=card('stud','st','Studs',seg('studsFrom',[['center','From center line'],['edge','From the '+(j.center==='marks'?j.from:'left')+' edge']],j.studsFrom)+boxes(...shown,'sp')+`<div class="seg" style="margin-top:8px">${btn('sp',16,'16" apart',R.val('sp')===16)}${btn('sp',24,'24" apart',R.val('sp')===24)}</div>`+hint((edge?'The same edge the center line is measured from.':'Use ± for a stud left of the center line.')+' The spacing repeats from the first stud.')+outs(studOut())+`<p class="h" style="margin-bottom:8px">Lag bolts go into</p>`+seg('need',[['0','Auto'],['1','1 stud'],['2','2'],['3','3']],String(j.need))+outs(plateOut()));
    h+=card('box','bx','Recessed box',seg('box',[['auto','Find a spot'],['set','Already in the wall']],j.box)+(j.box==='set'?boxes('rw','rh','rc','ro')+hint('Center height is '+(start==='ceiling'?'down from the ceiling':'above the '+(ffOn?'finished floor':start))+'. Use ± for left of the center line.'):boxes('rw','rh')+`<div class="g" style="grid-template-columns:1fr">${box('margin')}</div>`+hint('Leave this empty for 2".'))+outs(boxOut()));
    h+=card('eye','ey','Viewing angle',boxes('eye','dist')+hint('Eye height is from the finished floor. Leave it empty for 40".')+outs(eyeOut()));
    h+=card('built','ck','As-built check',boxes('aHole','aTop','aBot')+hint('Measure '+(start==='ceiling'?'down from the ceiling':'up from the '+(start==='floor'?'floor as it is now':start))+' after the TV is up.')+outs(builtOut()));
  }
  const r=['mantle','counter','ceiling'].filter(x=>x!==start);
  h+=card('room','ho','Room',boxes(...r,'wl','wr')+hint('Only the screenshot view draws these. They do not change where you drill.')+`<div class="seg" style="margin-top:8px">${btn('shot','','Open screenshot view')}</div>`);
  h+=`<div class="foot">${saved?'Saved on this device':'NOT SAVED. This browser is blocking storage'}${version?' · '+esc(version):''}</div>`;
  $('right').innerHTML=h;
  const pad=padHTML(still);
  if(keep&&$(keep)&&!$('sheet').firstChild)$(keep).focus({preventScroll:true});
  const w=$('skw');if(w&&w.clientWidth){w.innerHTML=sketch(w.clientWidth,w.clientHeight,'main');zoomable(w)}
  if(shot)drawShot();
  const other=job0&&job0.j!==j,dir=other?Math.sign(D.cur-job0.i):null,tap=tapped&&find(tapped);
  room(still);if(other&&!still)for(const s of scrollers())s.scrollTop=0;else hold(anchor);
  if(sel&&(sel!==sel0||still))reveal();
  job0={j,i:D.cur};sel0=sel;tapped=null;for(const s of scrollers())at.set(s,{y:s.scrollTop,run:0});
  if(!still)Motion.play(was,{pad,job:dir,tap});
}
const look=()=>Motion.look();
/* Scrolling down folds the title, the buttons and the locations away and leaves the drill height as one slim line. Scrolling up, or being at
   the top, brings them back. The page itself is not touched while a finger moves it: the top lies over it. A pane that was not scrolled
   far (the other one, on the open phone) moves up with the top. */
let fold=false;const at=new Map(),scrollers=()=>getComputedStyle($('main')).display==='contents'?[$('left'),$('right')]:[$('main')];
const thOf=s=>parseFloat(s.style.getPropertyValue('--th'))||0,setTh=(s,h)=>s.style.setProperty('--th',h+'px');
// Gives every pane the room of the top as it is now. What it shows stays where it is.
function room(still){const h=$('top').offsetHeight;for(const s of[$('main'),$('left'),$('right')])if(!scrollers().includes(s))s.style.removeProperty('--th');for(const s of scrollers()){const d=h-thOf(s),y=s.scrollTop;if(d){const at0=y<=1&&(still||!thOf(s));setTh(s,h);s.scrollTop=at0?0:y+d}}}   // a pane new to its room, as when the app opens, starts at its top. So does one that was there when the phone turned
function setFold(f){
  if(f===fold)return;fold=f;const was=look(),h0=$('top').offsetHeight;document.body.classList.toggle('slim',f||!!sel&&['phone','closed','side'].includes(document.body.dataset.size));
  const h=$('top').offsetHeight,moved=[];
  for(const s of scrollers()){const th=thOf(s);if(f?th>h&&s.scrollTop<th-h:th<h){setTh(s,h);moved.push([s,th-h]);at.set(s,{y:s.scrollTop,run:0})}}
  if(h!==h0)Motion.fold(was,moved);
}
$('app').addEventListener('scroll',e=>{
  const s=e.target;if(!scrollers().includes(s))return;const max=s.scrollHeight-s.clientHeight,y=Math.max(0,Math.min(max,s.scrollTop)),a=at.get(s)||{y:0,run:0},d=y-a.y;   // clamped: the bounce at either end is not scrolling
  a.run=d*a.run>0?a.run+d:d||a.run;a.y=y;at.set(s,a);
  if(y<=4){if(fold&&d<0)setFold(false)}else if(a.run>20&&y>$('top').offsetHeight)setFold(true);else if(a.run<-12)setFold(false);
},{capture:true,passive:true});
/* Dragging the page while typing puts the keypad away, as on the iPhone. Only the keypad moves while the finger does: the page is drawn anew
   once it has come to rest, because a new page or a set scroll position under a moving finger makes it jump. */
let dropped=false,finger=null,down=false,restT;
function restSoon(){clearTimeout(restT);restT=setTimeout(()=>{if(!dropped)return;if(down)return restSoon();dropped=false;if(!leave())draw()},150)}
$('app').addEventListener('touchstart',e=>{const s=!e.target.closest('#pad')&&scrollers().find(s=>s.contains(e.target));down=true;finger=s?{s,y:s.scrollTop}:null},{capture:true,passive:true});
document.addEventListener('touchend',e=>{if(!e.touches.length){down=false;finger=null}},true);document.addEventListener('touchcancel',()=>{down=false},true);
$('app').addEventListener('scroll',e=>{
  if(dropped)return restSoon();
  if(sel&&finger&&e.target===finger.s&&Math.abs(finger.s.scrollTop-finger.y)>8){dropped=true;padFor=null;$('f-'+sel)?.classList.remove('sel');Motion.padOut($('pad'));restSoon()}
},{capture:true,passive:true});
/* The page stays put under the finger: what was tapped, or the box being typed, keeps its place on the screen when things above it
   come and go. It moves only when it would be hidden. */
const find=t=>document.querySelector(`#app [data-a="${t.a}"][data-v="${CSS.escape(t.v||'')}"]`);
const scroller=el=>el.closest(getComputedStyle($('main')).display==='contents'?'#left,#right':'#main');
function anchorNow(){
  for(const t of[sel&&{a:'sel',v:sel},sel0&&{a:'sel',v:sel0},tapped]){const el=t&&find(t);if(el&&scroller(el)){const r=el.getBoundingClientRect();if(r.height)return{t,y:r.top}}}
  return null;
}
function hold(a){const el=a&&find(a.t);if(el&&scroller(el))scroller(el).scrollTop+=el.getBoundingClientRect().top-a.y}
function reveal(){
  const b=$('f-'+sel);if(!b)return;const s=scroller(b),q=s.getBoundingClientRect(),r=b.getBoundingClientRect(),top=$('top').getBoundingClientRect().bottom+6,bot=Math.min(q.bottom,$('app').getBoundingClientRect().bottom-$('pad').offsetHeight)-14;
  if(r.bottom>bot)s.scrollTop+=r.bottom-bot;else if(r.top<top)s.scrollTop-=top-r.top;
}
let padFor=null,version='';
if('caches'in window)caches.keys().then(k=>{version=k.find(x=>x.startsWith('tvmount-'))||'';draw()}).catch(()=>{});
// Says whether the keypad came or went.
function padHTML(still){
  if(!sel){const had=!!padFor;if(still)$('pad').innerHTML='';else Motion.padOut($('pad'));padFor=null;$('app').style.setProperty('--kh','0px');return had}
  const e=J().f[sel]||blank(),p=parse(e);
  const v=`${e.s?'−':''}${e.w}${e.n||e.d?`<span class="st"><i class="${e.n?'':'o'}">${e.n||'&nbsp;'}</i><u class="${e.d?'':'o'}">${e.d||'&nbsp;'}</u></span>`:''}${p.st==='ok'?MM.includes(sel)?' mm':'"':p.st==='empty'?`<span style="color:var(--faint)">${known[sel]===undefined?'–':'= '+say1(sel,known[sel]*sign(J(),sel))}</span>`:''}`;
  const hd=`<div class="n">${L[sel]}${p.st==='half'?`<b>${p.why}</b>`:''}</div><div class="v num">${v}</div>`;
  if(padFor){const h=$('pad').querySelector('.ph');h.innerHTML=hd;if(padFor!==sel&&!still)for(const x of h.children)Motion.enter(x,{opacity:0},160);padFor=sel;$('app').style.setProperty('--kh',$('pad').offsetHeight+'px');return false}
  const k=(a,t,c='',l='')=>`<div role="button" class="key ${c}" data-a="key" data-v="${a}"${l?` aria-label="${l}"`:''}>${t}</div>`;
  $('pad').innerHTML=`<div class="ph" aria-live="polite">${hd}</div><div class="ks"><div class="kl">${[7,8,9,4,5,6,1,2,3].map(n=>k('w'+n,n)).join('')}${k('w.','.','','point')}${k('w0',0)}${k('del','⌫','','Delete')}</div>
  <div class="kr">${[1,2,3,4,5,6,7,8,9,0].map(n=>k('n'+n,n,'n','fraction top '+n)).join('')}<hr>${[1,2,3,4,5,6,7,8,9,0].map(n=>k('d'+n,n,'d','fraction bottom '+n)).join('')}</div></div>
  <div class="ka">${k('neg','±','','Plus or minus')}${k('clear','Clear','cl')}${k('prev','▲','ar','Previous box')}${k('next','▼','ar','Next box')}${k('done','Done','go')}</div>`;
  padFor=sel;pins=200;document.querySelectorAll('#pad .key').forEach(k=>pinner.observe(k,{attributeFilter:['style']}));
  $('app').style.setProperty('--kh',$('pad').offsetHeight+'px');if(!still)Motion.padIn($('pad'));return true;
}
// Lens moves buttons that lie under its own round buttons to the left, over other keys (a guess from the owner's screenshot of the
// calculator, 2026-12-24). So the keys are plain boxes, and one that is moved anyway is put back. pins is a limit.
let pins=200;const pinner=new MutationObserver(l=>l.forEach(m=>{if(m.target.hasAttribute('style')&&pins-->0)m.target.removeAttribute('style')}));
// The iPhone Duo by the shape of its page, at 100% or at Lens's 90%: closed 466x678 or 518x753, sideways 951x669 or 1057x721, upright 669x951.
// Whether this icon puts the page behind the clock. Only upright does iOS say so (a top inset), so it is remembered for sideways and closed.
function clock(size){
  if(!matchMedia('(display-mode:standalone)').matches)return;let on=false;
  try{if((size==='tall'||size==='phone')&&parseFloat(getComputedStyle($('top')).paddingTop)>38)localStorage.setItem('tvmount.clock','1');on=localStorage.getItem('tvmount.clock')==='1'}catch(e){}
  document.body.classList.toggle('clock',on);
}
function sizeOf(){const w=innerWidth,h=innerHeight;
  if(w>=450&&w<=590&&h>=w&&h/w<1.6)return'closed';
  if(w>=860&&w<=1100&&h>=520&&w/h>1.38&&w/h<1.7)return'side';
  if(w>=600&&w<=745&&h>=800)return'tall';
  return w>=760?'wide':'phone'}

/* ============ typing ============ */
function select(id){
  finger=null;   // what the page scrolls by from here is not the finger's
  if(sel===id){if(dropped){dropped=false;fresh={s:1,w:1,n:1,d:1};draw();reveal()}return}dropped=false;if(leave(()=>select(id)))return;
  const b=$('f-'+id);if(!b){for(const c in D.shut)D.shut[c]=c==='room'?D.shut[c]:0;if(PRO.includes(id))D.mode='pro'}
  key.part='w';sel=id;before=Object.assign(blank(),J().f[id]);fresh={s:1,w:1,n:1,d:1};draw();
}
// Leaving a box that made the numbers disagree asks which number should change.
function leave(then){
  if(!sel)return false;const id=sel,g=mainFields(J()).includes(id)&&R.G.bad?'main':centerFields(J()).includes(id)&&R.C.bad?'center':'';
  sel=null;
  if(g){draw();fix(g,then);return true}
  return false;
}
function fix(g,then){
  const j=J(),fields=g==='main'?mainFields(j):centerFields(j),rl=g==='main'?rules(j):centerRules(j),last=j.last,typed=fields.filter(id=>parse(j.f[id]).st==='ok');
  const ops=[];
  for(const id of typed){if(id===last)continue;const s=group(j,fields,rl,id);if(s.bad)continue;const nv=s.v[id];
    ops.push({t:'Change '+low(L[id]),s:'from '+raw(j.f[id])+'"'+(nv===undefined?' to empty':' to '+fmt(nv*sign(j,id))),f:()=>{j.f[id]=blank();done()}})}
  if(typed.includes(last)){const s=group(j,fields,rl,last);const nv=s.v[last];if(!s.bad)ops.push({t:'Undo '+low(L[last]),s:'from '+raw(j.f[last])+'"'+(nv===undefined?' to empty':' to '+fmt(nv*sign(j,last))),f:()=>{j.f[last]=blank();done()}})}
  if(!ops.length)ops.push({t:'Clear these numbers',s:typed.map(id=>low(L[id])).join(', '),x:1,f:()=>{typed.forEach(id=>j.f[id]=blank());done()}});
  const done=()=>{save();draw();then&&then()};
  sheet('Which number should change?',(typed.includes(last)?L[last]+' '+raw(j.f[last])+'" does':'These numbers do')+' not fit with the others. There is no drill height until you pick.',ops);
}
function key(k){
  const j=J(),e=j.f[sel]||(j.f[sel]=blank());
  if(k==='done'){if(!leave())draw();return}
  if(k==='next'||k==='prev'){const a=[...document.querySelectorAll('#right .f')].map(b=>b.dataset.v),i=a.indexOf(sel),n=a[i+(k==='next'?1:-1)];if(n)select(n);else if(!leave())draw();return}
  if(k==='clear'){j.f[sel]=blank();fresh={}}else press(e,k,fresh);
  j.last=sel;save();draw();
}

/* ============ start point ============ */
function setStart(to){
  const j=J();if(to===j.start)return;const from=j.start,ends=X.shelf(j)?from:j.level||'',other=['mantle','counter'].includes(to)&&ends&&ends!==to;   // the right end and the length belong to one of the two
  const refTo=()=>other?X.num(j,to):X.refOf(j,to),ids=REL.filter(id=>parse(j.f[id]).st!=='empty');
  const go=conv=>{if(conv){const news=ids.map(id=>{const rel=R.val(id)*sign(j,id),now=R.now(rel);const p=refTo();const x=to==='floor'?now-R.ff:to==='ceiling'?p-now:now-p;return[id,entry(x)]});news.forEach(([id,e])=>j.f[id]=e)}if(other){delete j.f.hR;delete j.f.mlen}j.level=['mantle','counter'].includes(to)?to:ends;j.start=to;j.last='';save();draw()};
  if(!ids.length)return go(false);
  const can=ids.every(id=>R.val(id)!==undefined&&R.now(R.val(id)*sign(j,id))!==undefined)&&(to==='floor'||refTo()!==undefined);
  const nm={floor:'above the floor',mantle:'above the mantle',counter:'above the counter',ceiling:'below the ceiling'},n0=low(L[ids[0]])+' '+raw(j.f[ids[0]])+'"';
  const o=[];if(can)o.push({t:'Keep the same spot on the wall',s:'The numbers change to match',f:()=>go(true)});
  o.push({t:'Keep the numbers as typed',s:n0+' becomes '+nm[to],f:()=>go(false)},{t:'Cancel',f(){}});
  sheet('Measure from the '+to+'?','You typed '+n0+' '+nm[from]+'.'+(can?'':' Type '+list([from,to].filter(x=>x!=='floor'&&parse(j.f[x]).st!=='ok').map(x=>low(L[x])),'and')+' first if you want the app to convert it.'),o);
}

/* ============ sheets ============ */
let ops=[];
function sheet(title,text,o,extra='',foot=''){
  const p=$('sheet').firstChild,was=p&&{t:p.getAttribute('aria-label'),h:p.offsetHeight};
  ops=o;$('sheet').innerHTML=`<div class="sh" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${text?`<p>${esc(text)}</p>`:''}<div class="op">${extra}${o.map((x,i)=>x.d?`<div class="ln"><button class="o1" data-a="op" data-v="${i}">${esc(x.t)}<small>${esc(x.s||'')}</small></button><button class="o1 ed" data-a="opd" data-v="${i}" aria-label="Edit ${esc(x.t)}">Edit</button></div>`:`<button class="o1${x.x?' x':''}${x.p?' p':''}" data-a="op" data-v="${i}">${esc(x.t)}${x.s?`<small>${esc(x.s)}</small>`:''}</button>`).join('')}</div>${foot}</div>`;Motion.sheetIn(was);
}
const closeSheet=()=>{Motion.sheetOut();ops=[]};
function ask(title,val,then,text='',type='text'){sheet(title,text,[{t:'Save',p:1,f:()=>{const v=ask.v.trim().slice(0,60);if(v)then(v)}},{t:'Cancel',f(){}}],`<input id="nm" type="${type}" value="${esc(val)}" maxlength="60" autocomplete="off" aria-label="Name">`);ask.v=val;const n=$('nm');n.oninput=()=>ask.v=n.value;n.onkeydown=e=>{if(e.key==='Enter')run(0)};n.focus();n.select()}
function run(i,del){const o=ops[i];closeSheet();if(o)(del?o.d:o.f)()}
const done=()=>{save();draw()};
// Buttons in a sheet that stays open: mark the ones that are on.
const seg2=(act,opts,cur)=>`<div class="seg">${opts.map(([k,t])=>`<button data-a="${act}" data-v="${k}" class="${k===cur()?'on':''}">${t}</button>`).join('')}</div>`;
const nowOn={theme:()=>{let t='auto';try{t=localStorage.getItem('theme')||'auto'}catch(e){}return t==='auto'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t==='aurora'?'dark':t},prec:()=>String(D.prec),dec:()=>D.dec?'1':'0'};
function menuMarks(){document.querySelectorAll('#sheet .seg button').forEach(b=>b.classList.toggle('on',nowOn[b.dataset.a]()===b.dataset.v))}
function menu(){
  if(leave(menu))return;draw();
  const j=J();sheet(j.name,'',[
   {t:'Copy as text',s:'Every height for this location, to paste in a message',f:async()=>toast(await App.copy(text())?'Copied':'Could not copy')},
   {t:'Rename',f:()=>ask('Rename this location',j.name,v=>{j.name=v.slice(0,40);done()})},
   {t:'Copy this location',f:()=>{const c=JSON.parse(JSON.stringify(j));c.name=(j.name+' copy').slice(0,40);D.jobs.splice(D.cur+1,0,c);D.cur++;done()}},
   {t:'Saved TVs',f:()=>library('tvs')},{t:'Saved mounts',f:()=>library('mounts')},
   {t:'Back up or restore',s:'Move your jobs to another phone',f:backup},
   {t:'Clear all numbers here',x:1,f:()=>sheet('Clear all numbers in '+j.name+'?','',[{t:'Clear them',x:1,f:()=>{D.jobs[D.cur]=newJob(j.name);done()}},{t:'Cancel',f(){}}])},
   {t:'Delete this location',x:1,f:()=>sheet('Delete '+j.name+'?','Its numbers will be gone.',[{t:'Delete it',x:1,f:()=>{D.jobs.splice(D.cur,1);if(!D.jobs.length)D.jobs.push(newJob('Living room'));D.cur=Math.max(0,D.cur-1);done()}},{t:'Cancel',f(){}}])},
   {t:'Close',f(){}}],
   '',`<div class="label">Theme</div>${seg2('theme',[['light','Day'],['dark','Night']],nowOn.theme)}<div class="label">Round to</div>${seg2('prec',[['8','1/8'],['16','1/16'],['32','1/32']],nowOn.prec)}<div class="label">Show inches as</div>${seg2('dec',[['0','Fractions'],['1','Decimals']],nowOn.dec)}${App.homeLinkHTML()}`);
}
// The whole job as plain text: the answers, the warnings, then what was typed.
function text(){
  const j=J(),out=['TV Mount · '+j.name,(pro()?'Pro':'Simple')+' · '+(D.dec?'decimal inches':'rounded to 1/'+D.prec+'"'),''];
  if(R.no)out.push(R.no[0]+'. '+R.no[1]+'.');
  if(!R.G.bad&&!R.G.half.length)for(const x of R.geo.rows){
    if(R.est&&['hole','hole2'].includes(x.id)||!pro()&&['studs','plate','adjust','box','view','built'].includes(x.id))continue;
    const v=x.s!=null?fill(x.s):x.v!=null?fmt(x.v):null;if(v!=null)out.push(x.k+': '+v+(x.sub?(x.s!=null?', ':' ')+fill(x.sub):'')+(x.alt?' ('+fill(x.alt)+')':''))}
  if(R.est)out.push('TV size: '+j.est+'" class, an estimate');
  if(R.warnings.length){out.push('');R.warnings.forEach(w=>out.push('! '+w))}
  out.push('','Typed in','Measured from the '+j.start);
  if(j.bar!=='none')out.push('Soundbar: '+(j.bar==='tv'?'on the TV':centered(j)?'on the wall, centered':'on the wall'));
  for(const id in L){const p=parse(j.f[id]);if(p.st==='empty')continue;out.push(L[id]+': '+raw(j.f[id])+(p.st==='half'?' (not finished)':MM.includes(id)?' mm':'"')+(STUDS.includes(id)?j.studsFrom==='edge'?' from the '+(j.center==='marks'?j.from:'left')+' edge':' from the center line':''))}
  return out.join('\n').replace(/\u00a0/g,' ');
}
// Changing where studs are measured from keeps them in the same place, when the center line is known.
function setStuds(to){
  const j=J();if(j.studsFrom===to||leave(()=>setStuds(to)))return;const r=j.center==='marks'&&j.from==='right',c=R.center;
  if(c!==undefined)STUDS.forEach(id=>{const v=R.val(id);if(v!==undefined)j.f[id]=entry(to==='edge'?(r?c-v:v+c):(r?c-v:v-c))});
  j.studsFrom=to;done();
  if(c===undefined&&STUDS.some(id=>R.val(id)!==undefined))toast('Check the stud numbers: they now count from the '+(to==='edge'?'edge':'center line'));
}

/* ============ saved TVs and mounts ============
   One list on the site for everyone who uses it (the Cloudflare Worker at /api/tvmount/lib; changing it takes the passcode).
   D.lib is this phone's copy. Items marked local are not on the site yet. */
const API='/api/tvmount/lib',PASS='tvmount.pass',LISTS=['tvs','mounts'],kindOf=k=>k==='tvs'?'tv':'mount';
const norm=s=>String(s||'').trim().toLowerCase(),isNum=Geo.isNum;
const getPass=()=>{try{return localStorage.getItem(PASS)||''}catch(e){return''}},setPass=v=>{try{v?localStorage.setItem(PASS,v):localStorage.removeItem(PASS)}catch(e){}};
async function api(method,path='',body){
  const res=await fetch(API+path,{method,cache:'no-store',headers:Object.assign({'x-passcode':getPass()},body?{'content-type':'application/json'}:{}),body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout?AbortSignal.timeout(8000):undefined});
  if(res.status===403){setPass('');throw Object.assign(new Error('passcode'),{pass:true})}
  const j=await res.json().catch(()=>null);if(!res.ok||!j)throw new Error('server');return j;
}
// The site's list, plus what is only on this phone. Before the first sync that is everything.
function setLib(srv){
  if(!Array.isArray(srv.tvs)||!Array.isArray(srv.mounts))throw new Error('server');
  // Before the first sync the site's own copy wins. After that, one marked local was saved here since, so it replaces the site's.
  if(!D.lib.synced)LISTS.forEach(k=>D.lib[k]=D.lib[k].filter(x=>x.edited||!srv[k].some(y=>norm(y.model)===norm(x.model))).map(x=>Object.assign(x,{local:true})));
  const o={synced:true};
  for(const k of LISTS)o[k]=srv[k].filter(x=>x&&x.id&&!D.lib[k].some(y=>y.local&&norm(y.model)===norm(x.model))).map(x=>{const c=Object.assign({id:String(x.id)},Store.conform(k==='tvs'?Store.TV_ITEM:Store.MOUNT_ITEM,x));
    if(k==='tvs')for(const f of['vesaW','vesaH'])if(isNum(c[f])&&c[f]<40)c[f]=Store.vesaMm(c[f]);   // saved in inches by an app from before millimeters
    return c}).concat(D.lib[k].filter(x=>x.local));
  D.lib=o;save();
}
const askPass=then=>ask('Passcode','',v=>{setPass(v);then()},'Saved TVs and mounts are shared with everyone who uses this site. The passcode lets this phone change them.','password');
const pending=()=>LISTS.flatMap(k=>D.lib[k].filter(x=>x.local).map(x=>[k,x]));
async function pushLocal(){
  if(!pending().length||!getPass())return;
  try{for(const[k,x]of pending()){const i=Object.assign({},x);delete i.local;delete i.edited;const r=await api('PUT','/'+kindOf(k),i);delete x.local;delete x.edited;setLib(r.lib)}toast('Saved for everyone')}
  catch(e){toast(e.pass?'Wrong passcode':'Saved on this phone. It is shared once the site can be reached.')}
}
async function syncLib(){try{setLib(await api('GET'));await pushLocal();return true}catch(e){return false}}
const sayItem=(k,x)=>(k==='tvs'?[['','h'],['VESA to top ','vesaTop']]:[['holes to top ','holesToTop'],['holes to bottom ','holesToBottom'],['hook ','hookDrop'],['arm ','armDrop'],['sag ','sag'],['plate ','plateW']]).filter(([,f])=>isNum(x[f])).map(([t,f])=>t+(f==='h'&&isNum(x.w)?fmt(x.w)+' × ':'')+fmt(x[f])).join(', ')+(x.local?' · only on this phone':'');
function library(k,again){
  const tv=k==='tvs',a=D.lib[k];
  sheet(tv?'Saved TVs':'Saved mounts',a.length?'Tap one to use it here. Everyone who uses this site shares this list.':'Nothing saved yet. Type the numbers, then tap Save this '+(tv?'TV':'mount')+'.',
   [...a.map(x=>({t:x.model||'No name',s:sayItem(k,x),f:()=>use(k,x),d:()=>editItem(k,x)})),...(pending().length&&!getPass()?[{t:'Share the ones only on this phone',s:'Takes the passcode',f:()=>askPass(()=>syncLib().then(()=>library(k,1)))}]:[]),{t:'Close',f(){}}]);
  const mine=$('sheet').firstChild,was=JSON.stringify(a);
  if(!again)syncLib().then(()=>{if($('sheet').firstChild===mine&&JSON.stringify(D.lib[k])!==was)library(k,1)});
}
// A saved mount never changes the TV here. The distance to the TV's edge only fits the TV it was measured on, so that is asked.
function use(k,x){
  const j=J(),H=R.G.v.H,fin=()=>{done();toast((x.model||'Saved item')+' is in use');if(R.G.bad)fix('main')};
  if(k==='tvs'){
    const go=clear=>{X.applyTV(j,x);if(clear){delete j.f.ht;delete j.f.hb}fin()},d=['ht','hb'].filter(id=>R.val(id)!==undefined);
    if(d.length&&!(H!==undefined&&Math.abs(H-x.h)<1e-6))return sheet('Was the bracket measured on this TV?',d.map(id=>low(L[id])+' '+raw(j.f[id])+'"').join(' and ')+' only fits the TV it was measured on.',[{t:'Yes, keep it',f:()=>go(false)},{t:'No, clear it',s:'Then measure the bracket on this TV',f:()=>go(true)},{t:'Cancel',f(){}}]);
    return go(false);
  }
  if(!X.hasDirect(x)||isNum(x.tvH)&&H!==undefined&&Math.abs(x.tvH-H)<1e-6){X.applyMount(j,x,true);return fin()}
  const w=x.holesFrom==='bottom'&&isNum(x.holesToBottom)?['ht','hb'][1]:isNum(x.holesToTop)?'ht':'hb',v=fmt(w==='ht'?x.holesToTop:x.holesToBottom);
  sheet('Is this the TV it was measured on?','The saved '+low(L[w])+', '+v+', only fits the TV it was measured on'+(isNum(x.tvH)?', which is '+fmt(x.tvH)+' tall'+(H!==undefined?'. This one is '+fmt(H):''):'')+'.',
   [{t:'No, leave that one out',s:'Use the rest, then measure the bracket on this TV',f:()=>{X.applyMount(j,x,false);fin()}},{t:'Yes, use '+v,f:()=>{X.applyMount(j,x,true);fin()}},{t:'Cancel',f(){}}]);
}
function put(k,item){const a=D.lib[k],i=a.findIndex(x=>norm(x.model)===norm(item.model));Store.upsert(a,Object.assign({},i>=0?a[i]:{},item,{local:true,edited:true}));done()}
function saveItem(k){
  const tv=k==='tvs',item=tv?X.tvItem(J()):X.mountItem(J()),some=Object.keys(item).some(f=>f!=='tvH'&&isNum(item[f]));
  if(!some)return sheet('Nothing to save yet',tv?'Type the TV height first. A size chip is only an estimate.':'Type the bracket numbers first.',[{t:'OK',p:1,f(){}}]);
  ask('Save this '+(tv?'TV':'mount'),item.model,v=>{item.model=v;J()[tv?'tvName':'mountName']=v;put(k,item);share()},'Use its model number. One that is already saved under that name is replaced.');
}
// Send it to the site now, asking for the passcode the first time.
function share(){if(getPass())syncLib().then(ok=>{if(!ok)toast('Saved on this phone. It is shared once the site can be reached.')});else askPass(()=>syncLib())}
function editItem(k,x){
  const gone=async()=>{x=D.lib[k].find(y=>norm(y.model)===norm(x.model))||x;if(x.local){D.lib[k]=D.lib[k].filter(y=>y!==x);save();return true}
    try{setLib((await api('DELETE','/'+kindOf(k)+'/'+encodeURIComponent(x.id))).lib);return true}catch(e){toast(e.pass?'Wrong passcode':'Could not reach the site. Nothing changed.');return false}};
  const need=f=>()=>x.local||getPass()?f():askPass(f);
  sheet(x.model||'No name',sayItem(k,x),[
   {t:'Rename',f:()=>ask('Rename '+(x.model||'it'),x.model||'',v=>{if(v===x.model)return library(k);if(D.lib[k].some(y=>y!==x&&norm(y.model)===norm(v)))return toast(v+' is already saved');
     need(async()=>{const old=x.model;if(!await gone())return library(k,1);const n=Object.assign({},x,{model:v});delete n.id;put(k,n);D.jobs.forEach(j=>{const p=k==='tvs'?'tvName':'mountName';if(norm(j[p])===norm(old))j[p]=v});save();library(k,1);if(getPass())syncLib()})()})},
   {t:'Delete for everyone',x:1,f:()=>sheet('Delete '+(x.model||'it')+'?','It goes away for everyone who uses this site.',[{t:'Delete it',x:1,f:need(async()=>{await gone();library(k,1)})},{t:'Cancel',f:()=>library(k,1)}])},
   {t:'Back',f:()=>library(k,1)}]);
}
function backup(){
  const txt=JSON.stringify(D);
  sheet('Back up or restore','Copy this text somewhere safe. To restore, paste a backup over it. A backup from the older TV Mount works too.',[
   {t:'Copy the backup',p:1,f:async()=>toast(await App.copy(txt)?'Backup copied. Paste it into a note.':'Could not copy')},
   {t:'Restore from the text',s:'Replaces everything on this phone',x:1,f:()=>{
     const no=()=>sheet('That is not a backup','Nothing was changed.',[{t:'OK',p:1,f(){}}]);let n,d;try{n=JSON.parse(backup.v)}catch(e){return no()}
     try{if(n&&Array.isArray(n.jobs)&&n.jobs.length&&n.jobs.every(x=>x&&typeof x==='object'&&x.f&&typeof x.f==='object'))d=fromBackup(n,0);else{const o=Store.parseImport(backup.v);if(!o.tabs.length)return no();d=fromOld(o)}}catch(e){return no()}
     try{localStorage.setItem('tvmount.jobs.before-restore',txt)}catch(e){}
     D=d;done();toast('Restored');syncLib()}},
   {t:'Close',f(){}}],`<textarea id="bk" aria-label="Backup text">${esc(txt)}</textarea>`);backup.v=txt;$('bk').oninput=e=>backup.v=e.target.value;
}

/* ============ sketch ============ */
function sketch(w,h,view){
  const j=J(),v=R.v,client=view==='client',full=view!=='main',need=v.top===undefined||v.bot===undefined;
  if(R.G.bad)return'<div class="empty">The numbers do not fit together yet.</div>';
  if(need||v.top<=v.bot)return'<div class="empty">The sketch appears when the TV height and one height on the wall are known.</div>';
  const fs=w>600?14:12.5,W=R.W||(v.top-v.bot)*1.74,off=R.now(0),fl=off!==undefined,Y0=fl?off:0;   // inches; Y0 lifts everything onto the floor
  const y=x=>x+Y0,ref=j.start==='floor'?R.ff:0;
  const base=j.start==='floor'?0:j.start==='ceiling'?(fl?R.ref:0):Y0;                              // the line heights are measured from
  const ceil=full&&R.val('ceiling')>0&&fl?R.val('ceiling'):j.start==='ceiling'?base:undefined;
  let lo=fl?0:Math.min(base,y(v.bBot??v.bot)),hi=Math.max(y(v.top),base,ceil??-1e9);
  if(j.start==='ceiling'&&!fl)lo=y(v.bBot??v.bot);
  let xl=-W/2,xr=W/2;const E=[];const c=R.center;
  if(c>0){if(j.center==='half')E.push([-c,'Left edge'],[c,'Right edge']);else if(R.C.v.m1!==undefined){const d=Math.abs(R.C.v.m2-R.C.v.m1)/2;E.push([-d,''],[d,''])}}
  if(full){if(R.val('wl')>0)E.push([-R.val('wl'),'Left wall']);if(R.val('wr')>0)E.push([R.val('wr'),'Right wall'])}
  E.forEach(e=>{xl=Math.min(xl,e[0]);xr=Math.max(xr,e[0])});
  const barOn=j.bar!=='none'&&v.bTop!==undefined&&v.bBot!==undefined,hasHole=!client&&!R.no;
  const dl=[['top',v.top,'var(--dim)'],...(hasHole?[['holes',R.G.v.hole,'var(--drill)']]:[]),['center',v.ctr,'var(--dim)'],['bottom',v.bot,'var(--dim)'],...(barOn?[['bar bottom',v.bBot,'var(--orange)']]:[]),...(hasHole&&R.low!==undefined?[['lower holes',R.low,'var(--drill)']]:[])].sort((a,b)=>b[1]-a[1]);
  const tight=w<520,step=fs+(tight?8:10),right=[];if(w<340)for(const n of['top','center']){const i=dl.findIndex(d=>d[0]===n);if(i>=0)dl.splice(i,1)}
  if(hasHole){if(R.hung!==undefined)right.push(['holes to top '+fmt(R.hung),(v.top+R.G.v.hole)/2,'var(--blue)']);else right.push(['holes to bottom '+fmt(R.G.v.hole-v.bot),(v.bot+R.G.v.hole)/2,'var(--blue)'])}
  if(barOn&&j.bar==='wall'){if(v.gap>0)right.push(['gap '+fmt(v.gap),(v.bot+v.bTop)/2,'var(--dim)']);if(!client&&!R.G.half.length&&v.bHole!==undefined)right.push(['bar holes '+R.show(v.bHole),v.bHole,'var(--drill)'])}
  if(barOn)right.push(['bar height '+fmt(v.bh),(v.bTop+v.bBot)/2,'var(--teal)']);
  if(R.est||(R.West&&j.est))(tight?right:[]).push([R.est?j.est+'" size is an estimate':'width is an estimate',v.bot,'var(--tx)']);
  const cw=fs*.58,rows=[];if(tight){let x=1e9;right.sort((a,b)=>b[1]-a[1]).forEach(r=>{const l=r[0].length*cw+16;if(x+l>w-12){rows.push([]);x=0}rows[rows.length-1].push([r,x]);x+=l})}
  const rw=right.length&&!tight?Math.max(...right.map(r=>r[0].length))*cw+14:0;
  const mL=12+dl.length*step+8,mR=step+(tight?6+fs:14)+rw,mT=fs+26,mN=rows.length*(fs+6),mB=(E.length&&c>0?fs*2+44:fs+16)+mN,hdim=E.length&&c>0;
  const sc=Math.max(.2,Math.min((w-mL-mR)/(xr-xl),(h-mT-mB)/(hi-lo||1)));
  const ox=mL+(w-mL-mR-(xr-xl)*sc)/2-xl*sc,oy=mT+(h-mT-mB-(hi-lo)*sc)/2+hi*sc,X=a=>ox+a*sc,Yp=a=>oy-a*sc,P=a=>Yp(y(a));
  let s='';const ln=(x1,y1,x2,y2,c,o='')=>`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c}" ${o}/>`;
  const tx=(x,y,t,c,a='middle',o='')=>`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${c}" text-anchor="${a}" ${o}>${esc(t)}</text>`,rc=(x1,yt,x2,yb,o)=>`<rect x="${X(x1).toFixed(1)}" y="${P(yt).toFixed(1)}" width="${((x2-x1)*sc).toFixed(1)}" height="${Math.max(1,(yt-yb)*sc).toFixed(1)}" ${o}/>`;
  const G='var(--ext)',gx1=X(xl)-10,gx2=X(xr)+10;
  // room lines
  if(fl)s+=ln(gx1,Yp(0),gx2,Yp(0),'var(--tx)','stroke-width="4"')+tx(gx2-16,Yp(0)-7,'Floor','var(--mut)','end');
  if(ceil!==undefined)s+=ln(gx1,Yp(ceil),gx2,Yp(ceil),'var(--tx)','stroke-width="4"');
  const shelf=k=>{const x=R.val(k);const yy=j.start===k?Y0:full&&fl&&x>0?x:undefined;if(yy===undefined)return'';const a=X(-W*.6),b=X(W*.6),t=j.start===k&&R.geo.ref.slope?R.geo.ref.slope*W*.6:0;return ln(a,Yp(yy-t),b,Yp(yy+t),'var(--wood)','stroke-width="5"')+tx(b,Yp(yy)+fs+6,k[0].toUpperCase()+k.slice(1)+(x>0&&fl?' '+fmt(j.start===k?R.ref:x):''),'var(--wood)','end')};
  s+=shelf('mantle')+shelf('counter');
  if(!client&&pro()&&R.studs)R.studs.filter(a=>a>=xl&&a<=xr).forEach(a=>{s+=`<rect x="${X(a-.75).toFixed(1)}" y="${Yp(hi).toFixed(1)}" width="${(1.5*sc).toFixed(1)}" height="${((hi-lo)*sc).toFixed(1)}" fill="var(--orange)" opacity=".22"/>`});
  E.forEach(([a,t])=>{s+=ln(X(a),Yp(hi),X(a),Yp(lo)+(hdim&&!/wall/.test(t)?mB-mN-10:0),/wall/.test(t)?'var(--mut)':'var(--pink)','stroke-width="2"');if(/wall/.test(t))s+=tx(X(a)+(a<0?6:-6),Yp(lo)-8,t,'var(--mut)',a<0?'start':'end')});
  // TV and bar
  s+=rc(-W/2,v.top,W/2,v.bot,'rx="3" fill="#0c0d0e" stroke="var(--ext)" stroke-width="2.500"');
  if(barOn){const b=(R.val('bw')||W*.95)/2;s+=rc(-b,v.bTop,b,v.bBot,'rx="3" fill="#0c0d0e" stroke="var(--teal)" stroke-width="2"')}
  if(!client&&pro()){
    const p=R.geo.plate,b=R.geo.box&&R.geo.box.at;if(p&&!R.no)s+=rc(p.x0,p.y1,p.x1,p.y0,'fill="none" stroke="var(--blue)" stroke-width="1.500" stroke-dasharray="4 3"');
    if(b)s+=rc(b.x0,b.y1,b.x1,b.y0,'fill="var(--purple)" fill-opacity=".2" stroke="var(--purple)" stroke-width="1.500"');
    if(!R.no)R.geo.drill.forEach(d=>{s+=`<circle cx="${X(d.x).toFixed(1)}" cy="${P(d.y).toFixed(1)}" r="4" fill="${d.ok?'var(--drill)':'none'}" stroke="var(--drill)" stroke-width="1.500"/>`});
  }
  s+=ln(X(0),P(v.top),X(0),Yp(lo)+(hdim?20:0),'var(--pink)','stroke-width="1.500" stroke-dasharray="12 4 2 4"');
  if(hasHole){s+=ln(X(-W/2)-5,P(R.G.v.hole),X(W/2)+5,P(R.G.v.hole),'var(--drill)','stroke-width="2.500" stroke-dasharray="8 5"');if(R.low!==undefined)s+=ln(X(-W/2)-5,P(R.low),X(W/2)+5,P(R.low),'var(--drill)','stroke-width="2" stroke-dasharray="3 4"')}
  s+=ln(X(0)-7,P(v.ctr),X(0)+7,P(v.ctr),'#fff','stroke-width="2"')+ln(X(0),P(v.ctr)-7,X(0),P(v.ctr)+7,'#fff','stroke-width="2"');
  if(!tight&&(R.est||(R.West&&j.est)))s+=tx(X(-W/2)+8,P(v.bot)-9,j.est+'" '+(R.est?'class (estimate)':'width is an estimate'),'#fff','start','style="stroke:#0c0d0e"');
  // left dimensions
  const tick=(a,b)=>ln(a-5,b+5,a+5,b-5,'var(--dim)','stroke-width="1.500"');
  dl.forEach(([n,a,c],i)=>{const x=X(xl)-10-(dl.length-i)*step+step/2,p=P(a),q=Yp(base),t=n+' '+R.show(a)+(shelf(j)&&a<-1e-6?' below':'')+(R.isEst({top:'top',center:'ctr',bottom:'bot','bar bottom':'bBot'}[n])?' est.':''),len=t.length*cw+8,L0=Math.abs(p-q);
    s+=ln(x,p,X(-W/2)-4,p,G,'stroke-width=".700"')+ln(x,p,x,q,'var(--dim)','stroke-width="1.500"')+tick(x,p)+tick(x,q);
    let m=(p+q)/2;if(L0<len+8)m=j.start==='ceiling'?Math.min(p,q)+len/2+6:Math.max(p,q)-len/2-6;m=Math.max(len/2+2,Math.min(h-len/2-2,m));s+=tx(x,m,t,c,'middle',`transform="rotate(-90 ${x.toFixed(1)} ${m.toFixed(1)})" dy="${(fs*.35).toFixed(1)}"`)});
  // right dimensions
  const rx=X(xr)+step*.7+4,hm=(P(v.top)+P(v.bot))/2,H=fmt(v.top-v.bot)+(R.est?' est.':''),hx=rx+(tight&&H.length*cw+16>P(v.bot)-P(v.top)?Math.min(fs+4,w-rx-fs*.7):0);   // a label longer than its line goes beside it

  s+=ln(rx,P(v.top),rx,P(v.bot),'var(--dim)','stroke-width="1.500"')+tick(rx,P(v.top))+tick(rx,P(v.bot))+tx(hx,hm,H,'var(--purple)','middle',`transform="rotate(-90 ${hx.toFixed(1)} ${hm.toFixed(1)})" dy="${(fs*.35).toFixed(1)}"`);
  if(tight)rows.forEach((q,i)=>{const len=q[q.length-1][1]+q[q.length-1][0][0].length*cw,x0=(w-len)/2;q.forEach(([a,x])=>{s+=tx(x0+x,h-6-(rows.length-1-i)*(fs+6),a[0],a[2],'start')})});
  let ly=-99;if(!tight)right.sort((a,b)=>b[1]-a[1]).forEach(([t,a,c])=>{const p=P(a),q=Math.max(p,ly+fs+4);ly=q;s+=`<path d="M${(X(W/2)+3).toFixed(1)} ${p.toFixed(1)}H${(rx+7).toFixed(1)}L${(rx+15).toFixed(1)} ${q.toFixed(1)}" fill="none" stroke="${G}" stroke-width=".800"/>`+tx(rx+17,q,t,c,'start',`dy="${(fs*.35).toFixed(1)}"`)});
  // width and center dimensions
  const hd=(a,b,yy,t,c)=>{if(t.length*cw+22>(b-a)*sc)t=t.replace(/^[a-z ]+/,'');return ln(X(a),yy,X(b),yy,'var(--dim)','stroke-width="1.500"')+tick(X(a),yy)+tick(X(b),yy)+tx((X(a)+X(b))/2,yy,t,c,'middle',`dy="${(fs*.35).toFixed(1)}"`)};
  if(R.W)s+=hd(-W/2,W/2,P(v.top)-14,'width '+fmt(W)+(R.West?' est.':''),'var(--purple)');
  if(hdim){const b=Yp(lo)+(fl?fs+8:fs+8);if(j.center==='half')s+=hd(-c,0,b,'center '+fmt(c),'var(--pink)')+hd(-c,c,b+fs+9,'total '+fmt(2*c),'var(--pink)');else{const d=Math.abs(R.C.v.m2-R.C.v.m1)/2||0;if(d)s+=hd(-d,d,b,'between marks '+fmt(2*d),'var(--pink)');s+=tx(X(0),b+fs+12,'center '+fmt(c)+' from '+j.from,'var(--pink)')}}
  return`<svg viewBox="0 0 ${w} ${h}" font-size="${fs}" font-weight="600" role="img" aria-label="Wall sketch"><style>text{paint-order:stroke;stroke:var(--${full?'bg':'card'});stroke-width:5px;stroke-linejoin:round}</style>${s}</svg>`;
}
/* Touching the sketch. One finger scrolls the page, always, unless the sketch is zoomed in and has more to show that way. Two fingers zoom.
   Two quick taps zoom in on that spot, or back out. "Fit" shows while it is zoomed.
   Touch events, not pointer events: the browser takes a pointer away as soon as it scrolls, and only a touch can be kept from scrolling. */
let Z={k:1,x:0,y:0},zoomRun=0;
const ZMAX=6,zoomedIn=()=>Z.k>1.01;
function clampZ(w,h){Z.k=Math.max(1,Math.min(ZMAX,Z.k));Z.x=Math.max(0,Math.min(w-w/Z.k,Z.x));Z.y=Math.max(0,Math.min(h-h/Z.k,Z.y))}
function showZ(){const el=$('skw'),svg=el&&el.querySelector('svg:not(.ghost)');if(!svg)return;const w=el.clientWidth,h=el.clientHeight;clampZ(w,h);svg.setAttribute('viewBox',`${Z.x} ${Z.y} ${w/Z.k} ${h/Z.k}`);el.classList.toggle('zoomed',zoomedIn())}
// Zooms to k with the spot (x, y) of the screen staying where it is.
function zoomTo(k,x,y){
  const el=$('skw');if(!el)return;const a={...Z},wx=Z.x+x/Z.k,wy=Z.y+y/Z.k,b=k<=1?{k:1,x:0,y:0}:{k,x:wx-x/k,y:wy-y/k},run=++zoomRun,t0=performance.now();
  const w=el.clientWidth,h=el.clientHeight;Z=b;clampZ(w,h);const e={...Z};if(Motion.calm()){showZ();return}
  // the visible part goes from one frame to the other
  const step=t=>{if(run!==zoomRun)return;const p=Math.min(1,Math.max(0,(t-t0)/260)),q=1-Math.pow(1-p,3),s=1/a.k+(1/e.k-1/a.k)*q;Z={k:1/s,x:a.x+(e.x-a.x)*q,y:a.y+(e.y-a.y)*q};if(p>=1)Z=e;showZ();if(p<1)requestAnimationFrame(step)};
  Z=a;requestAnimationFrame(step);
}
let lastTap=null;
function zoomable(el){
  let g=null,queued=false;
  const later=()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;showZ()})}};
  const pts=l=>{const r=el.getBoundingClientRect();return[...l].slice(0,2).map(t=>({x:t.clientX-r.left,y:t.clientY-r.top}))};
  const mid=a=>a.length>1?{x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2}:a[0],gap=a=>a.length>1?Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y):0;
  const begin=(a,t)=>{const m=mid(a);zoomRun++;g={n:a.length,m,d:gap(a),k:Z.k,wx:Z.x+m.x/Z.k,wy:Z.y+m.y/Z.k,how:a.length>1?'zoom':'',t,moved:a.length>1}};
  const move=a=>{const m=mid(a);if(g.d)Z.k=Math.max(1,Math.min(ZMAX,g.k*gap(a)/g.d));Z.x=g.wx-m.x/Z.k;Z.y=g.wy-m.y/Z.k;clampZ(el.clientWidth,el.clientHeight);later()};
  const fits=e=>!e.target.closest('[data-a]');
  const on=(t,f)=>el.addEventListener(t,f,{passive:false});
  on('touchstart',e=>{if(!fits(e))return;const how=g&&g.how;if(how==='page')return;begin(pts(e.touches),e.timeStamp);if(e.touches.length>1&&e.cancelable)e.preventDefault()});
  on('touchmove',e=>{
    if(!g||g.how==='page')return;const a=pts(e.touches);
    if(!g.how){
      const dx=a[0].x-g.m.x,dy=a[0].y-g.m.y;if(Math.hypot(dx,dy)>8)g.moved=true;if(!dx&&!dy)return;
      const max=el.clientHeight-el.clientHeight/Z.k,up=Math.abs(dy)>=Math.abs(dx);
      g.how=!zoomedIn()||up&&(dy>0?Z.y<=.5:Z.y>=max-.5)?'page':'pan';if(g.how==='page')return;
    }
    if(!e.cancelable){g.how='page';return}
    e.preventDefault();move(a);
  });
  on('touchend',e=>{
    if(!g)return;const tap=!g.moved&&g.n===1&&e.timeStamp-g.t<300&&!e.touches.length?{...g.m,t:e.timeStamp}:null;
    if(e.touches.length){if(g.how!=='page'){begin(pts(e.touches),0);g.moved=true;if(zoomedIn())g.how='pan'}}else g=null;
    if(!tap){lastTap=null;return}
    if(lastTap&&tap.t-lastTap.t<350&&Math.hypot(tap.x-lastTap.x,tap.y-lastTap.y)<40){lastTap=null;if(e.cancelable)e.preventDefault();zoomTo(zoomedIn()?1:2.5,tap.x,tap.y)}else lastTap=tap;
  });
  on('touchcancel',()=>{g=null;lastTap=null});
  // a mouse: drag when zoomed, double-click, and the trackpad's pinch
  el.onpointerdown=e=>{if(e.pointerType!=='mouse'||!zoomedIn()||!fits(e))return;begin(pts([e]),0);el.setPointerCapture(e.pointerId)};
  el.onpointermove=e=>{if(e.pointerType==='mouse'&&g)move(pts([e]))};
  el.onpointerup=e=>{if(e.pointerType==='mouse')g=null};
  el.ondblclick=e=>{if(matchMedia('(pointer:fine)').matches&&fits(e)){const[p]=pts([e]);zoomTo(zoomedIn()?1:2.5,p.x,p.y)}};
  on('wheel',e=>{if(!e.ctrlKey)return;e.preventDefault();begin(pts([e]),0);Z.k=Math.max(1,Math.min(ZMAX,Z.k*Math.exp(-e.deltaY/100)));Z.x=g.wx-g.m.x/Z.k;Z.y=g.wy-g.m.y/Z.k;g=null;later()});
  el.insertAdjacentHTML('beforeend','<button class="fit" data-a="fit">Fit</button>');showZ();
}
function drawShot(){
  const z=sizeOf(),el=$('shot'),b=z==='closed'?[10,10,innerWidth*.185,24]:z==='side'?[10,12,innerWidth*.092,24]:z==='tall'?[matchMedia('(display-mode:standalone)').matches?'calc(6px + env(safe-area-inset-top))':innerWidth*.123+6+'px',12,12,24]:null;
  const pos=b?`top:${typeof b[0]==='string'?b[0]:b[0]+'px'};left:${b[1]}px;right:${b[2]}px;bottom:${b[3]}px`:'top:max(10px,env(safe-area-inset-top));left:max(12px,env(safe-area-inset-left));right:max(12px,env(safe-area-inset-right));bottom:max(20px,env(safe-area-inset-bottom))';
  const x=R.G.v.hole,n=R.no?undefined:R.now(x),cap=shot==='installer'?(R.no?R.no[0]+'. '+R.no[1]:'Drill top holes '+R.text(x)+(J().start!=='floor'&&n!==undefined?', '+fmt(n)+' above the floor now':'')+(R.low!==undefined?'. Lower holes '+R.show(R.low):'')):'';
  el.innerHTML=`<div class="in" style="${pos}"><div class="cap"><b>${esc(J().name)}</b>${cap?`<span>${cap}</span>`:''}</div><div class="dr" data-a="bare"></div><div class="ct">${btn('view','client','Client',shot==='client')}${btn('view','installer','Installer',shot==='installer')}${btn('closeshot','','Close')}</div></div>`;
  const d=el.querySelector('.dr');d.innerHTML=sketch(d.clientWidth,d.clientHeight,shot);
}

/* ============ events ============ */
const A={
  sel:select,key,job:i=>{if(leave(()=>A.job(i)))return;D.cur=+i;Z={k:1,x:0,y:0};done()},
  addjob:()=>{if(leave(()=>A.addjob()))return;draw();ask('Name the new location','Room '+(D.jobs.length+1),v=>{D.jobs.push(newJob(v));D.cur=D.jobs.length-1;done()})},
  fold:id=>{const c=sel&&$('f-'+sel)?.closest('.card');if(c&&c.dataset.k===id&&leave(()=>A.fold(id)))return;D.shut[id]=D.shut[id]?0:1;done()},mode:m=>{if(leave(()=>A.mode(m)))return;D.mode=m;done()},
  size:s=>{const j=J();sel=null;j.est=j.est===+s?0:+s;j.f.H=blank();j.f.W=blank();j.tvName='';done()},
  start:s=>{if(leave(()=>A.start(s)))return;draw();setStart(s)},
  bar:b=>{if(leave(()=>A.bar(b)))return;J().bar=b;J().last='';done();if(R.G.bad)fix('main')},place:b=>{if(leave(()=>A.place(b)))return;J().place=b;J().last='';done();if(R.G.bad)fix('main')},
  need:n=>{J().need=+n;done()},box:b=>{if(leave(()=>A.box(b)))return;J().box=b;done()},studsFrom:setStuds,theme:t=>{tint();App.setTheme(t);if(shot)drawShot();menuMarks()},prec:p=>{D.prec=+p;done();menuMarks()},dec:d=>{D.dec=d==='1';done();menuMarks()},
  center:c=>{if(leave(()=>A.center(c)))return;J().center=c;done();if(R.C.bad)fix('center')},from:x=>{J().from=x;done()},
  sp:n=>{J().f.sp=entry(+n);if(sel==='sp')fresh={s:1,w:1,n:1,d:1};done()},
  drill:()=>{if(R.conflict){if(!leave())fix('main');return}select(R.need[0]||'H')},fixcenter:()=>{if(!leave())fix('center')},
  tvs:()=>{if(!leave()){draw();library('tvs')}},mounts:()=>{if(!leave()){draw();library('mounts')}},savetv:()=>{if(!leave()){draw();saveItem('tvs')}},savemount:()=>{if(!leave()){draw();saveItem('mounts')}},
  menu,op:i=>run(+i),opd:i=>run(+i,true),
  shot:()=>{if(leave(()=>A.shot()))return;shot='client';draw();Motion.shotIn()},view:v=>{shot=v;drawShot();Motion.enter($('shot').querySelector('.dr'),{opacity:.2},180);Motion.enter($('shot').querySelector('.cap'),{opacity:.2},180)},closeshot:()=>{shot=null;Motion.shotOut();$('shot').className='shotv'},fit:()=>zoomTo(1,0,0),bare:()=>$('shot').classList.toggle('bare')
};
  /* Taps. The keypad types as the finger lands, like the iPhone's own keyboard: with a click, two thumbs that overlap or a finger that rolls
     type nothing. A key counts where it comes to rest, so typing can start while the keypad still slides up. Done and the arrows wait for the
     finger to lift. The click that follows is dropped. So is the second of two quick taps in one place when the first put something else there.
     The time is when the finger did it (timeStamp), not when a busy page got to it. */
  let last={t:-1e9};const held=new Map(),HOLD=['done','prev','next'];
  const near=(e,ms)=>e.timeStamp-last.t<ms&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<24,note=(e,id)=>{last={t:e.timeStamp,x:e.clientX,y:e.clientY,id}};
  const keyUnder=(e,far)=>{let best=null,d=far;const y=e.clientY+Motion.shiftOf($('pad'));for(const k of $('pad').querySelectorAll('.key')){const r=k.getBoundingClientRect(),q=Math.hypot(Math.max(r.left-e.clientX,0,e.clientX-r.right),Math.max(r.top-y,0,y-r.bottom));if(q<d){d=q;best=k}}return best};
  document.addEventListener('pointerdown',e=>{
    if(e.button||!$('pad').firstChild||e.target.closest('#sheet,#shot'))return;const r=$('pad').getBoundingClientRect(),y=e.clientY+Motion.shiftOf($('pad'));
    if(y<r.top||e.clientX<r.left||e.clientX>r.right)return;e.preventDefault();
    const twice=near(e,350)&&last.id!=='key';note(e,'key');if(twice)return;
    const k=keyUnder(e,7);if(!k)return;Motion.light(e.pointerId,k);held.set(e.pointerId,k.dataset.v);if(!HOLD.includes(k.dataset.v))key(k.dataset.v);
  },true);
  document.addEventListener('pointerup',e=>{
    const v=held.get(e.pointerId);if(!held.delete(e.pointerId))return;note(e,'key');
    if(HOLD.includes(v)&&$('pad').firstChild&&keyUnder(e,16)?.dataset.v===v)key(v);
  },true);
  document.addEventListener('input',()=>{last={t:-1e9}},true);   // typed in between: not a double tap
  document.addEventListener('pointercancel',e=>held.delete(e.pointerId),true);
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-a]'),id=b?b.dataset.a+' '+b.dataset.v:'';
    if(e.detail){if(near(e,350)&&last.id!==id){e.preventDefault();return}note(e,id)}
    if(!b){if(e.target===$('sheet')&&!$('sheet').querySelector('input,textarea')){const i=ops.findIndex(o=>/^(Cancel|Close|Back|OK)$/.test(o.t));if(i<0)closeSheet();else run(i)}return}
    tapped=b.closest('#app')&&!b.closest('#pad')?{a:b.dataset.a,v:b.dataset.v}:null;A[b.dataset.a](b.dataset.v)});
// Day and Night fade into each other.
let tintT;function tint(){const c=document.documentElement.classList;c.add('tint');clearTimeout(tintT);tintT=setTimeout(()=>c.remove('tint'),320)}
document.addEventListener('keydown',e=>{
  if($('sheet').firstChild||!sel||e.metaKey||e.ctrlKey)return;let k=null;const p=key.part||'w';
  if(/^\d$/.test(e.key))k=p+e.key;else if(e.key==='.')k='w.';else if(e.key===' ')key.part='n';else if(e.key==='/')key.part='d';else if(e.key==='-')k='neg';
  else if(e.key==='Backspace')k='del';else if(e.key==='Enter'||e.key==='Escape')k='done';else if(e.key==='ArrowDown'||e.key==='Tab')k=e.shiftKey?'prev':'next';else if(e.key==='ArrowUp')k='prev';else return;
  e.preventDefault();if(k){if(!/^[nd]\d/.test(k)&&!/^w/.test(k))key.part='w';key(k)}
});
let rs;addEventListener('resize',()=>{clearTimeout(rs);rs=setTimeout(()=>draw({still:true}),60)});
document.addEventListener('gesturestart',e=>e.preventDefault());
// another tab or window of this app changed the jobs
addEventListener('storage',e=>{if(e.key===KEY&&e.newValue&&!sel){try{const s=JSON.parse(e.newValue);D=fromBackup(s,s.cur,s.shut);draw({still:true})}catch(x){}}});
draw();
if(moved)toast(moved===1?'Your location is here':'Your '+moved+' locations are here');
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
syncLib();
window.TVM={get D(){return D},get R(){return R},draw,text};   // for checks from the console
})();
