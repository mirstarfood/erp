/* ERP navigation. Existing stock actions and calculations remain unchanged. */
function erpStockTitle(){return '재고현황 · '+(st.ui.cat==='all'?'전체재고':(CATN[st.ui.cat]||'전체재고'))}
function erpStockTabs(){
  return '<nav class="stock-category-tabs" aria-label="재고 품목 분류">'+[['all','전체'],...CATS.map(c=>[c.k,c.label])].map(([k,l])=>'<button type="button" data-act="catStock" data-v="'+k+'" aria-pressed="'+(st.ui.cat===k)+'">'+l+'</button>').join('')+'</nav>';
}
/* 입출고내역은 재고현황 모바일 탭과 같은 밑줄 탭을 제목 바로 아래에 씁니다(건수 숫자 없음). */
function erpLedgerTabs(){
  return '<nav class="stock-category-tabs ledger-cat-tabs" aria-label="입출고내역 품목 구분">'+[['all','전체'],...CATS.map(c=>[c.k,c.label])].map(([k,l])=>'<button type="button" data-act="cat" data-v="'+k+'" aria-pressed="'+(st.ui.cat===k)+'">'+l+'</button>').join('')+'</nav>';
}
function erpNavSync(){
  const nav=document.querySelector('.erp-nav');if(!nav)return;
  const children=nav.querySelector('.erp-stock-children'),toggle=nav.querySelector('.erp-stock-toggle');
  const active=st.ui.route==='stock',open=!children.hidden;
  const show=active&&open;
  document.body.classList.toggle('erp-stock-sub-open',show);
  toggle.setAttribute('aria-expanded',String(open));
  toggle.setAttribute('aria-label','재고현황 하위 메뉴 '+(open?'접기':'펼치기'));
  const parent=nav.querySelector('[data-r="stock"]');
  if(active&&!show)parent.setAttribute('aria-current','page');else parent.removeAttribute('aria-current');
  for(const b of children.querySelectorAll('[data-v]')){
    if(show&&b.dataset.v===st.ui.cat)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  }
}
document.addEventListener('click',e=>{
  const t=e.target.closest('.erp-stock-toggle');
  if(t){const c=document.getElementById('erpStockChildren');c.hidden=!c.hidden;erpNavSync();return}
  const a=e.target.closest('.erp-nav [data-r="stock"]');
  if(a){document.getElementById('erpStockChildren').hidden=false;erpNavSync()}
});

// Keep each form's unsaved values separate from the stock search and other forms.
const entryDrafts=new Map();
function switchDraft(mode){
  const current=st.ui.entry;
  if(mode===current.mode)return current;
  entryDrafts.set(current.mode,current);
  let next=entryDrafts.get(mode);
  if(!next){
    next={mode,cat:'M',wh:'F',date:todayStr(),lot:'',q:'',to:'',pr:'',nt:'',search:'',actual:'',busy:false,err:'',
      item:'',ipq:'',inl:{t:'돈',n:'',o:'',v:'',b:'',e:'',m:'',p:'',u:'kg'}};
  }
  st.ui.entry=next;
  return next;
}
function scopedRooms(L,ws){
  const s=lotStock(L);
  return {F:ws.includes('F')?s.F:0,R:ws.includes('R')?s.R:0,A:ws.includes('A')?s.A:0};
}
function stockNotes(arr,val){
  const units=new Map();
  let missing=0;
  for(const L of arr){
    if(!priceOf(L))missing++;
    const u=unitOf(L);
    units.set(u,(units.get(u)||0)+val(L));
  }
  const notes=[...units].map(([u,q])=>'<span>합계 '+esc(fq(round2(q),u))+'</span>');
  if(missing)notes.push('<span>단가 등록 '+(arr.length-missing)+'개 · 미등록 '+missing+'개 (금액 합계 제외)</span>');
  return notes.join('');
}
function stockCounts(){
  const buttons=document.querySelectorAll('.nav.erp-nav .erp-stock-cat');
  if(!buttons.length)return;
  const counts={all:0};
  for(const L of st.lots.values()){
    if(L._missing||totOf(L.id)<=0.004)continue;
    counts.all++;
    const c=catOf(L);counts[c]=(counts[c]||0)+1;
  }
  for(const b of buttons){
    let count=b.querySelector('.lot-count');
    if(!count){count=document.createElement('small');count.className='lot-count';count.title='재고가 있는 전체 로트 수';b.append(count)}
    count.textContent=counts[b.dataset.v]||0;
  }
}
function closingError(el,date){
  const ym=ymOf(date);
  fieldErr(el,ymLabel(ym)+'은 마감된 달입니다. '+(st.canEdit?'마감 상태를 확인하세요.':'관리자에게 문의하세요.'));
  const host=el.closest('.f,.bfv')||el.parentElement;
  const msg=host.querySelector('.ferr');
  if(msg&&st.canEdit){
    const link=document.createElement('a');link.href='#report';link.textContent=' 마감 관리';
    link.onclick=()=>{st.ui.report.ym=ym};
    msg.append(link);
  }
  return false;
}
// A single document patch cancels both legs. Older moves may span two documents.
// Resolve their shared cancellation from the receipt leg on every snapshot.
function resolveMoveVoids(txs){
  const ids=new Map(txs.map(t=>[t.id,t]));
  for(const t of txs){
    if(!t.lk||t.vd?.pairedId!==t.lk)continue;
    const p=ids.get(t.lk);
    if(p&&p.lk===t.id&&p.l===t.l&&p.q===-t.q&&!p.vd)p.vd=t.vd;
  }
}
function cancellationPlan(id){
  const t=st.txs.find(x=>x.id===id);
  if(!t||t.vd||!st.fresh.led||!st.fresh.lots)return {error:'내역을 새로고침한 후 다시 확인하세요.'};
  const pair=t.lk&&st.txs.find(x=>x.id===t.lk);
  if((t.lk||t.k==='이동입고'||t.k==='이동출고')&&
      (!pair||pair.vd||pair.lk!==t.id||pair.l!==t.l||pair.q!==-t.q||pair.w===t.w||pair.d!==t.d))
    return {error:'연결된 이동 기록을 확인할 수 없어 취소할 수 없습니다.'};
  if(locked(t.d))return {error:'마감된 달의 기록은 취소할 수 없습니다.'};
  const rows=pair?[t,pair]:[t],s=stockOf(t.l),unit=unitOf(st.lots.get(t.l));
  const preview=[];
  // Check affected balances in date order, including days before a later receipt.
  const affected=new Set(rows.map(row=>row.w));
  const balances=new Map(),removed=new Map();
  for(const row of st.txs){
    if(row.vd||row.l!==t.l||!affected.has(row.w))continue;
    const balance=round2((balances.get(row.w)||0)+row.q);
    balances.set(row.w,balance);
    if(rows.includes(row))removed.set(row.w,row.q);
    const delta=removed.get(row.w)||0;
    if(delta>0&&round2(balance-delta)<0)
      return {error:row.d+' '+ROOM[row.w]+' 재고가 '+fq(round2(balance-delta),unit)+'이 됩니다. 후속 출고·이동·조정 내역을 먼저 확인하세요.'};
  }
  for(const r of rows){
    const after=round2(s[r.w]-r.q);
    if(after<0&&r.q>0)return {error:ROOM[r.w]+' 재고가 '+fq(after,unit)+'이 됩니다. 후속 출고·이동·조정 내역을 먼저 확인하세요.'};
    preview.push(ROOM[r.w]+' '+fq(s[r.w],unit)+' → '+fq(after,unit));
  }
  return {rows,preview:preview.join(' · ')};
}
async function saveCancellation(rows,vd){
  const anchor=rows.find(x=>x.k==='이동입고')||rows[0];
  if(rows.length===2)vd={...vd,pairedId:anchor.lk};
  const tx={};
  for(const row of rows)if(row._doc===anchor._doc)tx[row.id]={vd};
  await st.db.doc('ledger/'+anchor._doc).update({tx});
}
function receiptPreview(q){
  const e=st.ui.entry,it=st.items.get(e.item);
  if(!it||!(q>0))return '';
  const lot=findLot(entryKey()),room=itemWh(it),unit=itemUnit(it);
  const before=lot?(it.c==='M'?stockOf(lot.id)[room]:totOf(lot.id)):0;
  return ROOM[room]+' '+fq(before,unit)+' → '+fq(round2(before+q),unit);
}

/* Stock filter, sort and exact-lot shortcuts for ERP. */
function erpOriginValues(L){
  const o=String(L.o||'').trim();
  if(!o||/^(?:미기재|미상|불명|알수없음|알 수 없음|기타|없음|[-?]|\(미기재\))$/.test(o))return [o||'(미기재)'];
  const domestic=/^(?:국내(?:산)?|한국(?:산)?|대한민국(?:산)?|Korea|South Korea|Republic of Korea|KR|KOR)$/i.test(o);
  return [...new Set([domestic?'국내산':'수입산',o])];
}
function erpOriginOptions(lots){
  const countries=new Set();for(const L of lots){const a=erpOriginValues(L);if(a[0]==='수입산'&&a[1]&&a[1]!=='수입산')countries.add(a[1]);else if(a[0]!=='국내산'&&a[0]!=='수입산')countries.add(a[0]);}
  return [['','전체'],['국내산','국내산'],['수입산','수입산'],...[...countries].sort((a,b)=>a.localeCompare(b,'ko')).map(o=>[o,o])];
}
function erpStorageValues(L){
  if(catOf(L)!=='M')return [WHN[storeOf(L)]].filter(Boolean);
  const s=lotStock(L);return ['F','R','A'].filter(w=>s[w]>0.004).map(w=>WHN[w]);
}
function erpRoomButtons(){
  if(st.ui.cat!=='M')return '';
  const r=stockRoom()||'all';
  return '<div class="erp-room-buttons" role="group" aria-label="원료육 보관 위치">'+[['all','전체'],['F','냉동'],['R','냉장']].map(([k,l])=>'<button type="button" data-act="room" data-v="'+k+'" aria-pressed="'+(r===k)+'">'+l+'</button>').join('')+'</div>';
}
const ERP_SORT_OPTS=[['exp','소비기한'],['name','품목명'],['qty','재고 수량'],['in','입고일'],['val','재고금액'],['thaw','해동·냉장일']];
function erpSortDesc(){const u=st.ui.stock;return (['qty','in','val'].includes(u.sort))!==!!u.reverseSort}
function erpSortLabel(){const u=st.ui.stock;return (ERP_SORT_OPTS.find(x=>x[0]===u.sort)||ERP_SORT_OPTS[0])[1]+' · '+(erpSortDesc()?'내림차순':'오름차순')}
function erpSortControl(){
  const u=st.ui.stock,desc=erpSortDesc(),opts=ERP_SORT_OPTS.filter(x=>x[0]!=='thaw'||st.ui.cat==='M');
  return '<div class="erp-sort" role="group" aria-label="정렬"><button type="button" data-erp-sortdir aria-label="'+(desc?'내림차순, 오름차순으로 변경':'오름차순, 내림차순으로 변경')+'" title="정렬 방향 전환"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18V5M3 9l4-4 4 4" opacity="'+(desc?'.42':'1')+'"/><path d="M17 6v13m-4-4 4 4 4-4" opacity="'+(desc?'1':'.42')+'"/></svg></button><select data-erp-sort aria-label="정렬 기준">'+opts.map(([k,l])=>'<option value="'+k+'"'+(u.sort===k?' selected':'')+'>'+l+'</option>').join('')+'</select></div>';
}
function erpSortLots(arr,cmp){
  const u=st.ui.stock;
  arr.sort((a,b)=>{
    if(u.sort==='name')return (String(a.n||'').localeCompare(String(b.n||''),'ko',{numeric:true})*(u.reverseSort?-1:1))||String(a.e||'9999').localeCompare(String(b.e||'9999'));
    if(u.sort==='exp'&&!!a.e!==!!b.e)return a.e?-1:1;
    return (u.reverseSort?-1:1)*cmp(a,b);
  });return arr;
}
function erpSortProducts(out){
  const u=st.ui.stock,desc=erpSortDesc(),sign=desc?-1:1;
  const date=p=>p.lots.reduce((v,L)=>String(L.i||'')>v?String(L.i||''):v,'');
  const thaw=p=>p.ch?(st.chill.get(p.ch.id)||{}).d||'':'';
  out.sort((a,b)=>{
    let av,bv;
    if(u.sort==='qty'){av=a.q;bv=b.q}else if(u.sort==='val'){av=a.m;bv=b.m}else if(u.sort==='exp'){av=a.e;bv=b.e}else if(u.sort==='in'){av=date(a);bv=date(b)}else if(u.sort==='thaw'){av=thaw(a);bv=thaw(b)}else{av=a.L.n;bv=b.L.n}
    if(['exp','in','thaw'].includes(u.sort)&&!!av!==!!bv)return av?-1:1;
    const c=typeof av==='number'?av-bv:String(av||'').localeCompare(String(bv||''),'ko',{numeric:true});
    return sign*c||String(a.L.n||'').localeCompare(String(b.L.n||''),'ko',{numeric:true});
  });return out;
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-erp-sortdir]');if(!b)return;
  const u=st.ui.stock;u.reverseSort=!u.reverseSort;u.limit=150;u.pg=1;u.mlim=50;renderStock();
});
document.addEventListener('change',e=>{
  if(!e.target.matches('[data-erp-sort]'))return;
  const u=st.ui.stock;u.sort=e.target.value;u.reverseSort=false;u.limit=150;u.pg=1;u.mlim=50;renderStock();
});
function erpOpenEntryLot(L,mode,ws){
  if(!L||L._missing)return false;
  const s=stockOf(L.id),isM=catOf(L)==='M';
  if(mode==='out'&&totOf(L.id)<=0.004){toast('출고할 재고가 없습니다.');return false}
  const current=st.ui.entry;
  if(current.busy||entryDrafts.get(mode)?.busy){toast('등록 처리 중입니다.');return false}
  const e=switchDraft(mode);
  const targetWh=isM?(ws.includes('R')&&!ws.includes('F')&&s.R>0.004?'R':s.F>0.004?'F':s.R>0.004?'R':'F'):DEF_WH[catOf(L)];
  if(e.lot!==L.id||e.wh!==targetWh){e.q='';e.actual=''}
  setEntryCat(catOf(L));if(isM&&(mode==='out'||mode==='adj'))e.wh=targetWh;
  e.lot=L.id;e.search=String(L.n||'');e.err='';
  closeSheet();
  const h=mode==='thaw'||mode==='refreeze'?'move':mode;
  if(mode==='out')erpPendingOutLot=L.id;
  if(st.ui.route==='entry'&&location.hash==='#'+h){renderEntry();erpScrollToOutInfo()}else go(h);
  return true;
}
function erpPrioritizeLot(arr,e){const i=arr.findIndex(L=>L.id===e.lot);if(i>0)arr.unshift(arr.splice(i,1)[0]);return arr}

/* One-shot navigation after a stock-detail 출고 shortcut. Keep the lot picker available above. */
let erpPendingOutLot=null;
function erpScrollToOutInfo(){
  if(erpPendingOutLot===null)return;
  const id=erpPendingOutLot;erpPendingOutLot=null;
  if(st.ui.route!=='entry'||st.ui.entry.mode!=='out'||st.ui.entry.lot!==id)return;
  requestAnimationFrame(()=>{
    if(st.ui.route!=='entry'||st.ui.entry.mode!=='out'||st.ui.entry.lot!==id)return;
    const target=document.querySelector('#erpOutInfo');if(!target)return;
    const rect=target.getBoundingClientRect();
    const top=0;
    const narrow=window.matchMedia('(max-width:759px)').matches;
    if(narrow||rect.top<top||rect.top+80>window.innerHeight)target.scrollIntoView({block:'start',behavior:'instant'});
  });
}
