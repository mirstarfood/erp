/* Private, read-only Google Sheets calendar snapshot. Actual source and data are not in this static site. */
(function(root){
  "use strict";
  var DOC = "items/calendar_schedule_v1", PREFIX = "sheet-cal:";
  var state = {snapshot:null,error:""};
  function dateOk(v){
    if(typeof v!=="string" || !/^20\d{2}-\d{2}-\d{2}$/.test(v))return false;
    var d=new Date(v+"T00:00:00Z");
    return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v;
  }
  function validate(raw){
    if(!raw || raw.version!==1 || !dateOk(raw.from) || !dateOk(raw.to) || raw.from>raw.to ||
       typeof raw.updatedAt!=="string" || !Number.isFinite(Date.parse(raw.updatedAt)) ||
       !Array.isArray(raw.entries) || raw.entries.length>10000)throw Error("일정 자료의 형식 또는 기간이 올바르지 않습니다.");
    // Original v1 snapshots have no per-week row map; keep their original bounds.
    // New snapshots carry exact source boundaries to validate row directions on import.
    var weeks=null, boundsByDate=new Map();
    if(raw.weeks!==undefined){
      if(!Array.isArray(raw.weeks)||!raw.weeks.length||raw.weeks.length>150)throw Error("주간 일정 경계 정보가 올바르지 않습니다.");
      weeks=raw.weeks.map(function(w){
        if(!w||!dateOk(w.start)||w.start<raw.from||w.start>raw.to||new Date(w.start+"T00:00:00Z").getUTCDay()!==1||
           !Number.isInteger(w.inRow)||!Number.isInteger(w.outRow)||!Number.isInteger(w.legendRow)||w.inRow!==4||
           !((w.outRow===17&&w.legendRow===33)||(w.outRow===18&&w.legendRow===36)))throw Error("주간 일정 경계 정보가 올바르지 않습니다.");
        var week={start:w.start,inRow:w.inRow,outRow:w.outRow,legendRow:w.legendRow};
        for(var i=0;i<5;i++){
          var date=new Date(Date.parse(w.start+"T00:00:00Z")+i*86400000).toISOString().slice(0,10);
          if(date>raw.to||boundsByDate.has(date))throw Error("주간 날짜 경계가 올바르지 않습니다.");
          boundsByDate.set(date,week);
        }
        return week;
      }).sort(function(a,b){return a.start.localeCompare(b.start);});
      var covered=Array.from(boundsByDate.keys()).sort();
      if(covered[0]!==raw.from||covered[covered.length-1]!==raw.to)throw Error("연동 기간과 주간 날짜가 다릅니다.");
    }
    var ids=new Set();
    var entries=raw.entries.map(function(e){
      if(!e || !dateOk(e.date)||e.date<raw.from||e.date>raw.to||!["in","out"].includes(e.direction)||
         typeof e.text!=="string"||!e.text.trim()||e.text.length>1500||
         !Number.isInteger(e.row))
        throw Error("일정 날짜, 구분, 내용 또는 원본 행 번호가 올바르지 않습니다.");
      var w=weeks?boundsByDate.get(e.date):{inRow:4,outRow:17,legendRow:33};
      // Last row before the legend is the separator, not a schedule row.
      if(!w||e.row<(e.direction==="in"?w.inRow:w.outRow)||e.row>(e.direction==="in"?w.outRow-1:w.legendRow-2))
        throw Error("일정 날짜, 구분, 내용 또는 원본 행 번호가 올바르지 않습니다.");
      var id=e.date+":"+e.direction+":"+e.row;
      if(ids.has(id))throw Error("중복된 일정 행이 있습니다.");
      ids.add(id);
      return {date:e.date,direction:e.direction,row:e.row,text:e.text.trim()};
    }).sort(function(a,b){return a.date.localeCompare(b.date)||a.row-b.row;});
    var result={version:1,from:raw.from,to:raw.to,updatedAt:new Date(raw.updatedAt).toISOString(),entries:entries};
    if(weeks)result.weeks=weeks;
    return result;
  }
  // Connector input: [{title, values}] using formatted A1:G40 for each weekly tab.
  // Verify every date/header; a changed template must fail rather than silently shift schedules.
  function parseSheetTabs(tabs, updatedAt){
    if(!Array.isArray(tabs)||!tabs.length)throw Error("주간 일정 탭이 없습니다.");
    var entries=[], dates=new Set(), allDates=[], weeks=[];
    tabs.forEach(function(tab){
      var m=/^(\d{2})\.(\d{2})\.(\d{2})-(\d{2})\.(\d{2})\.(\d{2})$/.exec(tab.title);
      if(!m||!Array.isArray(tab.values))throw Error("주간 탭 형식 확인 필요: "+tab.title);
      var a="20"+m[1]+"-"+m[2]+"-"+m[3], b="20"+m[4]+"-"+m[5]+"-"+m[6], v=tab.values;
      var start=new Date(a+"T00:00:00Z"), end=new Date(b+"T00:00:00Z");
      if(!dateOk(a)||!dateOk(b)||start.getUTCDay()!==1||(+end-+start)!==4*86400000)throw Error("주간 일정 서식 확인 필요: "+tab.title);
      function uniqueRow(test){
        var found=[];v.forEach(function(row,i){if(test(row||[]))found.push(i+1);});
        if(found.length!==1)throw Error("입출고 구분 또는 범례 행 확인 필요: "+tab.title);
        return found[0];
      }
      var inRow=uniqueRow(function(r){return String(r[0]??"").trim()==="입고";});
      var outRow=uniqueRow(function(r){return String(r[0]??"").trim()==="출고";});
      var legendRow=uniqueRow(function(r){return r.some(function(c){return String(c??"").trim()==="색깔별 표시한거 상태 ->";});});
      if(inRow!==4||!((outRow===17&&legendRow===33)||(outRow===18&&legendRow===36)))throw Error("주간 일정 서식 확인 필요: "+tab.title);
      if((v[legendRow-2]||[]).slice(1,6).some(function(c){return String(c??"").trim();}))throw Error("범례 바로 위 구분 행 확인 필요: "+tab.title);
      weeks.push({start:a,inRow:inRow,outRow:outRow,legendRow:legendRow});
      ["월","화","수","목","금"].forEach(function(w,i){
        var d=new Date(+start+i*86400000), ds=d.toISOString().slice(0,10);
        if(dates.has(ds)||String(v[1]?.[i+1]).trim()!==w||Number(v[2]?.[i+1])!==d.getUTCDate())throw Error("날짜 열 확인 필요: "+tab.title);
        dates.add(ds);allDates.push(ds);
        for(var r=inRow;r<=legendRow-2;r++){
          var t=String(v[r-1]?.[i+1]??"").trim();
          if(t)entries.push({date:ds,direction:r<outRow?"in":"out",row:r,text:t});
        }
      });
    });
    allDates.sort();
    return validate({version:1,from:allDates[0],to:allDates[allDates.length-1],updatedAt:updatedAt,entries:entries,weeks:weeks});
  }
  function virtualEvents(snapshot){
    if(!snapshot)return [];
    var groups=new Map();
    snapshot.entries.forEach(function(e){
      var id=PREFIX+e.date+":"+e.direction;
      if(!groups.has(id))groups.set(id,[]);
      groups.get(id).push(e);
    });
    return Array.from(groups.entries()).map(function(pair){
      var a=pair[1], d=a[0].date, incoming=a[0].direction==="in", label=incoming?"입고":"출고";
      // Local all-day calendar dates, not UTC midnight.
      return {id:pair[0],kind:"event",title:"["+label+"] "+a.length+"줄 · "+a[0].text,
        memo:a.map(function(item){return "• "+item.text;}).join("\n"),
        owner:"sheet-calendar",shared:true,color:incoming?"green":"orange",all_day:true,
        start_at:d+"T00:00:00",end_at:d+"T23:59:59",event_to:[],_sheetSchedule:true};
    });
  }
  async function load(){
    try {
      if(typeof st==="undefined"||!st.db||!root.erpMe)return [];
      var doc=await st.db.doc(DOC).get();
      state.snapshot=doc.exists?validate(doc.data().snapshot):null;
      state.error="";
    } catch(e){state.error="일정 동기화 상태를 확인하지 못했습니다.";}
    return virtualEvents(state.snapshot);
  }
  function canSync(){return !!(root.erpMe && typeof st!=="undefined" && st.db && st.canWrite===true);}
  function escape(s){return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function controls(){
    var label=state.error||(!state.snapshot?"입출고 일정 미연결":"입출고 일정 · "+new Date(state.snapshot.updatedAt).toLocaleDateString("ko-KR",{timeZone:"Asia/Seoul"}));
    var title=state.snapshot?"연동 범위: "+state.snapshot.from+" ~ "+state.snapshot.to:label;
    return '<span title="'+escape(title)+'" style="font-size:11px;white-space:nowrap">'+escape(label)+'</span>'+
      (canSync()?'<button type="button" data-sheet-schedule-import class="needs-write" style="padding:4px 8px;border:1px solid #a1a1aa;border-radius:6px;background:transparent;color:inherit;white-space:nowrap">일정 동기화</button>':"");
  }
  function openDetail(e){
    var dialog=document.createElement("dialog");
    dialog.style.cssText="max-width:min(680px,90vw);max-height:80vh;border:1px solid #a1a1aa;border-radius:12px;padding:20px;";
    var heading=document.createElement("h3");heading.textContent=e.start_at.slice(0,10)+" "+(e.color==="green"?"입고":"출고")+" 예정 (스프레드시트)";
    var pre=document.createElement("div");pre.textContent=e.memo;pre.style.cssText="white-space:pre-wrap;line-height:1.7;overflow-wrap:anywhere;margin:15px 0;";
    var note=document.createElement("p");note.textContent="이 일정은 원본 스프레드시트에서 수정합니다. 실제 재고에는 영향을 주지 않습니다.";
    var close=document.createElement("button");close.type="button";close.textContent="닫기";close.onclick=function(){dialog.close();};
    dialog.append(heading,pre,note,close);document.body.append(dialog);dialog.addEventListener("close",function(){dialog.remove();});dialog.showModal();
  }
  function openImport(){
    if(!canSync()||document.querySelector("#sheetScheduleImport"))return;
    var d=document.createElement("dialog");d.id="sheetScheduleImport";d.style.cssText="width:min(650px,90vw);border:1px solid #a1a1aa;border-radius:12px;padding:20px;";
    var h=document.createElement("h3");h.textContent="입출고 일정 동기화";
    var p=document.createElement("p");p.textContent="연결된 스프레드시트에서 읽은 일정 스냅샷(JSON)을 붙여넣으세요. 기존 ERP 업무 일정이나 재고는 수정하지 않습니다.";
    var area=document.createElement("textarea");area.id="sheetScheduleJson";area.rows=12;area.style.width="100%";area.setAttribute("aria-label","일정 스냅샷 JSON");
    var msg=document.createElement("p");msg.setAttribute("role","status");
    var save=document.createElement("button");save.type="button";save.id="sheetScheduleSave";save.textContent="동기화 저장";
    var close=document.createElement("button");close.type="button";close.textContent="닫기";close.onclick=function(){d.close();};
    save.onclick=async function(){
      if(!canSync())return;
      save.disabled=true;
      try{
        var snap=validate(JSON.parse(area.value));
        var existing=await st.db.doc(DOC).get();
        if(existing.exists&&Date.parse(validate(existing.data().snapshot).updatedAt)>Date.parse(snap.updatedAt))throw Error("현재 저장된 일정보다 오래된 자료입니다.");
        await st.db.doc(DOC).set({snapshot:snap});
        var check=await st.db.doc(DOC).get();
        if(!check.exists||JSON.stringify(validate(check.data().snapshot))!==JSON.stringify(snap))throw Error("저장 확인에 실패했습니다.");
        state.snapshot=snap;state.error="";
        msg.textContent="동기화 완료: "+snap.entries.length+"줄 ("+snap.from+" ~ "+snap.to+")";
        msg.id="sheetScheduleResult";
        if(root.ERPCal&&root.ERPCal.reload)root.ERPCal.reload();
      }catch(e){msg.textContent="동기화 실패: "+String(e.message||e);}
      finally{save.disabled=false;}
    };
    d.append(h,p,area,msg,save,close);document.body.append(d);d.addEventListener("close",function(){d.remove();});d.showModal();
  }
  var api={validate:validate,parseSheetTabs:parseSheetTabs,virtualEvents:virtualEvents,load:load,controls:controls,openDetail:openDetail};
  if(typeof module!=="undefined"&&module.exports){module.exports=api;return;}
  root.ERPSheetSchedule=api;
  document.addEventListener("click",function(e){if(e.target.closest("[data-sheet-schedule-import]"))openImport();});
})(typeof window!=="undefined"?window:globalThis);
