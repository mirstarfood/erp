/* ERP navigation. Existing stock actions and calculations remain unchanged. */
function erpStockTitle(){return '재고현황 · '+(st.ui.cat==='all'?'전체재고':(CATN[st.ui.cat]||'전체재고'))}
function erpStockTabs(){
  return '<nav class="stock-category-tabs" aria-label="재고 품목 분류">'+[['all','전체'],...CATS.map(c=>[c.k,c.label])].map(([k,l])=>'<button type="button" data-act="catStock" data-v="'+k+'" aria-pressed="'+(st.ui.cat===k)+'">'+l+'</button>').join('')+'</nav>';
}
/* 입출고내역은 재고현황 모바일 탭과 같은 밑줄 탭을 제목 바로 아래에 씁니다(건수 숫자 없음). */
function erpLedgerTabs(){
  return '<nav class="stock-category-tabs ledger-cat-tabs" aria-label="입출고내역 품목 구분">'+[['all','전체'],...CATS.map(c=>[c.k,c.label])].map(([k,l])=>'<button type="button" data-act="cat" data-v="'+k+'" aria-pressed="'+(st.ui.cat===k)+'">'+l+'</button>').join('')+'</nav>';
}
/* 사이드바: 재고현황 아래 5개 분류 목록은 없앴고(분류는 본문 상단 탭), 품목구분 섹션이 같은 역할을 합니다. */
function erpNavSync(){
  const nav=document.querySelector('.erp-nav');if(!nav)return;
  document.body.classList.remove('erp-stock-sub-open');
  const stock=st.ui.route==='stock',ledger=st.ui.route==='ledger';
  const cur=st.ui.cat||'all';
  if(stock&&!window.matchMedia('(min-width:760px)').matches)document.body.classList.add('erp-stock-sub-open');
  /* 단일 활성 원칙(2026-12-24): 파란 선택 배경·왼쪽 막대(aria-current="page")는 지금 열려 있는 화면 메뉴
     딱 1개(hiNav)에만 씁니다. 사이드바 [재고분류]의 선택 항목(전체 포함)은 화면 선택이 아니라 '필터'라서
     aria-current 를 쓰지 않고, 재고현황·입출고내역 화면일 때만 aria-pressed 로 가벼운 보조 표시(굵기+작은 점)를 켭니다.
     다른 화면(입고·출고·품목관리·캘린더 등)에서는 필터 표시도 전부 끕니다. */
  for(const b of nav.querySelectorAll('[data-r="cat"]')){
    const on=(stock||ledger)&&b.dataset.v===cur;
    b.removeAttribute('aria-current');
    if(on)b.setAttribute('aria-pressed','true');else b.removeAttribute('aria-pressed');
  }
}
document.addEventListener('click',e=>{
  const a=e.target.closest('.erp-nav [data-r="stock"]');
  if(a)erpNavSync();
});

// Keep each form's unsaved values separate from the stock search and other forms.
const entryDrafts=new Map();
function newEntryDraft(mode){
  const date=todayStr();
  return {mode,cat:'M',wh:'F',date,defaultDate:date,lot:'',q:'',boxes:'',to:'',pr:'',nt:'',search:'',actual:'',busy:false,err:'',
    item:'',ipq:'',itemPriceDefault:'',badDates:{},saveUncertain:false,savedDefaults:null,mstep2:false,
    inl:{t:'돈',n:'',o:'',v:'',b:'',e:'',m:'',p:'',u:'kg'}};
}
// Private to this account in this browser; opting out never changes other people's settings.
function erpConfirmDiscardKey(id){
  return 'erp.confirmDiscard.'+(id||window.erpMe?.id||'local');
}
function erpConfirmDiscard(id){
  try{return localStorage.getItem(erpConfirmDiscardKey(id))!=='off'}catch(e){return true}
}
function erpSetConfirmDiscard(on,id){
  try{
    const k=erpConfirmDiscardKey(id);
    if(on)localStorage.removeItem(k);else localStorage.setItem(k,'off');
    return true;
  }catch(e){return false}
}
function erpDiscardSetting(id){
  if(!window.matchMedia('(min-width:760px)').matches)return '';
  return '<section class="ac-sec"><h3>설정</h3><label class="ac-discard-setting">'+
    '<input type="checkbox" data-erp-confirm-discard'+(erpConfirmDiscard(id)?' checked':'')+'> 저장하지 않고 나갈 때 확인</label>'+
    '<p>이 브라우저에만 적용됩니다.</p></section>';
}
document.addEventListener('change',ev=>{
  const input=ev.target;
  if(!input.matches?.('[data-erp-confirm-discard]'))return;
  if(!erpSetConfirmDiscard(input.checked)){
    input.checked=erpConfirmDiscard();
    toast('이 브라우저에 설정을 저장할 수 없어요.');
  }
});
function switchDraft(mode){
  const current=st.ui.entry;
  if(mode===current.mode)return current;
  entryDrafts.set(current.mode,current);
  let next=entryDrafts.get(mode);
  if(!next)next=newEntryDraft(mode);
  if(next.defaultDate===undefined)next.defaultDate=entryDrafts.has(mode)?T0:next.date;
  st.ui.entry=next;
  return next;
}
function scopedRooms(L,ws){
  const s=lotStock(L);
  return {F:ws.includes('F')?s.F:0,R:ws.includes('R')?s.R:0,A:ws.includes('A')?s.A:0,N:ws.includes('N')?s.N||0:0};
}
function stockNotes(arr,val){
  const units=new Map();
  let missing=0;
  for(const L of arr){
    if(actualPrice(L.p)==null)missing++;
    const u=unitOf(L);
    units.set(u,(units.get(u)||0)+val(L));
  }
  const notes=[...units].map(([u,q])=>'<span>합계 '+esc(fq(qtyDelta3(q),u))+'</span>');
  if(missing)notes.push('<span>단가 등록 '+(arr.length-missing)+'개 · 미등록 '+missing+'개 (금액 합계 제외)</span>');
  return notes.join('');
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
// Keep old one-sided imports readable. New cancellations write both legs atomically.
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
  const rows=pair?[t,pair]:[t],lot=st.lots.get(t.l);
  if(!lot||lot._missing)return {error:'로트 정보를 확인할 수 없습니다.'};
  // Only meat has independent warehouse balances. Other lots follow their current storage.
  const s=lotStock(lot),unit=unitOf(lot),room=row=>catOf(lot)==='M'?row.w:storeOf(lot);
  const preview=[],affected=new Set(rows.map(room));
  const balances=new Map(),removed=new Map();
  for(const row of st.txs){
    if(row.vd||row.l!==t.l||!WHN[row.w])continue;
    const w=room(row);
    if(!affected.has(w))continue;
    const balance=qtyDelta3((balances.get(w)||0)+row.q);
    balances.set(w,balance);
    if(rows.includes(row))removed.set(w,row.q);
    const delta=removed.get(w)||0;
    if(delta>0&&qtyDelta3(balance-delta)<0)
      return {error:row.d+' '+ROOM[w]+' 재고가 '+fq(qtyDelta3(balance-delta),unit)+'이 됩니다. 후속 출고·이동·조정 내역을 먼저 확인하세요.'};
  }
  for(const r of rows){
    const w=room(r),after=qtyDelta3(s[w]-r.q);
    if(after<0&&r.q>0)return {error:ROOM[w]+' 재고가 '+fq(after,unit)+'이 됩니다. 후속 출고·이동·조정 내역을 먼저 확인하세요.'};
    preview.push(ROOM[w]+' '+fq(s[w],unit)+' → '+fq(after,unit));
  }
  return {rows,preview:preview.join(' · ')};
}
async function saveCancellation(rows,vd){
  const groups=new Map();
  for(const row of rows){
    if(!row._doc)throw new Error('이동 문서를 확인할 수 없습니다.');
    if(!groups.has(row._doc))groups.set(row._doc,{});
    groups.get(row._doc)[row.id]={vd:rows.length===2?{...vd,pairedId:row.lk}:vd};
  }
  const scope='cancel',sig=JSON.stringify([rows.map(x=>x.id).sort(),vd.why||'']);
  const patches=[...groups].map(([id,tx])=>({coll:'ledger',id,patch:{tx}}));
  await commitInventory(scope,sig,patches,'기록을 취소했습니다');
  for(const {id,patch} of patches){
    const doc=st.ledDocs.get(id);if(!doc)continue;
    const tx={...(doc.tx||{})};
    for(const [tid,delta] of Object.entries(patch.tx))if(tx[tid])tx[tid]={...tx[tid],...delta};
    st.ledDocs.set(id,{...doc,tx});
  }
  recompute();refresh();
}
function receiptPreview(q){
  const e=st.ui.entry,it=st.items.get(e.item);
  if(!it||!(q>0))return '';
  const lot=findLot(entryKey()),room=itemWh(it),unit=itemUnit(it);
  const before=lot?(it.c==='M'?stockOf(lot.id)[room]:totOf(lot.id)):0;
  return ROOM[room]+' '+fq(before,unit)+' → '+fq(qtyDelta3(before+q),unit);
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
  const s=lotStock(L);return WHS.filter(w=>s[w]>1e-9).map(w=>ROOM[w]);
}
function erpRoomButtons(){
  if(st.ui.cat!=='M')return '';
  const r=stockRoom()||'all';
  return '<div class="erp-room-buttons" role="group" aria-label="원료육 보관 위치">'+[['all','전체'],['F','냉동고'],['R','냉장고']].map(([k,l])=>'<button type="button" data-act="room" data-v="'+k+'" aria-pressed="'+(r===k)+'">'+l+'</button>').join('')+'</div>';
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
  if(mode==='out'&&totOf(L.id)<=1e-9){toast('출고할 재고가 없습니다.');return false}
  const current=st.ui.entry;
  if(current.busy||entryDrafts.get(mode)?.busy){toast('등록 처리 중입니다.');return false}
  /* v20: 표에서 고른 행의 창고(ws.explicit)는 재고가 없어도 그대로 유지해 냉동으로 자동 전환하지 않습니다. */
  const explicit=!!(ws&&ws.explicit)&&ws.length===1&&(ws[0]==='F'||ws[0]==='R');
  const targetWh=isM?(explicit?ws[0]:(ws.includes('R')&&!ws.includes('F')&&s.R>1e-9?'R':s.F>1e-9?'F':s.R>1e-9?'R':'F')):DEF_WH[catOf(L)];
  const h=mode==='thaw'||mode==='refreeze'?'move':mode;
  const narrow=!window.matchMedia('(min-width:760px)').matches;
  const apply=()=>{
    const e=switchDraft(mode);
    setEntryCat(catOf(L));if(isM&&(mode==='out'||mode==='adj'))e.wh=targetWh;
    e.err='';
    if(mode==='out'&&typeof slipOf==='function'&&slipOf('out')){
      /* slip_io1229: 재고현황에서 고른 로트를 출고 전표 한 줄로 바로 추가합니다. */
      const w=isM?targetWh:storeOf(L);
      e.lot='';e.q='';e.boxes='';e.actual='';e.search=String(L.n||'');
      const rows=slipOf('out');
      let row=rows.find(x=>x.lotId===L.id&&x.w===w);
      if(!row){row={id:uid('s'),mode:'out',lotId:L.id,w,qty:''};rows.push(row)}
      e.mstep2=narrow;erpPendingStep2=narrow?{mode,lot:L.id}:null;erpPendingRowFocus=row.id;
      closeSheet();erpPendingOutLot=L.id;
      return;
    }
    if(e.lot!==L.id||e.wh!==targetWh){e.q='';e.actual=''}
    e.lot=L.id;e.search=String(L.n||'');
    /* 휴대폰(≤759px): 재고현황에서 고른 로트로 출고·해동·재냉동·조정을 바로 2단계(정보 입력)로 엽니다. */
    if(narrow){e.mstep2=true;erpPendingStep2={mode,lot:L.id}}else erpPendingStep2=null;
    closeSheet();
    if(mode==='out')erpPendingOutLot=L.id;
  };
  if(PC_W()&&menuScreen!==h)go(h,apply);
  else if(!PC_W())go(h,apply); /* slip_io1229: 휴대폰도 route()의 prepare로 실행해 화면 진입 정리(전표 비움) 뒤에 한 줄을 추가합니다. */
  else{
    apply();
    if(st.ui.route==='entry'&&location.hash==='#'+h){entryRenderStep();erpScrollToOutInfo()}else go(h);
  }
  return true;
}
function erpPrioritizeLot(arr,e){const i=arr.findIndex(L=>L.id===e.lot);if(i>0)arr.unshift(arr.splice(i,1)[0]);return arr}

/* One-shot navigation after a stock-detail shortcut. Keep the lot picker available above. */
let erpPendingOutLot=null;
let erpPendingRowFocus=null;
/* 휴대폰(≤759px): 재고현황에서 고른 로트로 출고·해동·재냉동·조정을 2단계로 열기 위한 1회성 표시. */
let erpPendingStep2=null;
function erpScrollToOutInfo(){
  erpPendingStep2=null; /* route()의 모바일 2단계 판정에서 이미 썼으므로 1회성으로 지웁니다. */
  if(erpPendingOutLot===null)return;
  const id=erpPendingOutLot;erpPendingOutLot=null;
  const hasOut=()=>st.ui.entry.mode==='out'&&(st.ui.entry.lot===id||((typeof slipOf==='function'?(slipOf('out')||[]):[]).some(x=>x.lotId===id)));
  if(st.ui.route!=='entry'||!hasOut())return;
  requestAnimationFrame(()=>{
    if(st.ui.route!=='entry'||!hasOut())return;
    const target=document.querySelector('#erpOutInfo');if(!target)return;
    const rect=target.getBoundingClientRect();
    const top=0;
    const narrow=window.matchMedia('(max-width:759px)').matches;
    /* 휴대폰은 2단계(출고 정보)만 보이므로 페이지 맨 위로 (머리글·탭과 함께 출고 정보가 바로 보이도록) */
    if(narrow)window.scrollTo(0,0);
    else if(rect.top<top||rect.top+80>window.innerHeight)target.scrollIntoView({block:'start',behavior:'instant'});
  });
}
