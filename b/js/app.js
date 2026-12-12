/* MirstarFood ERP 2안: inventory engine (copy owned by 2안; 1안 keeps its own in index.html) */
"use strict";
/* ---------- constants ---------- */
const CATS=[{k:'M',label:'원료육'},{k:'P',label:'완제품'},{k:'S',label:'부재료'},{k:'K',label:'부자재'}];
const CATN={M:'원료육',P:'완제품',S:'부재료',K:'부자재'};
const MEATS=[{k:'우',label:'우육',old:'소',cls:'beef'},{k:'돈',label:'돈육',old:'돼지',cls:'pork'},{k:'계',label:'계육',old:'닭',cls:'chick'},{k:'양',label:'양육',old:'양',cls:'lamb'}];
const WHS=['F','R','A'];
const WHN={F:'냉동',R:'냉장',A:'실온'};
const ROOM={F:'냉동고',R:'냉장고',A:'실온창고'};
const UNITS=['kg','개','박스','팩','봉','롤','장','통'];
const DEF_UNIT={M:'kg',P:'개',S:'kg',K:'개'};
const DEF_WH={M:'F',P:'F',S:'A',K:'A'};
const EXP_REQ={M:true,P:true,S:true,K:false};
const NAME_LABEL={M:'제품명',P:'제품명',S:'품명',K:'품명'};
const NAME_PH={M:'예: 목전지',P:'예: 바베큐폭립 500g',S:'예: 불고기 양념',K:'예: 진공 필름 300'};
const MODES=[['in','입고'],['out','출고'],['thaw','해동'],['refreeze','재냉동'],['adj','재고 조정']];
const PKINDS=['매입처','출고처','내부'];
const ROUTES=['home','stock','entry','ledger','report','master','cal','tasks'];
const SIZE_LIMIT=180000;
const WD=['일','월','화','수','목','금','토'];
const enc=new TextEncoder();
const $=s=>document.querySelector(s);
const IC={
  dl:'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  up:'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V5M7 10l5-5 5 5M5 20h14"/></svg>',
  filter:'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16l-6 8v6l-4-2v-4L4 5z"/></svg>',
  cal:'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  plus:'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'
};

/* ---------- utils ---------- */
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
const pad=n=>String(n).padStart(2,'0');
function todayStr(){const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function isoD(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function localDay(iso){const d=new Date(iso);return isNaN(d)?'':isoD(d)}
function ymOf(d){return String(d||'').slice(0,7)}
function dim(y,m){return new Date(y,m,0).getDate()}
function lastDay(ym){const [y,m]=ym.split('-').map(Number);return ym+'-'+pad(dim(y,m))}
function addMonths(ym,n){let [y,m]=ym.split('-').map(Number);m+=n;while(m>12){m-=12;y++}while(m<1){m+=12;y--}return y+'-'+pad(m)}
function ymLabel(ym){return ym.slice(0,4)+'년 '+Number(ym.slice(5))+'월'}
function dayNum(s){const t=Date.parse(s+'T00:00:00');return isNaN(t)?null:Math.round(t/86400000)}
function dday(e){if(!e)return null;const a=dayNum(e),t=dayNum(todayStr());return a==null?null:a-t}
function expCls(d){if(d==null)return'';if(d<0)return'over';if(d<=90)return'soon';if(d<=180)return'mid';return'ok'}
function ddText(d){return d<0?'D+'+(-d):(d===0?'D-day':'D-'+d)}
function ddBadge(e){const d=dday(e);if(d==null)return'';return '<span class="dd '+expCls(d)+'">'+ddText(d)+'</span>'}
function fd(d){return d?d.slice(2).replace(/-/g,'.'):'-'}
function round2(v){const r=Math.round((Number(v)||0)*100)/100;return Math.abs(r)<0.005?0:r}
const nf=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2});
const won=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:0});
function kg(v){return nf.format(round2(v))}
function sgn(v){v=round2(v);return (v>0?'+':'')+nf.format(v)}
function wonT(v){return won.format(Math.round(v))+'원'}
function fq(v,u){return kg(v)+' '+(u||'kg')}
function meatOf(t){return MEATS.find(m=>m.k===t)||{k:t||'',label:t||'기타',cls:'other'}}
function mchip(t){const m=meatOf(t);return '<span class="mt mt-'+m.cls+'" title="원료육 '+esc(m.label)+'">'+esc(m.label)+'</span>'}
function cchip(c){return '<span class="mt ct-'+c+'">'+esc(CATN[c]||c)+'</span>'}
const catOf=L=>(L&&L.c)||'M';
const unitOf=L=>(L&&L.u)||'kg';
function chipOf(L){return catOf(L)==='M'&&L&&L.t?mchip(L.t):cchip(catOf(L))}
function priceOf(L){return L&&Number(L.p)>0?Number(L.p):0}
function uid(p){return p+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function uniq(a){return a.filter((v,i)=>v&&a.indexOf(v)===i)}
function evalExpr(src){
  let s=String(src==null?'':src).replace(/,/g,'').replace(/[×xX]/g,'*').replace(/÷/g,'/').trim();
  if(!s)return null;
  if(!/^[\d\s.+\-*/()]+$/.test(s))return NaN;
  let i=0;const ws=()=>{while(s[i]===' ')i++};
  const num=()=>{ws();const j=i;while(i<s.length&&/[\d.]/.test(s[i]))i++;if(j===i)throw 0;const v=Number(s.slice(j,i));if(isNaN(v))throw 0;return v};
  const fac=()=>{ws();if(s[i]==='('){i++;const v=ex();ws();if(s[i]!==')')throw 0;i++;return v}if(s[i]==='-'){i++;return -fac()}if(s[i]==='+'){i++;return fac()}return num()};
  const term=()=>{let v=fac();for(;;){ws();if(s[i]==='*'){i++;v*=fac()}else if(s[i]==='/'){i++;const d=fac();if(d===0)throw 0;v/=d}else return v}};
  const ex=()=>{let v=term();for(;;){ws();if(s[i]==='+'){i++;v+=term()}else if(s[i]==='-'){i++;v-=term()}else return v}};
  try{const v=ex();ws();if(i!==s.length)return NaN;return Math.round(v*1000)/1000}catch(e){return NaN}
}
/* search: spaces and punctuation ignored, every word must appear, choseong (ㅅㄱㅈㅇ) works */
const CHO='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
function choOf(s){let o='';for(const ch of s){const c=ch.charCodeAt(0);o+=(c>=0xAC00&&c<=0xD7A3)?CHO[Math.floor((c-0xAC00)/588)]:ch}return o}
function normS(s){return String(s==null?'':s).toLowerCase().replace(/[\s\-_/().,·:;'"\[\]]+/g,'')}
function qMatch(fields,q){
  const terms=String(q==null?'':q).split(/\s+/).map(normS).filter(Boolean);if(!terms.length)return true;
  const nf=fields.map(normS),hay=nf.join('\u0001')+'\u0002'+nf.join('');let cho=null;
  return terms.every(t=>{if(hay.includes(t))return true;if(/^[ㄱ-ㅎ]+$/.test(t)){if(cho==null)cho=choOf(hay);return cho.includes(t)}return false});
}
function getPath(p){return p.split('.').reduce((o,k)=>o==null?o:o[k],st.ui)}
function setPath(p,v){const ks=p.split('.');let o=st.ui;for(let i=0;i<ks.length-1;i++)o=o[ks[i]];o[ks[ks.length-1]]=v}
function loadCat(){try{const v=localStorage.getItem('erpb.cat');if(['all','M','P','S','K'].includes(v))return v}catch(e){}return 'all'}
function saveCat(v){try{localStorage.setItem('erpb.cat',v)}catch(e){}}
function saveRoom(v){try{localStorage.setItem('erpb.room',v)}catch(e){}}
function loadView(){try{const v=localStorage.getItem('erpb.sview');if(v==='prod'||v==='lot')return v}catch(e){}return 'prod'}
function saveView(v){try{localStorage.setItem('erpb.sview',v)}catch(e){}}
const SORTN={exp:'소비기한 빠른 순',name:'품목명 순',qty:'재고 많은 순',in:'최근 입고 순',val:'재고금액 순',thaw:'해동 오래된 순'};
function kindOf(t){
  if(t.k==='이동출고'||t.k==='이동입고'){const d=t.dir||(t.k==='이동출고'?(t.w==='F'?'FR':'RF'):(t.w==='R'?'FR':'RF'));return d==='FR'?'해동':'재냉동'}
  return t.k||'';
}

/* ---------- dates: Excel-style text entry ---------- */
function parseDateTxt(s){
  s=String(s==null?'':s).trim();if(!s)return {empty:true};
  const cy=new Date().getFullYear();let y=null,m,d;
  if(/^\d+$/.test(s)){
    if(s.length===4){m=+s.slice(0,2);d=+s.slice(2)}
    else if(s.length===6){y=2000+Number(s.slice(0,2));m=+s.slice(2,4);d=+s.slice(4)}
    else if(s.length===8){y=+s.slice(0,4);m=+s.slice(4,6);d=+s.slice(6)}
    else return {err:true};
  }else{
    const p=s.split(/[\/.\-\s년월일]+/).filter(Boolean);
    if(!p.length||p.some(x=>!/^\d+$/.test(x)))return {err:true};
    if(p.length===2){m=+p[0];d=+p[1]}
    else if(p.length===3){y=p[0].length<=2?2000+Number(p[0]):+p[0];m=+p[1];d=+p[2]}
    else return {err:true};
  }
  if(y==null)y=cy;
  if(!(y>=1990&&y<=2100)||!(m>=1&&m<=12)||!(d>=1&&d<=dim(y,m)))return {err:true};
  return {iso:y+'-'+pad(m)+'-'+pad(d)};
}
function dShort(iso){return /^\d{4}-\d\d-\d\d$/.test(iso||'')?iso.slice(2).replace(/-/g,'/'):(iso||'')}
function dLong(iso,noWd){if(!iso)return '';const [y,m,d]=iso.split('-').map(Number);return y+'년 '+m+'월 '+d+'일'+(noWd?'':' ('+WD[new Date(y,m-1,d).getDay()]+')')}
function dateField(label,path,o){
  o=o||{};const v=o.name?(o.value||''):getPath(path);
  return '<label class="f'+(o.full?' full':'')+'">'+label+'<input type="text" class="dt" inputmode="decimal" autocomplete="off" '+(o.name?'name="'+o.name+'"':'data-date="'+path+'"')+(o.exp?' data-exp="1"':'')+' value="'+esc(dShort(v))+'" placeholder="예: 11/20, 1120"><div class="dthint"></div></label>';
}
function dtHint(inp){
  if(!inp)return;const h=inp.parentElement&&inp.parentElement.querySelector('.dthint');if(!h)return;
  const r=parseDateTxt(inp.value);h.classList.remove('bad');
  if(r.empty){h.textContent='';return}
  if(r.err){h.classList.add('bad');h.textContent='날짜를 확인하세요. 예: 11/20, 1120, 281120';return}
  let html=esc(dLong(r.iso));
  if(inp.dataset.exp){
    const d=dday(r.iso);html+=', '+ddText(d);
    const form=inp.closest('form');const ref=form&&(form.querySelector('[data-date="entry.date"]')||form.querySelector('input[name="i"]'));
    const rr=ref?parseDateTxt(ref.value):{};
    if(rr.iso&&r.iso<rr.iso)html+=' <span class="warn">소비기한이 입고일보다 빠릅니다</span>';
  }
  h.innerHTML=html;
}

/* ---------- state ---------- */
const T0=todayStr();
const st={
  db:null,user:null,me:null,canWrite:null,canEdit:false,dl:null,conn:'loading',
  lotDocs:new Map(),ledDocs:new Map(),ledSizes:new Map(),closings:new Map(),itemDocs:new Map(),partDocs:new Map(),
  fresh:{lots:false,led:false},seen:{lots:false,led:false},
  lots:new Map(),txs:[],stock:new Map(),lotW:new Map(),chill:new Map(),names:new Map(),lists:{},items:new Map(),parts:new Map(),
  sheet:null,fp:null,pk:null,imp:null,impKind:'items',
  ui:{
    route:'home',cat:loadCat(),
    stock:{q:'',zero:false,sort:'exp',flag:'',limit:150,f:{},room:loadRoom(),view:loadView(),open:new Set(),shut:new Set(),opt:false},
    ledger:{from:ymOf(T0)+'-01',to:lastDay(ymOf(T0)),q:'',showVoid:false,limit:150,f:{}},
    report:{ym:ymOf(T0),wh:'all'},
    master:{tab:'items',q:'',off:false,pk:'all'},
    entry:{mode:'in',cat:'M',wh:'F',date:T0,lot:'',q:'',to:'',pr:'',nt:'',search:'',actual:'',busy:false,err:'',
      item:'',ipq:'',
      inl:{t:'돈',n:'',o:'',v:'',b:'',e:'',m:'',p:'',u:'kg'}}
  }
};
function setEntryCat(c){const e=st.ui.entry;if(!CATN[c])return;e.cat=c;e.wh=DEF_WH[c];e.inl.u=DEF_UNIT[c]}
if(st.ui.cat!=='all')setEntryCat(st.ui.cat);
if(st.ui.stock.room==='R')st.ui.stock.sort='thaw';
function stockOf(id){return st.stock.get(id)||{F:0,R:0,A:0}}
/* 원료육 only is tracked by room. Other categories keep one quantity per lot plus a 보관방법 (L.s). */
function storeOf(L){if(!L)return 'F';if(L.s&&WHN[L.s])return L.s;return st.lotW.get(L.id)||DEF_WH[catOf(L)]||'F'}
function lotStock(L){const s=stockOf(L.id);if(catOf(L)==='M')return s;const o={F:0,R:0,A:0};o[storeOf(L)]=round2(s.F+s.R+s.A);return o}
function whOfTx(t,L){return catOf(L)==='M'?t.w:storeOf(L)}
function totOf(id){const s=stockOf(id);return round2(s.F+s.R+s.A)}
function inCat(L){return st.ui.cat==='all'||catOf(L)===st.ui.cat}
function amtOf(t){const p=priceOf(st.lots.get(t.l));return p?Math.abs(t.q)*p:0}
function locked(d){return st.closings.has(ymOf(d))}

/* ---------- derive ---------- */
function recomputeMasters(){
  const read=(docs,field)=>{const out=new Map();for(const [d,data] of docs){const m=(data&&data[field])||{};for(const id in m){const r=m[id];if(!r||typeof r!=='object'||r.del)continue;out.set(id,Object.assign({},r,{id,_doc:d}))}}return out};
  st.items=read(st.itemDocs,'items');st.parts=read(st.partDocs,'partners');
}
function recompute(){
  const lots=new Map();
  for(const [docId,data] of st.lotDocs){const m=(data&&data.lots)||{};for(const id in m){const L=m[id];if(!L||typeof L!=='object')continue;lots.set(id,Object.assign({},L,{id,_doc:docId}))}}
  const txs=[];
  for(const [docId,data] of st.ledDocs){const m=(data&&data.tx)||{};for(const id in m){const r=m[id];if(!r||typeof r!=='object'||!r.l||!r.d)continue;txs.push(Object.assign({},r,{id,_doc:docId,q:Number(r.q)||0}))}}
  resolveMoveVoids(txs);
  txs.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:((a.at||'')<(b.at||'')?-1:(a.at||'')>(b.at||'')?1:(a.id<b.id?-1:1)));
  const stock=new Map();
  for(const t of txs){if(t.vd||!WHN[t.w])continue;let s=stock.get(t.l);if(!s){s={F:0,R:0,A:0};stock.set(t.l,s)}s[t.w]+=t.q}
  for(const s of stock.values()){s.F=round2(s.F);s.R=round2(s.R);s.A=round2(s.A)}
  const lotW=new Map();for(const t of txs){if(!t.vd&&WHN[t.w]&&!lotW.has(t.l))lotW.set(t.l,t.w)}st.lotW=lotW;
  /* chiller age: first-in first-out over each lot's 냉장고 moves, so the oldest quantity still there gives the date */
  const chill=new Map(),cq=new Map();
  for(const t of txs){if(t.vd||t.w!=='R')continue;let a=cq.get(t.l);if(!a){a=[];cq.set(t.l,a)}
    if(t.q>0)a.push({d:t.d,q:t.q,th:t.k==='이동입고'});
    else{let r=-t.q;while(r>0.0001&&a.length){const x=a[0],u=Math.min(x.q,r);x.q-=u;r-=u;if(x.q<=0.0001)a.shift()}}}
  for(const [l,a] of cq){const x=a.find(y=>y.q>0.004);if(x)chill.set(l,{d:x.d,th:x.th})}
  st.chill=chill;
  for(const t of txs){if(!lots.has(t.l))lots.set(t.l,{id:t.l,n:'(삭제된 로트)',t:'',o:'',v:'',b:'',i:'',e:'',_missing:true})}
  st.lots=lots;st.txs=txs;st.stock=stock;
  recomputeMasters();
  const freq=arr=>{const m=new Map();for(const x of arr){const v=(x||'').trim();if(v)m.set(v,(m.get(v)||0)+1)}return [...m.entries()].sort((a,b)=>b[1]-a[1]).map(e=>e[0])};
  const L=[...lots.values()].filter(x=>!x._missing);
  const nBy={};for(const c of CATS)nBy[c.k]=freq(L.filter(x=>catOf(x)===c.k).map(x=>x.n));
  st.lists={nBy,nAll:freq(L.map(x=>x.n)),o:freq(L.map(x=>x.o)),v:freq(L.map(x=>x.v)),b:freq(L.map(x=>x.b)),
    to:freq(txs.filter(t=>t.k==='출고').map(t=>t.to)).concat(['가공실','택배']).filter((v,i,a)=>a.indexOf(v)===i),
    pr:freq(txs.map(t=>t.pr))};
  resolveNames();
}
function who(id){if(!id)return'';if(id==='import')return'엑셀 이관';const n=st.names.get(id);return n||'작성자'}
async function resolveNames(){
  if(!st.user)return;
  const ids=new Set();for(const t of st.txs){if(t.by&&t.by!=='import'&&!st.names.has(t.by))ids.add(t.by);if(t.vd&&t.vd.by&&!st.names.has(t.vd.by))ids.add(t.vd.by)}
  for(const c of st.closings.values()){if(c.by&&!st.names.has(c.by))ids.add(c.by)}
  if(!ids.size)return;
  const arr=[...ids].slice(0,64);arr.forEach(i=>st.names.set(i,''));
  try{const ps=await st.user.profiles(arr);for(const i of arr){st.names.set(i,(ps&&ps[i]&&ps[i].name)||'')}schedule()}catch(e){}
}

/* ---------- ui helpers ---------- */
let toastT=0;
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),2800)}
function setSync(cls,msg){const s=$('#sync');s.className='sync '+cls;s.querySelector('span').textContent=msg}
let rafP=false;
function schedule(){if(rafP)return;rafP=true;requestAnimationFrame(()=>{rafP=false;recompute();refresh()})}
function refresh(){
  const r=st.ui.route;
  if(r==='home')renderHome();
  else if(r==='stock')updateStock();
  else if(r==='entry')updateEntry();
  else if(r==='ledger')updateLedger();
  else if(r==='report')renderReport();
  else if(r==='master')updateMaster();
  if(st.sheet&&!st.sheet.editing)renderSheet();
}
function go(r){if(location.hash==='#'+r)route();else location.hash=r}
function noData(){
  if(st.conn==='none')return '<div class="card empty">데이터를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.</div>';
  if(!st.seen.lots||!st.seen.led)return '<div class="card empty">데이터를 불러오는 중입니다.</div>';
  return '';
}
function seg(key,opts){const cur=getPath(key);return '<div class="seg" role="group">'+opts.map(o=>'<button type="button" data-act="set" data-k="'+key+'" data-v="'+esc(o[0])+'" aria-pressed="'+(String(cur)===String(o[0]))+'">'+esc(o[1])+'</button>').join('')+'</div>'}
function partNames(kinds){return [...st.parts.values()].filter(p=>!p.off&&kinds.includes(p.k)).map(p=>p.n)}
function datalists(c){
  const dl=(id,arr)=>'<datalist id="'+id+'">'+arr.slice(0,400).map(v=>'<option value="'+esc(v)+'">').join('')+'</datalist>';
  const L=st.lists;const itemNames=[...st.items.values()].filter(it=>!it.off&&(!c||it.c===c)).map(it=>it.n);
  const names=uniq(itemNames.concat((c&&L.nBy&&L.nBy[c])||L.nAll||[]));
  return dl('dl-n',names)+dl('dl-o',uniq([...st.items.values()].map(it=>it.o).concat(L.o||[])))+dl('dl-v',uniq(partNames(['매입처']).concat(L.v||[])))+dl('dl-b',L.b||[])+
    dl('dl-to',uniq(partNames(['출고처','내부']).concat(L.to||[])))+dl('dl-pr',uniq([...st.items.values()].filter(it=>it.c==='P').map(it=>it.n).concat(L.pr||[])));
}
function dlBtn(act,label){return '<button type="button" class="btn sm needs-dl dlb" data-act="'+act+'">'+IC.dl+esc(label)+'</button>'}

/* ---------- filters ---------- */
function expBucket(e){const d=dday(e);if(d==null)return '소비기한 없음';if(d<0)return '지남';if(d<=90)return '90일 이내';if(d<=180)return '91~180일';return '180일 넘음'}
const SF=[
  {k:'t',label:'육류',get:L=>catOf(L)==='M'?meatOf(L.t).label:null,order:['우육','돈육','계육','양육','기타']},
  {k:'n',label:'품목명',get:L=>L.n||'(미기재)'},
  {k:'o',label:'원산지',get:L=>L.o||'(미기재)'},
  {k:'v',label:'업체',get:L=>L.v||'(미기재)'},
  {k:'b',label:'브랜드',get:L=>L.b||'(미기재)'},
  {k:'w',label:'보관',get:L=>{const s=lotStock(L);const a=WHS.filter(w=>s[w]>0.004).map(w=>WHN[w]);return a.length?a:['재고 없음']},order:['냉동','냉장','실온','재고 없음']},
  {k:'e',label:'소비기한',get:L=>expBucket(L.e),order:['지남','90일 이내','91~180일','180일 넘음','소비기한 없음']},
  {k:'u',label:'단위',get:L=>unitOf(L)},
  {k:'p',label:'단가',get:L=>priceOf(L)?'단가 있음':'단가 없음'}
];
const LF=[
  {k:'k',label:'종류',get:t=>kindOf(t),order:['입고','출고','해동','재냉동','조정','기초']},
  {k:'w',label:'보관',get:(t,L)=>WHN[whOfTx(t,L)]||t.w,order:['냉동','냉장','실온']},
  {k:'n',label:'품목명',get:(t,L)=>L.n||'(미기재)'},
  {k:'v',label:'업체',get:(t,L)=>L.v||'(미기재)'},
  {k:'to',label:'출고처',get:t=>t.k==='출고'?(t.to||'(미기재)'):null},
  {k:'pr',label:'생산품목·용도',get:t=>t.pr||'(미기재)'},
  {k:'by',label:'작성자',get:t=>t.by==='import'?'엑셀 이관':(t.by?who(t.by):'(미기재)')}
];
function matchF(defs,f,item,L,skip){
  for(const d of defs){if(d.k===skip)continue;const sel=f[d.k];if(!sel||!sel.length)continue;const v=d.get(item,L);if(v==null)return false;const a=Array.isArray(v)?v:[v];if(!a.some(x=>sel.includes(x)))return false}
  return true;
}
function fCount(scope){const f=st.ui[scope].f;return Object.keys(f).filter(k=>f[k]&&f[k].length).length}
function filterBtn(scope){const n=fCount(scope);return '<button type="button" class="btn fbtn" data-act="openFilter" data-v="'+scope+'" aria-label="필터'+(n?' '+n+'개 적용됨':'')+'">'+IC.filter+'필터'+(n?'<span class="badge">'+n+'</span>':'')+'</button>'}
function chipsHtml(scope){
  const u=st.ui[scope],defs=scope==='stock'?SF:LF;let h='';
  if(scope==='stock'&&u.flag)h+='<button type="button" class="fchip" data-act="flag" data-v="">'+esc(FLAGS[u.flag])+' <span aria-hidden="true">✕</span><span class="hidden">조건 해제</span></button>';
  for(const d of defs){const a=u.f[d.k];if(a&&a.length)h+='<span class="fc"><span><b>'+esc(d.label)+'</b> '+esc(a.slice(0,2).join(', '))+(a.length>2?' 외 '+(a.length-2)+'개':'')+'</span><button type="button" data-act="fcDel" data-s="'+scope+'" data-k="'+d.k+'" aria-label="'+esc(d.label)+' 필터 해제">✕</button></span>'}
  if(fCount(scope)>1)h+='<button type="button" class="link small muted" data-act="fcClear" data-s="'+scope+'">모두 해제</button>';
  if(scope==='stock'){if(u.zero)h+='<span class="fc mo"><span>재고 0 포함</span><button type="button" data-act="zeroOff" aria-label="재고 0 포함 해제">✕</button></span>'}
  return h;
}
function fieldValues(scope,key){
  const defs=scope==='stock'?SF:LF;const d=defs.find(x=>x.k===key);if(!d)return [];
  const items=scope==='stock'?stockRows(key).arr:ledgerRows(key);
  const m=new Map();
  for(const it of items){const L=scope==='stock'?it:(st.lots.get(it.l)||{});const v=d.get(it,L);if(v==null)continue;for(const x of (Array.isArray(v)?v:[v]))m.set(x,(m.get(x)||0)+1)}
  for(const x of ((st.fp&&st.fp.draft[key])||[]))if(!m.has(x))m.set(x,0);
  const arr=[...m.entries()];
  if(d.order)arr.sort((a,b)=>{const ia=d.order.indexOf(a[0]),ib=d.order.indexOf(b[0]);return (ia<0?99:ia)-(ib<0?99:ib)||(a[0]<b[0]?-1:1)});
  else arr.sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:1));
  return arr;
}
function fpDefs(){const P=st.fp;return (P.scope==='stock'?SF:LF).filter(d=>!(P.scope==='stock'&&d.k==='t'&&st.ui.cat!=='all'&&st.ui.cat!=='M')&&!(P.scope==='stock'&&d.k==='w'&&stockRoom()))}
function openFilter(scope){
  const cur=st.ui[scope].f;const draft={};for(const k in cur)draft[k]=cur[k].slice();
  st.fp={scope,draft,key:scope==='stock'?'n':'k',q:''};
  const first=fpDefs().find(d=>draft[d.k]&&draft[d.k].length);if(first)st.fp.key=first.k;
  renderFilter();
}
function renderFilter(){
  const P=st.fp;if(!P){$('#pop').innerHTML='';return}
  const defs=fpDefs();const cur=defs.find(d=>d.k===P.key)||defs[0];P.key=cur.k;
  $('#pop').innerHTML='<div class="sheet modal fp"><div class="bd" data-act="popClose"></div><div class="panel" role="dialog" aria-modal="true" aria-labelledby="fpT"><div class="sh-h"><h2 id="fpT">필터<small>'+(P.scope==='stock'?'재고':'입출고 내역')+'에서 원하는 것만 보기</small></h2><button type="button" class="x" data-act="popClose" aria-label="닫기">✕</button></div>'+
    '<div class="fpbody"><div class="fpf" role="tablist" aria-label="분류" id="fpF">'+fpTabs(defs)+'</div>'+
    '<div class="fpv"><div class="row nowrap"><input type="search" id="fpQ" placeholder="'+esc(cur.label)+' 찾기" value="'+esc(P.q)+'" aria-label="값 찾기"><button type="button" class="btn sm" data-act="fpNone">선택 해제</button></div><div class="fpl" id="fpList"></div><p class="small muted" style="margin:8px 0 0">아무것도 고르지 않으면 이 분류는 거르지 않습니다.</p></div></div>'+
    '<div class="row" style="margin-top:14px"><button type="button" class="btn" data-act="fpReset">모두 초기화</button><span class="grow"></span><button type="button" class="btn" data-act="popClose">취소</button><button type="button" class="btn primary" data-act="fpApply">적용</button></div></div></div>';
  renderFpList();
  const x=$('#pop .x');if(x)x.focus();
}
function fpTabs(defs){const P=st.fp;return defs.map(d=>{const n=(P.draft[d.k]||[]).length;return '<button type="button" role="tab" data-act="fpKey" data-v="'+d.k+'" aria-selected="'+(P.key===d.k)+'">'+esc(d.label)+(n?'<small>'+n+'</small>':'')+'</button>'}).join('')}
function renderFpList(){
  const P=st.fp;const box=$('#fpList');if(!box)return;const q=P.q;const sel=P.draft[P.key]||[];
  let vals=fieldValues(P.scope,P.key);vals=vals.filter(v=>qMatch([v[0]],q));
  box.innerHTML=vals.length?vals.slice(0,500).map(([v,n])=>'<label class="fpo"><input type="checkbox" data-fpv="'+esc(v)+'"'+(sel.includes(v)?' checked':'')+'><span>'+esc(v)+'</span><small>'+n+'</small></label>').join(''):'<div class="empty small">값이 없습니다.</div>';
}
function popClose(){st.fp=null;st.pk=null;st.imp=null;$('#pop').innerHTML=''}

/* ---------- HOME ---------- */
function roomData(w){
  let kgT=0,n=0;const byMeat={},nonKg=new Set();
  for(const L of st.lots.values()){
    if(L._missing||catOf(L)!=='M')continue;const q=stockOf(L.id)[w];if(!(q>0.004))continue;n++;
    if(unitOf(L)==='kg'){kgT+=q;const m=meatOf(L.t).cls;byMeat[m]=(byMeat[m]||0)+q}else nonKg.add(L.n);
  }
  let mi=0,mo=0;const ym=ymOf(todayStr());
  for(const t of st.txs){if(t.vd||t.w!==w||t.k==='기초'||ymOf(t.d)!==ym)continue;const L=st.lots.get(t.l);if(!L||catOf(L)!=='M'||unitOf(L)!=='kg')continue;if(t.q>0)mi+=t.q;else mo-=t.q}
  return {kg:kgT,n,byMeat,nonKg:nonKg.size,mi,mo};
}
function roomHtml(w,d){
  const cls=MEATS.map(x=>x.cls).concat(d.byMeat.other?['other']:[]);
  const bar=d.kg>0?cls.filter(c=>d.byMeat[c]).map(c=>'<i class="sw-'+c+'" style="width:'+(d.byMeat[c]/d.kg*100).toFixed(2)+'%"></i>').join(''):'';
  const leg=MEATS.map(x=>'<div><span><i class="sw-'+x.cls+'"></i>'+x.label+'</span><b>'+kg(d.byMeat[x.cls]||0)+'</b></div>').join('');
  return '<section class="room '+w+'" aria-label="원료육 '+ROOM[w]+' 재고"><div class="rh"><h2>'+ROOM[w]+'</h2><span class="lots">원료육 로트 '+d.n+'개</span></div>'+
    '<div class="big">'+kg(d.kg)+'<small>kg</small></div><div class="bar">'+bar+'</div><div class="legend">'+leg+'</div>'+
    (d.nonKg?'<div class="rnote">kg가 아닌 단위 품목 '+d.nonKg+'종은 합계에서 뺐습니다</div>':'')+
    '<div class="mv"><span>이번 달 들어온 양 '+kg(d.mi)+' kg</span><span>나간 양 '+kg(d.mo)+' kg</span></div></section>';
}
function catCardHtml(c){
  const lots=[...st.lots.values()].filter(L=>!L._missing&&catOf(L)===c&&totOf(L.id)>0.004);
  const g=new Map(),sc={F:0,R:0,A:0};
  for(const L of lots){const so=storeOf(L),k=L.n+'|'+unitOf(L);const o=g.get(k)||{n:L.n,u:unitOf(L),q:0,s:so};o.q+=totOf(L.id);g.set(k,o);sc[so]++}
  const items=[...g.values()].sort((a,b)=>b.q-a.q);
  let ci=0,co=0;const ym=ymOf(todayStr());
  for(const t of st.txs){if(t.vd||t.k==='기초'||ymOf(t.d)!==ym)continue;const L=st.lots.get(t.l);if(!L||catOf(L)!==c)continue;if(t.k==='입고')ci++;else if(t.k==='출고')co++}
  const top=items.slice(0,5);
  return '<section class="ccard ct-'+c+'" aria-label="'+CATN[c]+' 재고"><div class="rh"><h2>'+CATN[c]+'</h2><span class="muted small">재고 로트 '+lots.length+'개, 품목 '+items.length+'종</span></div>'+
    (top.length?'<div class="crows">'+top.map(it=>'<button type="button" class="crow" data-act="prodLots" data-v="'+esc(it.n)+'"><span class="wh wh-'+it.s+'">'+WHN[it.s]+'</span><b>'+esc(it.n)+'</b><span class="cq">'+fq(it.q,it.u)+'</span></button>').join('')+'</div>'+(items.length>5?'<button type="button" class="cmore" data-act="catStock" data-v="'+c+'">'+(items.length-5)+'종 더 보기</button>':''):'<div class="empty small">재고가 없습니다.</div>')+
    '<div class="cfoot"><span>보관 '+(WHS.filter(w=>sc[w]).map(w=>WHN[w]+' '+sc[w]).join(', ')||'-')+'</span><span>이번 달 입고 '+ci+'건, 출고 '+co+'건</span></div></section>';
}
function moneyStats(){
  let stockVal=0,pricedLots=0,noPrice=0;
  for(const L of st.lots.values()){if(L._missing||!inCat(L))continue;const q=totOf(L.id);if(!(q>0.004))continue;const p=priceOf(L);if(p){stockVal+=q*p;pricedLots++}else noPrice++}
  const ym=ymOf(todayStr()),pym=addMonths(ym,-1);let outM=0,outP=0,outN=0,outPriced=0;
  for(const t of st.txs){if(t.vd||t.k!=='출고')continue;const L=st.lots.get(t.l);if(!L||!inCat(L))continue;const m=ymOf(t.d);if(m===ym){outN++;const a=amtOf(t);if(a){outM+=a;outPriced++}}else if(m===pym)outP+=amtOf(t)}
  return {stockVal,pricedLots,noPrice,outM,outP,outN,outPriced};
}
/* ---------- STOCK ---------- */
const FLAGS={over:'소비기한 지남',soon:'소비기한 90일 이내',mid:'소비기한 91~180일',old:'입고 후 6개월 넘음',novendor:'업체명 빠짐',noprice:'단가 없음'};
function flagOk(L,flag,T){
  const d=dday(L.e);
  if(flag==='over')return d!=null&&d<0;
  if(flag==='soon')return d!=null&&d>=0&&d<=90;
  if(flag==='mid')return d!=null&&d>90&&d<=180;
  if(flag==='old'){const a=dayNum(L.i);return a!=null&&T-a>180}
  if(flag==='novendor')return !L.v;
  if(flag==='noprice')return !priceOf(L);
  return true;
}
/* shortcuts from 현황 start from a clean list so the counts match; the bottom menu keeps what was set */
function freshStock(){const u=st.ui.stock;u.q='';u.f={};u.flag='';u.zero=false;u.limit=150;u.room='all';if(u.sort==='thaw')u.sort='exp'}
/* 원료육 room toggle: 전체, 냉동고, 냉장고. Remembered on this device; shortcuts from 현황 open 전체 for this visit */
function stockWs(skip){const rm=stockRoom();if(rm)return [rm];const f=st.ui.stock.f.w;return skip!=='w'&&f&&f.length?WHS.filter(w=>f.includes(WHN[w])):WHS}
function roomSeg(){const r=stockRoom()||'all';return '<div class="seg roomseg" role="group" aria-label="창고">'+[['all','전체'],['F','냉동고'],['R','냉장고']].map(o=>'<button type="button" data-act="room" data-v="'+o[0]+'" aria-pressed="'+(r===o[0])+'">'+o[1]+'</button>').join('')+'</div>'}
function chillTag(L){const c=st.chill.get(L.id);if(!c)return '';const n=dayNum(todayStr())-dayNum(c.d);const k=c.th?'해동':'냉장 입고';return '<span class="chd" title="냉장고에 가장 오래 있는 분량 기준">'+(n>0?k+' 후 '+n+'일':'오늘 '+k)+'</span>'}
function stockRows(skip,withZero){
  const u=st.ui.stock,q=u.q,T=dayNum(todayStr()),ws=stockWs(skip),zero=u.zero||withZero;
  const val=L=>{const s=lotStock(L);let a=0;for(const w of ws)a+=s[w];return round2(a)};
  const arr=[...st.lots.values()].filter(L=>{
    if(L._missing||!inCat(L))return false;
    if(!zero&&!(val(L)>0.004))return false;
    if(!qMatch([L.n,L.v,L.b,L.o],q)||(u.bv&&!qMatch([L.v],u.bv))||(u.bb&&!qMatch([L.b],u.bb)))return false;
    if(u.flag&&!flagOk(L,u.flag,T))return false;
    return matchF(SF,u.f,L,L,skip);
  });
  const cmp={exp:(a,b)=>(a.e||'9999')<(b.e||'9999')?-1:(a.e||'9999')>(b.e||'9999')?1:(a.n<b.n?-1:1),
    name:(a,b)=>a.n<b.n?-1:a.n>b.n?1:((a.e||'')<(b.e||'')?-1:1),qty:(a,b)=>val(b)-val(a),
    in:(a,b)=>(b.i||'')<(a.i||'')?-1:(b.i||'')>(a.i||'')?1:0,val:(a,b)=>val(b)*priceOf(b)-val(a)*priceOf(a),
    thaw:(a,b)=>{const x=(st.chill.get(a.id)||{}).d||'9999',y=(st.chill.get(b.id)||{}).d||'9999';return x<y?-1:x>y?1:((a.e||'9999')<(b.e||'9999')?-1:1)}}[u.sort]||(()=>0);
  arr.sort(cmp);return {arr,val,ws};
}
function lotRow(L,v,ws,nested){
  const s=lotStock(L),un=unitOf(L);
  const has=ws.filter(w=>s[w]>0.004);
  const ch=stockRoom()==='R'&&catOf(L)==='M'?chillTag(L):'';
  const wpill=has.map(w=>'<span class="wh wh-'+w+'">'+WHN[w]+'</span>'+(has.length>1?'<span class="wq">'+kg(s[w])+'</span>':'')).join('');
  const p=priceOf(L);
  const pb=st.canWrite===false?(p?won.format(p):'-'):'<button type="button" class="pbtn'+(p?' has':'')+'" data-act="price" data-id="'+esc(L.id)+'" title="단가 입력">'+(p?won.format(p):'+ 입력')+'</button>';
  return '<div class="lot" role="button" tabindex="0" data-lot="'+esc(L.id)+'" style="--c:var(--c'+catOf(L)+')"><span class="lb"></span>'+
    '<span class="lm">'+(nested?'<b>'+esc(L.o||'원산지 미기재')+'</b>'+(L.b?'<span class="o2">'+esc(L.b)+'</span>':''):chipOf(L)+'<b>'+esc(L.n)+'</b><span class="o">'+esc([L.o,L.b].filter(Boolean).join(' / '))+'</span>')+'</span>'+
    '<span class="c-v">'+(L.v?esc(L.v):'<span class="muted">미기재</span>')+'</span>'+
    '<span class="c-i">'+fd(L.i)+'</span>'+
    '<span class="c-e">'+(L.e?fd(L.e)+' '+ddBadge(L.e):'<span class="muted">없음</span>')+'</span>'+
    '<span class="c-w">'+(ch||wpill||'<span class="muted">-</span>')+'</span>'+
    '<span class="lmeta">'+ch+(L.e?ddBadge(L.e)+'<span>'+fd(L.e)+'</span>':'<span>기한 없음</span>')+'<span>'+(L.v?esc(L.v):'업체 미기재')+'</span>'+(nested?'<span>입고 '+fd(L.i)+'</span>':'')+'</span>'+
    '<span class="lq"><b>'+kg(v)+'</b><span class="u">'+esc(un)+'</span></span>'+
    '<span class="lw">'+has.map(w=>'<span class="wh wh-'+w+'">'+WHN[w]+'</span>').join('')+'</span>'+
    '<span class="c-p">'+pb+'</span>'+
    '<span class="c-m">'+(p&&v>0?won.format(Math.round(v*p)):'')+'</span></div>';
}
/* 상품별 보기: lots with the same 구분, 육류, 품목명 and 단위 are one product, whatever their 원산지 */
function prodKey(L){const c=catOf(L);return c+'|'+(c==='M'?(L.t||''):'')+'|'+String(L.n||'').trim()+'|'+unitOf(L)}
function groupProds(arr,val,ws){
  const g=new Map();
  for(const L of arr){
    const k=prodKey(L);let o=g.get(k);
    if(!o){o={k,L,c:catOf(L),u:unitOf(L),lots:[],q:0,w:{F:0,R:0,A:0},org:new Map(),e:'',m:0,ch:null};g.set(k,o)}
    const v=val(L),s=lotStock(L);o.lots.push(L);o.q+=v;o.m+=v*priceOf(L);
    for(const w of ws)o.w[w]+=s[w];
    if(v>0.004){const og=String(L.o||'').trim()||'원산지 미기재';o.org.set(og,(o.org.get(og)||0)+v);if(L.e&&(!o.e||L.e<o.e))o.e=L.e}
    const c=st.chill.get(L.id);if(c&&(!o.ch||c.d<st.chill.get(o.ch.id).d))o.ch=L;
  }
  const out=[...g.values()],so=st.ui.stock.sort;
  if(so==='qty')out.sort((a,b)=>b.q-a.q);else if(so==='val')out.sort((a,b)=>b.m-a.m);
  return out;
}
function prodList(prods,val,ws){
  const u=st.ui.stock,rm=stockRoom(),shown=prods.slice(0,u.limit),one=prods.length===1;
  const lh='<div class="lhead" aria-hidden="true"><span></span><span>원산지, 브랜드</span><span>업체</span><span class="h-i">입고일</span><span>소비기한</span><span>보관</span><span class="r">재고</span><span class="r h-p">단가(원)</span><span class="r h-m">재고금액(원)</span></div>';
  return '<div class="list">'+shown.map(p=>{
    const open=u.open.has(p.k)||(one&&!u.shut.has(p.k));
    const wsH=WHS.filter(w=>round2(p.w[w])>0);
    const room=rm?'':wsH.map(w=>'<span class="whq"><span class="wh wh-'+w+'">'+WHN[w]+'</span>'+(wsH.length>1?'<span class="wq">'+kg(p.w[w])+'</span>':'')+'</span>').join('');
    const og=[...p.org.entries()].sort((a,b)=>b[1]-a[1]);
    const orgH=og.length>1?og.slice(0,3).map(x=>esc(x[0])+' '+kg(x[1])).join(' · ')+(og.length>3?' · 외 '+(og.length-3)+'곳':''):(og.length?esc(og[0][0]):'');
    const sub=(p.e?ddBadge(p.e):'')+(rm==='R'&&p.ch?chillTag(p.ch):'')+room+(orgH?'<span class="og">'+orgH+'</span>':'');
    return '<div class="prod" role="button" tabindex="0" data-act="pOpen" data-v="'+esc(p.k)+'" aria-expanded="'+open+'" style="--c:var(--c'+p.c+')"><span class="lb"></span>'+
      '<span class="pm">'+chipOf(p.L)+'<b>'+esc(p.L.n)+'</b><span class="pc">로트 '+p.lots.length+'</span></span>'+
      '<span class="pq"><b>'+kg(p.q)+'</b><span class="u">'+esc(p.u)+'</span><svg class="cv" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></span>'+
      '<span class="ps">'+sub+'</span></div>'+
      (open?'<div class="plots">'+lh+p.lots.map(L=>lotRow(L,val(L),ws,true)).join('')+'</div>':'');
  }).join('')+(prods.length>shown.length?'<button class="more" data-act="more" data-k="stock">'+(prods.length-shown.length)+'종 더 보기</button>':'')+'</div>';
}
function viewSeg(){const v=st.ui.stock.view;return '<div class="seg vseg" role="group" aria-label="보기 방식">'+[['prod','상품별'],['lot','로트별']].map(o=>'<button type="button" data-act="sview" data-v="'+o[0]+'" aria-pressed="'+(v===o[0])+'">'+o[1]+'</button>').join('')+'</div>'}

/* ---------- ledger rows ---------- */
function txHead(){return '<div class="txh" aria-hidden="true"><span>날짜</span><span>보관</span><span>종류</span><span>품목</span><span>업체</span><span>소비기한</span><span class="r">수량</span><span class="r">금액(원)</span><span>출고처, 용도, 비고</span><span>작성자</span></div>'}
function kcls(k){return k==='입고'?'k-in':k==='출고'?'k-out':(k==='해동'||k==='재냉동')?'k-mv':'k-etc'}
function txRow(t){
  const L=st.lots.get(t.l)||{n:'?'};const un=unitOf(L);const k=kindOf(t);const ww=whOfTx(t,L);
  const a=(t.k==='입고'||t.k==='출고')?amtOf(t):0;
  const by=t.by==='import'?'':who(t.by);
  const c=[];if(t.k==='출고'&&t.to)c.push('<span>'+esc(t.to)+'</span>');if(t.pr)c.push('<span>'+esc(t.pr)+'</span>');if(t.nt)c.push('<span class="nt">'+esc(t.nt)+'</span>');
  return '<div class="tx'+(t.vd?' void':'')+'" role="button" tabindex="0" data-tx="'+esc(t.id)+'">'+
    '<div class="l1"><span class="c-k k '+kcls(k)+'">'+esc(k)+'</span><span class="c-n">'+chipOf(L)+'<b>'+esc(L.n)+'</b>'+(t.vd?'<span class="tag v">취소됨</span>':'')+'</span></div>'+
    '<span class="c-q '+(t.q>0?'pos':'neg')+'">'+sgn(t.q)+'<span class="u">'+esc(un)+'</span></span>'+
    '<div class="l2"><span class="c-d">'+fd(t.d)+'</span><span class="c-w"><span class="wh wh-'+esc(ww)+'">'+(WHN[ww]||esc(ww))+'</span></span><span class="c-c">'+c.join('')+'</span></div>'+
    '<span class="c-v">'+esc(L.v||'-')+'</span><span class="c-e">'+fd(L.e)+'</span><span class="c-a">'+(a?won.format(Math.round(a)):'')+'</span><span class="c-b">'+esc(by)+'</span></div>';
}

/* ---------- LEDGER ---------- */
function periodText(f,t){if(!f&&!t)return '전체 기간';return (f?fd(f):'처음')+' ~ '+(t?fd(t):'끝')}
function ledgerRows(skip){
  const u=st.ui.ledger,q=u.q;
  return st.txs.filter(t=>{
    if(!u.showVoid&&t.vd)return false;
    if(u.from&&t.d<u.from)return false;if(u.to&&t.d>u.to)return false;
    const L=st.lots.get(t.l)||{};
    if(!inCat(L))return false;
    if(!qMatch([L.n,L.v,L.b,L.o,t.pr,t.nt,t.to],q))return false;
    return matchF(LF,u.f,t,L,skip);
  }).reverse();
}

/* ---------- period picker ---------- */
function openPeriod(){
  const u=st.ui.ledger,T=todayStr();const s=u.from||ymOf(T)+'-01',e=u.to||T;
  st.pk={y:+s.slice(0,4),s,e,tab:'s',v1:ymOf(s),v2:ymOf(e)};renderPeriod();
}
function quickRanges(Y){
  const T=todayStr(),td=new Date();
  const add=n=>{const d=new Date(td.getFullYear(),td.getMonth(),td.getDate()+n);return isoD(d)};
  const dow=(td.getDay()+6)%7;
  const ym=ymOf(T),pym=addMonths(ym,-1);
  const q=n=>[Y+'-'+pad(n*3-2)+'-01',lastDay(Y+'-'+pad(n*3))];
  return [
    [['오늘',T,T],['전일',add(-1),add(-1)],['주간',add(-dow),add(6-dow)],['전주',add(-dow-7),add(-dow-1)],['당월',ym+'-01',lastDay(ym)],['전월',pym+'-01',lastDay(pym)],['올해',Y+'-01-01',Y+'-12-31']],
    [['상반기',Y+'-01-01',Y+'-06-30'],['하반기',Y+'-07-01',Y+'-12-31'],['1/4분기'].concat(q(1)),['2/4분기'].concat(q(2)),['3/4분기'].concat(q(3)),['4/4분기'].concat(q(4)),['오늘까지',Y+'-01-01',T]],
    Array.from({length:12},(_,i)=>[(i+1)+'월',Y+'-'+pad(i+1)+'-01',lastDay(Y+'-'+pad(i+1))])
  ];
}
function calHtml(which){
  const P=st.pk;const ym=which==='s'?P.v1:P.v2;const [y,m]=ym.split('-').map(Number);
  const first=new Date(y,m-1,1).getDay(),n=dim(y,m),T=todayStr();
  let minY=new Date().getFullYear()-3;for(const t of st.txs){const yy=+String(t.d).slice(0,4);if(yy&&yy<minY)minY=yy;break}
  const maxY=Math.max(new Date().getFullYear()+3,P.y+1);minY=Math.min(minY,P.y-1,y);
  let ys='';for(let yy=minY;yy<=Math.max(maxY,y);yy++)ys+='<option value="'+yy+'"'+(yy===y?' selected':'')+'>'+yy+'</option>';
  let ms='';for(let mm=1;mm<=12;mm++)ms+='<option value="'+mm+'"'+(mm===m?' selected':'')+'>'+mm+'월</option>';
  let g=WD.map(w=>'<span class="cw">'+w+'</span>').join('');for(let i=0;i<first;i++)g+='<span></span>';
  for(let d=1;d<=n;d++){const iso=ym+'-'+pad(d);const cls=[];if(iso>P.s&&iso<P.e)cls.push('in');if(iso===P.s)cls.push('s');if(iso===P.e)cls.push('e');if(iso===T)cls.push('t');
    g+='<button type="button" class="'+cls.join(' ')+'" data-act="pkDay" data-w="'+which+'" data-d="'+iso+'" aria-label="'+esc(dLong(iso))+'"'+(cls.includes('s')||cls.includes('e')?' aria-pressed="true"':'')+'>'+d+'</button>'}
  for(let i=first+n;i<42;i++)g+='<span class="cx" aria-hidden="true"></span>';
  return '<div class="calh"><button type="button" data-act="pkNav" data-w="'+which+'" data-v="-1" aria-label="이전 달">◀</button><select data-pk="'+which+'y" aria-label="연도">'+ys+'</select><select data-pk="'+which+'m" aria-label="월">'+ms+'</select><button type="button" data-act="pkNav" data-w="'+which+'" data-v="1" aria-label="다음 달">▶</button></div><div class="calg">'+g+'</div>';
}
function renderPeriod(){
  const P=st.pk;if(!P){$('#pop').innerHTML='';return}
  $('#pop').innerHTML='<div class="sheet modal pk"><div class="bd" data-act="popClose"></div><div class="panel" role="dialog" aria-modal="true" aria-label="기간 설정">'+
    '<div class="pkhead"><div class="pky">기준연도<span class="pkst"><button type="button" data-act="pkY" data-v="-1" aria-label="이전 연도">‹</button><b id="pkYv">'+P.y+'</b><button type="button" data-act="pkY" data-v="1" aria-label="다음 연도">›</button></span></div>'+
    '<div class="pkr"><input type="text" class="dt" id="pkS" inputmode="decimal" autocomplete="off" aria-label="시작일 (예: 11/20, 1120, 281120)" value="'+dLong(P.s,true)+'"><span>~</span><input type="text" class="dt" id="pkE" inputmode="decimal" autocomplete="off" aria-label="종료일 (예: 11/20, 1120, 281120)" value="'+dLong(P.e,true)+'"></div></div>'+
    '<div id="pkQ"></div>'+
    '<div class="pkcals"><div class="pkcal" id="pkC1"></div><span class="pktil">~</span><div class="pkcal" id="pkC2"></div></div>'+
    '<div class="err" id="pkErr"></div>'+
    '<div class="pkfoot"><button type="button" class="pkok" data-act="pkApply">적용</button><button type="button" class="pkno" data-act="popClose">취소</button></div></div></div>';
  pkRefresh(true);
  const x=$('#pop .pk .panel');if(x){x.tabIndex=-1;x.focus({preventScroll:true})}
}
function pkRefresh(setInputs){
  const P=st.pk;if(!P)return;
  $('#pkYv').textContent=P.y;
  $('#pkQ').innerHTML=quickRanges(P.y).map((r,i)=>'<div class="pkq pkq'+i+'">'+r.map(b=>'<button type="button" data-act="pkQ" data-s="'+b[1]+'" data-e="'+b[2]+'" aria-pressed="'+(P.s===b[1]&&P.e===b[2])+'">'+b[0]+'</button>').join('')+'</div>').join('');
  $('#pkC1').innerHTML=calHtml('s');$('#pkC2').innerHTML=calHtml('e');
  if(setInputs){$('#pkS').value=dLong(P.s,true);$('#pkE').value=dLong(P.e,true)}
  $('#pkErr').textContent='';
}

/* ---------- ENTRY ---------- */
function entryWh(){const e=st.ui.entry;if(e.mode==='thaw')return'F';if(e.mode==='refreeze')return'R';if(e.cat==='M')return e.wh==='R'?'R':'F';return null}
function availOf(L){if(!L)return 0;const w=entryWh();return w&&catOf(L)==='M'?round2(stockOf(L.id)[w]):totOf(L.id)}
function entryUnit(){const e=st.ui.entry;if(e.mode==='in')return e.cat==='M'?'kg':e.inl.u;const L=st.lots.get(e.lot);return L?unitOf(L):((e.mode==='thaw'||e.mode==='refreeze')?'kg':DEF_UNIT[e.cat]||'kg')}
function qtyField(label,full){
  return '<label class="f">'+label+' (<span class="uu">'+esc(entryUnit())+'</span>)<div class="row nowrap"><input type="text" inputmode="decimal" data-f="entry.q" value="'+esc(st.ui.entry.q)+'" placeholder="예: 340.5">'+
    (full?'<button type="button" class="btn" data-act="all">전량</button>':'')+'</div><div class="preview" id="qPrev"></div></label>';
}
function lotMatch(L,q){return qMatch([L.n,L.v,L.b,L.o],q)}
function pickable(L){const e=st.ui.entry;if(!L||L._missing)return false;if(e.mode==='thaw'||e.mode==='refreeze')return catOf(L)==='M';return catOf(L)===e.cat}
function updateEntry(){
  const e=st.ui.entry;if(!$('#entryForm'))return;
  updateToday();
  const wh=entryWh();
  if(e.mode!=='in'){
    const q=e.search.trim();
    let arr=[...st.lots.values()].filter(L=>pickable(L)&&(e.mode==='adj'&&q?lotMatch(L,q):(availOf(L)>0.004&&(!q||lotMatch(L,q)))));
    arr.sort((a,b)=>(a.e||'9999')<(b.e||'9999')?-1:(a.e||'9999')>(b.e||'9999')?1:((a.i||'')<(b.i||'')?-1:1));
    const total=arr.length;arr=arr.slice(0,80);
    const moving=e.mode==='thaw'||e.mode==='refreeze';
    const box=$('#lotList');
    if(box)box.innerHTML=arr.length?arr.map(L=>{const isM=catOf(L)==='M';return '<button type="button" class="pick" data-act="pick" data-id="'+esc(L.id)+'" aria-pressed="'+(e.lot===L.id)+'">'+chipOf(L)+'<span class="pn">'+esc(L.n)+' <span>'+esc(L.v||'업체 미기재')+'</span></span><span class="pq">'+kg(availOf(L))+'<span class="u">'+esc(unitOf(L))+'</span></span><span class="pd">'+(isM?'':'<span class="wh wh-'+storeOf(L)+'">'+WHN[storeOf(L)]+'</span>')+'<span>입고 '+fd(L.i)+'</span>'+(L.e?ddBadge(L.e)+'<span>소비 '+fd(L.e)+'</span>':'')+(L.o?'<span>'+esc(L.o)+'</span>':'')+'</span></button>'}).join('')+(total>arr.length?'<div class="empty small">'+(total-arr.length)+'개 더 있습니다. 검색어로 좁혀 주세요.</div>':''):
      '<div class="empty small">'+(q?'검색 결과가 없습니다.':(moving||e.cat==='M'?ROOM[wh]+'에 원료육 재고가 없습니다.':CATN[e.cat]+' 재고가 없습니다.'))+'</div>';
    const sb=$('#selBox'),L=st.lots.get(e.lot);
    if(sb)sb.innerHTML=L&&pickable(L)?'<div class="sel">'+chipOf(L)+'<b>'+esc(L.n)+'</b><span>'+esc(L.v||'')+'</span><span class="muted">소비 '+fd(L.e)+'</span><span class="r">'+(catOf(L)==='M'?ROOM[wh]+' 재고 ':'재고 ')+fq(availOf(L),unitOf(L))+(catOf(L)==='M'?'':', '+WHN[storeOf(L)]+' 보관')+'</span></div>':'';
  }else{updateMatch();updateItemPick()}
  document.querySelectorAll('#entryForm .uu').forEach(x=>x.textContent=entryUnit());
  updateQPrev();updateAdjPrev();
}
function updateQPrev(){packEditor();
  const p=$('#qPrev');if(!p)return;const e=st.ui.entry,s=e.q,v=evalExpr(s);const parts=[];
  if(s&&/[+\-*/()×xX]/.test(s.replace(/^-/,'')))parts.push(isNaN(v)||v==null?'계산식을 확인하세요':'= '+fq(v,entryUnit()));
  if(v>0){const pr=e.mode==='in'?evalExpr(e.inl.p):(e.mode==='out'?priceOf(st.lots.get(e.lot)):0);if(pr>0)parts.push((e.mode==='in'?'입고금액':'출고금액')+' 약 '+wonT(v*pr))}
  if(e.mode==='in'&&v>0)parts.push(receiptPreview(v));
  p.textContent=parts.filter(Boolean).join(', ');
}
function updateAdjPrev(){packEditor();const p=$('#adjPrev');if(!p)return;const e=st.ui.entry,L=st.lots.get(e.lot),v=evalExpr(e.actual);if(!L||v==null||isNaN(v)){p.textContent='';return}const cur=availOf(L);p.textContent='장부 '+fq(cur,unitOf(L))+' → '+fq(v,unitOf(L))+', 차이 '+sgn(v-cur)+' '+unitOf(L)}
function entryKey(){const e=st.ui.entry,I=e.inl,it=st.items.get(e.item),S=x=>String(x||'').trim();if(!it)return {c:e.cat,t:'',n:'',o:'',v:'',b:'',i:e.date,e:I.e||'',m:I.m||'',u:DEF_UNIT[e.cat]};const c=it.c;return {it:it.id,c,t:c==='M'?(it.t||''):'',n:S(it.n),o:S(it.o),v:S(it.v),b:S(it.b),i:e.date,e:I.e||'',m:I.m||'',u:itemUnit(it)}}
function findLot(k){const S=x=>String(x||'').trim();for(const L of st.lots.values()){if(!L._missing&&catOf(L)===k.c&&S(L.n)===k.n&&S(L.o)===k.o&&S(L.v)===k.v&&S(L.b)===k.b&&(L.i||'')===k.i&&(L.e||'')===k.e&&(L.m||'')===k.m&&unitOf(L)===k.u&&(k.c!=='P'||JSON.stringify(lotPacking(L))===JSON.stringify(packingFor(st.items.get(k.it))))&&(k.c!=='M'||(L.t||'')===k.t))return L}return null}
function updateMatch(){const b=$('#matchNote');if(!b)return;const e=st.ui.entry;const k=entryKey();const L=k.n&&k.i?findLot(k):null;b.innerHTML=L?'<div class="note match">같은 품목·입고일·제조일·소비기한의 로트가 이미 있어 그 로트에 더합니다. 현재 '+(e.cat==='M'?ROOM[entryWh()]+' 재고 '+fq(stockOf(L.id)[entryWh()],unitOf(L)):'재고 '+fq(totOf(L.id),unitOf(L)))+'</div>':''}
function updateSug(){
  const box=$('#itemSug'),note=$('#itemNote');if(!box||!note)return;const e=st.ui.entry,I=e.inl,name=I.n.trim(),q=name.toLowerCase();
  const items=[...st.items.values()].filter(it=>!it.off&&it.c===e.cat);
  if(!items.length||!q){setHtml(box,'');setHtml(note,'');return}
  const exact=items.find(it=>it.n===name&&(it.o||'')===(I.o||'').trim());
  const list=exact?[]:items.filter(it=>qMatch([it.n],name)).slice(0,6);
  setHtml(box,list.map(it=>'<button type="button" data-act="useItem" data-id="'+esc(it.id)+'">'+(it.c==='M'&&it.t?mchip(it.t):'')+'<b>'+esc(it.n)+'</b>'+(it.o?'<span class="muted">'+esc(it.o)+'</span>':'')+'<span class="muted">'+esc(it.u||'')+'</span></button>').join(''));
  const anyName=items.some(it=>it.n===name);
  setHtml(note,!exact&&!list.length?'<div class="note">품목 목록에 없는 '+(anyName?'원산지':'이름')+'입니다. <button type="button" class="link needs-write" data-act="itemFromEntry">품목으로 등록</button></div>':'');
}
function setHtml(el,h){if(el.__h!==h){el.innerHTML=h;el.__h=h}}
function autofill(){
  const e=st.ui.entry,I=e.inl;if(!I.n)return;
  let best=null;for(const L of st.lots.values()){if(!L._missing&&catOf(L)===e.cat&&L.n===I.n&&(!best||(L.i||'')>(best.i||'')))best=L}
  if(!best)return;
  if(e.cat==='M'&&best.t&&I.t!==best.t){I.t=best.t;document.querySelectorAll('[data-act="meat"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===I.t)))}
  for(const k of ['o','v','b']){if(!I[k]&&best[k]){I[k]=best[k];const el=$('[data-f="entry.inl.'+k+'"]');if(el)el.value=I[k]}}
  if(e.cat!=='M'&&best.u&&I.u!==best.u){I.u=best.u;const el=$('[data-f="entry.inl.u"]');if(el)el.value=I.u}
  if(!I.p&&priceOf(best)){I.p=String(priceOf(best));const el=$('[data-f="entry.inl.p"]');if(el)el.value=I.p}
  updateEntry();
}
/* ---------- 입고: 등록된 품목을 검색해 고르기 ---------- */
function itemHay(it){const c=it.c,mm=c==='M'&&it.t?meatOf(it.t):null,m=mm?mm.label:'',n=it.n||'';return [n,it.o,it.v,it.b,it.code,CATN[c],m,mm&&mm.old||'',WHN[itemWh(it)],it.memo,(it.o||'')+n,(it.b||'')+n,(it.v||'')+n,m+n]}
function itemDesc(it){return [it.o,it.v,it.b].filter(Boolean).join(' · ')}
function itemWh(it){if(!it)return 'F';if(it.c==='M')return it.w==='R'?'R':'F';return WHN[it.w]?it.w:DEF_WH[it.c]}
function itemUnit(it){return it.c==='M'?'kg':(it.u||DEF_UNIT[it.c])}
/* 품목별 입고 횟수, 마지막 입고, 마지막 단가 (로트 기록에서 계산) */
function itemStats(){
  if(itemStats.v===st.lots&&itemStats.n===st.items.size)return itemStats.c;
  const S=x=>String(x||'').trim(),byKey=new Map();for(const it of st.items.values())byKey.set(itemKey(it),it.id);
  const m=new Map();
  for(const L of st.lots.values()){
    if(L._missing)continue;const c=catOf(L);
    const id=L.it&&st.items.has(L.it)?L.it:byKey.get(itemKey({c,t:c==='M'?(L.t||''):'',n:S(L.n),o:S(L.o),v:S(L.v),b:S(L.b)}));
    if(!id)continue;let s=m.get(id);if(!s){s={n:0,last:'',p:null,pAt:''};m.set(id,s)}
    s.n++;const k=(L.i||'')+'|'+(L.at||'');if(k>s.last)s.last=k;const p=priceOf(L);if(p&&k>=s.pAt){s.p=p;s.pAt=k}
  }
  itemStats.c=m;itemStats.v=st.lots;itemStats.n=st.items.size;return m;
}
function itemLastPrice(it){const s=itemStats().get(it.id);if(s&&s.p)return s.p;return it.p>0?it.p:null}
function itemSearch(q,lim){
  const S=itemStats(),has=String(q||'').trim()!=='';
  let arr=[...st.items.values()].filter(it=>!it.off&&qMatch(itemHay(it),q));
  if(!has){const used=arr.filter(it=>S.has(it.id));if(used.length)arr=used}
  arr.sort((a,b)=>{const x=S.get(a.id),y=S.get(b.id),lx=x?x.last:'',ly=y?y.last:'';if(lx!==ly)return lx<ly?1:-1;const nx=x?x.n:0,ny=y?y.n:0;if(nx!==ny)return ny-nx;const ka=a.c+(a.t||'')+a.n+(a.o||''),kb=b.c+(b.t||'')+b.n+(b.o||'');return ka<kb?-1:ka>kb?1:0});
  return {total:arr.length,list:arr.slice(0,lim),recent:!has};
}
function applyItem(it){
  const e=st.ui.entry,I=e.inl,c=it.c;
  e.item=it.id;e.cat=c;e.wh=itemWh(it);
  Object.assign(I,{t:c==='M'?(it.t||''):'',n:it.n||'',o:it.o||'',v:it.v||'',b:it.b||'',u:itemUnit(it)});
  const lp=itemLastPrice(it);I.p=lp==null?'':String(lp);
  e.ipq='';e.err='';
}
function useItem(id){
  const it=st.items.get(id);if(!it)return;applyItem(it);renderEntry();
  setTimeout(()=>{const x=document.querySelector('#entryForm [data-date="entry.inl.e"]');if(x&&!x.value){try{x.focus({preventScroll:true})}catch(_){}}},0);
}
function clearItem(){
  const e=st.ui.entry;e.item='';Object.assign(e.inl,{n:'',o:'',v:'',b:'',p:''});renderEntry();
  setTimeout(()=>{const x=document.querySelector('#entryForm [data-f="entry.ipq"]');if(x){try{x.focus()}catch(_){}}},0);
}
function onNameChange(){
  const e=st.ui.entry,name=e.inl.n.trim();if(!name)return;
  if(st.items.size){const m=[...st.items.values()].filter(it=>!it.off&&it.c===e.cat&&it.n===name);if(m.length===1){if((m[0].o||'')!==e.inl.o.trim()||!e.inl.o)useItem(m[0].id);return}if(m.length)return}
  autofill();
}

/* ---------- inline errors ---------- */
function clearErrs(root){(root||document).querySelectorAll('.bad').forEach(h=>{h.classList.remove('bad');const m=h.querySelector(':scope>.ferr');if(m)m.remove()})}
function fail(msg){st.ui.entry.err=msg;const b=$('#formErr');if(b)b.textContent=msg;return false}
function fieldErr(sel,msg){
  const el=typeof sel==='string'?$(sel):sel;if(!el)return fail(msg);
  const host=el.closest('.f,.bfv')||(el.matches('input,select,textarea')?el.parentElement:el);host.classList.add('bad');
  let m=host.querySelector(':scope>.ferr');if(!m){m=document.createElement('div');m.className='ferr';m.setAttribute('role','alert');host.appendChild(m)}
  m.textContent=msg;
  try{host.scrollIntoView({block:'center',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}catch(e){}
  const fo=el.matches('input,select,textarea')?el:el.querySelector('input,select,textarea');
  if(fo)setTimeout(()=>{try{fo.focus({preventScroll:true})}catch(e){}},280);
  return false;
}

/* ---------- writes ---------- */
async function upsert(coll,docId,field,id,rec,known){
  const ref=st.db.doc(coll+'/'+docId);
  let exists=known.has(docId);
  if(!exists){const s=await ref.get();exists=!!s.exists}
  if(exists)await ref.update({[field]:{[id]:rec}});
  else await ref.set({[field]:{[id]:rec}});
}
function pickLedgerDoc(w,ym){for(let n=1;n<50;n++){const id=w+'-'+ym+'-'+n;const sz=st.ledSizes.get(id);if(sz==null||sz<SIZE_LIMIT)return id}return w+'-'+ym+'-'+uid('x')}
async function addTx(recs){
  // Store both movement legs together so a single merge commits the transfer.
  const docId=pickLedgerDoc(recs[0].w,ymOf(recs[0].d));
  const tx={};
  for(const {_id,...row} of recs)tx[_id]=row;
  const ref=st.db.doc('ledger/'+docId);
  if(st.ledDocs.has(docId)||(await ref.get()).exists)await ref.update({tx});
  else await ref.set({tx});
}
function errMsg(e){
  if(e&&e.code==='quota_exceeded')return '저장 공간이 가득 찼습니다. 관리자에게 알려 주세요.';
  if(e&&e.code==='invalid_argument')return '저장 권한이 없거나 입력값이 올바르지 않습니다.';
  return '저장하지 못했습니다. 잠시 후 다시 시도하세요.';
}
async function submitEntry(){
  const e=st.ui.entry;if(e.busy)return;
  const form=$('#entryForm');clearErrs(form);e.err='';fail('');
  if(!st.db)return fail('저장소에 연결되지 않았습니다.');
  const dIn=form.querySelector('[data-date="entry.date"]');const dr=parseDateTxt(dIn&&dIn.value);
  if(!dr.iso)return fieldErr(dIn,dr.empty?(e.mode==='in'?'입고일':'날짜')+'을 입력하세요.':'날짜를 확인하세요. 예: 11/20, 1120, 281120');
  e.date=dr.iso;
  if(locked(e.date))return closingError(dIn,e.date);
  const now=new Date().toISOString(),by=st.me||'';
  const base={d:e.date,to:'',pr:'',nt:(e.nt||'').trim(),by,at:now};
  let recs=[],lotWrite=null,okMsg='';
  if(e.mode==='in'){
    const I=e.inl,it=st.items.get(e.item);
    if(!it)return fieldErr('#ipBox','품목을 검색해서 고르세요.');
    const c=it.c;
    const mIn=form.querySelector('[data-date="entry.inl.m"]');const mr=parseDateTxt(mIn&&mIn.value);
    if(mr.err)return fieldErr(mIn,'제조일을 확인하세요. 예: 11/20, 1120, 281120');
    I.m=mr.iso||'';
    const eIn=form.querySelector('[data-date="entry.inl.e"]');const er=parseDateTxt(eIn&&eIn.value);
    if(er.err)return fieldErr(eIn,'소비기한을 확인하세요. 예: 11/20, 1120, 281120');
    if(EXP_REQ[c]&&er.empty)return fieldErr(eIn,'소비기한을 입력하세요.');
    I.e=er.iso||'';
    const q=evalExpr(e.q);if(!(q>0))return fieldErr('[data-f="entry.q"]',e.q?'입고 수량을 확인하세요.':'입고 수량을 입력하세요.');
    const p=String(I.p||'').trim()===''?null:evalExpr(I.p);if(p!=null&&(isNaN(p)||p<0))return fieldErr('[data-f="entry.inl.p"]','단가를 숫자로 입력하세요.');
    const w=itemWh(it);
    const k=entryKey();
    const L=findLot(k);let lid;
    if(L){lid=L.id;const upd={};if(p!=null&&p!==L.p)upd.p=p;if(c!=='M'&&storeOf(L)!==w)upd.s=w;if(!L.it)upd.it=it.id;if(Object.keys(upd).length)lotWrite={doc:L._doc,id:lid,rec:upd,merge:true}}
    else{lid=uid('L');const rec={c,t:k.t,n:k.n,o:k.o,v:k.v,b:k.b,i:k.i,e:k.e,u:k.u,p,it:it.id,src:'등록',by,at:now};Object.assign(rec,packingFor(it));if(k.m)rec.m=k.m;if(c!=='M')rec.s=w;lotWrite={doc:ymOf(todayStr()),id:lid,rec}}
    recs.push(Object.assign({},base,{_id:uid('t'),l:lid,w,q,k:'입고'}));
    okMsg=k.n+' '+fq(q,k.u)+' 입고했습니다';
  }else{
    const L=st.lots.get(e.lot);if(!L||!pickable(L))return fieldErr('#pickWrap','로트를 선택하세요.');
    const wh=entryWh(),isM=catOf(L)==='M',w=isM?wh:storeOf(L),cur=availOf(L),un=unitOf(L),where=isM?ROOM[wh]+' 재고':'재고';
    if(e.mode==='adj'){
      const a=evalExpr(e.actual);if(a==null||isNaN(a)||a<0)return fieldErr('[data-f="entry.actual"]',e.actual?'실사 수량을 확인하세요.':'실사 수량을 입력하세요.');
      const diff=round2(a-cur);if(!diff)return fieldErr('[data-f="entry.actual"]','장부 재고와 같아 조정할 차이가 없습니다.');
      if(!base.nt)return fieldErr('[data-f="entry.nt"]','조정 사유를 입력하세요.');
      recs.push(Object.assign({},base,{_id:uid('t'),l:L.id,w,q:diff,k:'조정'}));okMsg=L.n+' 재고를 '+fq(a,un)+'로 맞췄습니다';
    }else{
      const q=evalExpr(e.q);if(!(q>0))return fieldErr('[data-f="entry.q"]',e.q?'수량을 확인하세요.':'수량을 입력하세요.');
      if(q>cur+0.001)return fieldErr('[data-f="entry.q"]',where+'('+fq(cur,un)+')보다 많이 뺄 수 없습니다.');
      if(e.mode==='out'){recs.push(Object.assign({},base,{_id:uid('t'),l:L.id,w,q:-q,k:'출고',to:e.to.trim(),pr:e.pr.trim()}));okMsg=L.n+' '+fq(q,un)+' 출고했습니다'}
      else{
        if(!isM)return fieldErr('#pickWrap','해동·재냉동은 원료육만 할 수 있습니다.');
        const to=e.mode==='thaw'?'R':'F',dir=e.mode==='thaw'?'FR':'RF',a=uid('t'),b=uid('t');
        recs.push(Object.assign({},base,{_id:a,lk:b,dir,l:L.id,w:wh,q:-q,k:'이동출고',to:ROOM[to]}));
        recs.push(Object.assign({},base,{_id:b,lk:a,dir,l:L.id,w:to,q,k:'이동입고',to:ROOM[wh]}));
        okMsg=L.n+' '+fq(q,un)+(e.mode==='thaw'?' 해동(냉장고로 이동)했습니다':' 재냉동(냉동고로 이동)했습니다');
      }
    }
  }
  if(entryUnit()==='팩'&&recs.some(r=>!Number.isSafeInteger(r.q)))return fieldErr('[data-f="entry.'+(e.mode==='adj'?'actual':'q')+'"]','팩 수는 정수로 입력하세요.');
  e.busy=true;const btn=$('#submitBtn');if(btn)btn.disabled=true;
  try{
    if(lotWrite){if(lotWrite.merge)await st.db.doc('lots/'+lotWrite.doc).update({lots:{[lotWrite.id]:lotWrite.rec}});else await upsert('lots',lotWrite.doc,'lots',lotWrite.id,lotWrite.rec,st.lotDocs)}
    await addTx(recs);
    toast(okMsg);
    e.q='';e.nt='';e.actual='';
    if(e.mode==='in'){e.item='';e.ipq='';Object.assign(e.inl,{n:'',o:'',v:'',b:'',e:'',m:'',p:''})}else{e.lot='';e.search=''}
  }catch(err){e.busy=false;if(btn)btn.disabled=false;return fail(errMsg(err))}
  e.busy=false;renderEntry();
}
async function voidTx(id){
  const t=st.txs.find(x=>x.id===id);if(!t)return;
  if(locked(t.d)){toast('마감된 달의 기록은 취소할 수 없습니다');return}
  const L=st.lots.get(t.l)||{n:''};
  const pair=t.lk?st.txs.find(x=>x.id===t.lk):null;
  const plan=cancellationPlan(id);if(plan.error)return toast(plan.error);
  const why=await ask('이 기록을 취소할까요?',esc(plan.preview)+'<br>'+esc(t.d)+' '+esc(WHN[t.w]||'')+' '+esc(kindOf(t))+' '+esc(L.n)+' '+sgn(t.q)+' '+esc(unitOf(L))+(pair?'<br>함께 등록된 반대쪽 이동 기록도 같이 취소됩니다.':'')+'<br>취소한 기록은 재고에서 빠지고 내역에는 남습니다.','취소 사유 (선택)','기록 취소');
  if(why==null)return;
  const vd={by:st.me||'',at:new Date().toISOString(),why:why.trim()};
  const check=cancellationPlan(id);if(check.error||check.preview!==plan.preview)return toast(check.error||'재고가 변경됐습니다. 다시 확인하세요.');
  try{await saveCancellation(check.rows,vd);toast('기록을 취소했습니다')}catch(err){toast(errMsg(err))}
}
async function editPrice(id){
  const L=st.lots.get(id);if(!L||L._missing||!st.db)return;const u=unitOf(L);
  const v=await ask('단가 입력','<b>'+esc(L.n)+'</b> '+esc(L.v||'')+' <span class="muted">'+esc(L.i||'')+' 입고분</span><br>이 로트의 출고금액과 재고금액이 이 단가로 계산됩니다. 비워 두고 저장하면 단가를 지웁니다.','단가 (원/'+u+')','저장',false,L.p>0?String(L.p):'',true);
  if(v==null)return;
  const s=v.trim();const p=s===''?null:evalExpr(s);
  if(p!==null&&(isNaN(p)||p<0)){toast('단가를 숫자로 입력하세요');return}
  try{await st.db.doc('lots/'+L._doc).update({lots:{[L.id]:{p}}});toast(p?L.n+' 단가를 '+won.format(p)+'원으로 저장했습니다':'단가를 지웠습니다')}catch(e){toast(errMsg(e))}
}

/* ---------- modal ---------- */
function ask(title,bodyHtml,inputLabel,okLabel,danger,defVal,numeric){
  return new Promise(res=>{
    const m=$('#modal');
    m.innerHTML='<div class="sheet modal"><div class="bd" data-m="no"></div><div class="panel" role="dialog" aria-modal="true" aria-labelledby="mTitle"><div class="sh-h"><h2 id="mTitle">'+esc(title)+'</h2></div><p style="margin:0 0 14px;font-size:15px">'+bodyHtml+'</p>'+
      (inputLabel?'<label class="f" style="margin-bottom:14px">'+esc(inputLabel)+'<input type="text" id="mIn" value="'+esc(defVal||'')+'"'+(numeric?' inputmode="decimal"':'')+'></label>':'')+
      '<div class="row" style="justify-content:flex-end"><button class="btn" data-m="no">돌아가기</button><button class="btn '+(danger===false?'primary':'danger')+'" data-m="ok">'+esc(okLabel)+'</button></div></div></div>';
    const prev=document.activeElement;
    const done=v=>{m.innerHTML='';document.removeEventListener('keydown',key,true);if(prev&&prev.focus)prev.focus();res(v)};
    const key=ev=>{if(ev.key==='Escape'){ev.stopPropagation();done(null)}else if(ev.key==='Enter'&&ev.target&&ev.target.id==='mIn'){ev.preventDefault();done(ev.target.value)}};
    document.addEventListener('keydown',key,true);
    m.querySelectorAll('[data-m]').forEach(b=>b.addEventListener('click',()=>done(b.dataset.m==='ok'?(($('#mIn')||{}).value||''):null)));
    const f=$('#mIn')||m.querySelector('[data-m="ok"]');if(f){f.focus();if(f.select)f.select()}
  });
}

/* ---------- sheets ---------- */
function openLot(id){st.sheet={id,editing:false};renderSheet()}
function openTx(id){st.sheet={tx:id,editing:false};renderSheet()}
function closeSheet(){st.sheet=null;$('#sheet').innerHTML=''}
function sheetWrap(title,sub,chip,body){
  return '<div class="sheet"><div class="bd" data-act="closeSheet"></div><div class="panel" role="dialog" aria-modal="true" aria-labelledby="shTitle"><div class="sh-h">'+(chip||'')+'<h2 id="shTitle">'+title+(sub?'<small>'+sub+'</small>':'')+'</h2><button type="button" class="x" data-act="closeSheet" aria-label="닫기">✕</button></div>'+body+'</div></div>';
}
function renderSheet(){
  const box=$('#sheet');if(!st.sheet){box.innerHTML='';return}
  let h='';
  if(st.sheet.prod)h=prodSheet();else if(st.sheet.tx)h=txSheet();else if(st.sheet.item)h=itemSheet();else if(st.sheet.part)h=partSheet();else h=lotSheet();
  if(!h){closeSheet();return}
  const keepScroll=box.querySelector('.panel')?box.querySelector('.panel').scrollTop:0;
  box.innerHTML=h;
  box.querySelectorAll('.dt').forEach(dtHint);
  const pnl=box.querySelector('.panel');if(pnl){pnl.scrollTop=keepScroll;if(!pnl.contains(document.activeElement))pnl.querySelector('.x').focus()}
}
function lotSheet(){
  const L=st.lots.get(st.sheet.id);if(!L)return '';
  const s=stockOf(L.id),c=catOf(L),un=unitOf(L),p=priceOf(L),isM=c==='M',so=storeOf(L);
  const hist=st.txs.filter(t=>t.l===L.id);
  const bal={F:0,R:0,A:0};let run=0;
  const rows=hist.map(t=>{if(t.vd)return {t,b:null};if(isM){if(WHN[t.w])bal[t.w]=round2(bal[t.w]+t.q);return {t,b:bal[t.w]}}run=round2(run+t.q);return {t,b:run}}).reverse();
  let h='';
  if(st.sheet.editing){
    const E=st.sheet.form;
    h+='<form id="lotForm" class="fgrid" style="margin-bottom:14px" novalidate><div class="f full"><span class="fl">구분</span><div class="catpick">'+CATS.map(x=>'<button type="button" data-act="lcat" data-v="'+x.k+'" class="ct-'+x.k+'" aria-pressed="'+(E.c===x.k)+'">'+x.label+'</button>').join('')+'</div></div>'+
      (E.c==='M'?'<div class="f full"><span class="fl">육류</span><div class="meatsel">'+MEATS.map(x=>'<button type="button" data-act="lmeat" data-v="'+x.k+'" class="mt-'+x.cls+'" aria-pressed="'+(E.t===x.k)+'">'+x.label+'</button>').join('')+'</div></div>':'')+
      [['n',NAME_LABEL[E.c],'dl-n'],['o','원산지','dl-o'],['v','업체명','dl-v'],['b','브랜드','dl-b']].map(f=>'<label class="f">'+f[1]+'<input type="text" list="'+f[2]+'" name="'+f[0]+'" value="'+esc(E[f[0]])+'"></label>').join('')+
      dateField('입고일','',{name:'i',value:E.i})+dateField('제조일 <span class="h">(선택)</span>','',{name:'m',value:E.m||''})+dateField('소비기한','',{name:'e',value:E.e,exp:1})+
      '<label class="f">단위<select name="u">'+UNITS.map(x=>'<option'+(x===E.u?' selected':'')+'>'+x+'</option>').join('')+'</select></label>'+
      '<label class="f">단가 (원/단위)<input type="text" inputmode="decimal" name="p" value="'+esc(E.p==null?'':E.p)+'"></label>'+
      (E.c!=='M'?'<label class="f">보관방법<select name="s">'+WHS.map(w=>'<option value="'+w+'"'+(E.s===w?' selected':'')+'>'+WHN[w]+'</option>').join('')+'</select></label>':'')+
      '<div class="err full" id="lotErr"></div><div class="row full"><button type="submit" class="btn primary">정보 저장</button><button type="button" class="btn" data-act="lotEditCancel">돌아가기</button></div></form>'+datalists(E.c);
  }else{
    const ws=['F','R'].concat(s.A>0.004?['A']:[]);
    h+='<div class="facts"><div><span>업체명</span><b>'+(L.v?esc(L.v):'<span class="muted">미기재</span>')+'</b></div><div><span>입고일</span><b>'+esc(L.i||'-')+'</b></div>'+(L.m?'<div><span>제조일</span><b>'+esc(L.m)+'</b></div>':'')+'<div><span>소비기한</span><b>'+esc(L.e||'-')+'</b> '+ddBadge(L.e)+'</div>'+
      '<div><span>원산지</span><b>'+esc(L.o||'-')+'</b></div>'+(isM?'<div><span>브랜드</span><b>'+esc(L.b||'-')+'</b></div>':'<div><span>보관방법</span><b>'+WHN[so]+'</b></div>')+'<div><span>단가</span><b>'+(p?won.format(p)+'원/'+esc(un):'<span class="muted">없음</span>')+'</b></div></div>'+
      '<div class="stk">'+(isM?ws.map(w=>'<div class="'+w+'"><span>'+ROOM[w]+'</span><b>'+kg(s[w])+'<small>'+esc(un)+'</small></b></div>').join(''):'<div class="'+so+'"><span>재고, '+WHN[so]+' 보관</span><b>'+kg(totOf(L.id))+'<small>'+esc(un)+'</small></b></div>')+'</div>'+
      (p&&totOf(L.id)>0?'<p class="small muted" style="margin:-4px 0 14px">재고금액 '+wonT(totOf(L.id)*p)+'</p>':'')+
      (L._missing?'':'<div class="row needs-write" style="margin-bottom:16px"><button class="btn sm" data-act="lotGo" data-v="out">출고</button>'+(isM&&s.F>0.004?'<button class="btn sm" data-act="lotGo" data-v="thaw">해동</button>':'')+(isM&&s.R>0.004?'<button class="btn sm" data-act="lotGo" data-v="refreeze">재냉동</button>':'')+'<button class="btn sm" data-act="lotGo" data-v="adj">재고 조정</button><button class="btn sm" data-act="price" data-id="'+esc(L.id)+'">단가 입력</button><button class="btn sm" data-act="lotEdit">정보 수정</button></div>');
  }
  h+='<h2 class="sec">이력<small>'+hist.length+'건, 눌러서 상세</small></h2><div class="hist">'+(rows.length?rows.map(({t,b})=>'<div class="hrow'+(t.vd?' void':'')+'" role="button" tabindex="0" data-tx="'+esc(t.id)+'"><div class="h1"><span>'+fd(t.d)+'</span>'+(isM?'<span class="wh wh-'+esc(t.w)+'">'+(WHN[t.w]||'')+'</span>':'')+'<span class="k '+kcls(kindOf(t))+'">'+esc(kindOf(t))+'</span>'+(t.vd?'<span class="tag v">취소됨</span>':'')+'</div><span class="hq '+(t.q>0?'pos':'neg')+'">'+sgn(t.q)+'</span><div class="h2">'+[t.k==='출고'?t.to:'',t.pr,t.nt].filter(Boolean).map(x=>'<span>'+esc(x)+'</span>').join('')+'</div><span class="hb">'+(b!=null?(isM?(WHN[t.w]||'')+' 잔량 ':'잔량 ')+kg(b):'')+'</span></div>').join(''):'<div class="empty small">이력이 없습니다.</div>')+'</div>';
  return sheetWrap(esc(L.n),esc([CATN[c],isM?meatOf(L.t).label:'',L.o,isM?L.b:''].filter(Boolean).join(' / ')),chipOf(L),h);
}
function syncLotForm(){const f=$('#lotForm');if(!f)return;for(const k of ['n','o','v','b','u','p','s'])if(f.elements[k])st.sheet.form[k]=f.elements[k].value;for(const k of ['i','m','e'])if(f.elements[k]){const r=parseDateTxt(f.elements[k].value);st.sheet.form[k]=r.iso||f.elements[k].value}}
async function saveLot(){
  const L=st.lots.get(st.sheet.id);if(!L||!st.db)return;
  const f=$('#lotForm');clearErrs(f);
  for(const k of ['i','m','e']){const inp=f.elements[k];if(!inp)continue;const r=parseDateTxt(inp.value);if(r.err)return fieldErr(inp,'날짜를 확인하세요. 예: 11/20, 1120, 281120')}
  syncLotForm();const E=st.sheet.form,err=$('#lotErr'),ch={};
  for(const k of ['n','o','v','b','i','m','e']){const v=String(E[k]||'').trim();if(v!==(L[k]||''))ch[k]=v}
  if(E.u!==unitOf(L))ch.u=E.u;
  if(E.c!==catOf(L))ch.c=E.c;
  if(E.c!=='M'&&WHN[E.s]&&E.s!==storeOf(L))ch.s=E.s;
  if((E.c==='M'?E.t:'')!==(L.t||''))ch.t=E.c==='M'?E.t:'';
  const pr=String(E.p==null?'':E.p).trim();const p=pr===''?null:evalExpr(pr);
  if(p!=null&&(isNaN(p)||p<0))return fieldErr(f.elements.p,'단가를 숫자로 입력하세요.');
  if(p!==(L.p==null?null:L.p))ch.p=p;
  if(ch.n!==undefined&&!ch.n)return fieldErr(f.elements.n,'품목명은 비울 수 없습니다.');
  if(!Object.keys(ch).length){st.sheet.editing=false;renderSheet();return}
  try{await st.db.doc('lots/'+L._doc).update({lots:{[L.id]:ch}});st.sheet.editing=false;toast('로트 정보를 저장했습니다');renderSheet()}catch(e){err.textContent=errMsg(e)}
}

/* ---------- MASTER (기준정보) ---------- */
const ITEM_COLS=[['품목코드','code'],['구분','c'],['육류','t'],['품목명','n'],['원산지','o'],['업체','v'],['브랜드','b'],['단위','u'],['보관방법','w'],['기본단가','p'],['메모','memo'],['사용여부','off'],['박스당팩수','boxPacks'],['팩당중량(kg)','packKg']];
const PART_COLS=[['거래처명','n'],['구분','k'],['사업자번호','biz'],['담당자','man'],['연락처','tel'],['메모','memo'],['사용여부','off']];
function itemKey(r){const S=x=>String(x||'').trim();return [r.c||'',r.t||'',S(r.n),S(r.o),S(r.v),S(r.b)].join('|')}
function partKey(r){return (r.n||'').trim()}
function isOff(v){return /^(사용\s*안\s*함|미사용|사용안함|n|no|x|아니오|아니요|중지)$/i.test(String(v||'').trim())}
function openItem(id,pre,fromEntry){
  const it=id&&st.items.get(id);
  const form=it?Object.assign({},it):Object.assign({code:'',c:CATN[st.ui.cat]?st.ui.cat:'M',t:'돈',n:'',o:'',u:'',w:'',v:'',b:'',p:null,memo:'',off:false},pre||{});
  if(!form.u)form.u=DEF_UNIT[form.c];if(!form.t)form.t='돈';
  st.sheet={item:id||'new',editing:true,form,fromEntry:!!fromEntry};renderSheet();
}
function openPart(id){const r=id&&st.parts.get(id);st.sheet={part:id||'new',editing:true,form:r?Object.assign({},r):{n:'',k:'매입처',biz:'',man:'',tel:'',memo:'',off:false}};renderSheet()}
function itemSheet(){
  const E=st.sheet.form,isNew=st.sheet.item==='new';
  const h='<form id="itemForm" class="fgrid" novalidate><label class="f">품목코드 <span class="h">(선택)</span><input type="text" name="code" value="'+esc(E.code||'')+'"></label><div></div>'+
    '<div class="f full"><span class="fl">구분</span><div class="catpick">'+CATS.map(x=>'<button type="button" data-act="ifCat" data-v="'+x.k+'" class="ct-'+x.k+'" aria-pressed="'+(E.c===x.k)+'">'+x.label+'</button>').join('')+'</div></div>'+
    (E.c==='M'?'<div class="f full"><span class="fl">육류</span><div class="meatsel">'+MEATS.map(x=>'<button type="button" data-act="ifMeat" data-v="'+x.k+'" class="mt-'+x.cls+'" aria-pressed="'+(E.t===x.k)+'">'+x.label+'</button>').join('')+'</div></div>':'')+
    '<label class="f full">'+NAME_LABEL[E.c]+'<input type="text" name="n" list="dl-n" value="'+esc(E.n)+'"></label>'+
    '<label class="f">원산지<input type="text" name="o" list="dl-o" value="'+esc(E.o||'')+'"></label>'+
    '<label class="f">단위<select name="u">'+UNITS.map(x=>'<option'+(x===E.u?' selected':'')+'>'+x+'</option>').join('')+'</select></label>'+
    '<label class="f">'+(E.c==='M'?'처음 넣는 창고':'보관방법')+'<select name="w"><option value="">정하지 않음</option>'+(E.c==='M'?['F','R']:WHS).map(w=>'<option value="'+w+'"'+(E.w===w?' selected':'')+'>'+(E.c==='M'?ROOM[w]:WHN[w])+'</option>').join('')+'</select></label>'+
    '<label class="f">기본 매입처<input type="text" name="v" list="dl-v" value="'+esc(E.v||'')+'"></label>'+
    '<label class="f">기본 단가 <span class="h">(원/단위)</span><input type="text" name="p" inputmode="decimal" value="'+esc(E.p==null?'':E.p)+'"></label>'+
    '<label class="f">메모<input type="text" name="memo" value="'+esc(E.memo||'')+'"></label>'+
    '<label class="chk full"><input type="checkbox" name="off"'+(E.off?' checked':'')+'>사용 안 함 (목록과 입고 추천에서 숨김)</label>'+
    '<div class="err full" id="itemErr"></div><div class="row full"><button type="submit" class="btn primary">저장</button><button type="button" class="btn" data-act="closeSheet">돌아가기</button>'+(isNew?'':'<span class="grow"></span><button type="button" class="btn danger" data-act="delMaster" data-v="items">삭제</button>')+'</div></form>'+datalists(E.c);
  return sheetWrap(isNew?'품목 등록':'품목 수정',isNew?'':esc(E.n),'',h);
}
function partSheet(){
  const E=st.sheet.form,isNew=st.sheet.part==='new';
  const h='<form id="partForm" class="fgrid" novalidate><label class="f full">거래처명<input type="text" name="n" value="'+esc(E.n)+'"></label>'+
    '<label class="f">구분<select name="k">'+PKINDS.map(k=>'<option'+(E.k===k?' selected':'')+'>'+k+'</option>').join('')+'</select></label>'+
    '<label class="f">사업자번호 <span class="h">(선택)</span><input type="text" name="biz" inputmode="numeric" value="'+esc(E.biz||'')+'"></label>'+
    '<label class="f">담당자<input type="text" name="man" value="'+esc(E.man||'')+'"></label>'+
    '<label class="f">연락처<input type="text" name="tel" inputmode="tel" value="'+esc(E.tel||'')+'"></label>'+
    '<label class="f full">메모<input type="text" name="memo" value="'+esc(E.memo||'')+'"></label>'+
    '<label class="chk full"><input type="checkbox" name="off"'+(E.off?' checked':'')+'>사용 안 함 (목록과 입력 추천에서 숨김)</label>'+
    '<div class="err full" id="partErr"></div><div class="row full"><button type="submit" class="btn primary">저장</button><button type="button" class="btn" data-act="closeSheet">돌아가기</button>'+(isNew?'':'<span class="grow"></span><button type="button" class="btn danger" data-act="delMaster" data-v="partners">삭제</button>')+'</div></form>';
  return sheetWrap(isNew?'거래처 등록':'거래처 수정',isNew?'':esc(E.n),'',h);
}
function syncItemForm(){const f=$('#itemForm');if(!f)return;const E=st.sheet.form;for(const k of ['code','n','o','u','w','v','b','p','memo','boxPacks','packKg'])if(f.elements[k])E[k]=f.elements[k].value;if(f.elements.off)E.off=f.elements.off.checked}
async function putMaster(kind,entries){
  const docs=kind==='items'?st.itemDocs:st.partDocs;
  const sizes=new Map();for(const [id,d] of docs)sizes.set(id,enc.encode(JSON.stringify(d)).length);
  const groups=new Map();
  for(const en of entries){
    const len=enc.encode(JSON.stringify(en.rec)).length+48;let d=en.doc;
    if(!d){for(let n=1;n<400;n++){const id='d'+n;if((sizes.get(id)||0)+len<SIZE_LIMIT){d=id;break}}}
    sizes.set(d,(sizes.get(d)||0)+len);
    if(!groups.has(d))groups.set(d,{});groups.get(d)[en.id]=en.rec;
  }
  for(const [d,obj] of groups){
    const ref=st.db.doc(kind+'/'+d);let exists=docs.has(d);
    if(!exists){const s=await ref.get();exists=!!s.exists}
    if(exists)await ref.update({[kind]:obj});else await ref.set({[kind]:obj});
  }
}
function strip(r){const o=Object.assign({},r);delete o.id;delete o._doc;return o}
async function saveItem(){
  const f=$('#itemForm');clearErrs(f);syncItemForm();const E=st.sheet.form,id=st.sheet.item;
  if(!String(E.n||'').trim())return fieldErr(f.elements.n,NAME_LABEL[E.c]+'을 입력하세요.');
  const p=String(E.p==null?'':E.p).trim()===''?null:evalExpr(E.p);if(p!=null&&(isNaN(p)||p<0))return fieldErr(f.elements.p,'기본 단가를 숫자로 입력하세요.');
  const n=E.c==='P'?String(E.boxPacks||'').trim():'',k=E.c==='P'?String(E.packKg||'').trim():'';
  const invalid=packingError(E.c,E.u,n,k);if(invalid)return fieldErr(f.elements.boxPacks,invalid);
  const rec={boxPacks:n||null,packKg:k||null,code:String(E.code||'').trim(),c:E.c,t:E.c==='M'?E.t:'',n:E.n.trim().replace(/\s*-\s*(냉장|냉동)$/,'-$1'),o:String(E.o||'').trim(),u:E.u,w:E.w||'',v:String(E.v||'').trim(),b:String(E.b||'').trim(),p,memo:String(E.memo||'').trim(),off:!!E.off,by:st.me||'',at:new Date().toISOString()};
  const dup=[...st.items.values()].find(x=>x.id!==id&&(itemKey(x)===itemKey(rec)||(rec.code&&x.code===rec.code)));
  if(dup)return fieldErr(rec.code&&dup.code===rec.code?f.elements.code:f.elements.n,'같은 품목이 이미 있습니다: '+dup.n+(dup.o?' ('+dup.o+')':'')+(rec.code&&dup.code===rec.code?', 코드 '+dup.code:''));
  const ex=id!=='new'&&st.items.get(id);
  const nid=ex?ex.id:uid('I');try{await putMaster('items',[{id:nid,doc:ex?ex._doc:null,rec}]);toast(rec.n+' 품목을 저장했습니다');const fe=st.sheet.fromEntry;closeSheet();if(fe&&st.ui.route==='entry'){if(!st.items.has(nid))st.items.set(nid,Object.assign({},rec,{id:nid}));useItem(nid)}}catch(e){$('#itemErr').textContent=errMsg(e)}
}
async function savePart(){
  const f=$('#partForm');clearErrs(f);const E=st.sheet.form,id=st.sheet.part;
  for(const k of ['n','k','biz','man','tel','memo'])E[k]=f.elements[k].value;E.off=f.elements.off.checked;
  if(!E.n.trim())return fieldErr(f.elements.n,'거래처명을 입력하세요.');
  const rec={n:E.n.trim(),k:E.k,biz:E.biz.trim(),man:E.man.trim(),tel:E.tel.trim(),memo:E.memo.trim(),off:!!E.off,by:st.me||'',at:new Date().toISOString()};
  const dup=[...st.parts.values()].find(x=>x.id!==id&&partKey(x)===partKey(rec));
  if(dup)return fieldErr(f.elements.n,'같은 이름의 거래처가 이미 있습니다.');
  const ex=id!=='new'&&st.parts.get(id);
  try{await putMaster('partners',[{id:ex?ex.id:uid('C'),doc:ex?ex._doc:null,rec}]);toast(rec.n+' 거래처를 저장했습니다');closeSheet()}catch(e){$('#partErr').textContent=errMsg(e)}
}
async function delMaster(kind){
  const id=kind==='items'?st.sheet.item:st.sheet.part;const r=(kind==='items'?st.items:st.parts).get(id);if(!r)return;
  const ok=await ask((kind==='items'?'품목을':'거래처를')+' 삭제할까요?','<b>'+esc(r.n)+'</b>'+(r.o?' ('+esc(r.o)+')':'')+'<br>지난 입출고 기록은 그대로 남습니다. 잠시 쓰지 않을 뿐이라면 삭제 대신 "사용 안 함"을 고르세요.','','삭제');
  if(ok==null)return;
  try{await putMaster(kind,[{id:r.id,doc:r._doc,rec:Object.assign(strip(r),{del:true,at:new Date().toISOString()})}]);toast('삭제했습니다');closeSheet()}catch(e){toast(errMsg(e))}
}

/* ---------- bulk import ---------- */
function impPick(kind){
  if(!window.XLSX){toast('엑셀 기능을 준비하는 중입니다. 잠시 후 다시 눌러 주세요');return}
  st.impKind=kind==='parts'||kind==='partners'?'partners':'items';const f=$('#impFile');f.value='';f.click();
}
async function importFile(file){
  const kind=st.impKind;let rows;
  try{const X=window.XLSX;const wb=X.read(await file.arrayBuffer(),{type:'array'});const sn=wb.SheetNames.find(n=>n===(kind==='items'?'품목':'거래처'))||wb.SheetNames[0];rows=X.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:'',raw:false})}
  catch(e){toast('엑셀 파일을 읽지 못했습니다. 내려받은 양식을 사용해 주세요');return}
  importRows(kind,rows);
}
function importRows(kind,rows){
  const cols=kind==='items'?ITEM_COLS:PART_COLS;const nameH=kind==='items'?'품목명':'거래처명';
  const hi=rows.findIndex(r=>Array.isArray(r)&&r.some(c=>String(c).trim()===nameH));
  if(hi<0){toast('"'+nameH+'" 제목 줄을 찾지 못했습니다. 내려받은 양식을 사용해 주세요');return}
  const H=rows[hi].map(c=>String(c).trim());const present=cols.filter(([h])=>H.includes(h)||(h==='보관방법'&&H.includes('기본창고'))||(h==='업체'&&H.includes('기본매입처'))||(h==='육류'&&H.includes('축종'))).map(([,k])=>k);
  const recs=[];
  for(let i=hi+1;i<rows.length;i++){
    const r=rows[i];if(!Array.isArray(r)||r.every(c=>String(c).trim()===''))continue;
    const get=n=>{const j=H.indexOf(n);return j<0?'':String(r[j]==null?'':r[j]).trim()};
    const p=kind==='items'?parseItemRow(get):parsePartRow(get);
    if(String(p.rec.memo||'').startsWith('예시 줄입니다'))continue;
    recs.push(Object.assign(p,{row:i+1,present}));
  }
  st.imp={kind,recs,source:'file',mode:'upsert'};renderImport();
}
function parseItemRow(get){
  const errs=[];const n=get('품목명');if(!n)errs.push('품목명이 비어 있습니다');
  const cl=get('구분');const c=Object.keys(CATN).find(k=>CATN[k]===cl);
  if(!c)errs.push(cl?'구분을 확인하세요: "'+cl+'" (원료육, 완제품, 부재료, 부자재 중 하나)':'구분이 비어 있습니다');
  const ml=get('육류')||get('축종');let t='';if(ml){const mm=MEATS.find(x=>x.label===ml||x.k===ml||x.old===ml);if(!mm)errs.push('육류를 확인하세요: "'+ml+'" (우육, 돈육, 계육, 양육 중 하나)');else t=mm.k}
  const u=get('단위')||(c?DEF_UNIT[c]:'kg');if(!UNITS.includes(u))errs.push('단위를 확인하세요: "'+u+'" ('+UNITS.join(', ')+' 중 하나)');
  const wl=get('보관방법')||get('기본창고');let w='';if(wl){w=WHS.find(x=>ROOM[x]===wl||WHN[x]===wl||(x==='A'&&/^(실온|상온)/.test(wl)))||'';if(!w)errs.push('보관방법을 확인하세요: "'+wl+'" (냉동, 냉장, 실온 중 하나)');else if(c==='M'&&w==='A'){errs.push('원료육의 보관방법은 냉동 또는 냉장입니다');w=''}}
  const pr=get('기본단가');let p=null;if(pr!==''){p=evalExpr(pr);if(p==null||isNaN(p)||p<0){errs.push('기본단가가 숫자가 아닙니다: "'+pr+'"');p=null}}
  const boxPacks=get('박스당팩수'),packKg=get('팩당중량(kg)');
  const invalid=packingError(c,u,boxPacks,packKg);if(invalid)errs.push(invalid);
  return {errs,rec:{boxPacks:boxPacks||null,packKg:packKg||null,code:get('품목코드'),c:c||'',t:c==='M'?t:'',n,o:get('원산지'),u,w,v:get('업체')||get('기본매입처'),b:get('브랜드'),p,memo:get('메모'),off:isOff(get('사용여부'))}};
}
function parsePartRow(get){
  const errs=[];const n=get('거래처명');if(!n)errs.push('거래처명이 비어 있습니다');
  const k=get('구분')||'매입처';if(!PKINDS.includes(k))errs.push('구분을 확인하세요: "'+k+'" (매입처, 출고처, 내부 중 하나)');
  return {errs,rec:{n,k,biz:get('사업자번호'),man:get('담당자'),tel:get('연락처'),memo:get('메모'),off:isOff(get('사용여부'))}};
}
function planImport(){
  const I=st.imp;const isI=I.kind==='items';const coll=isI?st.items:st.parts;const keyF=isI?itemKey:partKey;
  const cols=(isI?ITEM_COLS:PART_COLS).map(([,k])=>k);
  const exist=new Map(),byCode=new Map();for(const r of coll.values()){exist.set(keyF(r),r);if(r.code)byCode.set(r.code,r)}
  const seen=new Map();const out={add:[],upd:[],same:[],err:[]};
  const norm=v=>v==null?'':String(v);
  for(const x of I.recs){
    if(x.errs.length){out.err.push(x);continue}
    const k=(isI&&x.rec.code)?'code:'+x.rec.code:keyF(x.rec);
    if(seen.has(k)){out.err.push(Object.assign({},x,{errs:[seen.get(k)+(I.source==='file'?'행':'번째')+'과 같은 '+(isI?'품목':'거래처')+'입니다']}));continue}
    seen.set(k,x.row);
    const ex=(isI&&x.rec.code&&byCode.get(x.rec.code))||exist.get(keyF(x.rec));
    if(ex&&I.mode!=='new'){
      if(I.source==='derive'){out.same.push(x);continue}
      const keys=(x.present||cols);const changed=keys.some(f=>norm(ex[f])!==norm(x.rec[f]));
      (changed?out.upd:out.same).push(Object.assign(x,{ex}));
    }else out.add.push(x);
  }
  return out;
}
function renderImport(){
  const I=st.imp;if(!I){$('#pop').innerHTML='';return}
  const isI=I.kind==='items',pl=planImport(),todo=pl.add.length+pl.upd.length;
  const rowsHtml=pl.add.map(x=>['추가',x]).concat(pl.upd.map(x=>['수정',x])).slice(0,120).map(([s,x])=>{const r=x.rec;return '<tr><td>'+(s==='추가'?'<span class="pos">추가</span>':'<span class="k-mv">수정</span>')+'</td>'+(isI?'<td>'+esc(CATN[r.c]||'')+'</td><td>'+esc(r.n)+'</td><td>'+esc(r.o||'')+'</td><td>'+esc(r.u||'')+'</td><td>'+esc(r.w?WHN[r.w]:'')+'</td><td>'+esc(r.v||'')+'</td>':'<td>'+esc(r.k)+'</td><td>'+esc(r.n)+'</td><td>'+esc(r.man||'')+'</td><td>'+esc(r.tel||'')+'</td>')+'</tr>'}).join('');
  $('#pop').innerHTML='<div class="sheet modal fp"><div class="bd" data-act="popClose"></div><div class="panel" role="dialog" aria-modal="true" aria-labelledby="impT"><div class="sh-h"><h2 id="impT">'+(I.source==='derive'?'기존 기록에서 목록 만들기':'엑셀 일괄등록 미리보기')+'<small>'+(isI?'품목':'거래처')+', 아직 저장되지 않았습니다</small></h2><button type="button" class="x" data-act="popClose" aria-label="닫기">✕</button></div>'+
    '<div class="imp-sum"><div><b class="pos">'+pl.add.length+'</b><span>새로 추가</span></div><div><b>'+pl.upd.length+'</b><span>수정</span></div><div><b>'+pl.same.length+'</b><span>'+(I.source==='derive'?'이미 있음':'변경 없음')+'</span></div><div><b class="'+(pl.err.length?'neg':'')+'">'+pl.err.length+'</b><span>오류, 건너뜀</span></div></div>'+
    (I.source==='file'?'<div class="radio" role="radiogroup" aria-label="같은 항목 처리"><label><input type="radio" name="impMode" value="upsert"'+(I.mode!=='new'?' checked':'')+'>같은 '+(isI?'품목은':'거래처는')+' 수정 (추천)</label><label><input type="radio" name="impMode" value="new"'+(I.mode==='new'?' checked':'')+'>모두 새로 추가</label></div>':'')+
    (pl.err.length?'<ul class="imp-err">'+pl.err.slice(0,40).map(x=>'<li><b>'+x.row+(I.source==='file'?'행':'번째')+'</b> '+esc(x.errs.join(', '))+'</li>').join('')+(pl.err.length>40?'<li>외 '+(pl.err.length-40)+'건</li>':'')+'</ul>':'')+
    (todo?'<div class="tbl-wrap" style="max-height:40vh"><table class="tbl"><thead><tr><th>처리</th>'+(isI?'<th>구분</th><th>품목명</th><th>원산지</th><th>단위</th><th>보관방법</th><th>기본매입처</th>':'<th>구분</th><th>거래처명</th><th>담당자</th><th>연락처</th>')+'</tr></thead><tbody>'+rowsHtml+'</tbody></table></div>':'<div class="empty">등록할 항목이 없습니다.</div>')+
    '<div class="row" style="margin-top:14px;justify-content:flex-end"><button type="button" class="btn" data-act="popClose">취소</button><button type="button" class="btn primary" data-act="impRun"'+(todo?'':' disabled')+'>'+todo+'건 등록하기</button></div></div></div>';
}
async function runImport(){
  const I=st.imp;if(!I||!st.db)return;const pl=planImport();const now=new Date().toISOString(),by=st.me||'';
  const entries=pl.add.map(x=>({id:uid(I.kind==='items'?'I':'C'),rec:Object.assign({},x.rec,{by,at:now})}))
    .concat(pl.upd.map(x=>{const rec=strip(x.ex);for(const k of (x.present||Object.keys(x.rec)))rec[k]=x.rec[k];rec.by=by;rec.at=now;return {id:x.ex.id,doc:x.ex._doc,rec}}));
  const btn=$('[data-act="impRun"]');if(btn){btn.disabled=true;btn.textContent='저장하는 중'}
  try{await putMaster(I.kind,entries);toast((I.kind==='items'?'품목':'거래처')+' '+entries.length+'건을 등록했습니다');popClose()}catch(e){toast(errMsg(e));if(btn){btn.disabled=false;btn.textContent=entries.length+'건 등록하기'}}
}
function deriveRows(kind){
  if(kind==='items'){
    const S=x=>String(x||'').trim(),g=new Map();
    for(const L of st.lots.values()){
      if(L._missing||!L.n)continue;const c=catOf(L);const r={code:'',c,t:c==='M'?(L.t||''):'',n:S(L.n),o:S(L.o),v:S(L.v),b:S(L.b),u:unitOf(L),w:'',p:null,memo:'',off:false};
      const k=itemKey(r);let o=g.get(k);if(!o){o={r,ws:new Map(),lastI:''};g.set(k,o)}
      if(priceOf(L)&&(L.i||'')>=o.lastI){o.r.p=priceOf(L);o.lastI=L.i||''}
    }
    for(const t of st.txs){if(t.vd||(t.k!=='입고'&&t.k!=='기초'))continue;const L=st.lots.get(t.l);if(!L||L._missing||!L.n)continue;const c=catOf(L);const o=g.get(itemKey({c,t:c==='M'?(L.t||''):'',n:S(L.n),o:S(L.o),v:S(L.v),b:S(L.b)}));if(o)o.ws.set(t.w,(o.ws.get(t.w)||0)+1)}
    const top=m=>{const e=[...m.entries()].sort((a,b)=>b[1]-a[1])[0];return e?e[0]:''};
    return [...g.values()].map((o,i)=>({errs:[],row:i+1,rec:Object.assign(o.r,{w:(o.r.c==='M'&&top(o.ws)==='A'?'F':top(o.ws))||DEF_WH[o.r.c]})})).sort((a,b)=>itemKey(a.rec)<itemKey(b.rec)?-1:1);
  }
  const m=new Map();
  for(const L of st.lots.values()){if(!L._missing&&L.v&&!m.has(L.v.trim()))m.set(L.v.trim(),'매입처')}
  for(const t of st.txs){if(t.k==='출고'&&t.to&&!m.has(t.to.trim()))m.set(t.to.trim(),'출고처')}
  return [...m.entries()].map(([n,k],i)=>({errs:[],row:i+1,rec:{n,k,biz:'',man:'',tel:'',memo:'',off:false}}));
}
function exportMaster(){
  const isI=st.ui.master.tab==='items';
  if(isI){
    const rows=[ITEM_COLS.map(c=>c[0])];const list=[...st.items.values()].sort((a,b)=>(a.c+(a.t||'')+a.n)<(b.c+(b.t||'')+b.n)?-1:1);
    if(list.length)list.forEach(it=>rows.push([it.code||'',CATN[it.c]||'',it.c==='M'&&it.t?meatOf(it.t).label:'',it.n,it.o||'',it.v||'',it.b||'',it.u||'',it.w?WHN[it.w]:'',it.p||'',it.memo||'',it.off?'사용 안 함':'사용',it.boxPacks||'',it.packKg||'']));
    else rows.push(['','원료육','돈육','목전지','미국','선우프레시','','kg','냉동',5200,'예시 줄입니다. 지우고 쓰세요','사용']);
    const guide=[['항목','넣는 값'],['품목코드','선택. 넣으면 다음 업로드 때 이 코드로 같은 품목을 찾습니다'],['구분','원료육, 완제품, 부재료, 부자재 중 하나 (필수)'],['육류','우육, 돈육, 계육, 양육 (원료육만)'],['품목명','필수'],['원산지','선택'],['업체','선택. 같은 제품도 업체가 다르면 따로 등록합니다'],['브랜드','선택'],['단위',UNITS.join(', ')+' 중 하나. 비우면 구분별 기본값 (원료육은 kg)'],['보관방법','냉동, 냉장, 실온 중 하나. 입고할 때 이 보관방법(원료육은 냉동고·냉장고)으로 들어갑니다'],['기본단가','숫자, 원 단위 (선택). 입고 기록이 있으면 마지막 입고 단가가 먼저 채워집니다'],['메모','선택'],['사용여부','사용 또는 사용 안 함'],['박스당팩수 / 팩당중량(kg)','팩 단위 완제품만 두 칸 모두 입력. 예시 10 / 0.5'],['같은 품목 판단','품목코드가 같거나, 구분·육류·품목명·원산지·업체·브랜드가 모두 같으면 같은 품목으로 보고 수정합니다']];
    saveXlsx('품목목록_'+todayStr().replace(/-/g,'')+'.xlsx',[{name:'품목',rows},{name:'안내',rows:guide}]);
  }else{
    const rows=[PART_COLS.map(c=>c[0])];const list=[...st.parts.values()].sort((a,b)=>(a.k+a.n)<(b.k+b.n)?-1:1);
    if(list.length)list.forEach(r=>rows.push([r.n,r.k,r.biz||'',r.man||'',r.tel||'',r.memo||'',r.off?'사용 안 함':'사용']));
    else rows.push(['선우프레시','매입처','123-45-67890','홍길동','010-0000-0000','예시 줄입니다. 지우고 쓰세요','사용']);
    const guide=[['항목','넣는 값'],['거래처명','필수. 같은 이름이면 같은 거래처로 보고 수정합니다'],['구분','매입처, 출고처, 내부 중 하나 (가공실·포장실 같은 사내 부서는 내부)'],['사업자번호','선택'],['담당자','선택'],['연락처','선택'],['메모','선택'],['사용여부','사용 또는 사용 안 함']];
    saveXlsx('거래처목록_'+todayStr().replace(/-/g,'')+'.xlsx',[{name:'거래처',rows},{name:'안내',rows:guide}]);
  }
}

/* ---------- REPORT ---------- */
function monthsList(){
  const cur=ymOf(todayStr());let first=cur;for(const t of st.txs){if(t.k!=='기초'&&ymOf(t.d)<first)first=ymOf(t.d)}
  const out=[];for(let ym=cur;ym>=first;ym=addMonths(ym,-1)){out.push(ym);if(out.length>60)break}return out;
}
function monthOut(ym,wh){
  const s=ym+'-01',e=lastDay(ym);
  return st.txs.filter(t=>!t.vd&&t.k==='출고'&&t.d>=s&&t.d<=e&&(wh==='all'||(t.w===wh&&catOf(st.lots.get(t.l))==='M'))&&inCat(st.lots.get(t.l)||{}));
}
function kgOut(t){return unitOf(st.lots.get(t.l))==='kg'?-t.q:0}
function groupOut(outs,keyFn){
  const g=new Map();
  for(const t of outs){const L=st.lots.get(t.l)||{};const k=keyFn(t,L);if(!k)continue;let o=g.get(k);if(!o){o={k,L,a:0,kgq:0,q:0,u:unitOf(L),n:0};g.set(k,o)}o.a+=amtOf(t);o.kgq+=kgOut(t);o.q-=t.q;o.n++}
  return [...g.values()];
}
function barRows(rows,useAmt,opts){
  opts=opts||{};
  const val=r=>useAmt?r.a:(r.kgq||0);
  const list=rows.filter(r=>val(r)>0).sort((a,b)=>val(b)-val(a)).slice(0,opts.limit||8);
  if(!list.length)return '<div class="empty small">'+(useAmt?'금액이 계산된 출고가 없습니다.':'kg 단위 출고가 없습니다.')+'</div>';
  const max=Math.max(...list.map(val));
  return list.map(r=>'<div class="brow"><span class="bl">'+r.label+'</span><span class="bv">'+(useAmt?wonT(r.a):fq(r.kgq,'kg'))+'</span><span class="bb"><i style="width:'+(val(r)/max*100).toFixed(1)+'%"></i></span>'+(r.sub?'<span class="bs">'+r.sub+'</span>':'')+'</div>').join('');
}
function suBul(ym,wh){
  const start=ym+'-01',end=lastDay(ym);const g=new Map();
  for(const t of st.txs){
    if(t.vd||t.d>end)continue;if(wh!=='all'&&t.w!==wh)continue;
    const L=st.lots.get(t.l)||{n:'?'};if(!inCat(L))continue;if(wh!=='all'&&catOf(L)!=='M')continue;
    const k=catOf(L)+'|'+(L.n||'?')+'|'+unitOf(L);let o=g.get(k);if(!o){o={c:catOf(L),t:L.t,n:L.n||'?',u:unitOf(L),op:0,in:0,out:0,adj:0,amt:0};g.set(k,o)}
    const isMove=t.k==='이동입고'||t.k==='이동출고';
    if(t.d<start||t.k==='기초')o.op+=t.q;
    else if(wh==='all'&&isMove){}
    else if(t.k==='조정')o.adj+=t.q;
    else if(t.q>0)o.in+=t.q;else{o.out-=t.q;if(t.k==='출고')o.amt+=amtOf(t)}
  }
  return [...g.values()].map(o=>Object.assign(o,{cl:round2(o.op+o.in-o.out+o.adj),op:round2(o.op),in:round2(o.in),out:round2(o.out),adj:round2(o.adj)})).filter(o=>o.op||o.in||o.out||o.adj||o.cl).sort((a,b)=>(a.c+(a.t||'')+a.n)<(b.c+(b.t||'')+b.n)?-1:1);
}
function balancesAt(end){
  const b=new Map();for(const t of st.txs){if(t.vd||t.d>end||!WHN[t.w])continue;let s=b.get(t.l);if(!s){s={F:0,R:0,A:0};b.set(t.l,s)}s[t.w]+=t.q}
  const rows=[];
  for(const [id,s] of b){
    const L=st.lots.get(id)||{};const c=catOf(L);let F=round2(s.F),R=round2(s.R),A=round2(s.A),so='';
    if(c!=='M'){so=storeOf(L);const tot=round2(F+R+A);F=so==='F'?tot:0;R=so==='R'?tot:0;A=so==='A'?tot:0}
    if(!F&&!R&&!A)continue;
    rows.push({l:id,c,t:L.t||'',n:L.n||'',o:L.o||'',v:L.v||'',b:L.b||'',i:L.i||'',e:L.e||'',u:unitOf(L),p:L.p==null?null:L.p,s:so,F,R,A});
  }
  rows.sort((a,b)=>(a.c+a.t+a.n+a.e)<(b.c+b.t+b.n+b.e)?-1:1);return rows;
}
function renderReport(){
  const m=$('#main');const nd=noData();
  if(nd){m.innerHTML=ph('분석·마감','월별 출고금액과 수불부, 월 마감')+nd;return}
  const u=st.ui.report;const months=monthsList();if(!months.includes(u.ym))u.ym=months[0];
  if(!['all','F','R'].includes(u.wh))u.wh='all';const wh=st.ui.cat==='M'?u.wh:'all';
  const outs=monthOut(u.ym,wh);
  let amt=0,priced=0,kgo=0;for(const t of outs){const a=amtOf(t);if(a){amt+=a;priced++}kgo+=kgOut(t)}
  const prevAmt=monthOut(addMonths(u.ym,-1),wh).reduce((s,t)=>s+amtOf(t),0);
  const useAmt=amt>0;
  const six=[];for(let i=5;i>=0;i--){const mm=addMonths(u.ym,-i);const o=monthOut(mm,wh);six.push({m:mm,a:o.reduce((s,t)=>s+amtOf(t),0),kgq:o.reduce((s,t)=>s+kgOut(t),0)})}
  const sixAmt=six.some(x=>x.a>0);
  const sixMax=Math.max(1,...six.map(x=>sixAmt?x.a:x.kgq));
  const sixHtml=six.map(x=>{const v=sixAmt?x.a:x.kgq;return '<div class="brow'+(x.m===u.ym?'':' dim')+'"><span class="bl">'+ymLabel(x.m)+'</span><span class="bv">'+(v?(sixAmt?wonT(v):fq(v,'kg')):'-')+'</span><span class="bb"><i style="width:'+(v/sixMax*100).toFixed(1)+'%"></i></span></div>'}).join('');
  let chg='';if(useAmt&&prevAmt>0){const pct=(amt-prevAmt)/prevAmt*100;chg='<span class="chg '+(pct>=0?'pos':'neg')+'">지난달보다 '+Math.abs(pct).toFixed(1)+'% '+(pct>=0?'많음':'적음')+'</span>'}
  const head='<section class="card"><div class="headline"><span class="hl">'+ymLabel(u.ym)+' 출고금액</span><b>'+(useAmt?wonT(amt):'-')+'</b>'+chg+'</div>'+
    '<div class="kv" style="margin-top:12px"><div><b>'+outs.length+'건</b><span>출고</span></div><div><b>'+kg(kgo)+'</b><span>출고량 kg (kg 품목)</span></div><div><b>'+priced+'건</b><span>단가 있는 출고</span></div></div>'+
    (!useAmt?'<p class="note" style="margin:12px 0 0">'+(outs.length?'이 달 출고 '+outs.length+'건에 단가가 없어 금액을 계산하지 못했습니다. 아래 그래프는 출고량(kg)으로 보여 줍니다. 로트에 단가를 넣으면 지난 출고까지 금액이 다시 계산됩니다.':'이 달 출고 기록이 없습니다.')+'</p>'+(outs.length?'<div class="row needs-write" style="margin-top:10px"><button class="btn sm" data-act="noprice">단가 없는 로트 보기</button></div>':'')
      :(priced<outs.length?'<p class="small muted" style="margin:10px 0 0">단가 없는 출고 '+(outs.length-priced)+'건은 금액에서 빠졌습니다.</p>':''))+'</section>';
  const panel=(title,body)=>'<section class="card"><h2 class="sec">'+title+'</h2>'+body+'</section>';
  const byCat=groupOut(outs,(t,L)=>catOf(L)).map(o=>Object.assign(o,{label:cchip(o.k)+CATN[o.k],sub:useAmt&&o.kgq?fq(o.kgq,'kg'):''}));
  const byItem=groupOut(outs,(t,L)=>catOf(L)+'|'+(L.n||'?')+'|'+unitOf(L)).map(o=>Object.assign(o,{label:chipOf(o.L)+esc(o.L.n||'?'),sub:fq(o.q,o.u)+', '+o.n+'건'}));
  const byUse=groupOut(outs,t=>t.pr||'').map(o=>Object.assign(o,{label:esc(o.k),sub:(useAmt&&o.kgq?fq(o.kgq,'kg')+', ':'')+o.n+'건'}));
  const byDest=groupOut(outs,t=>t.to||'').map(o=>Object.assign(o,{label:esc(o.k),sub:o.n+'건'}));
  const metric=useAmt?'금액':'kg';
  const panels='<div class="panels">'+
    panel('최근 6개월 출고'+(sixAmt?'금액':'량')+'<small>'+(sixAmt?'원':'kg 품목')+'</small>',sixHtml)+
    (st.ui.cat==='all'?panel('구분별<small>'+metric+'</small>',barRows(byCat,useAmt,{limit:4})):'')+
    panel('품목별<small>'+metric+' 많은 순</small>',barRows(byItem,useAmt))+
    panel('생산품목·용도별<small>'+metric+'</small>',barRows(byUse,useAmt))+
    panel('출고처별<small>'+metric+'</small>',barRows(byDest,useAmt,{limit:6}))+'</div>';
  const rows=suBul(u.ym,wh);
  const kgRows=rows.filter(r=>r.u==='kg');
  const tot=kgRows.reduce((a,r)=>({op:a.op+r.op,in:a.in+r.in,out:a.out+r.out,cl:a.cl+r.cl}),{op:0,in:0,out:0,cl:0});
  const totAmt=rows.reduce((s,r)=>s+r.amt,0);
  const end=lastDay(u.ym);const c=st.closings.get(u.ym);const isPast=end<todayStr();
  const ct=c&&c.tot?WHS.filter(w=>c.tot[w]).map(w=>WHN[w]+' '+kg(c.tot[w])+' kg').join(', '):'';
  const closeHtml=c?'<span class="st done">'+ymLabel(u.ym)+' 마감 완료</span><span class="muted small">'+esc((c.at||'').slice(0,10))+(c.by?' '+esc(who(c.by)):'')+(ct?', 월말 원료육 '+esc(ct):'')+'</span>'+(st.canEdit?'<button class="btn sm danger needs-write" data-act="reopen">마감 취소</button>':'')
    :'<span class="st">'+ymLabel(u.ym)+' 마감 전</span><span class="muted small">'+(isPast?'마감하면 이 달 기록을 더 고칠 수 없고 월말 재고가 저장됩니다.':'이 달이 끝난 뒤 마감하세요.')+'</span>'+(st.db?'<button class="btn sm primary needs-write" data-act="closeMonth">마감하기</button>':'');
  m.innerHTML=ph('분석·마감','월별 출고금액과 수불부, 월 마감')+catBar()+'<div class="toolbar row" style="margin-bottom:12px"><select data-f="report.ym" aria-label="월" style="width:auto">'+months.map(x=>'<option value="'+x+'"'+(x===u.ym?' selected':'')+'>'+ymLabel(x)+'</option>').join('')+'</select>'+(st.ui.cat==='M'?seg('report.wh',[['all','전체'],['F','냉동고'],['R','냉장고']]):'')+
    '<button class="btn sm needs-dl" data-act="xSubul">'+IC.dl+'수불부 내려받기</button><button class="btn sm needs-dl" data-act="xMonthEnd">'+IC.dl+'월말 재고 내려받기</button></div>'+
    '<section class="card closebox" style="margin-bottom:12px">'+closeHtml+'</section>'+head+panels+
    '<div class="gap"></div><h2 class="sec">품목별 수불부<small>'+(wh==='all'&&(st.ui.cat==='all'||st.ui.cat==='M')?'해동·재냉동은 입고·출고에서 뺐습니다':'')+'</small></h2>'+
    '<div class="tbl-wrap tall"><table class="tbl"><thead><tr><th>품목</th><th style="text-align:left">단위</th><th>기초</th><th>입고</th><th>출고</th><th>기말</th><th>출고금액(원)</th></tr></thead><tbody>'+
    (rows.length?rows.map(r=>'<tr><td>'+(r.c==='M'&&r.t?mchip(r.t):cchip(r.c))+esc(r.n)+'</td><td class="uc">'+esc(r.u)+'</td><td>'+kg(r.op)+'</td><td class="pos">'+(r.in?kg(r.in):'')+'</td><td class="neg">'+(r.out?kg(r.out):'')+'</td><td><b>'+kg(r.cl)+'</b></td><td>'+(r.amt?won.format(Math.round(r.amt)):'')+'</td></tr>').join('')+
      '<tr class="total"><td>kg 품목 합계</td><td class="uc">kg</td><td>'+kg(tot.op)+'</td><td>'+kg(tot.in)+'</td><td>'+kg(tot.out)+'</td><td>'+kg(tot.cl)+'</td><td>'+(totAmt?won.format(Math.round(totAmt)):'')+'</td></tr>':'<tr><td colspan="7" class="empty">이 달의 수불 기록이 없습니다.</td></tr>')+
    '</tbody></table></div>';
}
async function closeMonth(){
  const ym=st.ui.report.ym;const end=lastDay(ym);
  const ok=await ask(ymLabel(ym)+' 마감',end>=todayStr()?'아직 이 달이 끝나지 않았습니다. 마감하면 '+esc(ymLabel(ym))+' 기록을 더 등록하거나 취소할 수 없습니다.':'월말 재고를 저장하고 '+esc(ymLabel(ym))+' 기록을 잠급니다.','','마감하기',false);
  if(ok==null)return;
  const rows=balancesAt(end);const tot={F:0,R:0,A:0};for(const r of rows)if(r.c==='M'&&r.u==='kg')for(const w of WHS)tot[w]+=r[w];for(const w of WHS)tot[w]=round2(tot[w]);
  try{await st.db.doc('closings/'+ym).set({ym,at:new Date().toISOString(),by:st.me||'',tot,rows});toast(ymLabel(ym)+' 마감했습니다')}catch(e){toast(errMsg(e))}
}
async function reopenMonth(){
  if(!st.canEdit)return toast('관리자만 마감을 취소할 수 있습니다.');
  const ym=st.ui.report.ym;const ok=await ask(ymLabel(ym)+' 마감을 취소할까요?','저장된 월말 재고가 지워지고 이 달의 기록을 다시 고칠 수 있게 됩니다.','','마감 취소');if(ok==null)return;
  try{await st.db.doc('closings/'+ym).delete();toast('마감을 취소했습니다')}catch(e){toast(errMsg(e))}
}

/* ---------- exports ---------- */
async function saveXlsx(filename,sheets){
  if(!st.dl){toast('이 화면에서는 파일을 저장할 수 없습니다');return}
  const X=window.XLSX;if(!X){toast('엑셀 기능을 준비하는 중입니다. 잠시 후 다시 눌러 주세요');return}
  const wb=X.utils.book_new();
  for(const s of sheets){const ws=X.utils.aoa_to_sheet(s.rows);ws['!cols']=s.rows[0].map((h,i)=>({wch:Math.min(40,Math.max(8,...s.rows.slice(0,200).map(r=>String(r[i]==null?'':r[i]).length*1.6)))}));X.utils.book_append_sheet(wb,ws,s.name)}
  const buf=X.write(wb,{bookType:'xlsx',type:'array'});
  try{await st.dl.save({filename,data:new Blob([buf])});toast('파일을 내려받았습니다')}catch(e){if(e&&e.code==='declined')return;if(e&&e.code==='host_unavailable'){toast('파일을 저장하지 못했습니다');return}toast('파일을 내려받지 못했습니다')}
}
const ML=L=>catOf(L)==='M'?(meatOf(L.t).label||''):'';
const catTag=()=>st.ui.cat==='all'?'':'_'+CATN[st.ui.cat];
function xStock(){
  const {arr,val,ws}=bStockData();if(!arr.length)return toast('다운로드할 재고가 없습니다.');const rows=[['구분','육류','품목명','원산지','업체명','브랜드','입고일','소비기한','남은 일수','보관','냉동고','냉장고','재고','단위','단가(원)','재고금액(원)']];
  for(const L of arr){const s=scopedRooms(L,ws),t=val(L),p=priceOf(L),isM=catOf(L)==='M';
    rows.push([CATN[catOf(L)],ML(L),L.n,L.o,L.v,L.b,L.i,L.e,dday(L.e),isM?ws.filter(w=>s[w]>0.004).map(w=>ROOM[w]).join(', '):WHN[storeOf(L)],isM&&ws.includes('F')?s.F:'',isM&&ws.includes('R')?s.R:'',t,unitOf(L),p||'',p?Math.round(t*p):''])}
  saveXlsx('재고'+catTag()+(stockRoom()?'_'+ROOM[stockRoom()]:'')+'_'+todayStr().replace(/-/g,'')+'.xlsx',[{name:'재고',rows}]);
}
function xLedger(){
  const u=st.ui.ledger;const rows=[['날짜','보관','종류','구분','육류','품목명','원산지','업체명','브랜드','입고일','소비기한','수량','단위','단가(원)','금액(원)','출고처','생산품목·용도','비고','작성자','상태']];
  for(const t of ledgerRows().slice().reverse()){const L=st.lots.get(t.l)||{};const a=(t.k==='입고'||t.k==='출고')?amtOf(t):0;rows.push([t.d,catOf(L)==='M'?(ROOM[t.w]||t.w):WHN[storeOf(L)],kindOf(t),CATN[catOf(L)],ML(L),L.n,L.o,L.v,L.b,L.i,L.e,round2(t.q),unitOf(L),priceOf(L)||'',a?Math.round(a):'',t.k==='출고'?(t.to||''):'',t.pr||'',t.nt||'',who(t.by),t.vd?'취소':''])}
  saveXlsx('입출고내역'+catTag()+'_'+(u.from||'처음')+'_'+(u.to||'끝')+'.xlsx',[{name:'입출고내역',rows}]);
}
function xSubul(){
  const u=st.ui.report;
  const mk=r=>{const rows=[['구분','육류','품목명','단위','기초','입고','출고','조정','기말','출고금액(원)']];r.forEach(x=>rows.push([CATN[x.c],x.c==='M'?meatOf(x.t).label:'',x.n,x.u,x.op,x.in,x.out,x.adj||'',x.cl,x.amt?Math.round(x.amt):'']));return rows};
  const sheets=[{name:'전체',rows:mk(suBul(u.ym,'all'))}];
  if(st.ui.cat==='all'||st.ui.cat==='M')sheets.push({name:'원료육 냉동고',rows:mk(suBul(u.ym,'F'))},{name:'원료육 냉장고',rows:mk(suBul(u.ym,'R'))});
  const outs=monthOut(u.ym,'all');const ar=[['날짜','보관','구분','품목명','업체명','수량','단위','단가(원)','출고금액(원)','출고처','생산품목·용도']];
  for(const t of outs){const L=st.lots.get(t.l)||{};const a=amtOf(t);ar.push([t.d,catOf(L)==='M'?ROOM[t.w]:WHN[storeOf(L)],CATN[catOf(L)],L.n,L.v,round2(-t.q),unitOf(L),priceOf(L)||'',a?Math.round(a):'',t.to||'',t.pr||''])}
  sheets.push({name:'출고금액',rows:ar});
  saveXlsx('수불부'+catTag()+'_'+u.ym+'.xlsx',sheets);
}
function xMonthEnd(){
  const ym=st.ui.report.ym,c0=st.ui.cat;const cl=st.closings.get(ym);
  const rows0=(cl&&Array.isArray(cl.rows)?cl.rows:balancesAt(lastDay(ym))).filter(r=>c0==='all'||(r.c||'M')===c0);
  const sheets=[];
  if(c0==='all'||c0==='M'){
    for(const w of ['F','R']){const rows=[['날짜','육류','품목명','원산지','업체명','브랜드','입고일','소비기한','재고','단위','단가(원)','재고금액(원)']];
      rows0.filter(r=>(r.c||'M')==='M'&&r[w]).forEach(r=>rows.push([lastDay(ym),meatOf(r.t).label,r.n,r.o,r.v,r.b,r.i,r.e,r[w],r.u||'kg',r.p||'',r.p?Math.round(r[w]*r.p):'']));
      sheets.push({name:'원료육 '+ROOM[w],rows})}
  }
  for(const c of ['P','S','K']){
    if(c0!=='all'&&c0!==c)continue;
    const rows=[['날짜','품목명','원산지','업체명','입고일','소비기한','보관방법','재고','단위','단가(원)','재고금액(원)']];
    rows0.filter(r=>r.c===c).forEach(r=>{const q=round2((r.F||0)+(r.R||0)+(r.A||0));const so=r.s||WHS.find(w=>r[w])||'A';rows.push([lastDay(ym),r.n,r.o,r.v,r.i,r.e,WHN[so],q,r.u||'',r.p||'',r.p?Math.round(q*r.p):''])});
    sheets.push({name:CATN[c],rows});
  }
  saveXlsx('월말재고'+catTag()+'_'+ym+(cl?'':'_마감전')+'.xlsx',sheets);
}
/* ---------- events ---------- */
document.addEventListener('click',ev=>{
  const a=ev.target.closest('[data-act]');
  if(!a){
    const txEl=ev.target.closest('[data-tx]');if(txEl){openTx(txEl.dataset.tx);return}
    const lotEl=ev.target.closest('[data-lot]');if(lotEl){ev.preventDefault();openLot(lotEl.dataset.lot);return}
    const itEl=ev.target.closest('[data-item]');if(itEl){openItem(itEl.dataset.item);return}
    const ptEl=ev.target.closest('[data-part]');if(ptEl){openPart(ptEl.dataset.part);return}
    const goEl=ev.target.closest('[data-go]');if(goEl)go(goEl.dataset.go);
    return;
  }
  const act=a.dataset.act,v=a.dataset.v;
  let e=st.ui.entry;
  switch(act){
    case'set':{setPath(a.dataset.k,v);const k=a.dataset.k;
      if(k.startsWith('report.'))renderReport();
      else if(k.startsWith('master.')){if(k==='master.tab')st.ui.master.q='';renderMaster()}
      else if(k.startsWith('entry.')){const L=st.lots.get(e.lot);if(e.mode!=='in'&&L&&(!pickable(L)||(e.mode!=='adj'&&!(availOf(L)>0.004))))e.lot='';e.err='';renderEntry()}
      break}
    case'cat':st.ui.cat=v;saveCat(v);st.ui.stock.limit=150;st.ui.ledger.limit=150;st.ui.stock.flag='';renderPage();break;
    case'mode':e=switchDraft(v);e.err='';{const L=st.lots.get(e.lot);if(L&&(!pickable(L)||(v!=='adj'&&v!=='in'&&!(availOf(L)>0.004))))e.lot=''}renderEntry();break;
    case'ecat':setEntryCat(v);e.err='';if(e.lot&&!pickable(st.lots.get(e.lot)))e.lot='';renderEntry();break;
    case'catStock':if(st.ui.cat===v){if(st.ui.route!=='stock')go('stock');break}st.ui.cat=v;saveCat(v);freshStock();saveRoom('all');Object.assign(st.ui.stock,{bv:'',bb:'',pg:1,mlim:50});go('stock');break;
    case'meat':e.inl.t=v;a.parentNode.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===a)));break;
    case'pick':e.lot=a.dataset.id;e.err='';clearErrs($('#entryForm'));updateEntry();{const q=$('[data-f="entry.q"]')||$('[data-f="entry.actual"]');if(q&&window.matchMedia('(min-width:760px)').matches)q.focus()}break;
    case'all':if(e.lot){e.q=String(availOf(st.lots.get(e.lot)));const q=$('[data-f="entry.q"]');if(q)q.value=e.q;updateQPrev()}break;
    case'useItem':useItem(a.dataset.id);break;
    case'itemFromEntry':openItem(null,{c:e.cat,n:(e.ipq||'').trim(),u:DEF_UNIT[e.cat]},true);break;
    case'clearItem':clearItem();break;
    case'flag':if(v)freshStock();st.ui.stock.flag=v||'';st.ui.stock.zero=false;st.ui.stock.limit=150;if(st.ui.route==='stock')renderStock();else go('stock');break;
    case'noprice':freshStock();st.ui.stock.flag='noprice';st.ui.stock.zero=true;go('stock');break;
    case'prodLots':freshStock();st.ui.stock.q=v;if(st.ui.route==='stock')renderStock();else go('stock');break;
    case'showZero':st.ui.stock.zero=true;renderStock();break;
    case'psel':{if(stockWide()){st.ui.stock.sel=v;updateStock()}else{st.sheet={prod:v};renderSheet()}break}
    case'pout':{const r=stockRows(null,true),p=groupProds(r.arr,r.val,r.ws).find(x=>x.k===v);if(!p)break;const L=p.lots.filter(x=>r.val(x)>0.004).sort((a,b)=>(a.e||'9999')<(b.e||'9999')?-1:1)[0];e=switchDraft('out');setEntryCat(p.c);if(L){e.lot=L.id;if(p.c==='M'){const s=stockOf(L.id);e.wh=r.ws.includes('F')&&s.F>0.004?'F':'R'}}e.err='';e.search='';closeSheet();if(location.hash==='#out')route();else location.hash='out';break}
    case'pledger':{const u=st.ui.ledger;u.q=v;u.f={};u.from='';u.to='';u.limit=150;closeSheet();go('ledger');break}
    case'ereset':Object.assign(e,{q:'',nt:'',actual:'',to:'',pr:'',lot:'',err:'',search:''});e.item='';e.ipq='';Object.assign(e.inl,{n:'',o:'',v:'',b:'',e:'',m:'',p:''});renderEntry();break;
    case'eto':{e.to=v;const el=$('[data-f="entry.to"]');if(el)el.value=v;document.querySelectorAll('.qchips button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));break}
    case'moremenu':moreMenu(true);break;
    case'tsel':{if(ledgerWide()){st.ui.ledger.sel=v;updateLedger()}else openTx(v);break}
    case'tclose':st.ui.ledger.sel=null;updateLedger();break;
    case'pshift':shiftPeriod(Number(v));break;
    case'moreclose':moreMenu(false);break;
    case'sview':{const u=st.ui.stock;u.view=v;saveView(v);u.limit=150;renderStock();break}
    case'pOpen':{const u=st.ui.stock,was=a.getAttribute('aria-expanded')==='true',foc=document.activeElement===a;if(was){u.open.delete(v);u.shut.add(v)}else{u.open.add(v);u.shut.delete(v)}updateStock();if(foc){const el=[...document.querySelectorAll('.prod')].find(x=>x.dataset.v===v);if(el)el.focus()}break}
    case'stockOpt':{const u=st.ui.stock;u.opt=!u.opt;const o=$('#stockOpt');if(o)o.classList.toggle('on',u.opt);a.setAttribute('aria-expanded',String(u.opt));break}
    case'sortReset':st.ui.stock.sort=stockRoom()==='R'?'thaw':'exp';renderStock();break;
    case'zeroOff':st.ui.stock.zero=false;renderStock();break;
    case'room':{const u=st.ui.stock;u.room=v;saveRoom(v);delete u.f.w;if(v==='R'&&u.sort==='exp')u.sort='thaw';else if(v!=='R'&&u.sort==='thaw')u.sort='exp';u.limit=150;renderStock();break}
    case'more':st.ui[a.dataset.k].limit+=300;if(a.dataset.k==='stock')updateStock();else updateLedger();break;
    case'openFilter':openFilter(v);break;
    case'fpKey':st.fp.key=v;st.fp.q='';renderFilter();break;
    case'fpNone':st.fp.draft[st.fp.key]=[];renderFilter();break;
    case'fpReset':st.fp.draft={};renderFilter();break;
    case'fpApply':{const P=st.fp,f={};for(const k in P.draft)if(P.draft[k]&&P.draft[k].length)f[k]=P.draft[k].slice();st.ui[P.scope].f=f;st.ui[P.scope].limit=150;popClose();if(P.scope==='stock')renderStock();else renderLedger();break}
    case'fcDel':delete st.ui[a.dataset.s].f[a.dataset.k];if(a.dataset.s==='stock')renderStock();else renderLedger();break;
    case'fcClear':st.ui[a.dataset.s].f={};if(a.dataset.s==='stock'){st.ui.stock.flag='';renderStock()}else renderLedger();break;
    case'popClose':popClose();break;
    case'openPeriod':openPeriod();break;
    case'pkY':st.pk.y+=Number(v);pkRefresh(false);break;
    case'pkQ':st.pk.s=a.dataset.s;st.pk.e=a.dataset.e;st.pk.v1=ymOf(st.pk.s);st.pk.v2=ymOf(st.pk.e);pkRefresh(true);break;
    case'pkTab':st.pk.tab=v;pkRefresh(false);break;
    case'pkNav':{const P=st.pk;if(a.dataset.w==='s')P.v1=addMonths(P.v1,Number(v));else P.v2=addMonths(P.v2,Number(v));pkRefresh(false);break}
    case'pkDay':{const P=st.pk,d=a.dataset.d;if(a.dataset.w==='s'){P.s=d;if(P.e<d){P.e=d;P.v2=ymOf(d)}P.tab='e'}else{P.e=d;if(P.s>d){P.s=d;P.v1=ymOf(d)}}pkRefresh(true);break}
    case'pkApply':{const P=st.pk;const rs=parseDateTxt($('#pkS').value),re=parseDateTxt($('#pkE').value);if(!rs.iso||!re.iso){$('#pkErr').textContent='시작일과 종료일을 확인하세요. 예: 11/20, 1120, 281120';break}if(rs.iso>re.iso){$('#pkErr').textContent='시작일이 종료일보다 늦습니다.';break}st.ui.ledger.from=rs.iso;st.ui.ledger.to=re.iso;st.ui.ledger.limit=150;popClose();renderLedger();break}
    case'void':voidTx(a.dataset.id);break;
    case'txLot':openLot(a.dataset.id);break;
    case'price':ev.stopPropagation();editPrice(a.dataset.id);break;
    case'closeSheet':closeSheet();break;
    case'lotGo':{const id=st.sheet&&st.sheet.id;if(!id)break;const L=st.lots.get(id);e=switchDraft(v);setEntryCat(catOf(L));e.lot=id;e.err='';e.search='';const s=stockOf(id);
      if(catOf(L)==='M'&&(v==='out'||v==='adj'))e.wh=st.ui.route==='stock'&&stockWs().length===1&&stockWs()[0]==='R'?'R':s.F>0.004?'F':(s.R>0.004?'R':'F');
      closeSheet();if(st.ui.route==='entry')renderEntry();else go('entry');break}
    case'lotEdit':{const L=st.lots.get(st.sheet.id);st.sheet.editing=true;st.sheet.form={c:catOf(L),t:L.t||'돈',n:L.n,o:L.o,v:L.v,b:L.b,i:L.i,m:L.m||'',e:L.e,u:unitOf(L),p:L.p,s:storeOf(L)};renderSheet();break}
    case'lotEditCancel':st.sheet.editing=false;renderSheet();break;
    case'lcat':syncLotForm();st.sheet.form.c=v;renderSheet();break;
    case'lmeat':syncLotForm();st.sheet.form.t=v;renderSheet();break;
    case'newItem':openItem(null);break;
    case'newPart':openPart(null);break;
    case'ifCat':syncItemForm();st.sheet.form.c=v;if(!st.sheet.form.u||st.sheet.form.c!=='M')st.sheet.form.u=st.sheet.form.u||DEF_UNIT[v];if(v==='M')st.sheet.form.u='kg';if(v==='M'&&st.sheet.form.w==='A')st.sheet.form.w='';renderSheet();break;
    case'ifMeat':syncItemForm();st.sheet.form.t=v;renderSheet();break;
    case'delMaster':delMaster(v);break;
    case'impPick':impPick(v);break;
    case'impRun':runImport();break;
    case'derive':st.imp={kind:v==='parts'?'partners':'items',recs:deriveRows(v==='parts'?'partners':'items'),source:'derive',mode:'upsert'};renderImport();break;
    case'expMaster':exportMaster();break;
    case'closeMonth':closeMonth();break;
    case'reopen':reopenMonth();break;
    case'xStock':xStock();break;case'xLedger':xLedger();break;case'xSubul':xSubul();break;case'xMonthEnd':xMonthEnd();break;
  }
});
document.addEventListener('keydown',ev=>{
  if(ev.key==='Enter'&&ev.target&&ev.target.dataset&&ev.target.dataset.f==='entry.ipq'){ev.preventDefault();const b=document.querySelector('#itemPick [data-act="useItem"]');if(b)useItem(b.dataset.id);return}
  if(ev.key==='Escape'){
    if($('#moreMenu .mm-panel')){moreMenu(false);return}
    if($('#modal').innerHTML)return;
    if($('#pop').innerHTML){popClose();return}
    if(st.sheet){closeSheet();return}
  }
  if((ev.key==='Enter'||ev.key===' ')&&ev.target&&ev.target.matches&&ev.target.matches('div[data-act="pOpen"],tr[data-act="tsel"]')){ev.preventDefault();ev.target.click();return}
  if((ev.key==='Enter'||ev.key===' ')&&ev.target&&ev.target.matches&&ev.target.matches('div[data-lot],tr[data-lot],div[data-tx],div[data-item],div[data-part],tr[data-item],tr[data-part]')){
    ev.preventDefault();const d=ev.target.dataset;if(d.tx)openTx(d.tx);else if(d.lot)openLot(d.lot);else if(d.item)openItem(d.item);else openPart(d.part);
  }
});
function onField(f,el,evType){
  if(f==='stock.room'){const u=st.ui.stock,v=u.room;saveRoom(v);delete u.f.w;if(v==='R'&&u.sort==='exp')u.sort='thaw';else if(v!=='R'&&u.sort==='thaw')u.sort='exp';u.limit=150;renderStock();return}
  if(f==='entry.ipq'){updateItemPick();return}
  if(f.startsWith('stock.')){st.ui.stock.limit=150;updateStock();return}
  if(f.startsWith('ledger.')){st.ui.ledger.limit=150;updateLedger();return}
  if(f.startsWith('master.')){updateMaster();return}
  if(f==='report.ym'){renderReport();return}
  if(f==='entry.search'){updateEntry();return}
  if(f==='entry.q'){updateQPrev();return}
  if(f==='entry.actual'){updateAdjPrev();return}
  if(f==='entry.inl.u'||f==='entry.inl.p'){updateEntry();return}
  if(f==='entry.inl.n'){if(evType==='change')onNameChange();else{updateSug();updateMatch()}return}
  if(f==='entry.inl.o'){updateSug();updateMatch();return}
  if(f.startsWith('entry.inl.'))updateMatch();
}
function clearFieldErr(el){const h=el.closest&&el.closest('.f.bad,.bfv.bad');if(h){h.classList.remove('bad');const m=h.querySelector(':scope>.ferr');if(m)m.remove()}}
function bind(ev){
  const el=ev.target;if(!el||!el.dataset)return;
  clearFieldErr(el);
  if(el.dataset.fpv!==undefined){const P=st.fp;if(!P||ev.type!=='change')return;const arr=P.draft[P.key]||(P.draft[P.key]=[]);const v=el.dataset.fpv;if(el.checked){if(!arr.includes(v))arr.push(v)}else{const i=arr.indexOf(v);if(i>=0)arr.splice(i,1)}const ff=$('#fpF');if(ff)ff.innerHTML=fpTabs(fpDefs());return}
  if(el.id==='fpQ'){if(st.fp){st.fp.q=el.value;renderFpList()}return}
  if(el.name==='impMode'){if(st.imp){st.imp.mode=el.value;renderImport()}return}
  if(el.dataset.pk&&ev.type==='change'){const P=st.pk,w=el.dataset.pk[0],part=el.dataset.pk[1];const key=w==='s'?'v1':'v2';const [y,m]=P[key].split('-');P[key]=part==='y'?el.value+'-'+m:y+'-'+pad(el.value);pkRefresh(false);return}
  if(el.classList.contains('dt')){
    dtHint(el);
    if(el.id==='pkS'||el.id==='pkE'){const r=parseDateTxt(el.value);if(r.iso&&st.pk){if(el.id==='pkS'){st.pk.s=r.iso;st.pk.v1=ymOf(r.iso)}else{st.pk.e=r.iso;st.pk.v2=ymOf(r.iso)}pkRefresh(false)}return}
    if(el.dataset.date){const r=parseDateTxt(el.value);setPath(el.dataset.date,r.iso||'');if(el.dataset.date==='entry.date'){const x=$('#entryForm [data-exp]');if(x)dtHint(x);updateMatch()}else updateMatch()}
    return;
  }
  const f=el.dataset.f;if(!f)return;const v=el.type==='checkbox'?el.checked:el.value;if(getPath(f)===v&&ev.type==='change'&&f!=='entry.inl.n')return;setPath(f,v);onField(f,el,ev.type);
}
document.addEventListener('input',bind);
document.addEventListener('change',bind);
document.addEventListener('focusout',ev=>{const el=ev.target;if(el&&el.classList&&el.classList.contains('dt')){const r=parseDateTxt(el.value);if(r.iso)el.value=(el.id==='pkS'||el.id==='pkE')?dLong(r.iso,true):dShort(r.iso)}});
document.addEventListener('submit',ev=>{ev.preventDefault();const id=ev.target.id;if(id==='entryForm')submitEntry();else if(id==='lotForm')saveLot();else if(id==='itemForm')saveItem();else if(id==='partForm')savePart()});
$('#impFile').addEventListener('change',ev=>{const f=ev.target.files&&ev.target.files[0];if(f)importFile(f)});
window.addEventListener('hashchange',route);

function loadRoom(){try{const v=localStorage.getItem('erpb.room');if(['all','F','R','A'].includes(v))return v}catch(e){}return 'all'}
function stockRoom(){const r=st.ui.stock.room;return (r==='F'||r==='R'||r==='A')?r:''}
function renderPage(){
  const r=st.ui.route;hiNav();
  if(r==='cal'||r==='tasks'){if(window.ERPCal)ERPCal.render(r);return}
  if(window.ERPCal)ERPCal.leave();
  if(r==='home')renderHome();else if(r==='stock')renderStock();else if(r==='entry')renderEntry();else if(r==='ledger')renderLedger();else if(r==='master')renderMaster();else renderReport();
  document.querySelectorAll('#main .dt').forEach(dtHint);
}
function route(){
  let hs=location.hash.replace(/^#/,'');let pp=hs.split('/');
  if(pp[0]==='tasks'){pp[0]='cal';hs=pp.join('/');try{history.replaceState(null,'','#'+hs)}catch(e){}}  /* 옛 #tasks 링크·알림은 캘린더로 (일정은 그대로 열립니다) */
  const h=hs.split('/')[0];let r=ROUTES.includes(h)?h:'home';const al=ALIAS[h];
  if(al){r=al[0];
    if(r==='entry'){let e=st.ui.entry,m=al[1];if(!(m==='thaw'&&(e.mode==='thaw'||e.mode==='refreeze'))&&e.mode!==m){e=switchDraft(m);e.err='';const L=st.lots.get(e.lot);if(L&&(!pickable(L)||(m!=='adj'&&m!=='in'&&!(availOf(L)>0.004))))e.lot=''}}
    else if(st.ui.master.tab!==al[1]){st.ui.master.tab=al[1];st.ui.master.q=''}}
  const changed=r!==st.ui.route||!!al;st.ui.route=r;moreMenu(false);renderPage();if(changed)window.scrollTo(0,0);
}
/* ---------- 1안 (박스히어로형) layout ---------- */
const i2=d=>'<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>';
const IC2={
  home:i2('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'),
  stock:i2('M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5'),
  in:i2('M12 3v11M7.5 9.5L12 14l4.5-4.5M4 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5'),
  out:i2('M12 14V3M7.5 7.5L12 3l4.5 4.5M4 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5'),
  move:i2('M4 8h15M15.5 4.5L19 8l-3.5 3.5M20 16H5M8.5 12.5L5 16l3.5 3.5'),
  adj:i2('M5 4v6M5 14v6M12 4v3M12 11v9M19 4v9M19 17v3M3 10h4M10 7h4M17 13h4'),
  ledger:i2('M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01'),
  report:i2('M4 20V10M10 20V4M16 20v-7M21 20H3'),
  items:i2('M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4zM3.5 7.5L12 11.5l8.5-4M12 11.5v9'),
  parts:i2('M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7'),
  dots:i2('M5 12h.01M12 12h.01M19 12h.01'),
  plus:i2('M12 5v14M5 12h14'),
  search:i2('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4'),
  pin:i2('M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'),
  sort:i2('M8 4v16M4.5 16.5L8 20l3.5-3.5M16 20V4M12.5 7.5L16 4l3.5 3.5'),
  dl:i2('M12 4v11M7 10l5 5 5-5M5 20h14'),
  frz:i2('M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 6l2.5-1.5M9.5 19.5L12 18l2.5 1.5'),
  drop:i2('M12 3.5s6 6.4 6 10.8a6 6 0 0 1-12 0c0-4.4 6-10.8 6-10.8z'),
  shelf:i2('M3 10.5L12 4l9 6.5V20H3zM7.5 20v-5.5h9V20M7.5 17.2h9'),
  person:i2('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0'),
  chev:i2('M9 6l6 6-6 6'),
  x:i2('M6 6l12 12M18 6L6 18')
};
const ALIAS={in:['entry','in'],out:['entry','out'],move:['entry','thaw'],adj:['entry','adj'],items:['master','items'],parts:['master','parts']};
function navKey(){const r=st.ui.route;if(r==='entry'){const m=st.ui.entry.mode;return m==='thaw'||m==='refreeze'?'move':m}if(r==='master')return st.ui.master.tab==='parts'?'parts':'items';return r}
function hiNav(){
  const k=navKey(),r=st.ui.route;
  document.querySelectorAll('.nav a[data-r]').forEach(a=>{if(a.dataset.r===k)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  document.querySelectorAll('.tabbar [data-r]').forEach(a=>{const on=a.dataset.r==='entry'?r==='entry':a.dataset.r==='more'?(r==='report'||r==='master'):a.dataset.r===r;if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
}
function syncHash(){const k=navKey();if(location.hash.replace(/^#/,'')!==k){try{history.replaceState(null,'','#'+k)}catch(e){}}hiNav()}
function todayLabel(){const d=new Date();return todayStr().replace(/-/g,'.')+' ('+WD[d.getDay()]+')'}
function ph(title,sub,acts){
  const n=window.__erpPending||0;
  return '<header class="ph"><div class="ph-brand"><img src="assets/logo.png" alt=""><span>MirstarFood ERP · '+esc(todayLabel())+'</span>'+
    '<button type="button" class="ph-acct" data-acct aria-label="내 계정">'+IC2.person+'<span class="acct-badge"'+(n?'':' hidden')+'>'+n+'</span></button></div>'+
    '<div class="ph-row"><div class="ph-t"><h1>'+esc(title)+'</h1>'+(sub?'<p>'+sub+'</p>':'')+'</div>'+(acts?'<div class="ph-a">'+acts+'</div>':'')+'</div></header>';
}
function moreMenu(open){
  let el=$('#moreMenu');
  if(!open){if(el)el.innerHTML='';return}
  if(!el){el=document.createElement('div');el.id='moreMenu';document.body.appendChild(el)}
  const L=(h,ic,t)=>'<a href="#'+h+'">'+ic+'<span>'+t+'</span>'+IC2.chev+'</a>';
  el.innerHTML='<div class="mm-bd" data-act="moreclose"></div><div class="mm-panel" role="dialog" aria-modal="true" aria-label="더보기">'+
    '<div class="mm-h"><b>더보기</b><button type="button" class="mm-x" data-act="moreclose" aria-label="닫기">'+IC2.x+'</button></div>'+
    '<div class="mm-sec">입출고</div>'+L('out',IC2.out,'출고')+L('move',IC2.move,'이동 · 해동/재냉동')+L('adj',IC2.adj,'재고 조정')+L('report',IC2.report,'분석·마감')+
    '<div class="mm-sec">데이터 관리</div>'+L('items',IC2.items,'품목관리')+L('parts',IC2.parts,'거래처관리')+
    '<div class="mm-sec">계정</div><button type="button" data-acct>'+IC2.person+'<span>내 계정</span>'+IC2.chev+'</button></div>';
}

/* category tabs (underline) */
function catBar(){
  const cnt={all:0,M:0,P:0,S:0,K:0};
  for(const L of st.lots.values()){if(totOf(L.id)>0.004){cnt.all++;cnt[catOf(L)]=(cnt[catOf(L)]||0)+1}}
  return '<nav class="ctabs" aria-label="구분">'+[['all','전체']].concat(CATS.map(c=>[c.k,c.label])).map(([k,l])=>
    '<button type="button" data-act="cat" data-v="'+k+'" aria-pressed="'+(st.ui.cat===k)+'">'+l+'<span>'+cnt[k]+'</span></button>').join('')+'</nav>';
}
function tileOf(c,t){
  if(c==='M'&&t){const m=meatOf(t);return '<span class="tile mt-'+m.cls+'" aria-hidden="true">'+esc(m.label)+'</span>'}
  return '<span class="tile ct-'+c+'" aria-hidden="true">'+esc((CATN[c]||'').slice(0,2))+'</span>';
}
function dd2(e){const d=dday(e);if(d==null)return '';return '<span class="dd2 '+expCls(d)+'">'+ddText(d)+'</span>'}
function sq(v,u){return (v<0?'−':'+')+kg(Math.abs(v))+' '+esc(u||'kg')}
function txLine(t,withDate){
  const L=st.lots.get(t.l)||{n:'?'},k=kindOf(t),ww=whOfTx(t,L);
  const tm=t.at&&t.by&&t.by!=='import'?new Date(t.at).toTimeString().slice(0,5):'';
  const bits=[withDate?fd(t.d):tm,WHN[ww]||'',t.k==='출고'?t.to:'',t.pr,who(t.by)].filter(Boolean);
  return '<button type="button" class="rrow'+(t.vd?' void':'')+'" data-tx="'+esc(t.id)+'"><span class="rk '+kcls(k)+'">'+esc(k)+'</span><span class="rt"><b>'+esc(L.n)+'</b><small>'+esc(bits.join(' · '))+'</small></span><span class="rq '+(t.q>0?'pos':'neg')+'">'+sq(t.q,unitOf(L))+'</span></button>';
}

/* ---------- 대시보드 ---------- */
function d1Room(w){
  const d=roomData(w),cls=MEATS.map(x=>x.cls).concat(d.byMeat.other?['other']:[]);
  const bar=d.kg>0?cls.filter(c=>d.byMeat[c]).map(c=>'<i class="bg-'+c+'" style="width:'+(d.byMeat[c]/d.kg*100).toFixed(2)+'%"></i>').join(''):'';
  const ic=w==='F'?IC2.frz:w==='R'?IC2.drop:IC2.shelf;
  return '<section class="dc" aria-label="원료육 '+ROOM[w]+'"><div class="dh"><span class="dic '+w+'">'+ic+'</span><h2>원료육 · '+ROOM[w]+'</h2><span class="dm">로트 '+d.n+'개</span></div>'+
    '<div class="dbig"><b>'+kg(d.kg)+'</b><span>kg</span></div><div class="dbar">'+bar+'</div>'+
    '<div class="dleg">'+MEATS.map(x=>'<div><span><i class="bg-'+x.cls+'"></i>'+x.label+'</span><b>'+kg(d.byMeat[x.cls]||0)+'</b></div>').join('')+'</div>'+
    (d.nonKg?'<p class="dnote">kg가 아닌 단위 품목 '+d.nonKg+'종은 합계에서 뺐습니다</p>':'')+
    '<div class="dfoot"><span>이번 달 들어온 양 <b>'+kg(d.mi)+'</b> kg</span><span>나간 양 <b>'+kg(d.mo)+'</b> kg</span></div></section>';
}
function d1Cat(c){
  const lots=[...st.lots.values()].filter(L=>!L._missing&&catOf(L)===c&&totOf(L.id)>0.004);
  const g=new Map();let np=0;
  for(const L of lots){const so=storeOf(L),k=L.n+'|'+unitOf(L);const o=g.get(k)||{n:L.n,u:unitOf(L),q:0,s:so};o.q+=totOf(L.id);g.set(k,o);if(!priceOf(L))np++}
  const items=[...g.values()].sort((a,b)=>b.q-a.q),top=items.slice(0,4);
  return '<section class="dc" aria-label="'+CATN[c]+' 재고"><div class="dh"><h2>'+CATN[c]+'</h2><span class="dm">품목 '+items.length+'종 · 로트 '+lots.length+'개</span><button type="button" class="dlink" data-act="catStock" data-v="'+c+'">전체 보기</button></div>'+
    (top.length?'<div class="drows">'+top.map(it=>'<button type="button" class="drow" data-act="prodLots" data-v="'+esc(it.n)+'"><span class="wh wh-'+it.s+'">'+WHN[it.s]+'</span><b>'+esc(it.n)+'</b><span class="dq">'+kg(it.q)+' <small>'+esc(it.u)+'</small></span></button>').join('')+'</div>':'<p class="dempty">재고가 없습니다.</p>')+
    (np?'<div class="dfoot"><span>단가 없는 로트 '+np+'개</span><button type="button" class="b1 sm needs-write" data-act="flag" data-v="noprice">단가 넣기</button></div>':'')+'</section>';
}
function renderHome(){
  const m=$('#main'),T=todayStr();
  const head=ph('대시보드',esc(todayLabel())+' 기준 · 원료육 합계는 kg 단위','<a class="b1 needs-write" href="#in">'+IC2.in+'입고</a><a class="b1 p needs-write" href="#out">'+IC2.out+'출고</a>');
  const nd=noData();if(nd){m.innerHTML=head+nd;return}
  if(!st.txs.length&&!st.lots.size){m.innerHTML=head+'<section class="dc dfirst"><h2>아직 등록된 재고가 없습니다</h2><p>첫 입고를 등록하면 대시보드가 채워집니다.</p><a class="b1 p needs-write" href="#in">'+IC2.in+'첫 입고등록하기</a></section>';return}
  const cat=st.ui.cat;let h=catBar();
  if(cat==='all'||cat==='M'){const ws=['F','R'];if(roomData('A').n)ws.push('A');h+='<div class="dgrid g2">'+ws.map(d1Room).join('')+'</div>'}
  const cc=cat==='all'?['P','S','K']:(cat==='M'?[]:[cat]);
  if(cc.length)h+='<div class="dgrid g3">'+cc.map(d1Cat).join('')+'</div>';
  const live=[...st.lots.values()].filter(L=>!L._missing&&inCat(L)&&totOf(L.id)>0.004);
  const grp=f=>{const a=live.filter(f);return {n:a.length,q:a.filter(L=>unitOf(L)==='kg').reduce((s,L)=>s+totOf(L.id),0)}};
  const over=grp(L=>{const d=dday(L.e);return d!=null&&d<0}),soon=grp(L=>{const d=dday(L.e);return d!=null&&d>=0&&d<=90}),mid=grp(L=>{const d=dday(L.e);return d!=null&&d>90&&d<=180});
  const old=grp(L=>{const a=dayNum(L.i);return a!=null&&dayNum(T)-a>180}),nov=grp(L=>!L.v);
  const al=(key,cls,title,sub,g)=>g.n?'<button type="button" class="arow" data-act="flag" data-v="'+key+'"><i class="ad '+cls+'"></i><span class="at"><b>'+title+'</b><small>'+sub+'</small></span><span class="an">로트 '+g.n+'개'+(g.q?'<small>'+kg(g.q)+' kg</small>':'')+'</span></button>':'';
  let alerts=al('over','over','소비기한 지남','폐기 또는 반품 여부 확인',over)+al('soon','soon','소비기한 90일 이내','먼저 출고하세요',soon)+al('mid','mid','소비기한 91~180일','다음 사용 계획에 넣으세요',mid)+al('old','info','입고 후 6개월 넘은 재고','오래 보관 중인 로트',old)+al('novendor','info','업체명 빠진 로트','로트 정보를 채워 주세요',nov);
  if(!alerts)alerts='<p class="dempty">확인할 항목이 없습니다.</p>';
  const onlyM=cat==='all';
  const pg=new Map();
  for(const L of live){if(onlyM&&catOf(L)!=='M')continue;const k=catOf(L)+'|'+L.n+'|'+unitOf(L);let o=pg.get(k);if(!o){o={c:catOf(L),t:L.t,n:L.n,o:new Set(),u:unitOf(L),F:0,R:0,A:0};pg.set(k,o)}if(L.o)o.o.add(L.o);const s=lotStock(L);o.F+=s.F;o.R+=s.R;o.A+=s.A}
  const topP=[...pg.values()].sort((a,b)=>(b.F+b.R+b.A)-(a.F+a.R+a.A)).slice(0,8);
  const whCell=p=>WHS.filter(w=>round2(p[w])).map(w=>'<span class="rd '+w+'"><i></i>'+WHN[w]+' '+kg(p[w])+'</span>').join('');
  const prodCard='<section class="dc"><div class="dh"><h2>'+(onlyM?'원료육':CATN[cat])+' 품목별 재고</h2><a class="dlink" href="#stock">재고현황</a></div>'+
    (topP.length?'<table class="dtab"><thead><tr><th>품목, 보관</th><th class="r">합계</th></tr></thead><tbody>'+
    topP.map(p=>'<tr><td><button type="button" class="dprod" data-act="prodLots" data-v="'+esc(p.n)+'">'+tileOf(p.c,p.t)+'<span><b>'+esc(p.n)+'</b><small>'+esc([...p.o].join(', '))+'</small></span></button><div class="rds">'+whCell(p)+'</div></td><td class="r"><b>'+kg(p.F+p.R+p.A)+'</b> <small>'+esc(p.u)+'</small></td></tr>').join('')+'</tbody></table>':'<p class="dempty">재고가 없습니다.</p>')+'</section>';
  const todays=st.txs.filter(t=>!t.vd&&t.d===T&&t.k!=='기초'&&inCat(st.lots.get(t.l)||{}));
  const tin=todays.filter(t=>t.k==='입고').length,tout=todays.filter(t=>t.k==='출고').length,tmv=todays.filter(t=>t.k==='이동출고').length;
  const recent=st.txs.filter(t=>t.k!=='기초'&&t.k!=='이동출고'&&inCat(st.lots.get(t.l)||{})).slice().sort((a,b)=>((b.at||'')+b.d)>((a.at||'')+a.d)?1:-1).slice(0,6);
  const todayCard='<section class="dc"><div class="dh"><h2>오늘</h2></div><div class="dkv"><div><b>'+tin+'</b><span>입고 건</span></div><div><b>'+tout+'</b><span>출고 건</span></div><div><b>'+tmv+'</b><span>해동·재냉동 건</span></div></div>'+
    '<div class="dh dh2"><h2>최근 기록</h2><a class="dlink" href="#ledger">전체 내역</a></div>'+(recent.length?recent.map(t=>txLine(t,false)).join(''):'<p class="dempty">기록이 없습니다.</p>')+'</section>';
  h+='<div class="dgrid g3b"><section class="dc"><div class="dh"><h2>확인할 재고</h2></div>'+alerts+'</section>'+prodCard+todayCard+'</div>';
  m.innerHTML=head+h;
}

/* ---------- 재고현황 ---------- */
function stockWide(){return window.matchMedia('(min-width:1100px)').matches}
function prodRow(p){
  const og=[...p.org.keys()],orgTxt=og.length===1?' <span class="o">· '+esc(og[0])+'</span>':(og.length>1?' <span class="o">· 원산지 '+og.length+'곳</span>':'');
  const vs=uniq(p.lots.map(L=>L.v||'')),vtxt=vs.length===1?vs[0]:(vs.length>1?vs[0]+' 외 '+(vs.length-1):'업체 미기재');
  const rooms=WHS.filter(w=>round2(p.w[w])>0).map(w=>'<span class="rd '+w+'"><i></i>'+WHN[w]+' '+kg(p.w[w])+'</span>').join('');
  const ch=stockRoom()==='R'&&p.ch?chillTag(p.ch):'';
  return '<button type="button" class="prow" data-act="psel" data-v="'+esc(p.k)+'" aria-pressed="'+(st.ui.stock.sel===p.k)+'">'+tileOf(p.c,p.L.t)+
    '<span class="pm"><b>'+esc(p.L.n)+orgTxt+'</b><small>'+esc(vtxt)+' · 로트 '+p.lots.length+(p.e?' · 소비 '+fd(p.e):'')+' '+(p.e?dd2(p.e):'')+ch+'</small></span>'+
    '<span class="pq"><b>'+kg(p.q)+'<small>'+esc(p.u)+'</small></b><span class="rds">'+rooms+'</span></span></button>';
}
function lotRow1(L,v){
  const s=lotStock(L),rooms=WHS.filter(w=>s[w]>0.004).map(w=>'<span class="rd '+w+'"><i></i>'+WHN[w]+' '+kg(s[w])+'</span>').join('');
  const ch=stockRoom()==='R'&&catOf(L)==='M'?chillTag(L):'';
  return '<div class="prow" role="button" tabindex="0" data-lot="'+esc(L.id)+'">'+tileOf(catOf(L),L.t)+
    '<span class="pm"><b>'+esc(L.n)+(L.o?' <span class="o">· '+esc(L.o)+'</span>':'')+'</b><small>'+esc(L.v||'업체 미기재')+' · 입고 '+fd(L.i)+(L.e?' · 소비 '+fd(L.e):'')+' '+(L.e?dd2(L.e):'')+ch+'</small></span>'+
    '<span class="pq"><b>'+kg(v)+'<small>'+esc(unitOf(L))+'</small></b><span class="rds">'+rooms+'</span></span></div>';
}
function prodDetail(p,val,inSheet){
  const c=p.c,isM=c==='M',og=[...p.org.keys()];
  const sub=[CATN[c],isM?meatOf(p.L.t).label:'',og.join(', ')].filter(Boolean).join(' · ');
  const ws=isM?['F','R'].concat(p.w.A>0.004?['A']:[]):WHS.filter(w=>round2(p.w[w])>0);
  const stats=ws.map(w=>'<div class="pst '+w+'"><span>'+(isM?ROOM[w]:WHN[w]+' 보관')+'</span><b>'+kg(p.w[w])+'<small>'+esc(p.u)+'</small></b></div>').join('');
  const avg=p.q>0&&p.m>0&&p.lots.every(L=>priceOf(L))?p.m/p.q:0;
  const lots=p.lots.slice().sort((a,b)=>(a.e||'9999')<(b.e||'9999')?-1:(a.e||'9999')>(b.e||'9999')?1:0);
  const ids=new Set(p.lots.map(L=>L.id));
  const hist=st.txs.filter(t=>ids.has(t.l)&&!t.vd&&t.k!=='기초'&&t.k!=='이동출고').slice(-6).reverse();
  const head=inSheet?'':'<div class="pd-h">'+tileOf(c,p.L.t)+'<div class="pd-t"><h2>'+esc(p.L.n)+'</h2><span>'+esc(sub)+'</span></div><button type="button" class="b1 sm needs-write" data-act="pout" data-v="'+esc(p.k)+'">'+IC2.out+'출고</button></div>';
  return head+'<div class="pd-stats">'+stats+'</div>'+(p.m>0?'<p class="pd-money">재고금액 '+wonT(p.m)+(avg?' · 평균 단가 '+won.format(Math.round(avg))+'원/'+esc(p.u):'')+'</p>':'')+
    '<section class="pd-sec"><h3>로트 '+lots.length+'개 <small>소비기한 빠른 순</small></h3><table class="pd-tab"><thead><tr><th>입고일</th><th>업체</th><th>소비기한</th><th class="r">재고</th></tr></thead><tbody>'+
    lots.map(L=>{const s=lotStock(L),has=WHS.filter(w=>s[w]>0.004);return '<tr data-lot="'+esc(L.id)+'" tabindex="0"><td>'+fd(L.i)+'</td><td>'+esc(L.v||'-')+'<small>'+esc([L.o,L.b].filter(Boolean).join(' · '))+'</small></td><td>'+(L.e?fd(L.e)+' '+dd2(L.e):'<span class="muted">없음</span>')+'</td><td class="r"><b>'+kg(val(L))+'</b><small>'+has.map(w=>WHN[w]).join('·')+'</small></td></tr>'}).join('')+'</tbody></table></section>'+
    '<section class="pd-sec"><h3>최근 이력 <button type="button" class="dlink" data-act="pledger" data-v="'+esc(p.L.n)+'">전체</button></h3>'+(hist.length?hist.map(t=>txLine(t,true)).join(''):'<p class="dempty">이력이 없습니다.</p>')+'</section>';
}
function prodSheet(){
  const {arr,val,ws}=stockRows(null,true);const p=groupProds(arr,val,ws).find(x=>x.k===st.sheet.prod);
  if(!p)return '';
  const og=[...p.org.keys()],sub=[CATN[p.c],p.c==='M'?meatOf(p.L.t).label:'',og.join(', ')].filter(Boolean).join(' · ');
  return sheetWrap(esc(p.L.n),esc(sub),tileOf(p.c,p.L.t),'<div class="row" style="margin-bottom:12px"><button type="button" class="b1 p needs-write" data-act="pout" data-v="'+esc(p.k)+'">'+IC2.out+'출고</button></div>'+prodDetail(p,val,true));
}
function renderStock(){
  const u=st.ui.stock;
  if(!['exp','name','qty','in','val','thaw'].includes(u.sort))u.sort='exp';
  if(stockRoom())delete u.f.w;
  const opts=[['exp','소비기한 빠른 순'],['name','품목명 순'],['qty','재고 많은 순'],['in','최근 입고 순'],['val','재고금액 순'],['thaw','해동 오래된 순']];
  $('#main').innerHTML=ph('재고현황',stockWide()?'상품을 고르면 오른쪽에 로트와 이력이 보입니다':'상품을 누르면 로트와 이력이 보입니다','<button type="button" class="b1 needs-dl" data-act="xStock">'+IC2.dl+'엑셀 다운로드</button>')+
    '<div class="tb1">'+
      '<label class="b1 sel">'+IC2.pin+'<select data-f="stock.room" aria-label="위치"><option value="all">모든 위치</option><option value="F">냉동</option><option value="R">냉장</option><option value="A">실온</option></select></label>'+
      '<label class="srch">'+IC2.search+'<input type="search" data-f="stock.q" placeholder="품목명, 업체, 원산지, 브랜드 검색" value="'+esc(u.q)+'" aria-label="검색"></label>'+
      filterBtn('stock')+
      '<label class="b1 sel">'+IC2.sort+'<select data-f="stock.sort" aria-label="정렬">'+opts.map(o=>'<option value="'+o[0]+'">'+o[1]+'</option>').join('')+'</select></label>'+
      '<label class="chk2"><input type="checkbox" data-f="stock.zero"'+(u.zero?' checked':'')+'>재고 0 포함</label>'+
      '<span class="grow"></span>'+viewSeg()+'</div>'+
    catBar()+'<div class="chips" id="stockChips"></div><div id="stockBody"></div>';
  $('[data-f="stock.sort"]').value=u.sort;$('[data-f="stock.room"]').value=stockRoom()||'all';
  updateStock();
}
function updateStock(){
  const box=$('#stockBody');if(!box)return;
  const ch=$('#stockChips');if(ch)ch.innerHTML=chipsHtml('stock');
  const nd=noData();if(nd){box.innerHTML=nd;return}
  const u=st.ui.stock;const {arr,val,ws}=stockRows();const prods=u.view==='prod'?groupProds(arr,val,ws):null;
  const kgw={F:0,R:0,A:0};let money=0;
  for(const L of arr){const s=lotStock(L);if(catOf(L)==='M'&&unitOf(L)==='kg')for(const w of ws)kgw[w]+=s[w];money+=val(L)*priceOf(L)}
  let sum='<div class="sum1">'+(prods?'<span>상품 <b>'+prods.length+'</b>종</span>':'')+'<span>로트 <b>'+arr.length+'</b>개</span>'+ws.filter(w=>round2(kgw[w])).map(w=>'<span>원료육 '+WHN[w]+' <b>'+kg(kgw[w])+'</b>kg</span>').join('')+(money?'<span>재고금액 <b>'+won.format(Math.round(money))+'</b>원</span>':'')+'</div>';
  const hid=u.q.trim()&&!u.zero?stockRows(null,true).arr.length-arr.length:0;
  if(hid)sum=sum.replace(/<\/div>$/,'<button type="button" class="dlink" data-act="showZero">재고가 0인 로트 '+hid+'개도 검색됩니다. 같이 보기</button></div>');
  if(!arr.length){box.innerHTML=sum+'<div class="stk-body"><p class="dempty pad">'+(hid?'지금 재고가 있는 로트 중에는 없습니다.':(stockRoom()&&!u.q.trim()&&!u.flag&&!fCount('stock')?ROOM[stockRoom()]+'에 재고가 없습니다.':'조건에 맞는 재고가 없습니다.'))+'</p></div>';return}
  if(prods){
    const wide=stockWide();
    if(wide&&!prods.some(p=>p.k===u.sel))u.sel=prods[0].k;
    const shown=prods.slice(0,u.limit),selP=wide?prods.find(p=>p.k===u.sel):null;
    box.innerHTML=sum+'<div class="stk-body"><div class="plist">'+shown.map(prodRow).join('')+
      (prods.length>shown.length?'<button type="button" class="more1" data-act="more" data-k="stock">'+(prods.length-shown.length)+'종 더 보기</button>':'')+'</div>'+
      (selP?'<aside class="pdet" aria-label="상품 상세">'+prodDetail(selP,val,false)+'</aside>':'')+'</div>';
    return;
  }
  const shown=arr.slice(0,u.limit);
  box.innerHTML=sum+'<div class="stk-body"><div class="plist">'+shown.map(L=>lotRow1(L,val(L))).join('')+
    (arr.length>shown.length?'<button type="button" class="more1" data-act="more" data-k="stock">'+(arr.length-shown.length)+'개 더 보기</button>':'')+'</div></div>';
}
let wideWas=null;
window.addEventListener('resize',()=>{const w=stockWide();if(wideWas!==null&&w!==wideWas&&st.ui.route==='stock')renderStock();wideWas=w});

/* ---------- 입고·출고·이동·조정 ---------- */
function cntItems(c){let n=0;for(const it of st.items.values())if(!it.off&&it.c===c)n++;return n}
function updateItemPick(){
  const box=$('#itemPick');if(!box)return;const e=st.ui.entry,q=e.ipq||'';
  const list=[...st.items.values()].filter(it=>!it.off&&it.c===e.cat&&qMatch([it.n,it.o,it.v,it.code],q)).sort((a,b)=>a.n<b.n?-1:a.n>b.n?1:((a.o||'')<(b.o||'')?-1:1));
  box.innerHTML=list.length?list.slice(0,200).map(it=>'<button type="button" class="ip" data-act="useItem" data-id="'+esc(it.id)+'" aria-pressed="'+(e.inl.n===it.n&&(e.inl.o||'')===(it.o||''))+'">'+tileOf(it.c,it.t)+'<span><b>'+esc(it.n)+'</b><small>'+esc([it.o,it.v,it.p?won.format(it.p)+'원':''].filter(Boolean).join(' · '))+'</small></span></button>').join(''):
    '<p class="dempty">'+(q?'검색 결과가 없습니다.':CATN[e.cat]+' 품목이 아직 없습니다. <a href="#items">품목관리</a>에서 등록하면 여기서 고를 수 있어요.')+'</p>';
}
function renderEntry(){
  const e=st.ui.entry,m=$('#main');
  if(e.cat==='M'&&e.wh==='A')e.wh='F';
  syncHash();
  const moving=e.mode==='thaw'||e.mode==='refreeze';
  const TT={in:['입고','들어온 원료·제품을 로트 단위로 등록합니다'],out:['출고','소비기한이 빠른 로트부터 보여 줍니다'],thaw:['이동 · 해동/재냉동','원료육을 냉동고와 냉장고 사이에서 옮깁니다'],refreeze:['이동 · 해동/재냉동','원료육을 냉동고와 냉장고 사이에서 옮깁니다'],adj:['재고 조정','실제로 잰 수량으로 장부 재고를 맞춥니다']}[e.mode];
  const sw=e.mode==='in'?'<a class="b1" href="#out">'+IC2.out+'출고로 전환</a>':e.mode==='out'?'<a class="b1" href="#in">'+IC2.in+'입고로 전환</a>':'';
  let h=ph(TT[0],TT[1],sw);
  const nd=noData();if(nd){m.innerHTML=h+nd;return}
  if(st.canWrite===false){m.innerHTML=h+'<section class="dc"><p class="dempty">보기 전용 권한이라 등록할 수 없습니다.</p></section>';return}
  h+='<div class="e-modes" role="group" aria-label="등록 종류">'+[['in','입고'],['out','출고'],['thaw','이동'],['adj','조정']].map(o=>'<button type="button" data-act="mode" data-v="'+o[0]+'" aria-pressed="'+(e.mode===o[0]||(o[0]==='thaw'&&moving))+'">'+o[1]+'</button>').join('')+'</div>';
  if(moving)h+='<div class="mv-dir" role="group" aria-label="이동 방향"><button type="button" data-act="mode" data-v="thaw" aria-pressed="'+(e.mode==='thaw')+'"><b>해동</b><span>냉동고 → 냉장고</span></button><button type="button" data-act="mode" data-v="refreeze" aria-pressed="'+(e.mode==='refreeze')+'"><b>재냉동</b><span>냉장고 → 냉동고</span></button></div>';
  else if(e.mode!=='in')h+='<nav class="ctabs" aria-label="구분">'+CATS.map(x=>'<button type="button" data-act="ecat" data-v="'+x.k+'" aria-pressed="'+(e.cat===x.k)+'">'+x.label+'</button>').join('')+'</nav>';
  let left;
  if(e.mode==='in'){
    left='<aside class="e-side" aria-label="품목 선택"><div class="es-h"><h2>품목</h2><a class="dlink" href="#items">품목관리</a></div>'+
      '<label class="srch">'+IC2.search+'<input type="search" data-f="entry.ipq" value="'+esc(e.ipq||'')+'" placeholder="품목명, 원산지 검색" aria-label="품목 검색"></label>'+
      '<div class="es-cats" role="group" aria-label="구분">'+CATS.map(x=>'<button type="button" data-act="ecat" data-v="'+x.k+'" aria-pressed="'+(e.cat===x.k)+'">'+x.label+' <span>'+cntItems(x.k)+'</span></button>').join('')+'</div>'+
      '<div class="es-list" id="itemPick"></div></aside>';
  }else{
    left='<aside class="e-side" aria-label="로트 선택"><div class="es-h"><h2>'+(moving?ROOM[entryWh()]+' 원료육 로트':'로트 선택')+'</h2><small>'+(moving?'원료육만 옮길 수 있습니다':'소비기한 빠른 순')+'</small></div>'+
      (!moving&&e.cat==='M'?'<div class="seg2" role="group" aria-label="창고">'+[['F','냉동고'],['R','냉장고']].map(o=>'<button type="button" data-act="set" data-k="entry.wh" data-v="'+o[0]+'" aria-pressed="'+(e.wh===o[0])+'">'+o[1]+'</button>').join('')+'</div>':'')+
      '<label class="srch">'+IC2.search+'<input type="search" data-f="entry.search" value="'+esc(e.search)+'" placeholder="품목명, 업체, 브랜드 검색" aria-label="로트 검색"></label>'+
      (e.mode==='adj'?'<small class="es-note">검색하면 재고가 0인 로트도 보입니다</small>':'')+
      '<div class="es-list" id="pickWrap"><div id="lotList"></div></div></aside>';
  }
  const secT={in:'입고 정보',out:'출고 정보',thaw:'해동 정보',refreeze:'재냉동 정보',adj:'조정 정보'}[e.mode];
  let f='<section class="e-main" aria-label="'+secT+'"><form class="e-form" id="entryForm" autocomplete="off" novalidate><h2 class="e-h">'+secT+'</h2><div class="fgrid">';
  const storeSeg='<div class="f"><span class="fl">보관방법</span>'+seg('entry.wh',[['F','냉동'],['R','냉장'],['A','실온']])+'</div>';
  if(e.mode==='in'){
    const I=e.inl,c=e.cat;
    f+='<div class="f full"><span class="fl">구분</span><div class="catpick" role="group">'+CATS.map(x=>'<button type="button" data-act="ecat" data-v="'+x.k+'" class="ct-'+x.k+'" aria-pressed="'+(e.cat===x.k)+'">'+x.label+'</button>').join('')+'</div></div>';
    if(c==='M')f+='<div class="f full"><span class="fl">육류</span><div class="meatsel" role="group">'+MEATS.map(x=>'<button type="button" data-act="meat" data-v="'+x.k+'" class="mt-'+x.cls+'" aria-pressed="'+(I.t===x.k)+'">'+x.label+'</button>').join('')+'</div></div>';
    f+='<label class="f full">'+NAME_LABEL[c]+'<input type="text" list="dl-n" data-f="entry.inl.n" value="'+esc(I.n)+'" placeholder="'+NAME_PH[c]+'"></label><div class="full sug" id="itemSug"></div><div class="full" id="itemNote"></div>';
    if(c==='M'||c==='S')f+='<label class="f">원산지<input type="text" list="dl-o" data-f="entry.inl.o" value="'+esc(I.o)+'" placeholder="예: 미국"></label>';
    f+='<label class="f">업체명'+(c==='P'?' <span class="h">(선택)</span>':'')+'<input type="text" list="dl-v" data-f="entry.inl.v" value="'+esc(I.v)+'" placeholder="예: 선우프레시"></label>';
    if(c==='M')f+='<label class="f">브랜드 <span class="h">(선택)</span><input type="text" list="dl-b" data-f="entry.inl.b" value="'+esc(I.b)+'"></label>';
    f+=c==='M'?'<div class="f"><span class="fl">입고 창고</span>'+seg('entry.wh',[['F','냉동고'],['R','냉장고']])+'</div>':storeSeg;
    f+=dateField(c==='P'?'입고일 <span class="h">(제조일)</span>':'입고일','entry.date');
    f+=dateField('소비기한'+(EXP_REQ[c]?'':' <span class="h">(선택)</span>'),'entry.inl.e',{exp:1});
    if(c!=='M')f+='<label class="f">단위<select data-f="entry.inl.u">'+UNITS.map(x=>'<option'+(x===I.u?' selected':'')+'>'+x+'</option>').join('')+'</select></label>';
    f+=qtyField('입고 수량',false);
    f+='<label class="f">단가 <span class="h">(원/<span class="uu">'+esc(entryUnit())+'</span>, 선택)</span><input type="text" inputmode="decimal" data-f="entry.inl.p" value="'+esc(I.p)+'" placeholder="예: 8500"></label>';
    f+='<label class="f full">비고<input type="text" data-f="entry.nt" value="'+esc(e.nt)+'"></label><div class="full" id="matchNote"></div>';
  }else{
    f+='<div class="full" id="selBox"></div>'+dateField('날짜','entry.date');
    if(e.mode==='adj'){
      f+='<label class="f">실사 수량 (<span class="uu">'+esc(entryUnit())+'</span>)<input type="text" inputmode="decimal" data-f="entry.actual" value="'+esc(e.actual)+'" placeholder="실제로 잰 양"><div class="preview" id="adjPrev"></div></label>'+
        '<label class="f full">조정 사유<input type="text" data-f="entry.nt" value="'+esc(e.nt)+'" placeholder="예: 월말 실사, 해동 감량"></label>';
    }else{
      f+=qtyField(e.mode==='out'?'출고 수량':'옮길 수량',true);
      if(e.mode==='out'){
        const quick=uniq(partNames(['출고처','내부']).concat(st.lists.to||[])).slice(0,5);
        f+='<label class="f full">출고처<input type="text" list="dl-to" data-f="entry.to" value="'+esc(e.to)+'" placeholder="예: 가공실"></label>'+
          (quick.length?'<div class="full qchips">'+quick.map(v=>'<button type="button" data-act="eto" data-v="'+esc(v)+'" aria-pressed="'+(e.to===v)+'">'+esc(v)+'</button>').join('')+'</div>':'')+
          '<label class="f">생산품목·용도 <span class="h">(선택)</span><input type="text" list="dl-pr" data-f="entry.pr" value="'+esc(e.pr)+'"></label>'+
          '<label class="f">비고<input type="text" data-f="entry.nt" value="'+esc(e.nt)+'"></label>';
      }else f+='<label class="f full">비고 <span class="h">(선택)</span><input type="text" data-f="entry.nt" value="'+esc(e.nt)+'" placeholder="예: 내일 오전 가공분"></label>';
    }
  }
  const label={in:'입고등록',out:'출고등록',thaw:'해동 등록',refreeze:'재냉동 등록',adj:'조정 등록'}[e.mode];
  f+='</div><div class="err" id="formErr" role="alert">'+esc(e.err)+'</div><div class="e-btns"><span class="muted small">수량 칸에 27.2*4처럼 계산식을 넣어도 됩니다.</span><span class="grow"></span><button type="button" class="b1" data-act="ereset">초기화</button><button type="submit" class="b1 p" id="submitBtn"'+(e.busy?' disabled':'')+'>'+label+'</button></div></form></section>';
  const right='<aside class="e-today" aria-label="오늘 등록한 기록"><div class="es-h"><h2>'+(moving?'오늘 해동·재냉동':'오늘 등록한 기록')+'</h2><small id="todayCnt"></small></div><div id="todayList"></div></aside>';
  m.innerHTML=h+'<div class="eg3'+(moving?' mv':'')+'">'+left+f+right+'</div>'+datalists(e.mode==='in'?e.cat:'');
  document.querySelectorAll('#entryForm .dt').forEach(dtHint);
  updateEntry();
}
function updateToday(){
  const box=$('#todayList');if(!box)return;const T=todayStr(),e=st.ui.entry,moving=e.mode==='thaw'||e.mode==='refreeze';
  const arr=st.txs.filter(t=>t.by&&t.by!=='import'&&t.at&&localDay(t.at)===T&&t.k!=='이동출고'&&(!moving||t.k==='이동입고')).sort((a,b)=>(b.at||'')<(a.at||'')?-1:1);
  const c=$('#todayCnt');if(c)c.textContent=arr.length?arr.length+'건 · 눌러서 상세·취소':'';
  box.innerHTML=arr.length?arr.slice(0,40).map(t=>txLine(t,false)).join(''):'<p class="dempty">오늘 등록한 기록이 없습니다. 등록하면 여기에 바로 보입니다.</p>';
}

/* ---------- 입출고 내역 (1안 A6) ---------- */
IC2.up=i2('M12 16V5M7 10l5-5 5 5M5 20h14');IC2.prev=i2('M15 6l-6 6 6 6');IC2.next=i2('M9 6l6 6-6 6');IC2.cal=i2('M3.5 5h17v15h-17zM3.5 10h17M8 3v4M16 3v4');
function ledgerWide(){return window.matchMedia('(min-width:1100px)').matches}
function periodLabel(f,t){
  if(!f&&!t)return '전체 기간';
  const a=f?f.replace(/-/g,'.'):'처음';
  if(f&&t&&f===t)return a;
  const b=t?(f&&t.slice(0,4)===f.slice(0,4)?t.slice(5).replace(/-/g,'.'):t.replace(/-/g,'.')):'끝';
  return a+' – '+b;
}
function shiftPeriod(dir){
  const u=st.ui.ledger,T=todayStr();let f=u.from||u.to||T,t=u.to||u.from||T;
  if(f.slice(8)==='01'&&t===lastDay(ymOf(f))){const ym=addMonths(ymOf(f),dir);u.from=ym+'-01';u.to=lastDay(ym)}
  else{const n=dayNum(t)-dayNum(f)+1,sh=d=>{const x=new Date(d+'T00:00:00');x.setDate(x.getDate()+dir*n);return isoD(x)};u.from=sh(f);u.to=sh(t)}
  u.limit=150;renderLedger();
}
function dayTitle(d){const [y,m,dd]=d.split('-').map(Number);return m+'월 '+dd+'일 ('+WD[new Date(y,m-1,dd).getDay()]+')'+(y!==new Date().getFullYear()?', '+y+'년':'')}
function ltr(t){
  const L=st.lots.get(t.l)||{n:'?'},k=kindOf(t),ww=whOfTx(t,L),a=(t.k==='입고'||t.k==='출고')?amtOf(t):0;
  const tm=t.at&&t.by&&t.by!=='import'?new Date(t.at).toTimeString().slice(0,5):'-';
  const sub=[t.k==='출고'?(t.to||''):(L.v||''),t.pr,t.nt].filter(Boolean).join(' · ');
  return '<tr class="'+(t.vd?'void':'')+(st.ui.ledger.sel===t.id?' on':'')+'" data-act="tsel" data-v="'+esc(t.id)+'" tabindex="0">'+
    '<td class="muted">'+esc(tm)+'</td><td><span class="kk '+kcls(k)+'">'+esc(k)+'</span></td>'+
    '<td><span class="lp">'+chipOf(L)+'<b>'+esc(L.n)+'</b>'+(t.vd?'<span class="tag v">취소됨</span>':'')+'</span>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</td>'+
    '<td><span class="whp '+esc(ww)+'">'+(WHN[ww]||'')+'</span></td>'+
    '<td class="r"><b class="'+(t.q>0?'pos':'neg')+'">'+(t.q>0?'+':'−')+kg(Math.abs(t.q))+'</b> <small>'+esc(unitOf(L))+'</small></td>'+
    '<td class="r">'+(a?won.format(Math.round(a)):'')+'</td><td>'+esc(t.by==='import'?'엑셀 이관':who(t.by))+'</td></tr>';
}
function txBody(t){
  const L=st.lots.get(t.l)||{n:'?'},un=unitOf(L),k=kindOf(t),p=priceOf(L),a=(t.k==='입고'||t.k==='출고')?amtOf(t):0;
  const canVoid=!t.vd&&t.k!=='기초'&&!locked(t.d)&&st.db&&st.canWrite!==false;
  const f=(lab,val,wide)=>'<div'+(wide?' class="wide"':'')+'><span>'+lab+'</span><b>'+val+'</b></div>';
  return '<p class="bigq '+(t.q>0?'pos':'neg')+'">'+sgn(t.q)+' '+esc(un)+'</p><div class="facts">'+
    f('날짜',esc(dLong(t.d)))+(catOf(L)==='M'?f('창고',esc(ROOM[t.w]||t.w)):f('보관방법',esc(WHN[storeOf(L)])))+f('종류','<span class="kk '+kcls(k)+'">'+esc(k)+'</span>')+
    f('업체',esc(L.v||'-'))+f('소비기한',esc(L.e||'-')+' '+dd2(L.e))+f('단가',p?won.format(p)+'원/'+esc(un):'-')+
    (a?f('금액',wonT(a)):'')+(t.k==='출고'?f('출고처',esc(t.to||'-')):'')+(t.pr?f('생산품목·용도',esc(t.pr)):'')+
    f('작성자',esc(t.by==='import'?'엑셀 이관':(who(t.by)||'-')))+(t.at&&t.by!=='import'?f('등록 시각',esc(localDay(t.at)+' '+new Date(t.at).toTimeString().slice(0,5))):'')+
    (t.nt?f('비고',esc(t.nt),1):'')+
    (t.vd?f('취소','<span class="neg">'+esc(localDay(t.vd.at||''))+' '+esc(who(t.vd.by))+(t.vd.why?', 사유: '+esc(t.vd.why):'')+'</span>',1):'')+'</div>'+
    '<div class="row"><button type="button" class="b1" data-act="txLot" data-id="'+esc(t.l)+'">로트 보기</button>'+(canVoid?'<button type="button" class="b1 danger needs-write" data-act="void" data-id="'+esc(t.id)+'">이 기록 취소</button>':'')+'</div>'+
    (canVoid?'<p class="small muted" style="margin:0">취소한 기록은 재고에서 빠지고 내역에는 남습니다. 마감된 달의 기록은 취소할 수 없습니다.</p>':(!t.vd&&locked(t.d)?'<p class="small muted" style="margin:0">마감된 달의 기록이라 취소할 수 없습니다.</p>':''));
}
function txSheet(){const t=st.txs.find(x=>x.id===st.sheet.tx);if(!t)return '';const L=st.lots.get(t.l)||{n:'?'};return sheetWrap(esc(kindOf(t))+' 기록',esc(L.n),chipOf(L),txBody(t))}
function renderLedger(){
  const u=st.ui.ledger;
  $('#main').innerHTML=ph('입출고내역',ledgerWide()?'기간과 조건으로 기록을 찾고, 고르면 오른쪽에 상세가 보입니다':'기간과 조건으로 기록을 찾습니다','<button type="button" class="b1 needs-dl" data-act="xLedger">'+IC2.dl+'엑셀 다운로드</button>')+
    '<div class="tb1"><div class="pnav"><button type="button" class="b1 ic" data-act="pshift" data-v="-1" aria-label="이전 기간">'+IC2.prev+'</button><button type="button" class="b1 sel" data-act="openPeriod">'+IC2.cal+'<span>'+esc(periodLabel(u.from,u.to))+'</span></button><button type="button" class="b1 ic" data-act="pshift" data-v="1" aria-label="다음 기간">'+IC2.next+'</button></div>'+
    '<label class="srch">'+IC2.search+'<input type="search" data-f="ledger.q" placeholder="품목명, 업체, 출고처, 용도, 비고 검색" value="'+esc(u.q)+'" aria-label="검색"></label>'+filterBtn('ledger')+
    '<label class="chk2"><input type="checkbox" data-f="ledger.showVoid"'+(u.showVoid?' checked':'')+'>취소 기록 포함</label></div>'+
    catBar()+'<div class="chips" id="ledChips"></div><div id="ledBody"></div>';
  updateLedger();
}
function updateLedger(){
  const box=$('#ledBody');if(!box)return;
  const ch=$('#ledChips');if(ch)ch.innerHTML=chipsHtml('ledger');
  const nd=noData();if(nd){box.innerHTML=nd;return}
  const u=st.ui.ledger,rows=ledgerRows();
  let nin=0,nout=0,kin=0,kout=0,nmv=0,nadj=0,amt=0;
  for(const t of rows){if(t.vd)continue;const isKg=unitOf(st.lots.get(t.l))==='kg';if(t.k==='입고'){nin++;if(isKg)kin+=t.q}else if(t.k==='출고'){nout++;if(isKg)kout-=t.q;amt+=amtOf(t)}else if(t.k==='이동입고')nmv++;else if(t.k==='조정')nadj++}
  const sum='<div class="sum1"><span><b>'+rows.length+'</b>건</span><span>입고 <b>'+nin+'</b>건'+(kin?' ('+kg(kin)+' kg)':'')+'</span><span>출고 <b>'+nout+'</b>건'+(kout?' ('+kg(kout)+' kg)':'')+'</span>'+(nmv?'<span>해동·재냉동 <b>'+nmv+'</b>건</span>':'')+(nadj?'<span>조정 <b>'+nadj+'</b>건</span>':'')+(amt?'<span>출고금액 <b>'+won.format(Math.round(amt))+'</b>원</span>':'')+'</div>';
  if(!rows.length){box.innerHTML=sum+'<div class="stk-body"><p class="dempty pad">이 조건의 기록이 없습니다.</p></div>';return}
  const wide=ledgerWide(),shown=rows.slice(0,u.limit);
  if(wide&&u.sel===undefined)u.sel=shown[0].id;
  const cnt={};for(const t of rows)cnt[t.d]=(cnt[t.d]||0)+1;
  const groups=[];let cur=null;for(const t of shown){if(!cur||cur.d!==t.d){cur={d:t.d,list:[]};groups.push(cur)}cur.list.push(t)}
  const head='<thead><tr><th style="width:9%">시각</th><th style="width:11%">종류</th><th>품목</th><th style="width:11%">보관</th><th class="r" style="width:14%">수량</th><th class="r" style="width:13%">금액(원)</th><th style="width:11%">작성자</th></tr></thead>';
  const list=groups.map(g=>'<section class="lg"><h2>'+esc(dayTitle(g.d))+' · '+cnt[g.d]+'건</h2>'+(wide?'<table class="ltab">'+head+'<tbody>'+g.list.map(ltr).join('')+'</tbody></table>':g.list.map(t=>txLine(t,false)).join(''))+'</section>').join('');
  const more=rows.length>shown.length?'<button type="button" class="more1" data-act="more" data-k="ledger">'+(rows.length-shown.length)+'건 더 보기</button>':'';
  const selT=wide&&u.sel?rows.find(t=>t.id===u.sel):null,L=selT?(st.lots.get(selT.l)||{n:'?'}):null;
  box.innerHTML=sum+'<div class="stk-body"><div class="plist lgl">'+list+more+'</div>'+
    (selT?'<aside class="pdet" aria-label="기록 상세"><div class="pd-h">'+chipOf(L)+'<div class="pd-t"><h2>'+esc(kindOf(selT))+' 기록 · '+esc(L.n)+'</h2></div><button type="button" class="b1 sm ic" data-act="tclose" aria-label="닫기">'+IC2.x+'</button></div>'+txBody(selT)+'</aside>':'')+'</div>';
}

/* ---------- 품목관리·거래처관리 (1안 A7) ---------- */
function masterWide(){return window.matchMedia('(min-width:900px)').matches}
function renderMaster(){
  const u=st.ui.master,isI=u.tab==='items';
  syncHash();
  const nI=[...st.items.values()].filter(r=>!r.off).length,nP=[...st.parts.values()].filter(r=>!r.off).length;
  let h=ph(isI?'품목관리':'거래처관리',isI?'입고할 때 고르는 품목과 기본값입니다':'매입처, 출고처, 사내 부서 목록입니다',
    '<button type="button" class="b1 needs-write" data-act="impPick" data-v="'+u.tab+'">'+IC2.up+'엑셀 일괄등록</button><button type="button" class="b1 needs-dl" data-act="expMaster">'+IC2.dl+'엑셀 다운로드</button><button type="button" class="b1 p needs-write" data-act="'+(isI?'newItem':'newPart')+'">'+IC2.plus+(isI?'품목 등록':'거래처 등록')+'</button>');
  h+='<nav class="ctabs" aria-label="기준정보">'+[['items','품목',nI],['parts','거래처',nP]].map(o=>'<button type="button" data-act="set" data-k="master.tab" data-v="'+o[0]+'" aria-pressed="'+(u.tab===o[0])+'">'+o[1]+'<span>'+o[2]+'</span></button>').join('')+'</nav>';
  const chips=isI?[['all','전체']].concat(CATS.map(c=>[c.k,c.label])).map(o=>'<button type="button" data-act="cat" data-v="'+o[0]+'" aria-pressed="'+(st.ui.cat===o[0])+'">'+o[1]+'</button>').join('')
    :[['all','전체'],['매입처','매입처'],['출고처','출고처'],['내부','내부']].map(o=>'<button type="button" data-act="set" data-k="master.pk" data-v="'+o[0]+'" aria-pressed="'+(u.pk===o[0])+'">'+o[1]+'</button>').join('');
  h+='<div class="tb1"><div class="chiprow" role="group" aria-label="구분">'+chips+'</div>'+
    '<label class="srch">'+IC2.search+'<input type="search" data-f="master.q" placeholder="'+(isI?'품목명, 원산지, 코드, 매입처 검색':'거래처명, 담당자, 연락처 검색')+'" value="'+esc(u.q)+'" aria-label="검색"></label>'+
    '<label class="chk2"><input type="checkbox" data-f="master.off"'+(u.off?' checked':'')+'>사용 안 함 포함</label></div>'+
    '<p class="mnote">엑셀로 내려받은 파일을 고쳐 그대로 올리면 한 번에 등록·수정됩니다.</p><div id="masterBody"></div>';
  $('#main').innerHTML=h;updateMaster();
}
function updateMaster(){
  const box=$('#masterBody');if(!box)return;
  const nd=noData();if(nd){box.innerHTML=nd;return}
  const u=st.ui.master,isI=u.tab==='items';
  const all=[...(isI?st.items:st.parts).values()];
  let arr=all.filter(r=>(u.off||!r.off)&&(isI?inCat({c:r.c}):(u.pk==='all'||r.k===u.pk))&&qMatch(isI?[r.n,r.o,r.code,r.v,r.b,r.memo]:[r.n,r.man,r.tel,r.biz,r.memo],u.q));
  arr.sort(isI?(a,b)=>(a.c+(a.t||'')+a.n+(a.o||''))<(b.c+(b.t||'')+b.n+(b.o||''))?-1:1:(a,b)=>(a.k+a.n)<(b.k+b.n)?-1:1);
  if(!all.length){
    box.innerHTML='<section class="dc dfirst"><h2>등록된 '+(isI?'품목':'거래처')+'이 없습니다</h2><p>'+(isI?'품목을 등록하면 입고할 때 목록에서 골라 넣을 수 있어요.':'거래처를 등록하면 입고·출고 때 목록에서 고를 수 있어요.')+'</p>'+
      '<div class="row needs-write"><button type="button" class="b1 p" data-act="'+(isI?'newItem':'newPart')+'">'+IC2.plus+(isI?'품목 등록':'거래처 등록')+'</button><button type="button" class="b1" data-act="impPick" data-v="'+u.tab+'">'+IC2.up+'엑셀 일괄등록</button>'+
      (st.lots.size?'<button type="button" class="b1" data-act="derive" data-v="'+u.tab+'">기존 기록에서 목록 만들기</button>':'')+'</div></section>';
    return;
  }
  const sum='<div class="sum1"><span>'+(isI?'품목':'거래처')+' <b>'+arr.length+'</b>개</span>'+(st.lots.size?'<button type="button" class="dlink needs-write" data-act="derive" data-v="'+u.tab+'">기존 기록에서 빠진 것 가져오기</button>':'')+'</div>';
  if(!arr.length){box.innerHTML=sum+'<div class="stk-body"><p class="dempty pad">조건에 맞는 '+(isI?'품목':'거래처')+'이 없습니다.</p></div>';return}
  const off=r=>r.off?'<span class="tag">사용 안 함</span>':'<span class="ok1">사용</span>';
  if(masterWide()){
    const rows=arr.slice(0,500);
    box.innerHTML=sum+'<div class="stk-body"><table class="ltab mtab">'+(isI?
      '<thead><tr><th>품목코드</th><th>구분</th><th>품목명</th><th>원산지</th><th>단위</th><th>보관방법</th><th>기본 매입처</th><th class="r">기본 단가</th><th>사용</th></tr></thead><tbody>'+
      rows.map(r=>'<tr class="'+(r.off?'void':'')+'" data-item="'+esc(r.id)+'" tabindex="0"><td class="muted">'+esc(r.code||'-')+'</td><td>'+(r.c==='M'&&r.t?mchip(r.t):cchip(r.c))+'</td><td><b>'+esc(r.n)+'</b>'+(r.memo?'<small>'+esc(r.memo)+'</small>':'')+'</td><td>'+esc(r.o||'-')+'</td><td>'+esc(r.u||'')+'</td><td>'+(r.w?'<span class="whp '+r.w+'">'+(r.c==='M'?ROOM[r.w]:WHN[r.w])+'</span>':'<span class="muted">-</span>')+'</td><td>'+esc(r.v||'-')+'</td><td class="r">'+(r.p?won.format(r.p)+'원':'<span class="muted">-</span>')+'</td><td>'+off(r)+'</td></tr>').join(''):
      '<thead><tr><th>구분</th><th>거래처명</th><th>담당자</th><th>연락처</th><th>사업자번호</th><th>메모</th><th>사용</th></tr></thead><tbody>'+
      rows.map(r=>'<tr class="'+(r.off?'void':'')+'" data-part="'+esc(r.id)+'" tabindex="0"><td><span class="tag">'+esc(r.k)+'</span></td><td><b>'+esc(r.n)+'</b></td><td>'+esc(r.man||'-')+'</td><td>'+esc(r.tel||'-')+'</td><td>'+esc(r.biz||'-')+'</td><td class="muted">'+esc(r.memo||'')+'</td><td>'+off(r)+'</td></tr>').join(''))+
      '</tbody></table></div>';
    return;
  }
  box.innerHTML=sum+'<div class="stk-body"><div class="plist">'+arr.slice(0,500).map(r=>isI?
    '<div class="prow'+(r.off?' void':'')+'" role="button" tabindex="0" data-item="'+esc(r.id)+'">'+tileOf(r.c,r.t)+'<span class="pm"><b>'+esc(r.n)+(r.o?' <span class="o">· '+esc(r.o)+'</span>':'')+'</b><small>'+esc([r.v,r.p?won.format(r.p)+'원':'',r.code].filter(Boolean).join(' · ')||'기본값 없음')+(r.off?' <span class="tag">사용 안 함</span>':'')+'</small></span><span class="pq"><b>'+esc(r.u||'')+'</b>'+(r.w?'<span class="rds"><span class="rd '+r.w+'"><i></i>'+WHN[r.w]+'</span></span>':'')+'</span></div>':
    '<div class="prow'+(r.off?' void':'')+'" role="button" tabindex="0" data-part="'+esc(r.id)+'"><span class="tile ct-K" aria-hidden="true">'+esc(r.k.slice(0,2))+'</span><span class="pm"><b>'+esc(r.n)+'</b><small>'+esc([r.man,r.tel].filter(Boolean).join(' · ')||r.k)+(r.off?' <span class="tag">사용 안 함</span>':'')+'</small></span></div>').join('')+'</div></div>';
}
window.addEventListener('resize',()=>{const r=st.ui.route;if(r==='ledger'){const w=ledgerWide();if(w!==renderLedger.w){renderLedger.w=w;renderLedger()}}else if(r==='master'){const w=masterWide();if(w!==renderMaster.w){renderMaster.w=w;renderMaster()}}});

/* ---------- popups: drag by the top bar to move; the page behind stays still while one is open ---------- */
(function(){
  const HANDLE='.sh-h,.pkhead,.ac-h',SKIP='button,input,select,textarea,a,label,[contenteditable]',IDS=['pop','modal','sheet','acct'];
  const offs={};let drag=null;
  const keyOf=c=>(c.firstElementChild&&c.firstElementChild.className)||'';
  const place=(p,o)=>{p.style.translate=o.x+'px '+o.y+'px'};
  document.addEventListener('pointerdown',ev=>{
    if(ev.pointerType!=='mouse'||ev.button!==0)return;
    const h=ev.target.closest(HANDLE);if(!h||ev.target.closest(SKIP))return;
    const p=h.closest('.panel,.ac-panel'),c=p&&IDS.map(id=>document.getElementById(id)).find(x=>x&&x.contains(p));if(!c)return;
    const o=offs[c.id]&&offs[c.id].key===keyOf(c)?offs[c.id]:{key:keyOf(c),x:0,y:0};
    drag={p,c,o,sx:ev.clientX-o.x,sy:ev.clientY-o.y,r:p.getBoundingClientRect(),ox:o.x,oy:o.y};
    document.documentElement.classList.add('pop-drag');ev.preventDefault();
  });
  document.addEventListener('pointermove',ev=>{
    if(!drag)return;
    let x=ev.clientX-drag.sx,y=ev.clientY-drag.sy;const r=drag.r,W=window.innerWidth,H=window.innerHeight;
    const left=r.left+x-drag.ox,top=r.top+y-drag.oy;
    if(left+r.width<120)x+=120-(left+r.width);if(left>W-120)x-=left-(W-120);
    if(top<0)y-=top;if(top>H-48)y-=top-(H-48);
    drag.o.x=x;drag.o.y=y;offs[drag.c.id]=drag.o;place(drag.p,drag.o);
  });
  const end=()=>{if(drag){drag=null;document.documentElement.classList.remove('pop-drag')}};
  document.addEventListener('pointerup',end);document.addEventListener('pointercancel',end);
  const watched=new Set();
  function sync(){
    let open=false;
    for(const id of IDS){const c=document.getElementById(id);if(!c)continue;watch(c);
      const p=c.querySelector('.panel,.ac-panel');
      if(!p){delete offs[id];continue}
      open=true;const o=offs[id];if(o&&o.key===keyOf(c))place(p,o);else delete offs[id];
    }
    document.documentElement.classList.toggle('pop-open',open);
  }
  function watch(c){if(watched.has(c))return;watched.add(c);new MutationObserver(sync).observe(c,{childList:true})}
  new MutationObserver(()=>{if(document.getElementById('acct')&&!watched.has(document.getElementById('acct')))sync()}).observe(document.body,{childList:true});
  sync();
})();
/* ---------- connect ---------- */
async function connect(){
  const C=window.claude;
  if(!C||typeof C.use!=='function'){st.conn='none';setSync('off','저장소 없음');renderPage();return}
  C.use('downloads').then(d=>{st.dl=d;document.body.classList.toggle('no-dl',!d)}).catch(()=>{});
  C.use('user').then(async u=>{
    st.user=u;if(!u)return;
    try{st.me=await u.id()}catch(e){}
    try{const w=await u.can('data.write');st.canWrite=w;document.body.classList.toggle('ro',w===false)}catch(e){}
    try{st.canEdit=!!(await u.canEdit())}catch(e){}
    resolveNames();renderPage();
  }).catch(()=>{});
  let db=null;try{db=await C.use('db')}catch(e){}
  if(!db){st.conn='none';setSync('off','저장소에 연결할 수 없음');renderPage();return}
  st.db=db;st.conn='ok';
  const timer=setTimeout(()=>{if(!(st.fresh.lots&&st.fresh.led))setSync('warn','연결이 늦어지고 있어요. 보이는 내용이 최신이 아닐 수 있습니다')},10000);
  const mark=(k,fromCache)=>{st.seen[k]=true;if(!fromCache)st.fresh[k]=true;if(st.fresh.lots&&st.fresh.led){clearTimeout(timer);setSync('ok','저장됨')}};
  const onErr=()=>{clearTimeout(timer);setSync('off','저장소 연결이 끊겼습니다. 새로 열어 주세요')};
  const first={lots:true,led:true};
  db.collection('lots').onSnapshot(s=>{const m=new Map();s.docs.forEach(d=>m.set(d.id,d.data()||{}));st.lotDocs=m;mark('lots',s.metadata.fromCache);if(first.lots){first.lots=false;recompute();renderPage()}else schedule()},onErr);
  db.collection('ledger').onSnapshot(s=>{const m=new Map(),z=new Map();s.docs.forEach(d=>{const v=d.data()||{};m.set(d.id,v);z.set(d.id,enc.encode(JSON.stringify(v)).length)});st.ledDocs=m;st.ledSizes=z;mark('led',s.metadata.fromCache);if(first.led){first.led=false;recompute();renderPage()}else schedule()},onErr);
  db.collection('closings').onSnapshot(s=>{const m=new Map();s.docs.forEach(d=>m.set(d.id,d.data()||{}));st.closings=m;schedule()},()=>{});
  db.collection('items').onSnapshot(s=>{const m=new Map();s.docs.forEach(d=>m.set(d.id,d.data()||{}));st.itemDocs=m;schedule()},()=>{});
  db.collection('partners').onSnapshot(s=>{const m=new Map();s.docs.forEach(d=>m.set(d.id,d.data()||{}));st.partDocs=m;schedule()},()=>{});
}
