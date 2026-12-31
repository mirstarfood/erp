/* UI only; the database remains the authorization authority. */
(function(){
  const active=()=>!!(window.erpAppendOnly&&erpAppendOnly());
  const blockedRoute=/^#(?:adj|opening|count)(?:\/|$)/;
  const blockedActions=[
    '[data-act="editTransaction"]','[data-act="void"]','[data-act="price"]','[data-act="lotEdit"]','[data-act="pcLotEdit"]',
    '[data-act="mode"][data-v="adj"]','[data-go="adj"]','[data-act="disposeLot"]','[data-act="lotGo"][data-v="adj"]','[data-act="pcLotGo"][data-v="adj"]',
    '[data-act="newItem"]','[data-act="newPart"]','[data-act="itemFromEntry"]','[data-act="delMaster"]','[data-act="tglOff"]',
    '[data-act="impPick"]','[data-act="impRun"]','[data-act="derive"]','[data-act="closeMonth"]','[data-act="reopen"]',
    '[data-v7act="txedit"]','[data-v7act="txvoid"]','[data-qact="undo"]','[data-qact="mode"][data-v="open"]',
    '[data-qact="tpl"][data-v="open"]','[data-cnt]','[data-store="open"]','[data-store-w]',
    '[data-cv="edit"]','[data-cv="del"]','[data-sam="del"]',
    '[data-sheet-schedule-import]','#parcelRecipientImport','[data-pp="ruleSave"]','[data-pp="ruleEdit"]','[data-pp="ruleDel"]',
    '[data-pp="bulkPrev"]','[data-pp="bulkQueue"]','[data-pp="register"]','[data-pp="remember"]','#ppFile',
    '#certForm [type="submit"]','#warehouseLinkForm [type="submit"]','#itemForm [type="submit"]','#partForm [type="submit"]'
  ].join(',');
  const message='조회·신규 작성 계정입니다. 기존 자료 수정과 재고조정은 관리자에게 요청하세요.';
  const show=()=>typeof window.toast==='function'&&window.toast(message);
  function routeGuard(){if(active()&&blockedRoute.test(location.hash)){history.replaceState(history.state,'','#stock');if(typeof window.route==='function')window.route();show();}}
  // Intercept even programmatic button clicks; CSS below normally hides these controls.
  document.addEventListener('click',e=>{
    if(!active()||!e.target?.closest)return;
    const el=e.target.closest(blockedActions),a=e.target.closest('a[href^="#"]');
    if(el||(a&&blockedRoute.test(a.getAttribute('href')))){e.preventDefault();e.stopImmediatePropagation();show();}
  },true);
  document.addEventListener('submit',e=>{
    if(!active())return;
    if(e.target?.matches('#itemForm,#partForm,#lotForm,#certForm,#warehouseLinkForm,#sheetScheduleImport form')){e.preventDefault();e.stopImmediatePropagation();show();}
  },true);
  document.addEventListener('erp:ready',routeGuard);
  window.addEventListener('hashchange',routeGuard,true);
  // Detail forms remain viewable, but cannot be typed into by this role.
  function readonlyDetails(){
    if(!active())return;
    document.querySelectorAll('#itemForm,#partForm').forEach(form=>{
      if(form.dataset.appendReadonly)return;
      form.dataset.appendReadonly='1';
      const note=document.createElement('p');note.className='note full';note.textContent='조회 전용 상세 정보 · 변경은 관리자에게 요청하세요.';
      form.prepend(note);
      form.querySelectorAll('input,textarea').forEach(el=>{if(/checkbox|radio/i.test(el.type))el.disabled=true;else el.readOnly=true;});
      form.querySelectorAll('select,button:not([data-act="closeSheet"])').forEach(el=>el.disabled=true);
    });
  }
  new MutationObserver(readonlyDetails).observe(document.body,{childList:true,subtree:true});
})();
