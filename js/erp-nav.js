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
