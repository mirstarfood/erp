// Only configured finished products use fixed packs. Base quantity and prices stay in packs.
function packingFields(E){
  if(E.c!=='P')return '';
  return '<div class="pack-settings full"><label>박스당 팩 수<input name="boxPacks" inputmode="numeric" value="'+esc(E.boxPacks||'')+'" placeholder="예: 10"></label>'+
    '<label>팩당 중량 (kg)<input name="packKg" inputmode="decimal" value="'+esc(E.packKg||'')+'" placeholder="예: 0.5"></label>'+
    '<small>단위가 팩인 완제품만 설정합니다. 미설정 시 두 칸 모두 비워 두세요.</small></div>';
}
function packingError(c,u,n,k){
  if(!n&&!k)return '';
  if(c!=='P'||u!=='팩')return '포장 규격은 완제품의 단위를 팩으로 선택한 후 입력하세요.';
  if(!/^[1-9]\d{0,5}$/.test(n)||!/^\d{1,5}(\.\d{1,3})?$/.test(k)||Number(k)<=0)
    return '박스당 팩 수는 양의 정수, 팩당 중량은 kg 단위로 소수점 셋째 자리까지 입력하세요.';
  return '';
}
function packingFor(it){
  if(!it||!it.boxPacks||packingError(it.c,it.u,it.boxPacks,it.packKg))return null;
  return {boxPacks:Number(it.boxPacks),packKg:Number(it.packKg)};
}
function lotPacking(L){
  if(!L||L.c!=='P'||unitOf(L)!=='팩')return null;
  return packingFor(L)||packingFor(st.items.get(L.it));
}
function packText(spec,q){
  if(!spec||!Number.isSafeInteger(q)||q<0)return '';
  const n=Math.floor(q/spec.boxPacks),rest=q%spec.boxPacks;
  return n+'박스'+(rest?' '+rest+'팩':'')+' · '+(Math.round(q*spec.packKg*1000)/1000)+'kg';
}
function packBadge(lots,q){
  const spec=lotPacking(lots[0]);
  if(!spec||!lots.every(l=>{const s=lotPacking(l);return s&&s.boxPacks===spec.boxPacks&&s.packKg===spec.packKg}))return '';
  const label=packText(spec,q);
  return label?'<small class="pack-equiv">'+label+'</small>':'';
}
function packEditor(){
  const e=st.ui.entry,adj=e.mode==='adj',field=adj?'actual':'q';
  const input=document.querySelector('#entryForm [data-f="entry.'+field+'"]');
  const spec=e.mode==='in'?packingFor(st.items.get(e.item)):lotPacking(st.lots.get(e.lot));
  let panel=document.getElementById('boxEntry');
  const key=[e.mode,e.item,e.lot,spec?.boxPacks,spec?.packKg].join('/');
  if(panel&&(!spec||panel.dataset.key!==key)){panel.remove();panel=null}
  if(!input||!spec)return;
  if(!panel){
    panel=document.createElement('div');panel.id='boxEntry';panel.dataset.key=key;panel.className='pack-settings full';
    panel.innerHTML='<label>박스<input inputmode="numeric" aria-label="박스 수" placeholder="0"></label><label>낱팩<input inputmode="numeric" aria-label="낱팩 수" placeholder="0"></label><small aria-live="polite"></small>';
    const host=input.closest('.bfv')||input.closest('label.f')||input.parentElement;
    if(host.matches('.bfv'))host.append(panel);else host.after(panel);
    const [boxes,packs]=panel.querySelectorAll('input');
    panel.oninput=()=>{
      const ok=[boxes,packs].every(x=>/^\d{0,7}$/.test(x.value));
      input.value=ok&&(boxes.value||packs.value)?String(Number(boxes.value)*spec.boxPacks+Number(packs.value)):'';
      panel.dataset.typing='1';input.dispatchEvent(new Event('input',{bubbles:true}));delete panel.dataset.typing;
      if(!ok)panel.querySelector('small').textContent='박스와 낱팩은 정수로 입력하세요.';
    };
  }
  const q=evalExpr(input.value),valid=Number.isSafeInteger(q)&&q>=0;
  if(!panel.dataset.typing){
    const [boxes,packs]=panel.querySelectorAll('input');
    boxes.value=valid?Math.floor(q/spec.boxPacks):'';packs.value=valid?q%spec.boxPacks:'';
  }
  panel.querySelector('small').textContent=valid?q+'팩 = '+packText(spec,q):'1박스 = '+spec.boxPacks+'팩 · 1팩 = '+spec.packKg+'kg';
}

// Local-only diagnostics: never record field values, document contents, URLs or account IDs.
const deviceLog=[];
function noteDevice(kind){
  const v=window.visualViewport;
  deviceLog.push([new Date().toISOString(),kind,innerWidth+'×'+innerHeight,v?Math.round(v.height):'-',navigator.onLine?'온라인':'오프라인'].join(' '));
  if(deviceLog.length>24)deviceLog.shift();
}
for(const type of ['online','offline','error','unhandledrejection','orientationchange','hashchange'])window.addEventListener(type,()=>noteDevice(type));
window.visualViewport?.addEventListener('resize',()=>noteDevice('화면 높이 변경'));
function deviceReport(){
  noteDevice('진단');
  const ua=navigator.userAgent;
  const browser=ua.match(/SamsungBrowser\/[\d.]+|NAVER\([^)]+\)|CriOS\/[\d.]+|Chrome\/[\d.]+|Firefox\/[\d.]+|Version\/[\d.]+/)?.[0]||'기타';
  return ['미르스타푸드 ERP · '+(document.body.classList.contains('skin-b')?'사방넷형':'박스히어로형'),browser,'시간(UTC) · 이벤트 · 화면 크기 · 표시 높이 · 연결',...deviceLog].join('\n');
}
