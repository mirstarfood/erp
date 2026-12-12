/* MirstarFood ERP 2안 (사방넷형) screens.
   b/js/app.js holds the data, calculations and saving; this file replaces the functions that draw
   the screens. Everything in b/ belongs to 2안 only; the two layouts share only the Supabase data. */

/* ---------- shared bits ---------- */
function bWide(){return window.matchMedia('(min-width:860px)').matches}
const B_T={cal:'캘린더',home:'대시보드',stock:'재고현황',in:'입고등록',out:'출고등록',move:'이동등록 (해동·재냉동)',adj:'재고조정',ledger:'입출고내역',report:'분석·마감',items:'품목관리',parts:'거래처관리'};
const B_MT={stock:'재고현황',move:'이동등록'};
const B_IC={
  in:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11M7.5 9.5L12 14l4.5-4.5M4 14v5h16v-5"/></svg>',
  out:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14V3M7.5 7.5L12 3l4.5 4.5M4 14v5h16v-5"/></svg>',
  thaw:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h15M15.5 4.5L19 8l-3.5 3.5M20 16H5M8.5 12.5L5 16l3.5 3.5"/></svg>',
  adj:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4v6M5 14v6M12 4v3M12 11v9M19 4v9M19 17v3M3 10h4M10 7h4M17 13h4"/></svg>',
  stock:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5"/></svg>',
  ledger:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/></svg>',
  items:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4zM3.5 7.5L12 11.5l8.5-4M12 11.5v9"/></svg>',
  parts:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7"/></svg>',
  report:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/></svg>',
  cal:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 5h17v15h-17zM3.5 10h17M8 3v4M16 3v4"/></svg>',
  xl:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4 19h16"/></svg>',
  up:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V5M7 10l5-5 5 5M4 19h16"/></svg>',
  plus:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'
};
try{st.ui.stock.view=localStorage.getItem('erpb.view')==='prod'?'prod':'lot'}catch(e){st.ui.stock.view='lot'}if(st.ui.stock.sort==='thaw')st.ui.stock.sort='exp';
st.ui.bsec='ana';
try{if(localStorage.getItem('erpb.mini')==='1')document.body.classList.add('bmini')}catch(e){}

function hiNav(){
  const k=navKey(),sec=st.ui.bsec||'ana',wide=bWide();
  document.querySelectorAll('.bnav a[data-r]').forEach(a=>{const r=a.dataset.r,on=k==='report'?r==='report-'+sec:r===k;if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  const t=$('#bTitle');if(t)t.textContent=(!wide&&B_MT[k])||B_T[k]||'';
  document.body.classList.toggle('b-home',k==='home');
  document.body.classList.toggle('r-report',k==='report');
  erpNavSync();
  const d=$('#bDate');if(d){const x=new Date();d.textContent=todayStr()+' ('+WD[x.getDay()]+')'}
}
function ph(){return ''}
function moreMenu(){}
function stockWide(){return false}
function ledgerWide(){return false}
function masterWide(){return bWide()}

function bBd(t,c){return '<span class="bd '+(c||'')+'">'+t+'</span>'}
function bKind(k){return bBd(esc(k),'s '+({'입고':'k-in','출고':'k-out','해동':'k-mv','재냉동':'k-mv','조정':'k-adj'}[k]||'k-etc'))}
function bWh(w){return WHN[w]?bBd(WHN[w],'w-'+w):''}
function bWhTx(t,L){const k=kindOf(t);if(k==='해동')return bWh('F')+'<span class="ar">→</span>'+bWh('R');if(k==='재냉동')return bWh('R')+'<span class="ar">→</span>'+bWh('F');return bWh(whOfTx(t,L))}
function bMeat(t){const m=meatOf(t);return bBd(esc(m.label),'m-'+m.cls)}
function bCat(c){return bBd(esc(CATN[c]||c),'c-'+c)}
function bChip(L){return catOf(L)==='M'&&L&&L.t?bMeat(L.t):bCat(catOf(L))}
function bCatT(c){return '<span class="ctx c-'+c+'">'+esc(CATN[c]||c)+'</span>'}
function bMeatT(t){const m=meatOf(t);return '<span class="ctx m-'+m.cls+'">'+esc(m.label)+'</span>'}
function bDD(e){const d=dday(e);return d==null?'<span class="mu">-</span>':bBd(ddText(d),'dd-'+expCls(d))}
function bN(v){return Math.abs(v)<0.005?'<span class="mu">-</span>':kg(v)}
function bMv(t){const k=kindOf(t);return k==='해동'||k==='재냉동'}
function bQ(t){const mv=bMv(t);return '<b class="'+(mv?'mv':t.q>0?'pos':'neg')+'">'+(mv?kg(Math.abs(t.q)):(t.q<0?'−':'+')+kg(Math.abs(t.q)))+'</b>'}
function bTime(t){return t.at&&t.by&&t.by!=='import'?new Date(t.at).toTimeString().slice(0,5):''}
function bMD(d){if(!d)return '';return d.slice(0,4)===todayStr().slice(0,4)?d.slice(5).replace('-','.'):fd(d)}
function bWho(t){return t.by==='import'?'엑셀 이관':(who(t.by)||'-')}
function bCanVoid(t){return !t.vd&&t.k!=='기초'&&!locked(t.d)&&!!st.db&&st.canWrite!==false}
function bSec(title,right,body,o){o=o||{};return '<section class="bs'+(o.cls?' '+o.cls:'')+'"'+(o.id?' id="'+o.id+'"':'')+'><div class="bs-h"><h2><i aria-hidden="true"></i>'+title+'</h2>'+(right||'')+'</div><div class="bs-b">'+body+'</div></section>'}
function bOpts(list,cur){return list.map(o=>'<option value="'+esc(o[0])+'"'+(String(cur)===String(o[0])?' selected':'')+'>'+esc(o[1])+'</option>').join('')}
function bSel(key,list,cur,o){o=o||{};return '<select class="bsel'+(o.cls?' '+o.cls:'')+'" data-bs="'+key+'"'+(o.k?' data-k="'+o.k+'"':'')+' aria-label="'+esc(o.label||'')+'">'+bOpts(list,cur)+'</select>'}
function bChk(key,val,on,label){return '<label class="bck"><input type="checkbox" data-bc="'+key+'" value="'+esc(val)+'"'+(on?' checked':'')+'>'+esc(label)+'</label>'}
function bTxt(attrs,o){o=o||{};return '<input type="text" class="bi'+(o.w?' w'+o.w:'')+(o.cls?' '+o.cls:'')+'" '+attrs+'>'}
function bRad(opts,act,cur,k){return '<span class="brg">'+opts.map(o=>'<button type="button" class="brb" data-act="'+act+'"'+(k?' data-k="'+k+'"':'')+' data-v="'+esc(o[0])+'" aria-pressed="'+(String(cur)===String(o[0]))+'"><i aria-hidden="true"></i>'+esc(o[1])+'</button>').join('')+'</span>'}
function bRadN(name,opts,cur){return '<span class="brg">'+opts.map(o=>'<label class="brl"><input type="radio" name="'+name+'" value="'+esc(o[0])+'"'+(String(cur)===String(o[0])?' checked':'')+'>'+esc(o[1])+'</label>').join('')+'</span>'}
function bCond(rows,reset){
  return '<section class="bs bcond" aria-label="조회 조건"><div class="bcg">'+rows.filter(Boolean).map(r=>'<div class="bcr'+(r[2]&&r[2].w2?' w2':'')+'"><div class="bcl">'+r[0]+'</div><div class="bcv">'+r[1]+'</div></div>').join('')+'</div>'+
    '<div class="bcb"><button type="button" class="bb" data-b="'+reset+'">초기화</button><button type="button" class="bb dk wide" data-b="noop">조회</button></div></section>';
}
/* form grid: label | value | label | value; a lone item or a full item spans the row */
function bFG(items,cls){
  const out=[];let pos=0;
  for(const it of items.filter(Boolean)){const o=it[2]||{};
    if(o.full&&pos===1){out[out.length-1].full=true;pos=0}
    out.push({l:it[0],h:it[1],o,full:!!o.full});pos=o.full?0:(pos+1)%2;
  }
  if(pos===1&&out.length)out[out.length-1].full=true;
  return '<div class="bfg'+(cls?' '+cls:'')+'">'+out.map(x=>'<div class="bfl">'+x.l+(x.o.req?'<span class="rq">*</span>':'')+'</div><div class="bfv'+(x.full?' full':'')+'">'+x.h+'</div>').join('')+'</div>';
}
function bDate(path,o){o=o||{};return '<input type="text" class="bi w140 dt" inputmode="decimal" autocomplete="off" data-date="'+path+'"'+(o.exp?' data-exp="1"':'')+' value="'+esc(dShort(getPath(path)))+'" placeholder="예: 11/20, 1120" aria-label="'+esc(o.label||'날짜')+'"><span class="dthint"></span>'}
function bScope(sc){return sc==='stock'?updateStock:sc==='ledger'?updateLedger:updateMaster}
function bPage(sc,arr,sig){const u=st.ui[sc];u.ps=u.ps||50;if(u._sig!==sig){u._sig=sig;u.pg=1}const n=Math.max(1,Math.ceil(arr.length/u.ps));u.pg=Math.min(Math.max(1,u.pg||1),n);return arr.slice((u.pg-1)*u.ps,u.pg*u.ps)}
function bPager(sc,total){
  const u=st.ui[sc],n=Math.max(1,Math.ceil(total/u.ps)),p=u.pg;if(n<2)return '';
  const pb=i=>'<button type="button" data-b="pg" data-k="'+sc+'" data-v="'+i+'"'+(i===p?' aria-current="page"':'')+'>'+i+'</button>';
  let s=Math.max(1,p-2),e=Math.min(n,s+4);s=Math.max(1,e-4);
  let h='<nav class="bpg" aria-label="페이지"><button type="button" data-b="pg" data-k="'+sc+'" data-v="'+(p-1)+'"'+(p<2?' disabled':'')+' aria-label="이전 페이지">‹</button>';
  if(s>1)h+=pb(1)+(s>2?'<span>…</span>':'');
  for(let i=s;i<=e;i++)h+=pb(i);
  if(e<n)h+=(e<n-1?'<span>…</span>':'')+pb(n);
  return h+'<button type="button" data-b="pg" data-k="'+sc+'" data-v="'+(p+1)+'"'+(p>=n?' disabled':'')+' aria-label="다음 페이지">›</button></nav>';
}
function bPs(sc){return bSel('ps',[[50,'50건씩 보기'],[100,'100건씩 보기'],[200,'200건씩 보기']],st.ui[sc].ps||50,{k:sc,label:'한 번에 볼 건수',cls:'w112'})}
function bMore(sc,total,shown){return total>shown?'<button type="button" class="bmore" data-b="mmore" data-k="'+sc+'">'+(total-shown)+'건 더 보기</button>':''}
function bEmpty(msg){return '<p class="bempty">'+msg+'</p>'}
function bCatOpts(){return [['all','전체']].concat(CATS.map(c=>[c.k,c.label]))}

/* ---------- 대시보드 ---------- */
function bTodayCnt(){const T=todayStr(),c={'입고':0,'출고':0,'해동':0,'재냉동':0,'조정':0};for(const t of st.txs){if(t.vd||t.d!==T||t.k==='이동출고')continue;const k=kindOf(t);if(k in c)c[k]++}return c}
function bFlags(){
  const Tn=dayNum(todayStr()),fl={};for(const f of Object.keys(FLAGS))fl[f]={n:0,q:0,d:null};
  for(const L of st.lots.values()){if(L._missing)continue;const q=totOf(L.id);if(!(q>0.004))continue;const d=dday(L.e);
    for(const f in fl)if(flagOk(L,f,Tn)){const o=fl[f];o.n++;if(unitOf(L)==='kg')o.q+=q;if(d!=null&&(o.d==null||d<o.d))o.d=d}}
  return fl;
}
function renderHome(){
  const m=$('#main');const nd=noData();if(nd){m.innerHTML=nd;return}
  const T=todayStr(),ym=ymOf(T),c=bTodayCnt(),fl=bFlags();
  if(!bWide()){
    const tile=(href,ic,cls,label)=>'<a class="bmt" href="#'+href+'"><span class="bmt-i '+cls+'">'+ic+'</span>'+label+'</a>';
    const warn=[['over','지남','소비기한 지남'],['soon','soon','90일 이내'],['mid','mid','91~180일']].map(([f,,label])=>{const o=fl[f];return '<a class="bmw" href="#stock" data-act="flag" data-v="'+f+'">'+(o.d!=null?bBd(ddText(o.d),'dd-'+(f==='over'?'over':f)):'')+'<span>'+label+'</span><b>'+o.n+'로트</b></a>'}).join('');
    m.innerHTML='<div class="bm-top"><span>'+esc(todayStr()+' ('+WD[new Date().getDay()]+')')+'</span><span>'+esc(st.names.get(st.me)||'')+(st.names.get(st.me)?' · '+(st.canEdit?'관리자':'직원'):'')+'</span></div>'+
      '<div class="bm-pad"><div class="bm-tiles">'+tile('in',B_IC.in,'k-in','입고등록')+tile('out',B_IC.out,'k-out','출고등록')+tile('move',B_IC.thaw,'k-mv','해동·재냉동')+tile('adj',B_IC.adj,'k-adj','재고조정')+
      tile('stock',B_IC.stock,'k-nv','재고현황')+tile('ledger',B_IC.ledger,'k-nv','입출고내역')+tile('items',B_IC.items,'k-nv','품목관리')+tile('parts',B_IC.parts,'k-nv','거래처관리')+tile('cal',B_IC.cal,'k-nv','캘린더')+'</div>'+
      '<section class="bm-box"><h2>오늘 작업</h2><div class="bm-cnt"><a href="#ledger" data-b="today" data-v="입고"><span>입고</span><b class="pos">'+c['입고']+'</b></a><a href="#ledger" data-b="today" data-v="출고"><span>출고</span><b class="neg">'+c['출고']+'</b></a><a href="#ledger" data-b="today" data-v="이동"><span>이동</span><b class="mv">'+(c['해동']+c['재냉동'])+'</b></a><a href="#ledger" data-b="today" data-v="조정"><span>조정</span><b class="adj">'+c['조정']+'</b></a></div></section>'+
      '<section class="bm-box"><h2>소비기한 경고</h2>'+warn+'</section></div>';
    if(window.ERPCal)ERPCal.home();return;
  }
  const outAmt=monthOut(ym,'all').reduce((s,t)=>s+amtOf(t),0),prevAmt=monthOut(addMonths(ym,-1),'all').reduce((s,t)=>s+amtOf(t),0);
  let stockAmt=0,unpriced=0;for(const L of st.lots.values()){if(L._missing)continue;const q=totOf(L.id);if(q>0.004){stockAmt+=q*priceOf(L);if(!priceOf(L))unpriced++}}
  const cell=(k,cls,ic)=>'<a class="bt-c" href="#ledger" data-b="today" data-v="'+k+'"><span class="bt-i '+cls+'">'+ic+'</span><span class="bt-t"><span>오늘 '+k+'</span><b>'+c[k]+'<small>건</small></b></span></a>';
  const today='<section class="bs btoday" aria-label="오늘 작업 현황">'+cell('입고','k-in',B_IC.in)+cell('출고','k-out',B_IC.out)+cell('해동','k-mv',B_IC.thaw)+cell('재냉동','k-mv',B_IC.thaw)+cell('조정','k-adj',B_IC.adj)+
    '<div class="bt-m"><span>이번 달 출고금액</span><b>'+won.format(Math.round(outAmt))+'<small>원</small></b><span>전월 '+won.format(Math.round(prevAmt))+'원 · 재고금액 '+won.format(Math.round(stockAmt))+'원'+(unpriced?' (단가 미등록 '+unpriced+'개 제외)':'')+'</span></div></section>';
  // 원료육 창고별
  const rm={F:{},R:{}},lots={F:0,R:0},mi={F:0,R:0},mo={F:0,R:0};
  for(const L of st.lots.values()){if(L._missing||catOf(L)!=='M'||unitOf(L)!=='kg')continue;const s=stockOf(L.id),mk=meatOf(L.t).k;for(const w of ['F','R']){if(s[w]>0.004){rm[w][mk]=(rm[w][mk]||0)+s[w];lots[w]++}}}
  for(const t of st.txs){if(t.vd||t.d.slice(0,7)!==ym)continue;const L=st.lots.get(t.l);if(!L||catOf(L)!=='M'||unitOf(L)!=='kg'||!(t.w in mi))continue;if(t.k==='입고')mi[t.w]+=t.q;else if(t.k==='출고')mo[t.w]-=t.q}
  const mks=MEATS.map(x=>x.k),sumW=w=>Object.values(rm[w]).reduce((a,b)=>a+b,0);
  const roomRow=w=>'<tr><td><span class="bnm">'+bWh(w)+ROOM[w]+'</span></td>'+mks.map(k=>'<td class="r">'+bN(rm[w][k]||0)+'</td>').join('')+'<td class="r"><b>'+kg(sumW(w))+'</b></td><td class="r">'+lots[w]+'</td><td class="r">'+bN(mi[w])+'</td><td class="r">'+bN(mo[w])+'</td></tr>';
  const roomTbl='<div class="bscroll"><table class="g"><thead><tr><th style="width:13%">창고</th>'+MEATS.map(x=>'<th>'+x.label+'</th>').join('')+'<th>합계</th><th style="width:8%">로트</th><th>이번 달 입고</th><th>이번 달 출고</th></tr></thead><tbody>'+roomRow('F')+roomRow('R')+'</tbody>'+
    '<tfoot><tr><td>합계</td>'+mks.map(k=>'<td class="r">'+bN((rm.F[k]||0)+(rm.R[k]||0))+'</td>').join('')+'<td class="r">'+kg(sumW('F')+sumW('R'))+'</td><td class="r">'+(lots.F+lots.R)+'</td><td class="r">'+bN(mi.F+mi.R)+'</td><td class="r">'+bN(mo.F+mo.R)+'</td></tr></tfoot></table></div>';
  // 구분별
  const catRow=cc=>{const ks=new Set(),ws={F:0,R:0,A:0};let n=0,ni=0,no=0;
    for(const L of st.lots.values()){if(L._missing||catOf(L)!==cc)continue;if(totOf(L.id)>0.004){n++;ks.add(prodKey(L));ws[storeOf(L)]++}}
    for(const t of st.txs){if(t.vd||t.d.slice(0,7)!==ym)continue;const L=st.lots.get(t.l);if(!L||catOf(L)!==cc)continue;if(t.k==='입고')ni++;else if(t.k==='출고')no++}
    return '<tr><td>'+bCatT(cc)+'</td><td class="r">'+ks.size+'</td><td class="r">'+n+'</td>'+WHS.map(w=>'<td class="r">'+(ws[w]||'<span class="mu">-</span>')+'</td>').join('')+'<td class="r">'+ni+'건</td><td class="r">'+no+'건</td></tr>'};
  const catTbl='<div class="bscroll"><table class="g"><thead><tr><th style="width:14%">구분</th><th>품목</th><th>로트</th><th>냉동</th><th>냉장</th><th>실온</th><th>이번 달 입고</th><th>이번 달 출고</th></tr></thead><tbody>'+['P','S','K'].map(catRow).join('')+'</tbody></table></div>';
  // 소비기한·확인 필요
  const FL=[['over','소비기한 지남'],['soon','소비기한 90일 이내'],['mid','소비기한 91~180일'],['old','입고 6개월 넘음'],['novendor','업체명 빠짐'],['noprice','단가 없음']];
  const expTbl='<div class="bscroll"><table class="g"><thead><tr><th>구분</th><th style="width:14%">로트</th><th style="width:24%">수량</th><th style="width:12%">보기</th></tr></thead><tbody>'+FL.map(([f,label])=>{const o=fl[f];
    return '<tr><td><span class="bnm">'+(o.d!=null&&(f==='over'||f==='soon'||f==='mid')?bBd(ddText(o.d),'dd-'+f):'')+'<b>'+label+'</b></span></td><td class="r">'+o.n+'</td><td class="r">'+(o.q?kg(o.q)+' kg':'<span class="mu">-</span>')+'</td><td class="c">'+(o.n?'<a href="#stock" data-act="flag" data-v="'+f+'">조회</a>':'<span class="mu">-</span>')+'</td></tr>'}).join('')+'</tbody></table></div>';
  // 최근 입출고
  const recent=st.txs.filter(t=>!t.vd&&t.k!=='이동출고').slice().sort((a,b)=>((b.at||b.d)>(a.at||a.d)?1:-1)).slice(0,10);
  const recTbl=recent.length?'<div class="bscroll"><table class="g"><thead><tr><th style="width:11%">일시</th><th style="width:8%">종류</th><th style="width:10%">보관</th><th style="width:22%">품목</th><th style="width:14%">업체</th><th style="width:12%">수량</th><th style="width:12%">금액(원)</th><th style="width:9%">작성자</th></tr></thead><tbody>'+
    recent.map(t=>{const L=st.lots.get(t.l)||{n:'?'},a=(t.k==='입고'||t.k==='출고')?amtOf(t):0;return '<tr data-tx="'+esc(t.id)+'" tabindex="0" class="'+(t.vd?'void':'')+'"><td class="c">'+bMD(t.d)+' '+bTime(t)+'</td><td class="c">'+bKind(kindOf(t))+'</td><td class="c">'+bWhTx(t,L)+'</td><td><span class="bnm">'+bChip(L)+esc(L.n)+'</span></td><td>'+esc(L.v||'-')+'</td><td class="r">'+bQ(t)+' '+esc(unitOf(L))+'</td><td class="r">'+(a?won.format(Math.round(a)):'<span class="mu">-</span>')+'</td><td class="c">'+esc(bWho(t))+'</td></tr>'}).join('')+'</tbody></table></div>':bEmpty('아직 기록이 없습니다.');
  const more=href=>'<a class="bs-more" href="#'+href+'">전체 보기 ›</a>';
  setTimeout(()=>{if(window.ERPCal&&st.ui.route==='home')ERPCal.home()},0);
  m.innerHTML=today+'<div class="bh-row"><div class="bh-a">'+bSec('원료육 창고별 재고 (kg)',more('stock'),roomTbl)+bSec('구분별 재고',more('stock'),catTbl)+'</div><div class="bh-b">'+bSec('소비기한·확인 필요',more('stock'),expTbl)+'</div></div>'+bSec('최근 입출고',more('ledger'),recTbl);
}

/* ---------- 재고현황 ---------- */
function bStockData(){return stockRows()}
function mobileConditions(u){
  const a=[];
  if(u.bv)a.push('업체 '+u.bv);
  if(u.bb)a.push('브랜드 '+u.bb);
  for(const [k,v] of Object.entries(u.f)){
    if(v.length)a.push(v.join(', '));
  }
  if(u.zero)a.push('재고 0 포함');
  if(u.flag)a.push(({old:'입고 6개월 넘음',novendor:'업체명 빠짐',over:'기한 지남',soon:'90일 이내',mid:'91~180일',noprice:'단가 없음'})[u.flag]||u.flag);
  return a.length?'<div class="stock-extra">적용 조건 · '+esc(a.join(' / '))+' <button type="button" class="bb sm" data-b="sreset">전체 초기화</button></div>':'';
}
function pageTotals(page,ws,prod){
  const units=new Set(page.map(r=>prod?r.u:unitOf(r)));
  const total={F:0,R:0,A:0,t:0,unit:units.size===1?[...units][0]:'kg',mixed:units.size>1};
  for(const row of page){
    if((prod?row.u:unitOf(row))!==total.unit)continue;
    const rooms=prod?row.w:scopedRooms(row,ws);
    for(const w of ws){total[w]+=rooms[w];total.t+=rooms[w]}
  }
  return total;
}

/* Desktop stock search: compact toolbar and expandable advanced conditions. */
function bStockAdvancedSelect(k,options,label,u){
  const values=k==='w'&&stockRoom()?[WHN[stockRoom()]]:(u.f[k]||[]),value=values.length===1?values[0]:values.length>1?'__erp_multiple__':'';
  const list=options.slice();
  if(values.length>1)list.splice(1,0,['__erp_multiple__','복수 선택 ('+values.length+')']);
  if(values.length===1&&!list.some(x=>x[0]===value))list.push([value,value]);
  return bSel('stock.'+k,list,value,{label});
}
function bStockSearch(u){
  const lots=[...st.lots.values()].filter(L=>!L._missing);
  const origins=erpOriginOptions(lots),open=!!u.bStockOpen;
  const fields=[
    ['all','M'].includes(st.ui.cat)?['육류',bStockAdvancedSelect('t',[['','전체'],...MEATS.map(x=>[x.label,x.label])],'육류',u)]:null,
    ['원산지',bStockAdvancedSelect('o',origins,'원산지',u)],
    ['보관방법',bStockAdvancedSelect('w',[['','전체'],...WHS.map(w=>[WHN[w],WHN[w]])],'보관방법',u)],
    ['단위',bStockAdvancedSelect('u',[['','전체'],...UNITS.map(x=>[x,x])],'단위',u)],
    ['업체',bTxt('data-f="stock.bv" value="'+esc(u.bv||'')+'" placeholder="업체명 입력" aria-label="업체"')],
    ['브랜드',bTxt('data-f="stock.bb" value="'+esc(u.bb||'')+'" placeholder="브랜드 입력" aria-label="브랜드"')],
    ['옵션','<label class="bck"><input type="checkbox" data-f="stock.zero"'+(u.zero?' checked':'')+'>재고 0 포함</label>']
  ].filter(Boolean);
  return '<section class="bs bstock-search" aria-label="재고 검색 및 선택">'+
    '<div class="bstock-bar"><label class="bstock-query"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg><input type="search" class="bi" data-f="stock.q" value="'+esc(u.q)+'" placeholder="품목명, 업체, 원산지, 브랜드 검색" aria-label="통합 검색"></label>'+
    '<button type="button" class="bb bstock-expand" data-b="stockdetail" id="bStockExpand" aria-expanded="'+open+'" aria-controls="bStockAdvanced"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18l-7 8v7l-4 2v-9z"/></svg><span id="bStockExpandText">상세검색</span><span class="bstock-chevron" aria-hidden="true">'+(open?'▴':'▾')+'</span></button>'+erpSortControl()+'</div>'+
    '<div id="bStockAdvanced" class="bstock-advanced"'+(open?'':' hidden')+'>'+
    '<div class="bstock-grid">'+fields.map(([label,control])=>'<div class="bstock-field"><span>'+label+'</span><div>'+control+'</div></div>').join('')+'</div></div>'+
    '<div id="bStockChips" class="bstock-chips"></div></section>';
}
function bStockConditions(u){
  const names={t:'육류',o:'원산지',w:'보관방법',u:'단위',n:'품목명',v:'업체',b:'브랜드',e:'소비기한',p:'단가'};
  const chips=Object.entries(u.f).filter(([k,v])=>v&&v.length).map(([k,v])=>[k,(names[k]||k)+': '+v.join(', ')]);
  if(stockRoom())chips.push(['room','보관방법: '+WHN[stockRoom()]]);
  if(u.bv)chips.push(['bv','업체: '+u.bv]);
  if(u.bb)chips.push(['bb','브랜드: '+u.bb]);
  if(u.zero)chips.push(['zero','재고 0 포함']);
  return chips;
}
function bStockSearchSync(u){
  const label=$('#bStockExpandText'),chips=$('#bStockChips');if(!label||!chips)return;
  const list=bStockConditions(u);
  label.textContent='상세검색'+(list.length?' '+list.length:'');
  chips.innerHTML=list.map(([k,v])=>'<button type="button" class="bstock-chip" data-b="stockremove" data-v="'+esc(k)+'" aria-label="'+esc(v)+' 해제">'+esc(v)+' <span aria-hidden="true">×</span></button>').join('')+(list.length?'<button type="button" class="bstock-reset" data-b="stockclear">조건 초기화</button>':'');
}
function bStockClearCondition(u,k){
  if(k==='room'){u.room='all';saveRoom('all')}
  else if(k==='bv'||k==='bb')u[k]='';
  else if(k==='zero')u.zero=false;
  else delete u.f[k];
  u.pg=1;u.mlim=50;
}

function renderStock(){
  erpNavSync();
  const u=st.ui.stock,m=$('#main');if(st.ui.cat!=='M'&&u.sort==='thaw'){u.sort='exp';u.reverseSort=false}
  const nd=noData();if(nd){m.innerHTML=nd;return}
  if(bWide()){
    m.innerHTML=erpStockTabs()+bStockSearch(u)+'<section class="bs-tabs"><nav class="btabs" id="bStTabs" aria-label="상태"></nav><div class="bs bs-flat" id="stockBody"></div></section>';
  }else{
    const w1=(u.f.w||[]).length===1?u.f.w[0]:'';
    m.innerHTML=erpStockTabs()+'<div class="bmf">'+erpRoomButtons()+'<div class="bmf-r">'+erpSortControl()+filterBtn('stock')+'</div>'+
      '<div class="bmf-r"><input type="search" class="bi" data-f="stock.q" value="'+esc(u.q)+'" placeholder="품목명, 업체, 원산지" aria-label="검색"><button type="button" class="bb dk" data-b="noop">조회</button></div>'+
      '<div class="bmf-k" id="bStTabs"></div></div><div class="bml" id="bStLine"></div><div id="stockBody"></div>';
  }
  updateStock();
}
function updateStock(){
  const box=$('#stockBody');if(!box)return;const nd=noData();if(nd){box.innerHTML=nd;return}
  const u=st.ui.stock,wide=bWide();
  if(wide)bStockSearchSync(u);
  const fl=u.flag;u.flag='';const base=bStockData();u.flag=fl;
  const Tn=dayNum(todayStr()),cnt={'':base.arr.length};for(const f of Object.keys(FLAGS))cnt[f]=base.arr.filter(L=>flagOk(L,f,Tn)).length;
  const {arr,val,ws}=fl?bStockData():base;
  const tabs=wide?[['','전체'],['over','소비기한 지남'],['soon','90일 이내'],['mid','91~180일'],['old','입고 6개월 넘음'],['novendor','업체명 빠짐'],['noprice','단가 없음']]:[['','전체'],['over','지남'],['soon','90일'],['mid','180일'],['noprice','단가없음']];
  const tb=$('#bStTabs');if(tb)tb.innerHTML=tabs.map(([k,l])=>'<button type="button" data-b="sflag" data-v="'+k+'" aria-pressed="'+(fl===k)+'" class="t-'+(k||'all')+'">'+l+' <b>'+cnt[k]+'</b></button>').join('');
  const kgw={F:0,R:0,A:0};let money=0;for(const L of arr){const s=lotStock(L);if(catOf(L)==='M'&&unitOf(L)==='kg')for(const w of ws)kgw[w]+=s[w];money+=val(L)*priceOf(L)}
  if(!wide){
    const lim=u.mlim||50,shown=arr.slice(0,lim);
    const ln=$('#bStLine');if(ln)ln.innerHTML='<span>로트별 보기 · '+arr.length+'건</span><span>'+esc(erpSortLabel())+'</span>';
    box.innerHTML=mobileConditions(u)+'<div class="stock-extra">'+stockNotes(arr,val)+'<span>재고금액 '+won.format(Math.round(money))+'원</span></div>'+(arr.length?'<div class="bcards">'+shown.map(L=>bLotCard(L,val(L))).join('')+bMore('stock',arr.length,shown.length)+'</div>':bEmpty('조건에 맞는 재고가 없습니다.'));
    return;
  }
  const sum='<div class="bsum">'+ws.filter(w=>w!=='A'&&['all','M'].includes(st.ui.cat)).map(w=>'<span>원료육 '+WHN[w]+' <b>'+kg(kgw[w])+'</b> kg</span>').join('')+'<span>재고금액 <b>'+won.format(Math.round(money))+'</b> 원</span></div>';
  const tool='<div class="btool"><span class="bseg" role="group" aria-label="보기"><button type="button" data-act="sview" data-v="prod" aria-pressed="'+(u.view==='prod')+'">상품별</button><button type="button" data-act="sview" data-v="lot" aria-pressed="'+(u.view!=='prod')+'">로트별</button></span><button type="button" class="bb xl needs-dl" data-act="xStock">'+B_IC.xl+'엑셀 다운로드</button>'+bPs('stock')+'</div>';
  const sig=JSON.stringify([u.q,u.bv,u.bb,u.f,u.flag,u.zero,u.sort,u.reverseSort,u.room,u.view,st.ui.cat]);
  let table;
  if(u.view==='prod'){
    const prods=groupProds(arr,val,ws),page=bPage('stock',prods,sig),o0=(u.pg-1)*u.ps;
    let tm=0;const tq=pageTotals(page,ws,true);
    const rows=page.map((p,i)=>{const L=p.L;tm+=p.m;const og=[...p.org.keys()];
      return '<tr data-act="psel" data-v="'+esc(p.k)+'" tabindex="0"><td class="c">'+(o0+i+1)+'</td><td class="c">'+bCatT(p.c)+'</td><td class="c">'+(p.c==='M'&&L.t?bMeatT(L.t):'<span class="mu">-</span>')+'</td><td><b class="nm">'+esc(L.n)+'</b></td><td class="c">'+esc(og.length>2?og.slice(0,2).join(', ')+' 외 '+(og.length-2):og.join(', ')||'-')+'</td><td class="r">'+p.lots.length+'</td><td class="c">'+(p.e?fd(p.e):'-')+'</td><td class="c">'+bDD(p.e)+'</td><td class="r">'+bN(p.w.F)+'</td><td class="r">'+bN(p.w.R)+'</td><td class="r">'+bN(p.w.A)+'</td><td class="r"><b>'+kg(p.q)+'</b></td><td class="c">'+esc(p.u)+'</td><td class="r">'+(p.m?won.format(Math.round(p.m)):'<span class="mu">-</span>')+'</td></tr>'}).join('');
    table=prods.length?'<div class="bscroll"><table class="g gf gs"><thead><tr><th style="width:3%">No</th><th style="width:6%">구분</th><th style="width:5%">육류</th><th style="width:13%">품목명</th><th style="width:10%">원산지</th><th style="width:5%">로트</th><th style="width:7%">소비기한</th><th style="width:6%">D-day</th><th style="width:7%">냉동</th><th style="width:7%">냉장</th><th style="width:6%">실온</th><th style="width:8%">재고</th><th style="width:4%">단위</th><th style="width:9%">재고금액</th></tr></thead><tbody>'+rows+'</tbody>'+
      '<tfoot><tr><td></td><td></td><td></td><td>페이지 합계'+(tq.mixed?' (kg만)':'')+'</td><td></td><td></td><td></td><td></td><td class="r">'+kg(tq.F)+'</td><td class="r">'+kg(tq.R)+'</td><td class="r">'+kg(tq.A)+'</td><td class="r">'+kg(tq.t)+'</td><td class="c">'+esc(tq.unit)+'</td><td class="r">'+won.format(Math.round(tm))+'</td></tr></tfoot></table></div>'+bPager('stock',prods.length):bEmpty('조건에 맞는 재고가 없습니다.');
  }else{
    const page=bPage('stock',arr,sig),o0=(u.pg-1)*u.ps;let tm=0;const tq=pageTotals(page,ws,false);
    const rows=page.map((L,i)=>{const v=val(L),p=priceOf(L);tm+=v*p;return bLotTr(L,v,o0+i+1,ws)}).join('');
    table=arr.length?'<div class="bscroll"><table class="g gf gs"><thead><tr><th style="width:3%">No</th><th style="width:5%">구분</th><th style="width:4%">육류</th><th style="width:10%">품목명</th><th style="width:5%">원산지</th><th style="width:8%">업체</th><th style="width:6%">입고일</th><th style="width:6%">소비기한</th><th style="width:5%">D-day</th><th style="width:6%">냉동</th><th style="width:6%">냉장</th><th style="width:5%">실온</th><th style="width:7%">재고</th><th style="width:4%">단위</th><th style="width:6%">단가</th><th style="width:8%">재고금액</th></tr></thead><tbody>'+rows+'</tbody>'+
      '<tfoot><tr><td></td><td></td><td></td><td>페이지 합계'+(tq.mixed?' (kg만)':'')+'</td><td></td><td></td><td></td><td></td><td></td><td class="r">'+kg(tq.F)+'</td><td class="r">'+kg(tq.R)+'</td><td class="r">'+kg(tq.A)+'</td><td class="r">'+kg(tq.t)+'</td><td class="c">'+esc(tq.unit)+'</td><td></td><td class="r">'+won.format(Math.round(tm))+'</td></tr></tfoot></table></div>'+bPager('stock',arr.length):
      bEmpty(u.q.trim()&&!u.zero?'지금 재고가 있는 로트 중에는 없습니다. 옵션에서 재고 0 포함을 켜면 지난 로트도 찾습니다.':'조건에 맞는 재고가 없습니다.');
  }
  box.innerHTML='<div class="stock-extra">'+stockNotes(arr,val)+'</div><div class="bs-tool">'+sum+tool+'</div>'+table;
}
function bLotTr(L,v,no,ws=WHS){
  const s=scopedRooms(L,ws),p=priceOf(L),c=catOf(L);
  const pc=p?won.format(p):(st.canWrite===false?'<span class="mu">-</span>':'<button type="button" class="blk needs-write" data-act="price" data-id="'+esc(L.id)+'">입력</button>');
  return '<tr data-lot="'+esc(L.id)+'" tabindex="0"><td class="c">'+no+'</td><td class="c">'+bCatT(c)+'</td><td class="c">'+(c==='M'&&L.t?bMeatT(L.t):'<span class="mu">-</span>')+'</td><td><b class="nm">'+esc(L.n)+'</b></td><td class="c">'+esc(L.o||'-')+'</td><td>'+esc(L.v||'-')+'</td><td class="c">'+fd(L.i)+'</td><td class="c">'+(L.e?fd(L.e):'-')+'</td><td class="c">'+bDD(L.e)+'</td>'+
    '<td class="r">'+bN(s.F)+'</td><td class="r">'+bN(s.R)+'</td><td class="r">'+bN(s.A)+'</td><td class="r"><b>'+kg(v)+'</b></td><td class="c">'+esc(unitOf(L))+'</td><td class="r">'+pc+'</td><td class="r">'+(p&&v>0?won.format(Math.round(v*p)):'<span class="mu">-</span>')+'</td></tr>';
}
function bLotCard(L,v,pick){
  const s=pick?lotStock(L):scopedRooms(L,stockWs()),on=pick&&st.ui.entry.lot===L.id;
  const inner='<span class="bc-t">'+(pick?'<span class="rad" aria-hidden="true"></span>':'')+bChip(L)+'<b>'+esc(L.n)+'</b>'+(L.o?'<span class="o">'+esc(L.o)+'</span>':'')+'<span class="sp"></span><b class="q">'+kg(v)+'<small>'+esc(unitOf(L))+'</small></b></span>'+
    '<span class="bc-g"><span><i>업체</i>'+esc(L.v||'-')+'</span><span><i>입고</i>'+fd(L.i)+'</span><span><i>소비</i>'+(L.e?fd(L.e)+' '+bDD(L.e):'-')+'</span><span><i>보관</i>'+(WHS.filter(w=>s[w]>0.004).map(bWh).join('')||'<span class="mu">-</span>')+'</span></span>';
  return pick?'<button type="button" class="bcard" data-act="pick" data-id="'+esc(L.id)+'" aria-pressed="'+on+'">'+inner+'</button>':'<div class="bcard" data-lot="'+esc(L.id)+'" role="button" tabindex="0">'+inner+'</div>';
}
function prodSheet(){
  const r=stockRows(),p=groupProds(r.arr,r.val,r.ws).find(x=>x.k===st.sheet.prod);if(!p)return '';
  const L=p.L,lots=p.lots.filter(x=>st.ui.stock.zero||r.val(x)>0.004).sort((a,b)=>(a.e||'9999')<(b.e||'9999')?-1:1);
  const kv=[['재고','<b>'+fq(p.q,p.u)+'</b>'],['보관',WHS.filter(w=>p.w[w]>0.004).map(w=>bWh(w)+' '+kg(p.w[w])).join(' ')||'-'],['재고금액',p.m?wonT(p.m):'-'],['원산지',[...p.org.entries()].map(([o,q])=>esc(o)+' '+kg(q)).join(', ')||'-'],['가장 빠른 소비기한',p.e?fd(p.e)+' '+bDD(p.e):'-']];
  const body='<table class="bkv">'+kv.map(x=>'<tr><th>'+x[0]+'</th><td>'+x[1]+'</td></tr>').join('')+'</table>'+
    '<div class="bsh-t">로트 '+lots.length+'개</div><div class="bscroll"><table class="g"><thead><tr><th>입고일</th><th>업체</th><th>원산지</th><th>소비기한</th><th>재고</th></tr></thead><tbody>'+
    lots.map(x=>'<tr data-lot="'+esc(x.id)+'" tabindex="0"><td class="c">'+fd(x.i)+'</td><td>'+esc(x.v||'-')+'</td><td class="c">'+esc(x.o||'-')+'</td><td class="c">'+(x.e?fd(x.e)+' '+bDD(x.e):'-')+'</td><td class="r"><b>'+kg(r.val(x))+'</b></td></tr>').join('')+'</tbody></table></div>'+
    '<div class="bsh-btn"><button type="button" class="bb pr needs-write" data-act="pout" data-v="'+esc(p.k)+'">출고하기</button><button type="button" class="bb" data-act="pledger" data-v="'+esc(L.n)+'">입출고내역</button></div>';
  return sheetWrap(esc(L.n),esc(CATN[p.c]),bChip(L),body);
}

/* ---------- 입고·출고·이동·조정 ---------- */
function bEBtns(label){const e=st.ui.entry;return '<div class="err" id="formErr" role="alert">'+esc(e.err)+'</div><div class="bebtn sticky"><button type="button" class="bb big" data-act="ereset">초기화</button><button type="submit" class="bb pr big" id="submitBtn"'+(e.busy?' disabled':'')+'>'+label+'</button></div>'}
function bQty(path,o){o=o||{};const e=st.ui.entry;return '<input type="text" class="bi w140 bmain" inputmode="decimal" data-f="'+path+'" value="'+esc(getPath(path))+'" placeholder="'+(o.ph||'예: 340.5')+'" aria-label="'+esc(o.label||'수량')+'">'+(o.all?'<button type="button" class="bb sm" data-act="all">전량</button>':'')+'<span class="bh2"><span class="uu">'+esc(entryUnit())+'</span>'+(o.avail?' <span id="bAvail"></span>':'')+'</span><b class="bqp" id="'+(o.prevId||'qPrev')+'"></b>'}
function bTodaySec(){const e=st.ui.entry;const t={in:'금일 입고 내역',out:'금일 출고 내역',thaw:'금일 이동 내역',refreeze:'금일 이동 내역',adj:'금일 조정 내역'}[e.mode];return bSec(t,'<span class="bsh" id="todayCnt"></span>','<div id="todayList"></div>',{cls:'btsec'})}
function renderEntry(){
  const e=st.ui.entry,m=$('#main');if(e.cat==='M'&&e.wh==='A')e.wh='F';syncHash();
  const nd=noData();if(nd){m.innerHTML=nd;return}
  if(st.canWrite===false){m.innerHTML=bSec('등록','',bEmpty('보기 전용 권한이라 등록할 수 없습니다.'));return}
  const moving=e.mode==='thaw'||e.mode==='refreeze',wide=bWide();
  const h=e.mode==='in'?bInForm(wide):moving?bMoveForm():bOutForm();
  m.innerHTML='<form id="entryForm" class="bentry" autocomplete="off" novalidate>'+h+'</form>'+(e.mode==='in'?'':datalists(''));
  document.querySelectorAll('#entryForm .dt').forEach(dtHint);
  updateEntry();
}
function bInForm(wide){
  const e=st.ui.entry,I=e.inl,it=st.items.get(e.item),c=it?it.c:e.cat;
  const pick=it?bItemSel(it):'<div class="bip"><input type="search" class="bi bmain" data-f="entry.ipq" value="'+esc(e.ipq||'')+'" placeholder="품목명, 원산지, 업체, 브랜드 (초성도 됩니다)" aria-label="품목 검색" enterkeyhint="search"><div id="itemPick" class="bip-l"></div></div>';
  const f=bFG([
    ['품목',pick,{req:1,full:1}],
    ['입고일',bDate('entry.date',{label:'입고일'}),{req:1}],
    ['제조일',bDate('entry.inl.m',{label:'제조일'})+'<span class="bh2">필요할 때만</span>'],
    ['소비기한',bDate('entry.inl.e',{exp:1,label:'소비기한'}),{req:!!EXP_REQ[c]}],
    [c==='M'?'입고중량':'입고수량',bQty('entry.q',{label:c==='M'?'입고중량':'입고수량'}),{req:1}],
    ['단가','<input type="text" class="bi w140" inputmode="decimal" data-f="entry.inl.p" value="'+esc(I.p)+'" placeholder="예: 8500" aria-label="단가"><span class="bh2">원/<span class="uu">'+esc(entryUnit())+'</span>'+(it&&I.p?' · 지난 입고 단가':'')+'</span>'],
    ['입고금액','<input type="text" class="bi w140 ro" id="bAmt" readonly tabindex="-1" aria-label="입고금액"><span class="bh2" id="bAmtP">원 (자동 계산)</span>'],
    ['로트 처리','<span id="matchNote" class="bmatch"></span>',{full:1}],
    ['비고',bTxt('data-f="entry.nt" value="'+esc(e.nt)+'" placeholder="메모 입력" aria-label="비고"'),{full:1}]
  ]);
  const form=bSec('입고 정보','<span class="bsh"><span class="rq">*</span> 필수 입력</span>',f+'<p class="bnote">품목을 검색해 고르면 구분·원산지·업체·브랜드·보관방법·단위는 품목 정보대로 들어갑니다. 같은 품목·입고일·제조일·소비기한의 로트가 있으면 그 로트에 더합니다. 수량 칸에 27.2*4처럼 계산식을 넣어도 됩니다.</p>'+bEBtns('입고등록'));
  return '<div class="bin">'+form+'</div>'+bTodaySec();
}
function bItemSel(it){
  const w=itemWh(it);
  return '<div class="bipsel">'+(it.c==='M'&&it.t?bMeat(it.t):bCat(it.c))+'<b>'+esc(it.n)+'</b><span class="mu">'+esc(itemDesc(it))+'</span><span class="sp"></span>'+bWh(w)+'<span class="bh2">'+esc(itemUnit(it))+'</span><button type="button" class="bb sm" data-act="clearItem">변경</button></div>';
}
function bOutForm(){
  const e=st.ui.entry,adj=e.mode==='adj',c=e.cat;
  const cond='<section class="bs bcbar" aria-label="조회 조건"><span class="bcbi"><b>구분</b>'+bSel('entry.cat',CATS.map(x=>[x.k,x.label]),c,{label:'구분',cls:'w100'})+'</span>'+
    (c==='M'?'<span class="bcbi"><b>창고</b>'+bRad([['F','냉동고'],['R','냉장고']],'set',e.wh,'entry.wh')+'</span>':'')+
    '<span class="bcbi grow"><b>품목·업체</b><input type="search" class="bi" data-f="entry.search" value="'+esc(e.search)+'" placeholder="품목명, 업체, 브랜드" aria-label="로트 검색"><button type="button" class="bb dk" data-b="noop">조회</button></span></section>';
  const lots=bSec(adj?'조정할 로트':'출고 가능 로트','<span class="bsh" id="bLotCnt"></span>','<div id="lotList"></div>'+(adj?'<p class="bnote">검색하면 재고가 0인 로트도 보입니다.</p>':''));
  let fields;
  if(adj)fields=[['조정일자',bDate('entry.date',{label:'조정일자'}),{req:1}],['실사 수량',bQty('entry.actual',{label:'실사 수량',ph:'실제로 잰 양',prevId:'adjPrev'}),{req:1}],['조정 사유',bTxt('data-f="entry.nt" value="'+esc(e.nt)+'" placeholder="예: 월말 실사, 해동 감량" aria-label="조정 사유"'),{full:1}]];
  else{
    const quick=uniq(partNames(['출고처','내부']).concat(st.lists.to||[])).slice(0,5);
    fields=[['출고일자',bDate('entry.date',{label:'출고일자'}),{req:1}],['출고수량',bQty('entry.q',{label:'출고수량',all:1,avail:1}),{req:1}],
      ['출고처',bTxt('list="dl-to" data-f="entry.to" value="'+esc(e.to)+'" placeholder="예: 가공실" aria-label="출고처"',{w:160})+(quick.length?'<span class="qchips">'+quick.map(v=>'<button type="button" class="bb sm" data-act="eto" data-v="'+esc(v)+'" aria-pressed="'+(e.to===v)+'">'+esc(v)+'</button>').join('')+'</span>':''),{full:1}],
      ['생산품목·용도',bTxt('list="dl-pr" data-f="entry.pr" value="'+esc(e.pr)+'" placeholder="선택 입력" aria-label="생산품목·용도"')],
      ['출고금액','<input type="text" class="bi w140 ro" id="bAmt" readonly tabindex="-1" aria-label="출고금액"><span class="bh2" id="bAmtP">원</span>'],
      ['출고 후 재고','<span id="bAfter" class="bafter">-</span>'],
      ['비고',bTxt('data-f="entry.nt" value="'+esc(e.nt)+'" placeholder="메모 입력" aria-label="비고"')]];
  }
  const info=bSec(adj?'조정 정보':'출고 정보','<span class="bsh"><span class="rq">*</span> 필수 입력</span>',(adj?'':'<div id="erpOutSelection" class="erp-out-selection" aria-live="polite"></div>')+bFG(fields)+bEBtns(adj?'조정등록':'출고등록'),adj?{}:{id:'erpOutInfo'});
  return cond+lots+info+bTodaySec();
}
function bMoveForm(){
  const e=st.ui.entry,thaw=e.mode==='thaw',from=thaw?'F':'R';
  const top='<section class="bs bmv-top">'+bFG([['이동구분',bRad([['thaw','해동 (냉동고 → 냉장고)'],['refreeze','재냉동 (냉장고 → 냉동고)']],'mode',e.mode),{req:1}],['이동일자',bDate('entry.date',{label:'이동일자'}),{req:1}]],'lw')+'</section>';
  const lots=bSec(ROOM[from]+' 원료육 로트','<span class="bsh" id="bLotCnt"></span><input type="search" class="bi w220" data-f="entry.search" value="'+esc(e.search)+'" placeholder="품목명, 업체" aria-label="로트 검색">','<div id="lotList"></div>');
  const info=bSec('이동 정보','','<div class="bmv"><div class="bmv-a">'+bFG([['이동수량',bQty('entry.q',{label:'이동수량',all:1,avail:1,ph:'예: 120'}),{req:1}],['비고',bTxt('data-f="entry.nt" value="'+esc(e.nt)+'" placeholder="예: 내일 오전 가공분" aria-label="비고"'),{full:1}]])+'</div>'+
    '<div class="bmv-b"><div class="bsh-t">이동 전·후 재고 (kg)</div><table class="g"><thead><tr><th>창고</th><th>이동 전</th><th>이동</th><th>이동 후</th></tr></thead><tbody id="bMoveTbl"></tbody></table></div></div>'+bEBtns(thaw?'해동등록':'재냉동등록'));
  return top+lots+info+bTodaySec();
}
function updateItemPick(){
  const box=$('#itemPick');if(!box)return;const e=st.ui.entry,q=e.ipq||'',qt=q.trim();
  const r=itemSearch(q,40),S=itemStats();let h='';
  if(r.list.length){
    h+='<div class="bip-h">'+(r.recent?(S.size?'최근 입고한 품목':'등록된 품목'):'검색 결과 '+r.total+'건')+'</div>';
    h+=r.list.map(it=>{const w=itemWh(it),lp=itemLastPrice(it);return '<button type="button" class="bip-r" data-act="useItem" data-id="'+esc(it.id)+'"><span class="a">'+(it.c==='M'&&it.t?bMeat(it.t):bCat(it.c))+'</span><b>'+esc(it.n)+'</b><span class="d">'+esc(itemDesc(it))+'</span><span class="e">'+bWh(w)+' '+esc(itemUnit(it))+(lp?' · '+won.format(lp)+'원':'')+'</span></button>'}).join('');
    if(r.total>r.list.length)h+='<div class="bip-h">'+(r.total-r.list.length)+'건 더 있습니다. 검색어를 더 넣어 주세요.</div>';
  }else h+=bEmpty(st.items.size?(qt?'"'+esc(qt)+'"에 맞는 품목이 없습니다.':'사용 중인 품목이 없습니다.'):'등록된 품목이 없습니다. 품목을 먼저 등록하면 여기서 검색해 고를 수 있어요.');
  h+='<button type="button" class="bip-new needs-write" data-act="itemFromEntry">'+B_IC.plus+(qt?'"'+esc(qt)+'" ':'')+'새 품목 등록</button>';
  setHtml(box,h);
}
function updateToday(){
  const box=$('#todayList');if(!box)return;const T=todayStr(),e=st.ui.entry;
  const want={in:['입고'],out:['출고'],thaw:['해동','재냉동'],refreeze:['해동','재냉동'],adj:['조정']}[e.mode]||[];
  const arr=st.txs.filter(t=>t.by&&t.by!=='import'&&t.at&&localDay(t.at)===T&&t.k!=='이동출고'&&want.includes(kindOf(t))).sort((a,b)=>(b.at||'')<(a.at||'')?-1:1);
  let amt=0;for(const t of arr)if(!t.vd&&(t.k==='입고'||t.k==='출고'))amt+=amtOf(t);
  const c=$('#todayCnt');if(c)c.textContent=arr.length?arr.length+'건'+(amt?' · '+(e.mode==='in'?'입고':'출고')+'금액 '+won.format(Math.round(amt))+'원':''):'';
  if(!arr.length){box.innerHTML=bEmpty('오늘 등록한 기록이 없습니다. 등록하면 여기에 바로 보입니다.');return}
  if(!bWide()){box.innerHTML='<div class="bcards">'+arr.slice(0,40).map(bTxCard).join('')+'</div>';return}
  box.innerHTML='<div class="bscroll"><table class="g gf gt"><thead><tr><th style="width:6%">등록시각</th><th style="width:6%">종류</th><th style="width:8%">보관</th><th style="width:16%">품목</th><th style="width:10%">업체</th><th style="width:7%">소비기한</th><th style="width:8%">수량</th><th style="width:7%">단가</th><th style="width:8%">금액(원)</th><th style="width:12%">비고</th><th style="width:6%">작성자</th><th style="width:6%">관리</th></tr></thead><tbody>'+
    arr.slice(0,100).map(t=>{const L=st.lots.get(t.l)||{n:'?'},p=priceOf(L),a=(t.k==='입고'||t.k==='출고')?amtOf(t):0;
      return '<tr data-tx="'+esc(t.id)+'" tabindex="0" class="'+(t.vd?'void':'')+'"><td class="c">'+bTime(t)+'</td><td class="c">'+bKind(kindOf(t))+'</td><td class="c">'+bWhTx(t,L)+'</td><td><span class="bnm">'+bChip(L)+esc(L.n)+'</span></td><td>'+esc(L.v||'-')+'</td><td class="c">'+(L.e?fd(L.e):'-')+'</td><td class="r">'+bQ(t)+' '+esc(unitOf(L))+'</td><td class="r">'+(p?won.format(p):'<span class="mu">-</span>')+'</td><td class="r">'+(a?won.format(Math.round(a)):'<span class="mu">-</span>')+'</td><td class="nt" title="'+esc(t.nt||'')+'">'+esc(t.nt||'')+'</td><td class="c">'+esc(bWho(t))+'</td><td class="c">'+(t.vd?bBd('취소됨','k-void'):bCanVoid(t)?'<button type="button" class="bb sm needs-write" data-act="void" data-id="'+esc(t.id)+'">취소</button>':'')+'</td></tr>'}).join('')+'</tbody></table></div>';
}
function updateEntry(){
  const e=st.ui.entry;if(!$('#entryForm'))return;
  updateToday();
  const wh=entryWh(),wide=bWide();
  if(e.mode!=='in'){
    const q=e.search.trim(),moving=e.mode==='thaw'||e.mode==='refreeze',isM=moving||e.cat==='M';
    let arr=[...st.lots.values()].filter(L=>pickable(L)&&(e.mode==='adj'&&q?lotMatch(L,q):(availOf(L)>0.004&&(!q||lotMatch(L,q)))));
    arr.sort((a,b)=>(a.e||'9999')<(b.e||'9999')?-1:(a.e||'9999')>(b.e||'9999')?1:((a.i||'')<(b.i||'')?-1:1));
    erpPrioritizeLot(arr,e);const total=arr.length;arr=arr.slice(0,wide?200:80);
    const cnt=$('#bLotCnt');if(cnt)cnt.textContent=(moving?'원료육만 옮길 수 있습니다 · ':'소비기한 빠른 순 · ')+total+'건';
    const box=$('#lotList');
    if(box){
      if(!arr.length)box.innerHTML=bEmpty(q?'검색 결과가 없습니다.':(isM?ROOM[wh]+'에 원료육 재고가 없습니다.':CATN[e.cat]+' 재고가 없습니다.'));
      else if(wide){
        const th=isM?'<th style="width:5%">선택</th><th style="width:6%">육류</th><th>품목명</th><th style="width:9%">원산지</th><th style="width:12%">업체</th><th style="width:8%">입고일</th><th style="width:8%">소비기한</th><th style="width:7%">D-day</th><th style="width:9%">냉동 재고</th><th style="width:9%">냉장 재고</th><th style="width:8%">단가</th>'
          :'<th style="width:5%">선택</th><th style="width:7%">구분</th><th>품목명</th><th style="width:9%">원산지</th><th style="width:12%">업체</th><th style="width:8%">입고일</th><th style="width:8%">소비기한</th><th style="width:7%">D-day</th><th style="width:10%">재고</th><th style="width:7%">보관</th><th style="width:8%">단가</th>';
        box.innerHTML='<div class="bscroll bpick"><table class="g gf gp"><thead><tr>'+th+'</tr></thead><tbody>'+arr.map(L=>{const s=stockOf(L.id),p=priceOf(L),on=e.lot===L.id;
          return '<tr data-act="pick" data-id="'+esc(L.id)+'" tabindex="0" class="'+(on?'on':'')+'" aria-selected="'+on+'"><td class="c"><span class="rad" aria-hidden="true"></span></td><td class="c">'+(isM?(L.t?bMeatT(L.t):'-'):bCatT(catOf(L)))+'</td><td><b class="nm">'+esc(L.n)+'</b></td><td class="c">'+esc(L.o||'-')+'</td><td>'+esc(L.v||'-')+'</td><td class="c">'+fd(L.i)+'</td><td class="c">'+(L.e?fd(L.e):'-')+'</td><td class="c">'+bDD(L.e)+'</td>'+
            (isM?'<td class="r'+(wh==='F'?' hl':'')+'">'+bN(s.F)+'</td><td class="r'+(wh==='R'?' hl':'')+'">'+bN(s.R)+'</td>':'<td class="r"><b>'+kg(availOf(L))+'</b> '+esc(unitOf(L))+'</td><td class="c">'+bWh(storeOf(L))+'</td>')+'<td class="r">'+(p?won.format(p):'<span class="mu">-</span>')+'</td></tr>'}).join('')+'</tbody></table></div>';
      }else box.innerHTML='<div class="bcards">'+arr.map(L=>bLotCard(L,availOf(L),true)).join('')+'</div>';
      if(total>arr.length)box.insertAdjacentHTML('beforeend','<p class="bnote">'+(total-arr.length)+'개 더 있습니다. 검색어로 좁혀 주세요.</p>');
    }
    const av=$('#bAvail'),L=st.lots.get(e.lot);
    const summary=$('#erpOutSelection');if(summary)summary.innerHTML=L&&pickable(L)?'<span>'+bChip(L)+' <b>'+esc(L.n)+'</b> '+esc(L.v||'')+'</span><span>소비 '+(L.e?fd(L.e):'-')+' · <b>'+esc(catOf(L)==='M'?ROOM[wh]+' 재고':'재고')+' '+esc(fq(availOf(L),unitOf(L)))+'</b></span>':'<span>출고할 로트를 선택하세요.</span>';
    if(av)av.textContent=L&&pickable(L)?'('+(moving?ROOM[wh]+' ':'가용 ')+kg(availOf(L))+')':'(로트를 고르세요)';
  }else{updateMatch();updateSug();updateItemPick()}
  document.querySelectorAll('#entryForm .uu').forEach(x=>x.textContent=entryUnit());
  updateQPrev();updateAdjPrev();
}
function updateQPrev(){
  const e=st.ui.entry,s=e.q,v=evalExpr(s),ok=v!=null&&!isNaN(v);
  const p=$('#qPrev');if(p)p.textContent=s&&/[+\-*/()×xX]/.test(String(s).replace(/^-/,''))?(ok?'= '+fq(v,entryUnit()):'계산식을 확인하세요'):'';
  if(p&&e.mode==='in'&&ok&&v>0)p.textContent=[p.textContent,receiptPreview(v)].filter(Boolean).join(' · ');
  const L=st.lots.get(e.lot),pr=e.mode==='in'?evalExpr(e.inl.p):(e.mode==='out'?priceOf(L):0);
  const am=$('#bAmt');if(am)am.value=ok&&v>0&&pr>0?won.format(Math.round(v*pr)):'';
  const ap=$('#bAmtP');if(ap&&e.mode==='out')ap.textContent=L?(pr?'원 (단가 '+won.format(pr)+'원)':'원 (단가 없음)'):'원';
  const af=$('#bAfter');if(af){if(L&&pickable(L)){const w=entryWh();af.textContent=(w?ROOM[w]+' ':'')+fq(availOf(L),unitOf(L))+' → '+fq(round2(availOf(L)-(ok&&v>0?v:0)),unitOf(L))}else af.textContent='-'}
  const mt=$('#bMoveTbl');
  if(mt){const from=e.mode==='thaw'?'F':'R',to=from==='F'?'R':'F';
    if(L&&pickable(L)){const sk=stockOf(L.id),mv=ok&&v>0?v:0;mt.innerHTML=[from,to].map(w=>{const d=w===from?-mv:mv;return '<tr><td><span class="bnm">'+bWh(w)+ROOM[w]+'</span></td><td class="r">'+kg(sk[w])+'</td><td class="r"><b class="'+(d<0?'neg':'pos')+'">'+(d<0?'−':'+')+kg(Math.abs(d))+'</b></td><td class="r"><b>'+kg(sk[w]+d)+'</b></td></tr>'}).join('')}
    else mt.innerHTML='<tr><td colspan="4" class="bempty">로트를 고르면 보입니다.</td></tr>'}
}
const bUpdateMatch0=updateMatch;
window.updateMatch=function(){bUpdateMatch0();const b=$('#matchNote');if(b&&!b.innerHTML.trim())b.innerHTML='<span class="mu">새 로트로 등록</span>'};

/* ---------- 입출고내역 ---------- */
function bLedgerData(skip){
  const u=st.ui.ledger;let rows=ledgerRows(skip).filter(t=>t.k!=='이동출고');const n=u.bn||'',v=u.bv||'',pr=u.bpr||'',nt=u.bnt||'';
  if(n||v||pr||nt)rows=rows.filter(t=>{const L=st.lots.get(t.l)||{};return (!n||qMatch([L.n],n))&&(!v||qMatch([L.v],v))&&(!pr||qMatch([t.pr],pr))&&(!nt||qMatch([t.nt],nt))});
  return rows;
}
function bLKind(){const k=st.ui.ledger.f.k;if(!k||!k.length)return '';if(k.length===2&&k.includes('해동')&&k.includes('재냉동'))return '이동';return k.length===1?k[0]:''}
function bLCond(){
  const u=st.ui.ledger,f1=k=>(u.f[k]||[])[0]||'';
  const tos=uniq(st.txs.filter(t=>t.k==='출고'&&t.to).map(t=>t.to)).sort();
  const bys=uniq(st.txs.map(t=>t.by==='import'?'엑셀 이관':(t.by?who(t.by):'')).filter(Boolean)).sort();
  return [
    ['기간','<span class="bdr"><input type="text" class="bi w112" inputmode="decimal" autocomplete="off" data-bdate="from" value="'+esc(u.from||'')+'" placeholder="예: 1120" aria-label="시작일 (예: 11/20, 1120, 281120)"><span class="tl">~</span><input type="text" class="bi w112" inputmode="decimal" autocomplete="off" data-bdate="to" value="'+esc(u.to||'')+'" placeholder="예: 1120" aria-label="종료일 (예: 11/20, 1120, 281120)"><button type="button" class="bb sm ic" data-act="openPeriod" aria-label="기간 설정">'+B_IC.cal+'</button></span>',{w2:1}],
    ['보관',WHS.map(w=>bChk('ledger.w',WHN[w],(u.f.w||[]).includes(WHN[w]),WHN[w])).join('')],
    ['구분',bSel('cat',bCatOpts(),st.ui.cat,{label:'구분'})],
    ['품목명',bTxt('data-f="ledger.bn" value="'+esc(u.bn||'')+'" placeholder="품목명 입력" aria-label="품목명"')],
    ['업체',bTxt('data-f="ledger.bv" value="'+esc(u.bv||'')+'" placeholder="업체명 입력" aria-label="업체"')],
    ['출고처',bSel('ledger.to',[['','전체']].concat(tos.map(x=>[x,x])),f1('to'),{label:'출고처'})],
    ['생산품목·용도',bTxt('data-f="ledger.bpr" value="'+esc(u.bpr||'')+'" placeholder="용도 입력" aria-label="생산품목·용도"')],
    ['작성자',bSel('ledger.by',[['','전체']].concat(bys.map(x=>[x,x])),f1('by'),{label:'작성자'})],
    ['비고 검색',bTxt('data-f="ledger.bnt" value="'+esc(u.bnt||'')+'" placeholder="2자 이상" aria-label="비고 검색"')],
    ['옵션','<label class="bck"><input type="checkbox" data-f="ledger.showVoid"'+(u.showVoid?' checked':'')+'>취소 기록 포함</label>']
  ];
}
function renderLedger(){
  const u=st.ui.ledger,m=$('#main');const nd=noData();if(nd){m.innerHTML=nd;return}
  if(bWide()){m.innerHTML=bCond(bLCond(),'lreset')+'<section class="bs-tabs"><nav class="btabs" id="bLdTabs" aria-label="종류"></nav><div class="bs bs-flat" id="ledBody"></div></section>';updateLedger();return}
  const Q=[['today','오늘'],['yday','전일'],['week','주간'],['month','당월'],['pmonth','전월']];
  m.innerHTML='<div class="bmf"><div class="bmf-r bdr"><input type="text" class="bi" inputmode="decimal" autocomplete="off" data-bdate="from" value="'+esc(u.from||'')+'" placeholder="예: 1120" aria-label="시작일 (예: 11/20, 1120, 281120)"><span class="tl">~</span><input type="text" class="bi" inputmode="decimal" autocomplete="off" data-bdate="to" value="'+esc(u.to||'')+'" placeholder="예: 1120" aria-label="종료일 (예: 11/20, 1120, 281120)"><button type="button" class="bb ic" data-act="openPeriod" aria-label="기간 설정">'+B_IC.cal+'</button></div>'+
    '<div class="bmf-q">'+Q.map(q=>'<button type="button" class="bb" data-b="lq" data-v="'+q[0]+'">'+q[1]+'</button>').join('')+'<button type="button" class="bb" data-b="ldet" aria-expanded="'+!!u.bopen+'">상세 조건</button></div>'+
    (u.bopen?'<div class="bmf-det">'+bLCond().slice(1).map(r=>'<div class="bcr"><div class="bcl">'+r[0]+'</div><div class="bcv">'+r[1]+'</div></div>').join('')+'<div class="bcb"><button type="button" class="bb" data-b="lreset">초기화</button></div></div>':'')+
    '<div class="bmf-k" id="bLdTabs"></div></div><div class="bml" id="bLdSum"></div><div id="ledBody"></div>';
  updateLedger();
}
function updateLedger(){
  const box=$('#ledBody');if(!box)return;const nd=noData();if(nd){box.innerHTML=nd;return}
  const u=st.ui.ledger,wide=bWide();
  const base=bLedgerData('k'),cnt={'':base.length};for(const t of base){const k=kindOf(t);cnt[k]=(cnt[k]||0)+1}cnt['이동']=(cnt['해동']||0)+(cnt['재냉동']||0);
  const cur=bLKind(),tabs=wide?[['','전체'],['입고','입고'],['출고','출고'],['해동','해동'],['재냉동','재냉동'],['조정','조정']]:[['','전체'],['입고','입고'],['출고','출고'],['이동','이동'],['조정','조정']];
  const tb=$('#bLdTabs');if(tb)tb.innerHTML=tabs.map(([k,l])=>'<button type="button" data-b="lkind" data-v="'+k+'" aria-pressed="'+(cur===k)+'">'+l+' <b>'+(cnt[k]||0)+'</b></button>').join('');
  const rows=bLedgerData();
  let nin=0,nout=0,kin=0,kout=0,amt=0;for(const t of rows){if(t.vd)continue;const isKg=unitOf(st.lots.get(t.l))==='kg';if(t.k==='입고'){nin++;if(isKg)kin+=t.q}else if(t.k==='출고'){nout++;if(isKg)kout-=t.q;amt+=amtOf(t)}}
  const sum='<span>입고 '+nin+'건 <b>'+kg(kin)+'</b> kg</span><span>출고 '+nout+'건 <b>'+kg(kout)+'</b> kg</span><span>출고금액 <b>'+won.format(Math.round(amt))+'</b> 원</span>';
  if(!wide){
    const s=$('#bLdSum');if(s)s.innerHTML=sum;
    const lim=u.mlim||50,shown=rows.slice(0,lim);
    box.innerHTML=rows.length?'<div class="bcards">'+shown.map(bTxCard).join('')+bMore('ledger',rows.length,shown.length)+'</div>':bEmpty('이 조건의 기록이 없습니다.');
    return;
  }
  const sig=JSON.stringify([u.from,u.to,u.q,u.showVoid,u.f,u.bn,u.bv,u.bpr,u.bnt,st.ui.cat]);
  const page=bPage('ledger',rows,sig),o0=(u.pg-1)*u.ps;let pa=0;
  const tr=page.map((t,i)=>{const L=st.lots.get(t.l)||{n:'?'},p=priceOf(L),a=(t.k==='입고'||t.k==='출고')?amtOf(t):0;if(!t.vd&&t.k==='출고')pa+=a;
    return '<tr class="'+(t.vd?'void':'')+'" data-tx="'+esc(t.id)+'" tabindex="0"><td class="c">'+(o0+i+1)+'</td><td class="c">'+bMD(t.d)+'</td><td class="c">'+(bTime(t)||'<span class="mu">-</span>')+'</td><td class="c">'+bKind(kindOf(t))+'</td><td class="c">'+bWhTx(t,L)+'</td><td class="c">'+bChip(L)+'</td><td><b class="nm">'+esc(L.n||'?')+'</b>'+(t.vd?' '+bBd('취소','k-void'):'')+'</td><td>'+esc(L.v||'-')+'</td><td class="c">'+(L.e?fd(L.e):'-')+'</td>'+
      '<td class="r">'+bQ(t)+'</td><td class="c">'+esc(unitOf(L))+'</td><td class="r">'+(p?won.format(p):'<span class="mu">-</span>')+'</td><td class="r">'+(a?won.format(Math.round(a)):'<span class="mu">-</span>')+'</td><td>'+esc(t.k==='출고'?(t.to||'-'):'')+'</td><td>'+esc(t.pr||'')+'</td><td class="nt" title="'+esc(t.nt||'')+'">'+esc(t.nt||'')+'</td><td class="c">'+esc(bWho(t))+'</td></tr>'}).join('');
  const tool='<div class="btool"><button type="button" class="bb xl needs-dl" data-act="xLedger">'+B_IC.xl+'엑셀 다운로드</button>'+bPs('ledger')+'</div>';
  box.innerHTML='<div class="bs-tool"><div class="bsum">'+sum+'</div>'+tool+'</div>'+(rows.length?'<div class="bscroll"><table class="g gf gl"><thead><tr><th style="width:3%">No</th><th style="width:5%">일자</th><th style="width:4%">시각</th><th style="width:5%">종류</th><th style="width:7%">보관</th><th style="width:5%">구분</th><th style="width:10%">품목명</th><th style="width:7%">업체</th><th style="width:6%">소비기한</th><th style="width:6%">수량</th><th style="width:3%">단위</th><th style="width:5%">단가</th><th style="width:7%">금액</th><th style="width:6%">출고처</th><th style="width:7%">생산품목·용도</th><th>비고</th><th style="width:5%">작성자</th></tr></thead><tbody>'+tr+'</tbody>'+
    '<tfoot><tr><td></td><td></td><td></td><td colspan="3">페이지 출고금액 합계</td><td></td><td></td><td></td><td></td><td></td><td></td><td class="r">'+won.format(Math.round(pa))+'</td><td></td><td></td><td></td><td></td></tr></tfoot></table></div>'+bPager('ledger',rows.length):bEmpty('이 조건의 기록이 없습니다.'));
}
function bTxCard(t){
  const L=st.lots.get(t.l)||{n:'?'},sub=[t.k==='출고'?t.to:(L.v||''),t.pr,bWho(t)].filter(Boolean).join(' · ');
  return '<div class="bcard btx'+(t.vd?' void':'')+'" data-tx="'+esc(t.id)+'" role="button" tabindex="0"><span class="bc-t">'+bKind(kindOf(t))+bWhTx(t,L)+'<span class="tm">'+bMD(t.d)+' '+bTime(t)+'</span><span class="sp"></span>'+bQ(t)+'<small>'+esc(unitOf(L))+'</small></span>'+
    '<span class="bc-n">'+bChip(L)+'<b>'+esc(L.n)+'</b>'+(t.vd?bBd('취소','k-void'):'')+'</span>'+(sub?'<span class="bc-s">'+esc(sub)+'</span>':'')+'</div>';
}
function txSheet(){
  const t=st.txs.find(x=>x.id===st.sheet.tx);if(!t)return '';const L=st.lots.get(t.l)||{n:'?'};
  const un=unitOf(L),k=kindOf(t),p=priceOf(L),a=(t.k==='입고'||t.k==='출고')?amtOf(t):0,cv=bCanVoid(t);
  const kv=[['종류',bKind(k)],['일자',esc(dLong(t.d))],['보관',bWhTx(t,L)],['수량',bQ(t)+' '+esc(un)],['품목',bChip(L)+' '+esc(L.n)],['업체',esc(L.v||'-')],['원산지',esc(L.o||'-')],['소비기한',L.e?esc(fd(L.e))+' '+bDD(L.e):'-'],['단가',p?won.format(p)+'원/'+esc(un):'-'],
    a?['금액',wonT(a)]:null,t.k==='출고'?['출고처',esc(t.to||'-')]:null,t.pr?['생산품목·용도',esc(t.pr)]:null,['작성자',esc(bWho(t))],
    t.at&&t.by!=='import'?['등록 시각',esc(localDay(t.at)+' '+new Date(t.at).toTimeString().slice(0,5))]:null,t.nt?['비고',esc(t.nt)]:null,
    t.vd?['취소','<span class="neg">'+esc(localDay(t.vd.at||''))+' '+esc(who(t.vd.by))+(t.vd.why?', 사유: '+esc(t.vd.why):'')+'</span>']:null].filter(Boolean);
  const body='<table class="bkv">'+kv.map(x=>'<tr><th>'+x[0]+'</th><td>'+x[1]+'</td></tr>').join('')+'</table>'+
    '<div class="bsh-btn"><button type="button" class="bb" data-act="txLot" data-id="'+esc(t.l)+'">로트 보기</button>'+(cv?'<button type="button" class="bb danger needs-write" data-act="void" data-id="'+esc(t.id)+'">이 기록 취소</button>':'')+'</div>'+
    (cv?'<p class="bnote">취소한 기록은 재고에서 빠지고 내역에는 남습니다. 마감된 달의 기록은 취소할 수 없습니다.</p>':(!t.vd&&locked(t.d)?'<p class="bnote">마감된 달의 기록이라 취소할 수 없습니다.</p>':''));
  return sheetWrap(esc(k)+' 기록',esc(L.n),'',body);
}

/* ---------- 품목관리·거래처관리 ---------- */
function bMasterRows(){
  const u=st.ui.master,isI=u.tab==='items',all=[...(isI?st.items:st.parts).values()];
  const arr=all.filter(r=>(u.use==='on'?!r.off:u.use==='off'?!!r.off:true)&&(isI?(inCat({c:r.c})&&(!u.t||(r.c==='M'&&r.t===u.t))&&(!u.w||(u.w==='-'?!r.w:r.w===u.w))):(!u.pk||u.pk==='all'||r.k===u.pk))&&
    qMatch(isI?[r.n,r.o,r.code,r.v,r.memo]:[r.n,r.man,r.tel,r.biz,r.memo],u.q));
  arr.sort(isI?(a,b)=>(a.c+(a.t||'')+a.n+(a.o||''))<(b.c+(b.t||'')+b.n+(b.o||''))?-1:1:(a,b)=>(a.k+a.n)<(b.k+b.n)?-1:1);
  return {all,arr};
}
function renderMaster(){
  const u=st.ui.master,isI=u.tab==='items',m=$('#main');syncHash();
  const nd=noData();if(nd){m.innerHTML=nd;return}
  if(bWide()){
    const use=['사용여부',bSel('master.use',[['','전체'],['on','사용'],['off','사용 안 함']],u.use||'',{label:'사용여부'})];
    const cond=isI?bCond([['구분',bSel('cat',bCatOpts(),st.ui.cat,{label:'구분'})],['육류',bSel('master.t',[['','전체']].concat(MEATS.map(x=>[x.k,x.label])),u.t||'',{label:'육류'})],
      ['보관방법',bSel('master.w',[['','전체'],['F','냉동'],['R','냉장'],['A','실온'],['-','정하지 않음']],u.w||'',{label:'보관방법'})],use,
      ['검색어',bTxt('data-f="master.q" value="'+esc(u.q)+'" placeholder="품목명, 원산지, 업체, 브랜드, 코드" aria-label="검색어"')]],'mreset')
      :bCond([['구분',bSel('master.pk',[['all','전체']].concat(PKINDS.map(k=>[k,k])),u.pk||'all',{label:'구분'})],use,['검색어',bTxt('data-f="master.q" value="'+esc(u.q)+'" placeholder="거래처명, 담당자, 연락처" aria-label="검색어"')]],'mreset');
    m.innerHTML=cond+'<section class="bs bs-flat" id="masterBody"></section><div id="bDetail"></div>';
  }else{
    const nI=st.items.size,nP=st.parts.size;
    m.innerHTML='<div class="bmf"><div class="bmf-t"><a href="#items" aria-pressed="'+isI+'">품목 '+nI+'</a><a href="#parts" aria-pressed="'+!isI+'">거래처 '+nP+'</a></div>'+
      '<div class="bmf-r">'+(isI?bSel('cat',[['all','구분 전체']].concat(CATS.map(c=>[c.k,c.label])),st.ui.cat,{label:'구분',cls:'w40'}):bSel('master.pk',[['all','구분 전체']].concat(PKINDS.map(k=>[k,k])),u.pk||'all',{label:'구분',cls:'w40'}))+
      '<input type="search" class="bi" data-f="master.q" value="'+esc(u.q)+'" placeholder="'+(isI?'품목명, 코드':'거래처명, 담당자')+'" aria-label="검색"><button type="button" class="bb dk" data-b="noop">조회</button></div></div><div id="masterBody"></div>';
  }
  updateMaster();
  if(st.sheet&&(st.sheet.item||st.sheet.part))renderSheet();
}
function updateMaster(){
  const box=$('#masterBody');if(!box)return;const nd=noData();if(nd){box.innerHTML=nd;return}
  const u=st.ui.master,isI=u.tab==='items',wide=bWide(),{all,arr}=bMasterRows();
  const btns='<button type="button" class="bb needs-write" data-act="impPick" data-v="'+u.tab+'">'+B_IC.up+'엑셀 일괄등록</button><button type="button" class="bb xl needs-dl" data-act="expMaster">'+B_IC.xl+'엑셀 다운로드</button><button type="button" class="bb pr needs-write" data-act="'+(isI?'newItem':'newPart')+'">'+B_IC.plus+(isI?'품목등록':'거래처등록')+'</button>';
  if(!all.length){
    box.innerHTML='<div class="bs-tool"><div class="bsum">등록된 '+(isI?'품목이':'거래처가')+' 없습니다.</div><div class="btool">'+btns+'</div></div>'+bEmpty((isI?'품목을 등록하면 입고할 때 목록에서 골라 넣을 수 있어요.':'거래처를 등록하면 입고·출고 때 목록에서 고를 수 있어요.')+(st.lots.size?' <button type="button" class="blk needs-write" data-act="derive" data-v="'+u.tab+'">기존 기록에서 목록 만들기</button>':''));
    return;
  }
  const head='<div class="bs-tool"><div class="bsum"><span>조회결과 <b>'+arr.length+'</b>건</span><span class="mu">'+(wide?'행을 누르면 아래에서 수정합니다. ':'')+'엑셀로 내려받은 파일을 고쳐 올리면 한 번에 등록·수정됩니다.</span></div><div class="btool">'+btns+'</div></div>';
  if(!wide){
    const lim=u.mlim||50,shown=arr.slice(0,lim);
    box.innerHTML=head+(arr.length?'<div class="bcards">'+shown.map(r=>isI?
      '<div class="bcard'+(r.off?' off':'')+'" data-item="'+esc(r.id)+'" role="button" tabindex="0"><span class="bc-t">'+(r.c==='M'&&r.t?bMeat(r.t):bCat(r.c))+'<b>'+esc(r.n)+'</b>'+(r.o?'<span class="o">'+esc(r.o)+'</span>':'')+'<span class="sp"></span><span class="o">'+esc(r.code||'')+'</span></span>'+
        '<span class="bc-g"><span><i>업체</i>'+esc(r.v||'-')+'</span>'+(r.b?'<span><i>브랜드</i>'+esc(r.b)+'</span>':'')+'<span><i>단가</i>'+(r.p?won.format(r.p)+'원':'-')+'</span><span><i>단위</i>'+esc(r.u||'-')+'</span><span><i>보관</i>'+(r.w?(r.c==='M'?ROOM[r.w]+' 입고':WHN[r.w]):'-')+(r.off?' '+bBd('사용 안 함','u-off'):'')+'</span></span></div>':
      '<div class="bcard'+(r.off?' off':'')+'" data-part="'+esc(r.id)+'" role="button" tabindex="0"><span class="bc-t">'+bBd(esc(r.k),'c-K')+'<b>'+esc(r.n)+'</b><span class="sp"></span>'+(r.off?bBd('사용 안 함','u-off'):'')+'</span><span class="bc-g"><span><i>담당자</i>'+esc(r.man||'-')+'</span><span><i>연락처</i>'+esc(r.tel||'-')+'</span></span></div>').join('')+bMore('master',arr.length,shown.length)+'</div>':bEmpty('조건에 맞는 '+(isI?'품목이':'거래처가')+' 없습니다.'));
    return;
  }
  const sig=JSON.stringify([u.tab,u.q,u.t,u.w,u.use,u.pk,st.ui.cat]);
  const page=bPage('master',arr,sig),o0=(u.pg-1)*u.ps,sel=st.sheet&&(st.sheet.item||st.sheet.part);
  const use=r=>r.off?bBd('사용 안 함','u-off'):bBd('사용','u-on');
  const table=isI?'<thead><tr><th style="width:4%">No</th><th style="width:9%">품목코드</th><th style="width:7%">구분</th><th style="width:5%">육류</th><th style="width:13%">품목명</th><th style="width:7%">원산지</th><th style="width:10%">업체</th><th style="width:8%">브랜드</th><th style="width:5%">단위</th><th style="width:8%">보관방법</th><th style="width:8%">기본단가</th><th>메모</th><th style="width:8%">사용</th></tr></thead><tbody>'+
      page.map((r,i)=>'<tr data-item="'+esc(r.id)+'" tabindex="0" class="'+(r.off?'off':'')+(sel===r.id?' on':'')+'"><td class="c">'+(o0+i+1)+'</td><td>'+esc(r.code||'-')+'</td><td class="c">'+bCatT(r.c)+'</td><td class="c">'+(r.c==='M'&&r.t?bMeatT(r.t):'<span class="mu">-</span>')+'</td><td><b class="nm">'+esc(r.n)+'</b></td><td class="c">'+esc(r.o||'-')+'</td><td>'+esc(r.v||'-')+'</td><td>'+esc(r.b||'-')+'</td><td class="c">'+esc(r.u||'-')+'</td><td class="c">'+(r.w?bWh(r.w)+(r.c==='M'?' 입고':''):'<span class="mu">-</span>')+'</td><td class="r">'+(r.p?won.format(r.p):'<span class="mu">-</span>')+'</td><td class="nt">'+esc(r.memo||'')+'</td><td class="c">'+use(r)+'</td></tr>').join('')
    :'<thead><tr><th style="width:5%">No</th><th style="width:9%">구분</th><th style="width:20%">거래처명</th><th style="width:11%">담당자</th><th style="width:14%">연락처</th><th style="width:13%">사업자번호</th><th>메모</th><th style="width:9%">사용</th></tr></thead><tbody>'+
      page.map((r,i)=>'<tr data-part="'+esc(r.id)+'" tabindex="0" class="'+(r.off?'off':'')+(sel===r.id?' on':'')+'"><td class="c">'+(o0+i+1)+'</td><td class="c">'+esc(r.k)+'</td><td><b class="nm">'+esc(r.n)+'</b></td><td class="c">'+esc(r.man||'-')+'</td><td class="c">'+esc(r.tel||'-')+'</td><td class="c">'+esc(r.biz||'-')+'</td><td class="nt">'+esc(r.memo||'')+'</td><td class="c">'+use(r)+'</td></tr>').join('');
  box.innerHTML=head+(arr.length?'<div class="bscroll"><table class="g gf gm">'+table+'</tbody></table></div>'+bPager('master',arr.length):bEmpty('조건에 맞는 '+(isI?'품목이':'거래처가')+' 없습니다.'));
}
function bItemForm(){
  const E=st.sheet.form,isNew=st.sheet.item==='new',M=E.c==='M';
  const f=bFG([
    ['품목코드',bTxt('name="code" value="'+esc(E.code||'')+'" placeholder="선택 입력" aria-label="품목코드"',{w:160})],
    ['구분',bRad(CATS.map(x=>[x.k,x.label]),'ifCat',E.c),{req:1}],
    [esc(NAME_LABEL[E.c]),bTxt('name="n" list="dl-n" value="'+esc(E.n)+'" aria-label="'+esc(NAME_LABEL[E.c])+'"'),{req:1}],
    M?['육류',bRad(MEATS.map(x=>[x.k,x.label]),'ifMeat',E.t),{req:1}]:null,
    ['원산지',bTxt('name="o" list="dl-o" value="'+esc(E.o||'')+'" aria-label="원산지"',{w:160})],
    ['단위','<select class="bsel w104" name="u" aria-label="단위">'+UNITS.map(x=>'<option'+(x===E.u?' selected':'')+'>'+x+'</option>').join('')+'</select>'],
    ['보관방법',bRadN('w',[['',M?'냉동고 (기본)':'구분 기본값']].concat((M?['F','R']:WHS).map(w=>[w,M?ROOM[w]:WHN[w]])),E.w||'')],
    ['업체',bTxt('name="v" list="dl-v" value="'+esc(E.v||'')+'" aria-label="업체"')],
    ['브랜드',bTxt('name="b" list="dl-b" value="'+esc(E.b||'')+'" placeholder="선택 입력" aria-label="브랜드"',{w:160})],
    ['기본 단가',bTxt('name="p" inputmode="decimal" value="'+esc(E.p==null?'':E.p)+'" aria-label="기본 단가"',{w:140})+'<span class="bh2">원/단위 · 입고 기록이 없을 때 씀</span>'],
    ['사용여부',bRadN('offr',[['0','사용'],['1','사용 안 함']],E.off?'1':'0')+'<input type="checkbox" name="off" hidden'+(E.off?' checked':'')+'>'],
    ['메모',bTxt('name="memo" value="'+esc(E.memo||'')+'" aria-label="메모"'),{full:1}]
  ]);
  return bSec(isNew?'품목 등록':'품목 상세 · '+esc(E.n),'<span class="bsh">사용 안 함으로 두면 목록과 입고 추천에서 숨깁니다</span>','<form id="itemForm" novalidate>'+f+'<div class="err" id="itemErr" role="alert"></div><div class="bebtn">'+
    (isNew?'':'<button type="button" class="bb danger needs-write" data-act="delMaster" data-v="items">삭제</button>')+'<span class="grow"></span><button type="button" class="bb" data-act="closeSheet">닫기</button><button type="submit" class="bb pr needs-write">저장</button></div></form>'+datalists(E.c),{cls:'bdet'});
}
function bPartForm(){
  const E=st.sheet.form,isNew=st.sheet.part==='new';
  const f=bFG([
    ['거래처명',bTxt('name="n" value="'+esc(E.n)+'" aria-label="거래처명"'),{req:1}],
    ['구분','<select class="bsel w104" name="k" aria-label="구분">'+PKINDS.map(k=>'<option'+(E.k===k?' selected':'')+'>'+k+'</option>').join('')+'</select>'],
    ['담당자',bTxt('name="man" value="'+esc(E.man||'')+'" aria-label="담당자"',{w:160})],
    ['연락처',bTxt('name="tel" inputmode="tel" value="'+esc(E.tel||'')+'" aria-label="연락처"',{w:160})],
    ['사업자번호',bTxt('name="biz" inputmode="numeric" value="'+esc(E.biz||'')+'" aria-label="사업자번호"',{w:160})],
    ['사용여부',bRadN('offr',[['0','사용'],['1','사용 안 함']],E.off?'1':'0')+'<input type="checkbox" name="off" hidden'+(E.off?' checked':'')+'>'],
    ['메모',bTxt('name="memo" value="'+esc(E.memo||'')+'" aria-label="메모"'),{full:1}]
  ]);
  return bSec(isNew?'거래처 등록':'거래처 상세 · '+esc(E.n),'<span class="bsh">사용 안 함으로 두면 입력할 때 추천에서 숨깁니다</span>','<form id="partForm" novalidate>'+f+'<div class="err" id="partErr" role="alert"></div><div class="bebtn">'+
    (isNew?'':'<button type="button" class="bb danger needs-write" data-act="delMaster" data-v="partners">삭제</button>')+'<span class="grow"></span><button type="button" class="bb" data-act="closeSheet">닫기</button><button type="submit" class="bb pr needs-write">저장</button></div></form>',{cls:'bdet'});
}
function bMasterHi(){const s=st.sheet,id=s&&(s.item||s.part);document.querySelectorAll('#masterBody tr[data-item],#masterBody tr[data-part]').forEach(r=>r.classList.toggle('on',(r.dataset.item||r.dataset.part)===id))}
const bRenderSheet0=renderSheet,bCloseSheet0=closeSheet;
window.renderSheet=function(){
  const s=st.sheet,d=$('#bDetail');
  if(s&&(s.item||s.part)&&st.ui.route==='master'&&bWide()&&d){
    $('#sheet').innerHTML='';d.innerHTML=s.item?bItemForm():bPartForm();bMasterHi();
    if(s.item==='new'||s.part==='new'||!d.dataset.shown){d.dataset.shown='1';d.scrollIntoView({block:'nearest'})}
    return;
  }
  if(d&&d.innerHTML)d.innerHTML='';
  bRenderSheet0();
};
window.closeSheet=function(){bCloseSheet0();const d=$('#bDetail');if(d){d.innerHTML='';delete d.dataset.shown}bMasterHi()};

/* ---------- 분석·마감 (2안 own screen; the sums come from the engine) ---------- */
function bBar(v,max,cls){return '<span class="bbar"><i class="'+(cls||'')+'" style="width:'+(max>0?Math.max(0,Math.min(100,v/max*100)).toFixed(1):0)+'%"></i></span>'}
function bGroupTbl(rows,useAmt,first,o){
  o=o||{};const tot=rows.reduce((s,x)=>s+(useAmt?x.a:x.kgq),0);
  rows=rows.slice().sort((x,y)=>(useAmt?y.a-x.a:y.kgq-x.kgq)||y.n-x.n);const shown=rows.slice(0,o.limit||15);const max=shown.length?(useAmt?shown[0].a:shown[0].kgq):0;
  if(!rows.length)return bEmpty('이 달 출고 기록이 없습니다.');
  return '<div class="bscroll"><table class="g"><thead><tr><th style="width:6%">순위</th><th>'+first+'</th><th style="width:16%">출고금액(원)</th><th style="width:14%">출고량(kg)</th><th style="width:9%">건수</th><th style="width:24%">비중</th></tr></thead><tbody>'+
    shown.map((x,i)=>{const v=useAmt?x.a:x.kgq;return '<tr><td class="c">'+(i+1)+'</td><td><span class="bnm">'+x.label+'</span></td><td class="r">'+(x.a?won.format(Math.round(x.a)):'<span class="mu">-</span>')+'</td><td class="r">'+bN(x.kgq)+'</td><td class="r">'+x.n+'</td><td><span class="bpct">'+bBar(v,max)+'<b>'+(tot>0?(v/tot*100).toFixed(1):'0.0')+'%</b></span></td></tr>'}).join('')+
    '</tbody></table></div>'+(rows.length>shown.length?'<p class="bnote">외 '+(rows.length-shown.length)+'개</p>':'');
}
function renderReport(){
  const m=$('#main');const nd=noData();if(nd){m.innerHTML=nd;return}
  const u=st.ui.report,months=monthsList();if(!months.includes(u.ym))u.ym=months[0];
  if(!['all','F','R'].includes(u.wh))u.wh='all';const wh=st.ui.cat==='M'?u.wh:'all';
  const outs=monthOut(u.ym,wh);let amt=0,priced=0,kgo=0;for(const t of outs){const a=amtOf(t);if(a){amt+=a;priced++}kgo+=kgOut(t)}
  const prevAmt=monthOut(addMonths(u.ym,-1),wh).reduce((s,t)=>s+amtOf(t),0),useAmt=amt>0;
  let stockAmt=0,unpriced=0;for(const L of st.lots.values()){if(L._missing||!inCat(L))continue;const q=totOf(L.id);if(q>0.004){stockAmt+=q*priceOf(L);if(!priceOf(L))unpriced++}}
  const cond='<section class="bs bcbar" aria-label="조회 조건"><span class="bcbi"><b>대상월</b><select class="bsel w140" data-f="report.ym" aria-label="대상월">'+months.map(x=>'<option value="'+x+'"'+(x===u.ym?' selected':'')+'>'+ymLabel(x)+'</option>').join('')+'</select></span>'+
    '<span class="bcbi"><b>구분</b>'+bSel('cat',bCatOpts(),st.ui.cat,{label:'구분',cls:'w100'})+'</span>'+
    (st.ui.cat==='M'?'<span class="bcbi"><b>창고</b>'+bRad([['all','전체'],['F','냉동고'],['R','냉장고']],'set',u.wh,'report.wh')+'</span>':'')+
    '<span class="bcbi grow"></span><span class="btool"><button type="button" class="bb xl needs-dl" data-act="xSubul">'+B_IC.xl+'수불부 다운로드</button><button type="button" class="bb xl needs-dl" data-act="xMonthEnd">'+B_IC.xl+'월말 재고 다운로드</button></span></section>';
  // 1. 재고·출고금액 분석
  const pct=useAmt&&prevAmt>0?(amt-prevAmt)/prevAmt*100:null;
  const strip='<div class="brs">'+
    '<div class="brs-c big"><span>'+ymLabel(u.ym)+' 출고금액</span><b>'+(useAmt?won.format(Math.round(amt)):'-')+'<small>원</small></b><span>'+(pct==null?'전월 '+won.format(Math.round(prevAmt))+'원':'전월보다 <b class="'+(pct>=0?'pos':'neg')+'">'+Math.abs(pct).toFixed(1)+'% '+(pct>=0?'많음':'적음')+'</b>')+'</span></div>'+
    '<div class="brs-c"><span>출고</span><b>'+outs.length+'<small>건</small></b></div><div class="brs-c"><span>출고량 (kg 품목)</span><b>'+kg(kgo)+'<small>kg</small></b></div>'+
    '<div class="brs-c"><span>단가 있는 출고</span><b>'+priced+'<small>건</small></b></div><div class="brs-c"><span>현재 재고금액</span><b>'+won.format(Math.round(stockAmt))+'<small>원</small></b></div></div>'+
    (!useAmt&&outs.length?'<p class="bnote">이 달 출고 '+outs.length+'건에 단가가 없어 금액을 계산하지 못했습니다. 아래 표는 출고량(kg) 기준입니다. 로트에 단가를 넣으면 지난 출고까지 금액이 다시 계산됩니다. <button type="button" class="blk needs-write" data-act="noprice">단가 없는 로트 보기</button></p>':
      (useAmt&&priced<outs.length?'<p class="bnote">단가 없는 출고 '+(outs.length-priced)+'건은 금액에서 빠졌습니다.</p>':''));
  const six=[];for(let i=5;i>=0;i--){const mm=addMonths(u.ym,-i),o=monthOut(mm,wh);six.push({m:mm,a:o.reduce((s,t)=>s+amtOf(t),0),k:o.reduce((s,t)=>s+kgOut(t),0),n:o.length})}
  const sixAmt=six.some(x=>x.a>0),sixMax=Math.max(0,...six.map(x=>sixAmt?x.a:x.k));
  const sixTbl='<div class="bscroll"><table class="g"><thead><tr><th style="width:16%">월</th><th style="width:20%">출고금액(원)</th><th style="width:16%">출고량(kg)</th><th style="width:10%">건수</th><th>'+(sixAmt?'출고금액':'출고량')+'</th></tr></thead><tbody>'+
    six.map(x=>'<tr class="'+(x.m===u.ym?'on':'')+'"><td class="c">'+ymLabel(x.m)+'</td><td class="r">'+(x.a?won.format(Math.round(x.a)):'<span class="mu">-</span>')+'</td><td class="r">'+bN(x.k)+'</td><td class="r">'+x.n+'</td><td>'+bBar(sixAmt?x.a:x.k,sixMax,x.m===u.ym?'':'dim')+'</td></tr>').join('')+'</tbody></table></div>';
  const byCat=groupOut(outs,(t,L)=>catOf(L)).map(o=>Object.assign(o,{label:bCatT(o.k)}));
  const byItem=groupOut(outs,(t,L)=>catOf(L)+'|'+(L.n||'?')+'|'+unitOf(L)).map(o=>Object.assign(o,{label:bChip(o.L)+esc(o.L.n||'?')}));
  const byUse=groupOut(outs,t=>t.pr||'').map(o=>Object.assign(o,{label:esc(o.k)}));
  const byDest=groupOut(outs,t=>t.to||'').map(o=>Object.assign(o,{label:esc(o.k)}));
  const unit='<span class="bsh">'+(useAmt?'출고금액 순':'출고량 순')+'</span>';
  const ana='<div id="rp-ana" class="brp">'+bSec('재고·출고금액 분석','<span class="bsh">'+esc(ymLabel(u.ym))+(wh!=='all'?' · '+ROOM[wh]:'')+'</span>',strip)+
    '<div class="bh-row"><div class="bh-a">'+bSec('최근 6개월 출고'+(sixAmt?'금액':'량'),'',sixTbl)+bSec('품목별 출고',unit,bGroupTbl(byItem,useAmt,'품목'))+'</div>'+
    '<div class="bh-b">'+(st.ui.cat==='all'?bSec('구분별 출고',unit,bGroupTbl(byCat,useAmt,'구분',{limit:4})):'')+bSec('생산품목·용도별 출고',unit,bGroupTbl(byUse,useAmt,'생산품목·용도',{limit:10}))+bSec('출고처별 출고',unit,bGroupTbl(byDest,useAmt,'출고처',{limit:10}))+'</div></div></div>';
  // 2. 월별 수불부
  const rows=suBul(u.ym,wh),kgRows=rows.filter(r=>r.u==='kg');
  const hasAdj=rows.some(r=>r.adj)?'<th style="width:8%">조정</th>':'';
  const tot=kgRows.reduce((a,r)=>({op:a.op+r.op,in:a.in+r.in,out:a.out+r.out,adj:a.adj+r.adj,cl:a.cl+r.cl}),{op:0,in:0,out:0,adj:0,cl:0}),totAmt=rows.reduce((s,r)=>s+r.amt,0);
  const subul=bSec('월별 수불부 · '+esc(ymLabel(u.ym)),'<span class="bsh">'+(wh==='all'&&(st.ui.cat==='all'||st.ui.cat==='M')?'해동·재냉동은 입고·출고에서 뺐습니다':'')+(hasAdj?' · 재고조정은 조정 열에 따로':'')+' · '+rows.length+'개 품목</span>',
    rows.length?'<div class="bscroll"><table class="g"><thead><tr><th style="width:4%">No</th><th style="width:7%">구분</th><th>품목</th><th style="width:5%">단위</th><th style="width:9%">기초</th><th style="width:9%">입고</th><th style="width:9%">출고</th>'+hasAdj+'<th style="width:9%">기말</th><th style="width:11%">출고금액(원)</th></tr></thead><tbody>'+
      rows.map((r,i)=>'<tr><td class="c">'+(i+1)+'</td><td class="c">'+(r.c==='M'&&r.t?bMeatT(r.t):bCatT(r.c))+'</td><td><b class="nm">'+esc(r.n)+'</b></td><td class="c">'+esc(r.u)+'</td><td class="r">'+bN(r.op)+'</td><td class="r">'+(r.in?'<b class="pos">'+kg(r.in)+'</b>':'<span class="mu">-</span>')+'</td><td class="r">'+(r.out?'<b class="neg">'+kg(r.out)+'</b>':'<span class="mu">-</span>')+'</td>'+(hasAdj?(r.adj?'<td class="r" title="입출고와 따로 잡힌 실사·감량 차이"><b class="'+(r.adj>0?'pos':'neg')+'">'+kg(r.adj)+'</b></td>':'<td class="r"><span class="mu">-</span></td>'):'')+'<td class="r"><b>'+kg(r.cl)+'</b></td><td class="r">'+(r.amt?won.format(Math.round(r.amt)):'<span class="mu">-</span>')+'</td></tr>').join('')+
      '</tbody><tfoot><tr><td></td><td></td><td>kg 품목 합계</td><td class="c">kg</td><td class="r">'+kg(tot.op)+'</td><td class="r">'+kg(tot.in)+'</td><td class="r">'+kg(tot.out)+'</td>'+(hasAdj?'<td class="r">'+kg(tot.adj)+'</td>':'')+'<td class="r">'+kg(tot.cl)+'</td><td class="r">'+(totAmt?won.format(Math.round(totAmt)):'-')+'</td></tr></tfoot></table></div>':bEmpty('이 달의 수불 기록이 없습니다.'),{id:'rp-subul'});
  // 3. 월마감
  const T=todayStr(),cl=months.slice(0,12).map(ym=>{const c=st.closings.get(ym),ct=c&&c.tot?WHS.filter(w=>c.tot[w]).map(w=>WHN[w]+' '+kg(c.tot[w])+' kg').join(', '):'';
    return '<tr class="'+(ym===u.ym?'on':'')+'"><td class="c">'+ymLabel(ym)+'</td><td class="c">'+(c?bBd('마감 완료','u-on'):lastDay(ym)<T?bBd('마감 전','dd-soon'):bBd('진행 중','u-off'))+'</td><td class="c">'+(c?esc((c.at||'').slice(0,10)):'<span class="mu">-</span>')+'</td><td class="c">'+(c&&c.by?esc(who(c.by)):'<span class="mu">-</span>')+'</td><td>'+(ct?esc(ct):'<span class="mu">-</span>')+'</td></tr>'}).join('');
  const c=st.closings.get(u.ym),isPast=lastDay(u.ym)<T;
  const act=c?(st.canEdit?'<button type="button" class="bb danger needs-write" data-act="reopen">'+esc(ymLabel(u.ym))+' 마감 취소</button>':''):(st.db?'<button type="button" class="bb pr needs-write" data-act="closeMonth">'+esc(ymLabel(u.ym))+' 마감하기</button>':'');
  const close=bSec('월마감','<span class="bsh">대상월은 위 조회 조건에서 바꿉니다</span>',
    '<div class="bcl-row"><span class="bcl-st">'+esc(ymLabel(u.ym))+' '+(c?bBd('마감 완료','u-on'):bBd('마감 전','dd-soon'))+'</span><span class="bnote">'+(c?'마감한 달의 기록은 더 등록하거나 취소할 수 없습니다.'+(st.canEdit?' 고쳐야 하면 관리자가 마감을 취소하세요.':''):(isPast?'마감하면 이 달 기록을 더 고칠 수 없고 월말 재고가 저장됩니다.':'이 달이 끝난 뒤 마감하세요.'))+'</span><span class="grow"></span>'+act+'</div>'+
    '<div class="bscroll"><table class="g"><thead><tr><th style="width:14%">월</th><th style="width:12%">상태</th><th style="width:14%">마감일</th><th style="width:12%">마감한 사람</th><th>월말 원료육 재고</th></tr></thead><tbody>'+cl+'</tbody></table></div>',{id:'rp-close'});
  m.innerHTML=cond+ana+subul+close;
  const g=st.ui.bsecGo;st.ui.bsecGo=null;
  if(g){const el=$('#rp-'+g);if(el)requestAnimationFrame(()=>{const y=el.getBoundingClientRect().top+window.scrollY-(bWide()?58:60);window.scrollTo(0,Math.max(0,y))})}
}

/* ---------- events ---------- */
document.addEventListener('click',ev=>{
  const sec=ev.target.closest('.bnav a[data-sec]');
  if(sec){st.ui.bsec=sec.dataset.sec;st.ui.bsecGo=sec.dataset.sec;if(st.ui.route==='report'){ev.preventDefault();hiNav();renderReport()}return}
  const sv=ev.target.closest('[data-act="sview"]');if(sv){try{localStorage.setItem('erpb.view',sv.dataset.v)}catch(e){}}
  const a=ev.target.closest('[data-b]');if(!a)return;
  const k=a.dataset.b,v=a.dataset.v;
  switch(k){
    case'bback':go('home');break;
    case'bmini':{const on=document.body.classList.toggle('bmini');try{localStorage.setItem('erpb.mini',on?'1':'0')}catch(e){}a.setAttribute('aria-label',on?'메뉴 펼치기':'메뉴 접기');erpNavSync();break}
    case'noop':refresh();break;
    case'pg':{const sc=a.dataset.k;st.ui[sc].pg=Number(v)||1;bScope(sc)();const t=$(sc==='stock'?'#stockBody':sc==='ledger'?'#ledBody':'#masterBody');if(t&&t.getBoundingClientRect().top<0)t.scrollIntoView({block:'start'});break}
    case'mmore':{const sc=a.dataset.k;st.ui[sc].mlim=(st.ui[sc].mlim||50)+100;bScope(sc)();break}
    case'sflag':{const u=st.ui.stock;u.flag=v||'';updateStock();break}
    case'stockdetail':{const u=st.ui.stock,p=$('#bStockAdvanced');if(!p)break;u.bStockOpen=!u.bStockOpen;p.hidden=!u.bStockOpen;a.setAttribute('aria-expanded',String(u.bStockOpen));a.querySelector('.bstock-chevron').textContent=u.bStockOpen?'▴':'▾';break}
    case'stockremove':{bStockClearCondition(st.ui.stock,v);renderStock();break}
    case'stockclear':{const u=st.ui.stock;u.f={};u.bv='';u.bb='';u.zero=false;u.room='all';saveRoom('all');u.pg=1;u.mlim=50;renderStock();break}
    case'sreset':{freshStock();Object.assign(st.ui.stock,{bv:'',bb:'',pg:1,mlim:50});renderStock();break}
    case'lreset':{const u=st.ui.ledger,T=todayStr();Object.assign(u,{from:ymOf(T)+'-01',to:lastDay(ymOf(T)),q:'',showVoid:false,f:{},bn:'',bv:'',bpr:'',bnt:'',limit:150});st.ui.cat='all';saveCat('all');renderLedger();break}
    case'lkind':{const u=st.ui.ledger;if(!v)delete u.f.k;else u.f.k=v==='이동'?['해동','재냉동']:[v];updateLedger();break}
    case'lq':{const u=st.ui.ledger,T=todayStr(),td=new Date(),d=n=>{const x=new Date(td.getFullYear(),td.getMonth(),td.getDate()+n);return isoD(x)},ym=ymOf(T);
      if(v==='today'){u.from=T;u.to=T}else if(v==='yday'){u.from=d(-1);u.to=d(-1)}else if(v==='week'){u.from=d(-((td.getDay()+6)%7));u.to=T}else if(v==='month'){u.from=ym+'-01';u.to=lastDay(ym)}else if(v==='pmonth'){const p=addMonths(ym,-1);u.from=p+'-01';u.to=lastDay(p)}
      renderLedger();break}
    case'ldet':st.ui.ledger.bopen=!st.ui.ledger.bopen;renderLedger();break;
    case'mreset':Object.assign(st.ui.master,{q:'',t:'',w:'',use:'',pk:'all'});st.ui.cat='all';saveCat('all');renderMaster();break;
    case'today':{const u=st.ui.ledger,T=todayStr();Object.assign(u,{from:T,to:T,q:'',showVoid:false,f:v?{k:v==='이동'?['해동','재냉동']:[v]}:{},bn:'',bv:'',bpr:'',bnt:''});break}
  }
});
function bSelChange(k,v,el){
  if(k==='cat'){st.ui.cat=v;saveCat(v);st.ui.stock.flag='';renderPage();return}
  if(k==='entry.cat'){const e=st.ui.entry;setEntryCat(v);e.err='';if(e.lot&&!pickable(st.lots.get(e.lot)))e.lot='';renderEntry();return}
  if(k==='ps'){const sc=el.dataset.k;st.ui[sc].ps=Number(v)||50;st.ui[sc].pg=1;bScope(sc)();return}
  const i=k.indexOf('.'),sc=k.slice(0,i),key=k.slice(i+1);
  if(sc==='stock'||sc==='ledger'){if(v==='__erp_multiple__')return;const u=st.ui[sc],kk=key==='wsel'?'w':key;
    if(sc==='stock'&&key==='w'){
      u.room='all';saveRoom('all');delete u.f.w;
      if(st.ui.cat==='M'&&(v==='냉동'||v==='냉장')){u.room=v==='냉동'?'F':'R';saveRoom(u.room)}
      else if(v)u.f.w=[v];
      u.pg=1;u.mlim=50;updateStock();return;
    }
    if(v)u.f[kk]=[v];else delete u.f[kk];bScope(sc)();return}
  if(sc==='master'){st.ui.master[key]=v;updateMaster()}
}
document.addEventListener('change',ev=>{
  const el=ev.target;if(!el||!el.dataset)return;
  if(el.dataset.bs!==undefined){bSelChange(el.dataset.bs,el.value,el);return}
  if(el.dataset.bc!==undefined){const k=el.dataset.bc,i=k.indexOf('.'),sc=k.slice(0,i),key=k.slice(i+1),u=st.ui[sc],arr=(u.f[key]||[]).filter(x=>x!==el.value);if(el.checked)arr.push(el.value);if(arr.length)u.f[key]=arr;else delete u.f[key];if(sc==='stock'&&key==='w'){u.room='all';saveRoom('all');renderStock()}else bScope(sc)();return}
  if(el.dataset.bdate!==undefined){const u=st.ui.ledger,r=parseDateTxt(el.value);el.classList.toggle('bad',!!r.err);if(r.err){toast('날짜를 확인하세요. 예: 11/20, 1120, 281120');return}u[el.dataset.bdate]=r.iso||'';el.value=r.iso||'';if(u.from&&u.to&&u.from>u.to){if(el.dataset.bdate==='from')u.to=u.from;else u.from=u.to;const o=$('[data-bdate="'+(el.dataset.bdate==='from'?'to':'from')+'"]');if(o)o.value=el.dataset.bdate==='from'?u.to:u.from}updateLedger();return}
  if(el.name==='offr'&&el.form&&el.form.elements.off)el.form.elements.off.checked=el.value==='1';
});
document.addEventListener('keydown',ev=>{
  const el=ev.target;
  if(ev.key==='Enter'&&el.matches&&el.matches('#entryForm input[type=search]')){ev.preventDefault();return}
  if((ev.key==='Enter'||ev.key===' ')&&el.matches&&el.matches('tr[data-act],tr[data-tx]')){ev.preventDefault();el.click()}
});
let bWas=bWide();
window.addEventListener('resize',()=>{const w=bWide();if(w!==bWas){bWas=w;renderPage();if(st.sheet)renderSheet()}});
