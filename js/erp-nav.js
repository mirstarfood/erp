/* Shared navigation only. Existing stock actions and calculations remain in each ERP. */
function erpStockTitle(){return '재고현황 · '+(st.ui.cat==='all'?'전체재고':(CATN[st.ui.cat]||'전체재고'))}
function erpStockTabs(){
  return '<nav class="stock-category-tabs" aria-label="재고 품목 분류">'+[['all','전체'],...CATS.map(c=>[c.k,c.label])].map(([k,l])=>'<button type="button" data-act="catStock" data-v="'+k+'" aria-pressed="'+(st.ui.cat===k)+'">'+l+'</button>').join('')+'</nav>';
}
function erpNavSync(){
  const nav=document.querySelector('.erp-nav');if(!nav)return;
  const children=nav.querySelector('.erp-stock-children'),toggle=nav.querySelector('.erp-stock-toggle');
  const active=st.ui.route==='stock',open=!children.hidden,mini=document.body.classList.contains('bmini');
  const show=active&&open&&!mini;
  document.body.classList.toggle('erp-stock-sub-open',show);
  toggle.setAttribute('aria-expanded',String(open));
  toggle.setAttribute('aria-label','재고현황 하위 메뉴 '+(open?'접기':'펼치기'));
  const parent=nav.querySelector('[data-r="stock"]');
  if(active&&!show)parent.setAttribute('aria-current','page');else parent.removeAttribute('aria-current');
  for(const b of children.querySelectorAll('[data-v]')){
    if(show&&b.dataset.v===st.ui.cat)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  }
  const title=document.getElementById('bTitle');if(active&&title)title.textContent=erpStockTitle();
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
  await st.db.commitStock({cancel:rows[0].id,why:vd.why});
}
// A lost response must not create a new transaction on retry.
async function commitEntry(e,payload){
  const key=JSON.stringify([st.me,e.mode,e.date,e.item,e.lot,e.cat,e.wh,e.q,e.actual,e.to,e.pr,e.nt,e.inl]);
  if(e.retry?.key!==key)e.retry={key,payload};
  try{
    await st.db.commitStock(e.retry.payload);
    delete e.retry;
  }catch(err){
    if(err?.message?.startsWith('STOCK_'))delete e.retry;
    throw err;
  }
}
function receiptPreview(q){
  const e=st.ui.entry,it=st.items.get(e.item);
  if(!it||!(q>0))return '';
  const lot=findLot(entryKey()),room=itemWh(it),unit=itemUnit(it);
  const before=lot?(it.c==='M'?stockOf(lot.id)[room]:totOf(lot.id)):0;
  return ROOM[room]+' '+fq(before,unit)+' → '+fq(round2(before+q),unit);
}
