/* Period summaries. Read-only inventory calculations; snapshots never close/lock ledgers. */
(function(root){
"use strict";
const CERT_DOC='items/analysis_certificate_summary_v1',CERT_KEY='analysis_certificate_summary_v1',ARCHIVE_PREFIX='analysis_archive_v1_';
const CATEGORIES={M:'원료육',P:'완제품',S:'부재료',K:'부자재',U:'확인필요'};
const MODES={month:'월별',quarter:'분기별',half:'상·하반기',year:'연간'};
const S=x=>String(x??''),E=x=>S(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const R=n=>Math.round((Number(n)||0)*1000)/1000;
const N=n=>new Intl.NumberFormat('ko-KR',{maximumFractionDigits:3}).format(R(n));
const money=n=>new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2}).format(Number(n)||0)+'원';
const validDate=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const ym=(y,m)=>y+'-'+String(m).padStart(2,'0');
function period(year,mode,number){
  year=Number(year);number=Number(number);
  if(!Number.isInteger(year)||year<2000||year>2099||!MODES[mode])throw Error('기간 확인 필요');
  const max={month:12,quarter:4,half:2,year:1}[mode];
  if(!Number.isInteger(number)||number<1||number>max)throw Error('기간 확인 필요');
  const width=12/max,first=(number-1)*width+1,last=first+width-1;
  const months=Array.from({length:width},(_,i)=>ym(year,first+i));
  const end=new Date(Date.UTC(year,last,0)).toISOString().slice(0,10);
  return {year,mode,number,start:months[0]+'-01',end,months,key:year+'_'+mode+'_'+number,label:year+'년 '+(mode==='month'?number+'월':mode==='quarter'?number+'분기':mode==='half'?(number===1?'상반기':'하반기'):'연간')};
}
function validateCertificate(raw){
 if(!raw||raw.version!==1||typeof raw.updatedAt!=='string'||!Number.isFinite(Date.parse(raw.updatedAt))||!raw.months||typeof raw.months!=='object'||Array.isArray(raw.months))throw Error('시험성적서 집계 형식 확인 필요');
 const months={};
 for(const [key,entry] of Object.entries(raw.months).sort(([a],[b])=>a.localeCompare(b))){
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(key))throw Error('월 형식 확인 필요');
  const m={};
  for(const type of ['import','domestic'])if(entry?.[type]!==undefined){
   const a=entry[type];
   if(!Number.isInteger(a.count)||a.count<0||!Number.isInteger(a.review)||a.review<0||typeof a.kg!=='number'||!Number.isFinite(a.kg)||a.kg<0)throw Error('집계 숫자 확인 필요: '+key);
   m[type]={count:a.count,kg:R(a.kg),review:a.review};
  }
  months[key]=m;
 }
 return {version:1,updatedAt:new Date(raw.updatedAt).toISOString(),months};
}
const countByUnit=(m,u,q)=>{m[u]=R((m[u]||0)+q)};
const emptyRow=(cat,u)=>({cat,u,opening:0,initial:0,in:0,out:0,adjust:0,disposal:0,transfer:0,other:0,end:0,pricedValue:0,pricedLots:0,unpricedLots:0,unpricedQty:0,negativeLots:0});
const isOut=t=>t.k==='출고';
function aggregate({txs,lots,p,today,calendar,certificate,isParcel,tracking,txPrice,lotPrice}){
 const asOf=p.end<today?p.end:today,valid=(txs||[]).filter(t=>!t.vd&&validDate(t.d)&&Number.isFinite(Number(t.q))&&t.d<=asOf);
 const movementDates=valid.filter(t=>t.k!=='기초').map(t=>t.d).sort();
 const recordDates=valid.map(t=>t.d).sort(),earliest=recordDates[0]||null;
 const hasPeriod=asOf>=p.start&&!!earliest&&earliest<=asOf;
 const groups=new Map(),balances=new Map(),parcelTotals={},parcelItems=new Map(),parcels=new Set();let parcelRows=0;
 let unknownShipment=0,parcelCost=0,parcelUnpriced=0,actualIn=0,actualOut=0,missingLots=0,monthRows=new Map(p.months.map(m=>[m,{ym:m,plannedIn:null,plannedOut:null,actualIn:0,actualOut:0,shipments:new Set(),parcelRows:0}]));
 const findGroup=L=>{const c=CATEGORIES[L.c]?L.c:'U',u=S(L.u||'kg'),key=c+'|'+u;if(!groups.has(key))groups.set(key,emptyRow(c,u));return groups.get(key)};
 for(const t of valid){
  const L=lots.get(t.l);
  if(!L||L._missing){if(t.d>=p.start)missingLots++;continue}
  const g=findGroup(L),q=Number(t.q);
  g.end=R(g.end+q);
  balances.set(t.l,R((balances.get(t.l)||0)+q));
  if(t.d<p.start){g.opening=R(g.opening+q);continue}
  const m=monthRows.get(t.d.slice(0,7));
  if(t.k==='기초')g.initial=R(g.initial+q);
  else if(t.k==='입고'){g.in=R(g.in+q);actualIn++;if(m)m.actualIn++}
  else if(t.k==='출고'){
   g.out=R(g.out-q);actualOut++;if(m)m.actualOut++;
   if(isParcel(t)){
    parcelRows++;if(m)m.parcelRows++;
    const no=tracking(t);if(no){parcels.add(no);if(m)m.shipments.add(no)}else unknownShipment++;
    countByUnit(parcelTotals,g.u,-q);
    const k=g.cat+'|'+S(L.n)+'|'+g.u;
    if(!parcelItems.has(k))parcelItems.set(k,{n:S(L.n)||'미기재',cat:g.cat,u:g.u,q:0,rows:0});
    const item=parcelItems.get(k);item.q=R(item.q-q);item.rows++;
    const price=txPrice(t);
    if(price==null)parcelUnpriced++;else parcelCost+=-q*price;
   }
  }else if(t.k==='조정')g.adjust=R(g.adjust+q);
  else if(t.k==='폐기')g.disposal=R(g.disposal-q);
  else if(t.k==='이동입고'||t.k==='이동출고')g.transfer=R(g.transfer+q);
  else g.other=R(g.other+q);
 }
 for(const [id,q] of balances){
  if(Math.abs(q)<1e-9)continue;
  const L=lots.get(id),g=findGroup(L),price=lotPrice(L);
  if(q<0)g.negativeLots++;
  if(price==null){g.unpricedLots++;g.unpricedQty=R(g.unpricedQty+q)}else{g.pricedLots++;g.pricedValue+=q*price}
 }
 let schedule=null;
 if(calendar&&Array.isArray(calendar.entries)&&validDate(calendar.from)&&validDate(calendar.to)&&calendar.from<=p.end&&calendar.to>=p.start){
  const entries=calendar.entries.filter(e=>e.date>=p.start&&e.date<=p.end);
  schedule={from:calendar.from,to:calendar.to,updatedAt:calendar.updatedAt,partial:calendar.from>p.start||calendar.to<p.end,in:entries.filter(e=>e.direction==='in').length,out:entries.filter(e=>e.direction==='out').length,future:entries.filter(e=>e.date>today).length};
  for(const m of monthRows.values()){
   const f=m.ym+'-01',last=new Date(Date.UTC(+m.ym.slice(0,4),+m.ym.slice(5),0)).toISOString().slice(0,10);
   if(calendar.from<=last&&calendar.to>=f){
    m.plannedIn=entries.filter(e=>e.date.startsWith(m.ym)&&e.direction==='in').length;
    m.plannedOut=entries.filter(e=>e.date.startsWith(m.ym)&&e.direction==='out').length;
   }
  }
 }
 const cert={import:{count:0,kg:0,review:0,coverage:0},domestic:{count:0,kg:0,review:0,coverage:0},updatedAt:certificate?.updatedAt||null};
 for(const m of monthRows.values()){
  for(const k of ['import','domestic']){
   const x=certificate?.months?.[m.ym]?.[k];
   m[k]=x||null;
   if(x){for(const f of ['count','kg','review'])cert[k][f]=R(cert[k][f]+x[f]);cert[k].coverage++}
  }
  m.shipments=m.shipments.size;
  m.erpCoverage=hasPeriod&&earliest<=new Date(Date.UTC(+m.ym.slice(0,4),+m.ym.slice(5),0)).toISOString().slice(0,10)&&m.ym+'-01'<=asOf;
 }
 const groupRows=[...groups.values()].filter(g=>Object.entries(g).some(([k,v])=>!['cat','u'].includes(k)&&Math.abs(v)>1e-9)).sort((a,b)=>a.cat.localeCompare(b.cat)||a.u.localeCompare(b.u));
 return {version:1,p,asOf,earliest,earliestMovement:movementDates[0]||null,hasPeriod,missingLots,schedule,actualIn,actualOut,stock:groupRows,parcel:{shipments:parcels.size,rows:parcelRows,unknownShipment,totals:parcelTotals,items:[...parcelItems.values()].sort((a,b)=>b.q-a.q),cost:parcelCost,unpriced:parcelUnpriced},cert,months:[...monthRows.values()]};
}
function table(headers,rows,fmt){
 return '<div class="tbl-wrap" style="overflow-x:auto"><table class="tbl" style="min-width:600px;width:100%"><thead><tr>'+headers.map(h=>'<th style="text-align:left">'+E(h)+'</th>').join('')+'</tr></thead><tbody>'+
 (rows.length?rows.map(a=>'<tr>'+a.map((v,i)=>'<td style="text-align:left">'+E(fmt?fmt(v,i):v)+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+headers.length+'">자료 미등록 또는 기록 없음</td></tr>')+'</tbody></table></div>';
}
const stockHeaders=['구분','단위','시작재고','기초등록','입고','출고','조정','폐기','이동차','기타','종료재고','재고금액(확인분)','미확정 로트','미확정 수량','음수 로트'];
const stockRows=a=>a.hasPeriod?a.stock.map(g=>[CATEGORIES[g.cat],g.u,g.opening,g.initial,g.in,g.out,g.adjust,g.disposal,g.transfer,g.other,g.end,g.pricedLots?R(g.pricedValue):(g.unpricedLots?null:0),g.unpricedLots,g.unpricedQty,g.negativeLots]):[];
const monthHeaders=['월','예정입고 줄','예정출고 줄','실제입고 줄','실제출고 줄','택배 송장','수입육 성적서 줄','국내산 성적서 줄','성적서 확인 필요'];
const monthRows=a=>a.months.map(m=>[m.ym,m.plannedIn,m.plannedOut,m.erpCoverage?m.actualIn:null,m.erpCoverage?m.actualOut:null,m.erpCoverage?m.shipments:null,m.import?.count??null,m.domestic?.count??null,m.import||m.domestic?(m.import?.review||0)+(m.domestic?.review||0):null]);
const parcelRows=a=>a.parcel.items.map(i=>[CATEGORIES[i.cat],i.n,i.u,i.q,i.rows]);
const certRows=a=>['import','domestic'].map(k=>[k==='import'?'수입육':'국내산',a.cert[k].coverage+' / '+a.p.months.length,a.cert[k].coverage?a.cert[k].count:null,a.cert[k].coverage?a.cert[k].kg:null,a.cert[k].coverage?a.cert[k].review:null]);
const certHeads=['구분','자료 있는 월 / 전체','확인된 작성 줄','중량(kg)','확인 필요 줄'];
const parcelHeads=['구분','품목','단위','출고량','원장 줄'];
const fmt=(v,i)=>v===null||v===undefined?'자료 미등록':typeof v==='number'?N(v):S(v);
const section=(head,body)=>'<section class="card" style="margin:10px 0;padding:14px"><h2 class="sec">'+E(head)+'</h2>'+body+'</section>';
const line=(label,value)=>'<div style="display:flex;gap:12px;justify-content:space-between;padding:5px 0;border-bottom:1px solid #edf0f3"><span>'+E(label)+'</span><b>'+E(value)+'</b></div>';
function summaryHtml(a){
 const coverage=a.hasPeriod?(a.earliest>a.p.start?'부분 자료 · 최초 원장 '+a.earliest:'원장 기준 · '+a.asOf):'자료 미등록';
 const sc=a.schedule;
 const raw=a.stock.filter(g=>g.cat==='M'&&g.u==='kg').reduce((o,g)=>({q:o.q+g.end,amt:o.amt+g.pricedValue,priced:o.priced+g.pricedLots,miss:o.miss+g.unpricedLots}),{q:0,amt:0,priced:0,miss:0});
 let h='<p class="muted">'+E(a.p.label+' · '+a.p.start+' ~ '+a.p.end+' / 실제 기준 '+a.asOf)+'</p>'+
 '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:8px">'+[
 ['캘린더 예정',sc?N(sc.in+sc.out)+'줄':'자료 미등록'],
 ['원료육 종료재고',a.hasPeriod?N(raw.q)+' kg':'자료 미등록'],
 ['원료육 재고금액',a.hasPeriod?(raw.priced?money(raw.amt)+(raw.miss?' (일부)':''):raw.miss?'단가 미입력':'0원'):'자료 미등록'],
 ['택배출고',a.hasPeriod?N(a.parcel.shipments)+'송장':'자료 미등록']
 ].map(([k,v])=>'<div style="border:1px solid #dbe4f0;border-radius:8px;padding:12px;background:#f8fafc"><small>'+E(k)+'</small><div style="font-size:18px;font-weight:700">'+E(v)+'</div></div>').join('')+'</div>';
 h+=section('캘린더',sc?line('연동 자료 범위',sc.from+' ~ '+sc.to+(sc.partial?' (부분 기간)':''))+line('예정 입고 / 출고',N(sc.in)+' / '+N(sc.out)+'줄')+line('미래 일정',N(sc.future)+'줄')+line('실제 입고 / 출고 원장 줄',a.hasPeriod?N(a.actualIn)+' / '+N(a.actualOut):'자료 미등록')+'<small class="muted">예정은 스프레드시트 일정 줄, 실제는 ERP 원장 줄입니다. 품목·거래처 연결이 확인되기 전에는 이행률이나 누락으로 단정하지 않습니다.</small>':'<p class="muted">선택 기간의 일정 연동 자료가 없습니다.</p>');
 h+=section('재고관리',line('자료 상태',coverage)+(a.missingLots?line('품목 미연결 원장',N(a.missingLots)+'줄 (확인 필요)'):'')+table(stockHeaders,stockRows(a),fmt)+'<p class="small muted">시작재고+기초등록+입고−출고+조정−폐기+이동차+기타=종료재고. 단위별 합산, 종료재고 금액은 현재 등록 원료·제품 로트 단가 기준입니다. 과거의 확정 금액은 보관본으로 확인합니다.</p>');
 h+=section('택배출고',a.hasPeriod?line('송장 / 원장 줄',a.parcel.shipments+' / '+a.parcel.rows)+line('출고수량',Object.entries(a.parcel.totals).map(([u,q])=>N(q)+' '+u).join(' · ')||'0')+line('송장번호 미기재',a.parcel.unknownShipment+'줄')+line('출고원가 (확인분)',money(a.parcel.cost)+(a.parcel.unpriced?' (일부)':''))+line('택배비','정산자료 미연동')+table(parcelHeads,parcelRows(a),fmt):'<p class="muted">ERP 자료 미등록</p>');
 h+=section('원료육 시험성적서',table(certHeads,certRows(a),fmt)+'<p class="small muted">원본 시험성적서의 확인된 데이터 줄 기준이며, 날짜·수량 예외는 확인 필요로 별도 집계합니다. 입고와 성적서의 개별 대응 여부는 아직 미대조입니다.</p>');
 h+=section('월별 세부 비교',table(monthHeaders,monthRows(a),fmt));
 return h;
}
function exportSheets(a){
 return [
  {name:'요약',rows:[['분석·마감 보고서',a.p.label],['시작',a.p.start],['종료',a.p.end],['실제 원장 기준',a.asOf],['최초 원장',a.earliest||'자료 미등록'],['자료 상태',a.hasPeriod?(a.earliest>a.p.start?'부분 자료':'원장 기준'):'자료 미등록'],['주의','금액은 등록 단가 확인분, 미확정 제외. 보고서 보관은 원장 마감·잠금과 별개.']]},
  {name:'캘린더',rows:[['연동 시작','연동 끝','예정 입고 줄','예정 출고 줄','미래 일정 줄'],a.schedule?[a.schedule.from,a.schedule.to,a.schedule.in,a.schedule.out,a.schedule.future]:['자료 미등록']]},
  {name:'재고관리',rows:[stockHeaders,...stockRows(a)]},
  {name:'택배출고',rows:[['송장','원장 줄','송장번호 미기재','출고원가 확인분','미확정 줄','택배비'],a.hasPeriod?[a.parcel.shipments,a.parcel.rows,a.parcel.unknownShipment,R(a.parcel.cost),a.parcel.unpriced,'정산자료 미연동']:['자료 미등록'],[],parcelHeads,...parcelRows(a)]},
  {name:'시험성적서',rows:[certHeads,...certRows(a)]},
  {name:'월별 비교',rows:[monthHeaders,...monthRows(a)]}
 ];
}
const api={period,validateCertificate,aggregate,summaryHtml,exportSheets};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
const ui={year:null,mode:'month',number:1,loadedKey:'',message:''};
function current(){
 const month=+todayStr().slice(5,7);
 if(ui.year===null){ui.year=+todayStr().slice(0,4);ui.number=month}
 const p=period(ui.year,ui.mode,ui.number);
 let cert=null;try{const m=st.itemDocs.get(CERT_KEY);if(m?.snapshot)cert=validateCertificate(m.snapshot)}catch(e){}
 let cal=null;try{const m=st.itemDocs.get('calendar_schedule_v1');if(m?.snapshot&&root.ERPSheetSchedule)cal=root.ERPSheetSchedule.validate(m.snapshot)}catch(e){}
 return aggregate({txs:st.txs,lots:st.lots,p,today:todayStr(),calendar:cal,certificate:cert,isParcel:isParcelOut,tracking:parcelTracking,txPrice:txPrice,lotPrice:L=>actualPrice(L.p)});
}
function archives(p){
 return [...st.itemDocs.entries()].filter(([k,v])=>k.startsWith(ARCHIVE_PREFIX+p.key+'_')&&v?.analysisArchive?.report?.p?.key===p.key).sort((a,b)=>b[0].localeCompare(a[0]));
}
function render(){
 const nd=noData(),main=document.querySelector('#main');
 if(!main||st.ui.route!=='report')return;
 if(nd){main.innerHTML=ph('분석·마감','월별·분기별·반기별·연간 보고서')+nd;return}
 const a=current(),p=a.p,now=+todayStr().slice(0,4),max={month:12,quarter:4,half:2,year:1}[ui.mode];
 const opts=(n)=>Array.from({length:n},(_,i)=>i+1).map(k=>'<option value="'+k+'"'+(k===ui.number?' selected':'')+'>'+E(ui.mode==='month'?k+'월':ui.mode==='quarter'?k+'분기':ui.mode==='half'?(k===1?'상반기':'하반기'):'연간')+'</option>').join('');
 const first=Math.min(now,a.earliest?+a.earliest.slice(0,4):now,2026);
 const yrs=Array.from({length:Math.max(now+2-first,1)},(_,i)=>first+i).reverse().map(y=>'<option'+(y===ui.year?' selected':'')+'>'+y+'</option>').join('');
 const saved=archives(p),ready=st.fresh?.lots&&st.fresh?.led,can=st.db&&st.canWrite===true;
 main.innerHTML=ph('분석·마감','월별, 분기별, 상·하반기, 연간 업무 실적과 보관본')+
 '<section class="card"><div class="row" style="flex-wrap:wrap;gap:8px"><label>연도 <select id="analysisYear">'+yrs+'</select></label><label>기간 <select id="analysisMode">'+Object.entries(MODES).map(([k,v])=>'<option value="'+k+'"'+(k===ui.mode?' selected':'')+'>'+E(v)+'</option>').join('')+'</select></label><label>선택 <select id="analysisNumber">'+opts(max)+'</select></label><button class="b1" type="button" id="analysisExport">엑셀 내려받기</button>'+
 (can?'<button class="b1 p" type="button" id="analysisSave"'+(ready?'':' disabled')+'>보고서 보관</button><button class="b1" type="button" id="analysisCert">성적서 집계 동기화</button>':'')+
 (saved.length?'<label>보관본 <select id="analysisSaved">'+saved.map(([k,v])=>'<option value="'+E(k)+'">'+E(v.analysisArchive.savedAt)+'</option>').join('')+'</select></label><button class="b1" id="analysisSavedExport">보관본 엑셀</button>':'')+
 '</div><p class="small muted">보고서 보관은 현재 집계 수치를 남기는 기능이며 실제 ERP 입출고를 잠그거나 수정하지 않습니다.</p><p id="analysisMsg" role="status">'+E(ui.message)+'</p></section>'+summaryHtml(a);
 document.querySelector('#analysisYear').onchange=e=>{ui.year=+e.target.value;ui.message='';render()};
 document.querySelector('#analysisMode').onchange=e=>{ui.mode=e.target.value;ui.number=1;ui.message='';render()};
 document.querySelector('#analysisNumber').onchange=e=>{ui.number=+e.target.value;ui.message='';render()};
 document.querySelector('#analysisExport').onclick=()=>saveXlsx('분석마감_'+p.key+'_'+a.asOf+'.xlsx',exportSheets(a));
 const sb=document.querySelector('#analysisSave');if(sb)sb.onclick=async()=>{
  if(!ready||!st.fresh?.lots||!st.fresh?.led)return;
  sb.disabled=true;
  const now=new Date().toISOString();const key=ARCHIVE_PREFIX+p.key+'_'+now.replace(/[^0-9]/g,'');
  try{const report=current(),data={analysisArchive:{savedAt:now,report}};const ref=st.db.doc('items/'+key);await ref.set(data);const check=await ref.get();if(!check.exists||check.data()?.analysisArchive?.savedAt!==now)throw Error('보관 검증 실패');ui.message='보고서 보관 완료: '+p.label;render()}catch(e){ui.message='보관 실패: '+S(e.message||e);render()}
 };
 const se=document.querySelector('#analysisSavedExport');if(se)se.onclick=()=>{const key=document.querySelector('#analysisSaved').value;const report=st.itemDocs.get(key)?.analysisArchive?.report;if(report)saveXlsx('분석마감_보관본_'+p.key+'.xlsx',exportSheets(report))};
 const ci=document.querySelector('#analysisCert');if(ci)ci.onclick=()=>openCert();
}
function openCert(){
 if(!st.db||st.canWrite!==true||document.querySelector('#analysisCertDialog'))return;
 const d=document.createElement('dialog');d.id='analysisCertDialog';d.style.cssText='width:min(700px,94vw);padding:16px;border:1px solid #b7c4d5;border-radius:10px;';
 d.innerHTML='<h2>시험성적서 집계 동기화</h2><p>월별 집계 JSON만 저장합니다. 원본 시험성적서와 재고에는 손대지 않습니다.</p><textarea id="analysisCertJson" aria-label="시험성적서 월별 집계 JSON" rows="10" style="width:100%"></textarea><p id="analysisCertResult" role="status"></p><button type="button" class="b1 p" id="analysisCertSave">집계 저장</button><button type="button" class="b1" id="analysisCertClose">닫기</button>';
 document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();
 d.querySelector('#analysisCertClose').onclick=()=>d.close();
 d.querySelector('#analysisCertSave').onclick=async()=>{
  const btn=d.querySelector('#analysisCertSave'),msg=d.querySelector('#analysisCertResult');btn.disabled=true;
  try{
   const snap=validateCertificate(JSON.parse(d.querySelector('#analysisCertJson').value));
   const ref=st.db.doc(CERT_DOC),old=await ref.get();
   if(old.exists&&Date.parse(old.data()?.snapshot?.updatedAt)>Date.parse(snap.updatedAt))throw Error('현재 집계보다 오래된 자료입니다');
   await ref.set({snapshot:snap});const read=await ref.get();
   if(!read.exists||JSON.stringify(validateCertificate(read.data().snapshot))!==JSON.stringify(snap))throw Error('저장 확인 실패');
   msg.textContent='시험성적서 집계 저장 완료: '+Object.keys(snap.months).length+'개월';if(st.ui.route==='report')render();
  }catch(e){msg.textContent='저장 실패: '+S(e.message||e)}finally{btn.disabled=false}
 };
}
root.ERPAnalysis=Object.assign(api,{render});
if(typeof st!=='undefined'&&st.ui.route==='report')render();
})(typeof window!=='undefined'?window:globalThis);
