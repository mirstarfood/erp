/* 경리나라 매입양식 — 선택된 입고 전표만 읽고, 재고·원장에는 쓰지 않는다. */
(function (root) {
  'use strict';
  const headers=['거래일자','구분','거래처명','사업자번호','부가세구분','프로젝트/현장','창고','품목월일','품목코드','품목명','규격','수량','단위','단가','공급가액','세액','품목비고','입금액','인수자','공통메모'];
  const S=x=>String(x??'').trim(), key=x=>S(x).replace(/㈜|\(주\)|주식회사|\(유\)|유한회사/g,'').replace(/\s+/g,'').toLowerCase();
  const biz=x=>S(x).replace(/\D/g,'');
  const unit=x=>S(x).toLowerCase();
  const number=x=>S(x)!==''&&Number.isFinite(Number(x))?Number(x):null;
  const excluded=t=>/자체\s*생산|기초\s*재고|재고\s*(이관|실사|조정)|내부\s*(이동|입고)|무상\s*(입고|샘플)|비거래|명세\s*단가\s*0원/.test(S(t?.nt)+' '+S(t?.pr));
  const eligible=t=>!!t&&!t.vd&&t.k==='입고'&&Number(t.q)>0&&!excluded(t);
  const dateSerial=d=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(S(d)))throw Error('거래일자 확인');const n=Date.parse(d+'T00:00:00Z');if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==d)throw Error('거래일자 확인');return Math.round(n/86400000)+25569;};
  const taxType=x=>({'면세':'없음','없음':'없음','별도':'별도','포함':'포함'})[S(x)]||'';
  const partyLabel=p=>S(p.n)+' ['+biz(p.biz)+']';
  const parties=(state)=>[...state.parts.values()].filter(p=>!p.off&&p.k==='매입처'&&biz(p.biz).length===10&&S(p.n));
  const itemCode=it=>S(it?.code);
  function candidateItems(state,L){
    const linked=state.items.get(L.it), same=it=>it&&itemCode(it)&&unit(it.u||((it.c==='M')?'kg':''))===unit(L.u||'kg')&&it.c===L.c;
    if(same(linked))return [linked];
    return [...state.items.values()].filter(it=>!it.off&&same(it)&&key(it.n)===key(L.n)&&(!L.o||key(L.o)===key(it.o))&&(!L.v||key(L.v)===key(it.v))&&(!L.b||key(L.b)===key(it.b)));
  }
  function partyMatch(state,t,L){
    const all=parties(state), hints=[S(L.v),S(t.nt).split(/[\/·]/)[0].trim()];
    for(const hint of hints){
      if(!hint)continue;
      const exact=all.filter(p=>key(p.n)===key(hint)); if(exact.length===1)return exact[0]; if(exact.length>1)continue;
      const base=x=>key(S(x).replace(/\s*\([^)]*\)\s*$/,''));const near=all.filter(p=>base(p.n)===base(hint));if(near.length===1)return near[0];
    }return null;
  }
  function draft(state,t){
    if(!eligible(t))throw Error('매입 대상이 아닌 입고 건');
    const L=state.lots.get(t.l);if(!L)throw Error('원본 로트가 없습니다');
    const candidates=candidateItems(state,L),it=candidates.length===1?candidates[0]:null,p=partyMatch(state,t,L);
    // 전표의 실제 단가만 사용; 로트의 현재/기본 원가는 가져오지 않는다.
    const price=number(t.unitPrice);
    const nt=S(t.nt),explicitTax=/(?:^|[\/·\s])면세(?:$|[\/·\s])/.test(nt)?'없음':/(?:^|[\/·\s])부가세\s*별도(?:$|[\/·\s])/.test(nt)?'별도':/(?:^|[\/·\s])부가세\s*포함(?:$|[\/·\s])/.test(nt)?'포함':'';
    return {id:t.id,date:S(t.d),name:S(L.n),lot:t.l,expiry:S(L.e),qty:Number(t.q),unit: S(L.u||'kg'),vendor:S(L.v),note:nt,items:candidates,item:it?itemCode(it):'',party:p?partyLabel(p):'',price:price>0?price:'',tax:taxType(t.purchaseTax)||taxType(it?.tax)||explicitTax};
  }
  function toRows(state,drafts,merge){
    const out=[],seen=new Set(),all=parties(state);let prev=null;
    for(const a of drafts){
      if(seen.has(a.id))throw Error('같은 입고 건이 중복 선택되었습니다');seen.add(a.id);
      const t=state.txs.find(x=>x.id===a.id);if(!eligible(t)||t.l!==a.lot||Number(t.q)!==a.qty||S(t.d)!==a.date)throw Error(a.name+': 입고내역이 변경되었습니다. 다시 선택해 주세요.');
      const L=state.lots.get(t.l);if(!L||S(L.e)!==a.expiry||unit(L.u||'kg')!==unit(a.unit))throw Error(a.name+': 로트가 변경되었습니다.');
      const matches=candidateItems(state,L).filter(it=>itemCode(it)===S(a.item));if(matches.length!==1)throw Error(a.name+': 정확한 경리나라 품목코드를 확인하세요.');
      const it=matches[0], ps=all.filter(p=>partyLabel(p)===S(a.party));if(ps.length!==1)throw Error(a.name+': 사업자번호가 등록된 매입처를 선택하세요.');
      const p=ps[0],price=number(a.price),tax=taxType(a.tax),date=dateSerial(a.invoiceDate||a.date);
      if(date>dateSerial(a.date))throw Error(a.name+': 거래일자가 입고일보다 늦습니다.');
      if(!tax)throw Error(a.name+': 부가세 구분을 선택하세요.');
      if(price==null||price<=0)throw Error(a.name+': 명세서 실제 단가를 확인하세요.');
      const gross=Math.round(a.qty*price), supply=tax==='포함'?Math.round(gross/1.1):gross,vat=tax==='없음'?'':tax==='포함'?gross-supply:Math.round(supply*0.1);
      const exp=a.expiry?S(a.expiry).slice(2).replace(/-/g,'.'):'';const group=[date,biz(p.biz),tax].join('|');
      const same=merge&&prev===group;prev=group;
      const b=biz(p.biz), formatted=b.slice(0,3)+'-'+b.slice(3,5)+'-'+b.slice(5);
      // 품목코드가 경리나라 등록명/규격을 자동 반영하므로 ERP 내부 축약 규격을 억지로 쓰지 않는다.
      const row=[same?'':date,same?'':'사업자',same?'':p.n,same?'':formatted,same?'':tax,'','',S(a.invoiceDate||a.date).slice(5).replace('-',''),itemCode(it),S(it.n),'',a.qty,S(a.unit),price,supply,vat,exp,'','',''];out.push(row);
    }
    if(!out.length)throw Error('다운로드할 매입 입고가 없습니다.');return out;
  }
  function workbook(X,template,rows){
    const wb=X.read(template,{type:'array',cellStyles:true});const ws=wb.Sheets['일괄등록'];
    const actual=X.utils.sheet_to_json(ws,{header:1,defval:'',raw:false})[0];if(!actual||headers.some((x,i)=>actual[i]!==x)||actual.length!==headers.length)throw Error('경리나라 양식 헤더가 변경되었습니다.');
    X.utils.sheet_add_aoa(ws,rows,{origin:'A2'});rows.forEach((r,i)=>{if(r[0]!==''){const a=ws['A'+(i+2)];a.z='yyyy-mm-dd';}});
    return X.write(wb,{bookType:'biff8',type:'array',cellStyles:true});
  }
  const API={eligible,draft,toRows,workbook,headers,partyLabel,taxType};
  if(typeof module==='object'&&module.exports){module.exports=API;return;}
  const selected=new Set(),$=s=>document.querySelector(s),escape=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m]);
  const tx=id=>st.txs.find(t=>t.id===id);
  function checkbox(t){return eligible(t)?'<input type="checkbox" class="purchase-check" data-purchase-id="'+escape(t.id)+'" aria-label="경리나라 매입 선택 '+escape(st.lots.get(t.l)?.n)+'" '+(selected.has(t.id)?'checked':'')+'>':'';}
  function button(){return '<button type="button" class="b1 needs-dl" id="purchaseExportBtn" disabled>경리나라 매입양식</button>';}
  function sync(){const shown=new Set([...document.querySelectorAll('.purchase-check')].map(e=>e.dataset.purchaseId));for(const id of selected)if(!shown.has(id)||!eligible(tx(id)))selected.delete(id);document.querySelectorAll('.purchase-check').forEach(e=>{e.checked=selected.has(e.dataset.purchaseId);});const b=$('#purchaseExportBtn');if(b){b.disabled=!selected.size;b.textContent='경리나라 매입양식'+(selected.size?' ('+selected.size+'건)':'');}}
  function choose(id){selected.clear();if(eligible(tx(id)))selected.add(id);sync();}
  const fmt=n=>Number(n).toLocaleString('ko-KR');
  let dialog=null;
  function close(){if(dialog){dialog.remove();dialog=null;}}
  function open(){
    if(!selected.size)return;let rows;try{rows=[...selected].map(id=>draft(st,tx(id)));}catch(e){return toast(e.message);}
    close();dialog=document.createElement('dialog');dialog.className='purchase-dialog';dialog.setAttribute('aria-label','경리나라 매입양식 확인');
    const all=parties(st);const opts=all.map(p=>'<option value="'+escape(partyLabel(p))+'"></option>').join('');
    dialog.innerHTML='<form id="purchaseForm"><h2>경리나라 매입양식</h2><p>선택한 '+rows.length+'건만 내려받습니다. 명세서와 거래처·단가·부가세를 확인하세요. ERP 재고 및 경리나라는 변경하지 않습니다.</p><datalist id="purchaseVendors">'+opts+'</datalist><div class="purchase-rows">'+rows.map((a,i)=>'<section class="purchase-card" data-row="'+i+'"><b>'+escape(a.name)+' · '+fmt(a.qty)+' '+escape(a.unit)+'</b><small>입고일 '+escape(a.date)+' / 소비기한 '+escape(a.expiry||'없음')+'</small><small>'+escape(a.vendor+' '+a.note)+'</small><label>거래일자<input type="date" data-date value="'+escape(a.date)+'" max="'+escape(a.date)+'" required></label><label>매입처 (사업자번호)<input data-party list="purchaseVendors" value="'+escape(a.party)+'" placeholder="등록 매입처 검색" required></label><label>품목코드<select data-item required><option value="">품목코드 확인</option>'+a.items.map(it=>'<option value="'+escape(itemCode(it))+'" '+(itemCode(it)===a.item?'selected':'')+'>'+escape(itemCode(it)+' · '+it.n+' '+S(it.v))+'</option>').join('')+'</select></label><label>실제 매입단가 (원/'+escape(a.unit)+')<input type="number" min="0.000001" step="any" data-price value="'+escape(a.price)+'" required></label><label>부가세구분<select data-tax required><option value="">명세서 확인</option>'+['없음','별도','포함'].map(x=>'<option '+(x===a.tax?'selected':'')+'>'+x+'</option>').join('')+'</select></label></section>').join('')+'</div><label class="purchase-merge"><input type="checkbox" id="purchaseMerge">같은 거래일·매입처·부가세는 한 명세표로 합치기 (같은 명세서일 때만)</label><p id="purchaseErr" role="alert"></p><div class="purchase-actions"><button type="button" class="b1" id="purchaseClose">닫기</button><button type="submit" class="b1" id="purchaseSave">경리나라 매입양식 다운로드 (.xls)</button></div></form>';
    document.body.appendChild(dialog);dialog.showModal();dialog.querySelector('#purchaseClose').addEventListener('click',close);dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,save=form.querySelector('#purchaseSave'),err=form.querySelector('#purchaseErr');save.disabled=true;err.textContent='';try{
      form.querySelectorAll('[data-row]').forEach(card=>{const a=rows[Number(card.dataset.row)];a.invoiceDate=card.querySelector('[data-date]').value;a.party=card.querySelector('[data-party]').value;a.item=card.querySelector('[data-item]').value;a.price=card.querySelector('[data-price]').value;a.tax=card.querySelector('[data-tax]').value;});
      const output=toRows(st,rows,form.querySelector('#purchaseMerge').checked);if(!root.XLSX||!st.dl)throw Error('엑셀 다운로드 기능을 준비하는 중입니다.');
      const response=await fetch('./assets/kyungrinara-purchase-template.xls');if(!response.ok)throw Error('경리나라 양식 파일을 열 수 없습니다.');
      const buffer=workbook(root.XLSX,await response.arrayBuffer(),output);await st.dl.save({filename:'경리나라_매입거래명세표_'+todayStr().replace(/-/g,'')+'.xls',data:new Blob([buffer],{type:'application/vnd.ms-excel'})});
      selected.clear();sync();close();toast('경리나라 매입양식 '+output.length+'건 내려받았습니다. 경리나라에 직접 등록해 주세요.');
    }catch(ex){err.textContent=ex.message;save.disabled=false;}});
  }
  document.addEventListener('click',e=>{const target=e.target.closest?.('.purchase-check,#purchaseExportBtn');if(!target)return;e.stopImmediatePropagation();if(target.id==='purchaseExportBtn'){e.preventDefault();open();return;}if(target.checked&&eligible(tx(target.dataset.purchaseId)))selected.add(target.dataset.purchaseId);else selected.delete(target.dataset.purchaseId);sync();},true);
  root.ERPPurchase={...API,checkbox,button,sync,choose,open};
})(typeof window==='object'?window:globalThis);
