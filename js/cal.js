/* MirstarFood ERP 캘린더 공용 로직: 일정·업무 데이터, 저장, 알림, 화면 상태.
   화면은 js/calui.js에서 그립니다. */
(function () {
  "use strict";
  var VAPID = "BP26nEc_2wAoH1cu36Kw6_02fQn-ocpvoWOO4jC00ztaAiZdorAJWldYUfqwUYNZDfO12UhTBm9fiD5WRoBk3k4";
  var WD = ["일", "월", "화", "수", "목", "금", "토"];
  /* 분류: 저장은 color 칸 하나로 (blue, green, ...) */
  var CATS = [["green", "입고"], ["orange", "출고"], ["blue", "휴무&연차"], ["violet", "업무공지"]];
  // Existing records keep their stored color; only presentation groups the former categories.
  function categoryColor(c) { return c === "red" || c === "gray" ? "violet" : CATS.some(function(x){return x[0]===c;}) ? c : "blue"; }
  function categoryBars(events) {
    var present = new Set((events || []).map(function(e){return categoryColor(e.color);}));
    return CATS.map(function(c){return c[0];}).filter(function(c){return present.has(c);});
  }
  var CATN = {}; CATS.forEach(function (c) { CATN[c[0]] = c[1]; });
  CATN.red = CATN.gray = CATN.violet;
  /* 공휴일 (관공서의 공휴일에 관한 규정, 대체공휴일 포함). 해마다 다음 해 것을 더해야 합니다. */
  var HOL = {
    "2026-01-01": "신정", "2026-02-16": "설날 연휴", "2026-02-17": "설날", "2026-02-18": "설날 연휴", "2026-03-01": "삼일절", "2026-03-02": "대체공휴일",
    "2026-05-01": "노동절", "2026-05-05": "어린이날", "2026-05-24": "부처님오신날", "2026-05-25": "대체공휴일", "2026-06-03": "지방선거일", "2026-06-06": "현충일",
    "2026-07-17": "제헌절", "2026-08-15": "광복절", "2026-08-17": "대체공휴일", "2026-09-24": "추석 연휴", "2026-09-25": "추석", "2026-09-26": "추석 연휴",
    "2026-10-03": "개천절", "2026-10-05": "대체공휴일", "2026-10-09": "한글날", "2026-12-25": "성탄절",
    "2027-01-01": "신정", "2027-02-06": "설날 연휴", "2027-02-07": "설날", "2027-02-08": "설날 연휴", "2027-02-09": "대체공휴일", "2027-03-01": "삼일절",
    "2027-05-01": "노동절", "2027-05-03": "대체공휴일", "2027-05-05": "어린이날", "2027-05-13": "부처님오신날", "2027-06-06": "현충일",
    "2027-07-17": "제헌절", "2027-07-19": "대체공휴일", "2027-08-15": "광복절", "2027-08-16": "대체공휴일", "2027-09-14": "추석 연휴", "2027-09-15": "추석",
    "2027-09-16": "추석 연휴", "2027-10-03": "개천절", "2027-10-04": "대체공휴일", "2027-10-09": "한글날", "2027-10-11": "대체공휴일",
    "2027-12-25": "성탄절", "2027-12-27": "대체공휴일"
  };
  var REMIND_T = [["", "알림 없음"], ["0", "시작할 때"], ["10", "10분 전"], ["30", "30분 전"], ["60", "1시간 전"], ["1440", "하루 전"]];
  var REMIND_D = [["", "알림 없음"], ["0", "당일 오전 8시"], ["1440", "하루 전 오전 8시"]];
  var STN = { new: "안 읽음", seen: "확인함", done: "완료" };
  var FILTS = [["all", "전체 보기"], ["mine", "내 일정만"], ["task", "업무만 (받은·보낸)"], ["recv", "받은 업무만"], ["sent", "보낸 업무만"], ["pub", "다른 사람 공개 일정만"]];

  /* ---------- 날짜 ---------- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function pd(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function add(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function addS(s, n) { return ymd(add(pd(s), n)); }
  function today() { return ymd(new Date()); }
  function sow(d) { return add(d, -d.getDay()); }
  function hm(d) { return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function md(s) { var d = pd(s); return (d.getMonth() + 1) + "/" + d.getDate(); }
  function mdw(s) { var d = pd(s); return (d.getMonth() + 1) + "/" + d.getDate() + "(" + WD[d.getDay()] + ")"; }
  function longD(s, noY) { var d = pd(s); return (noY ? "" : d.getFullYear() + "년 ") + (d.getMonth() + 1) + "월 " + d.getDate() + "일 (" + WD[d.getDay()] + ")"; }
  function dayDiff(a, b) { return Math.round((pd(b) - pd(a)) / 86400000); }
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function $(s, r) { return (r || document).querySelector(s); }
  function say(m) { try { if (typeof toast === "function") toast(m); } catch (e) {} }
  function sb() { return window.erpSB || null; }

  var S = {
    page: "", view: ["month", "week", "day"].indexOf(ls("erp.cv.view")) >= 0 ? ls("erp.cv.view") : "month",
    cur: today(), sel: today(), filt: ls("erp.cv.filt") || "all", ev: [], loaded: false,
    users: [], uname: {}, me: null, unread: 0,
    tab: ls("erp.cv.tab") === "out" ? "out" : "in", tfilt: "open", tq: "", recv: [], sent: [], tloaded: false,
    erp: ls("erp.cv.erp") !== "0", hasPush: false, sheet: null, focus: null, busy: false,
    scr: "", evId: null, stack: []   /* 일정관리 전체 화면: "" 달력(월·주·일), "ev" 상세, "form" 등록·수정 */
  };
  var C = { sw: "sw.js", scope: "./" };

  /* ---------- 일정 계산 ---------- */
  function evS(e) { return ymd(new Date(e.start_at)); }
  function evE(e) { var x = new Date(e.end_at); if (!e.all_day && x.getHours() === 0 && x.getMinutes() === 0 && +x > +new Date(e.start_at)) x = new Date(+x - 1); return ymd(x); }
  function multi(e) { return evS(e) !== evE(e); }
  function onDay(e, d) { return evS(e) <= d && evE(e) >= d; }
  function myRow(e) { var a = e.event_to || []; for (var i = 0; i < a.length; i++) if (a[i].user_id === S.me) return a[i]; return null; }
  function role(e) { if (e.owner === S.me) return e.kind === "task" ? "sent" : "mine"; if (myRow(e)) return "recv"; return "pub"; }
  function tos(e) { return e.event_to || []; }
  function allDone(e) { var t = tos(e); return t.length > 0 && t.every(function (x) { return x.status === "done"; }); }
  function isDone(e) { var r = role(e); if (r === "recv") return myRow(e).status === "done"; if (r === "sent") return allDone(e); return false; }
  function names(ids) { return ids.map(function (i) { return S.uname[i] || "?"; }).join(", "); }
  function filtOk(e) {
    var r = role(e);
    switch (S.filt) {
      case "mine": return r === "mine";
      case "task": return e.kind === "task" && (r === "recv" || r === "sent");
      case "recv": return r === "recv";
      case "sent": return r === "sent";
      case "pub": return r === "pub";
      default: return true;
    }
  }
  function sortEv(a, b) {
    var ma = multi(a) ? 0 : 1, mb = multi(b) ? 0 : 1; if (ma !== mb) return ma - mb;
    if (a.all_day !== b.all_day) return a.all_day ? -1 : 1;
    return a.start_at < b.start_at ? -1 : a.start_at > b.start_at ? 1 : (a.title < b.title ? -1 : 1);
  }
  function dayEvents(d) { return S.ev.filter(function (e) { return filtOk(e) && onDay(e, d); }).sort(sortEv); }
  function timeOn(e, d) {
    if (e.all_day) return "종일";
    var s = new Date(e.start_at), t = new Date(e.end_at), sd = ymd(s), td = evE(e);
    if (sd === d && td === d) return hm(s) + "~" + hm(t);
    if (sd === d) return hm(s) + "~";
    if (td === d) return "~" + hm(t);
    return "종일";
  }
  function whenText(e) {
    var a = evS(e), b = evE(e);
    if (e.all_day) return a === b ? longD(a) + " · 종일" : longD(a) + " ~ " + longD(b, true);
    var s = new Date(e.start_at), t = new Date(e.end_at);
    return a === b ? longD(a) + " · " + hm(s) + " ~ " + hm(t) : longD(a) + " " + hm(s) + " ~ " + longD(b, true) + " " + hm(t);
  }
  function whoText(e) {
    if(e._sheetSchedule) return "입출고 일정 스프레드시트";
    var r = role(e);
    if (r === "recv") return "보낸 사람 " + (S.uname[e.owner] || "?");
    if (r === "sent") return "받는 사람 " + names(tos(e).map(function (t) { return t.user_id; }));
    if (r === "pub") return (S.uname[e.owner] || "?") + "님 일정";
    return e.shared ? "전체 공개" : "";
  }
  function statusOf(e) {
    var r = role(e);
    if (r === "recv") return myRow(e).status;
    if (r === "sent") { var t = tos(e); if (!t.length) return ""; if (allDone(e)) return "done"; if (t.some(function (x) { return x.status === "new"; })) return "new"; return "seen"; }
    return "";
  }
  function range() {
    var c = pd(S.cur);
    if (S.view === "month") { var f = sow(new Date(c.getFullYear(), c.getMonth(), 1)), l = new Date(c.getFullYear(), c.getMonth() + 1, 0), e = add(sow(l), 7); return [f, e]; }
    if (S.view === "week") { var w = sow(c); return [w, add(w, 7)]; }
    return [c, add(c, 1)];
  }
  /* 월 달력의 한 주: 여러 날 일정은 이어진 막대, 칸이 넘치면 날짜별 +N */
  function weekLanes(ws, maxL) {
    var start = ymd(ws), end = addS(start, 6);
    var evs = S.ev.filter(function (e) { return filtOk(e) && evS(e) <= end && evE(e) >= start; }).sort(function (a, b) {
      var la = dayDiff(evS(a), evE(a)), lb = dayDiff(evS(b), evE(b)); if (la !== lb) return lb - la; return sortEv(a, b);
    });
    var occ = [], bars = [], more = [0, 0, 0, 0, 0, 0, 0];
    evs.forEach(function (e) {
      var s = Math.max(0, dayDiff(start, evS(e))), t = Math.min(6, dayDiff(start, evE(e)));
      var lane = -1;
      for (var l = 0; l < occ.length + 1; l++) {
        if (!occ[l]) occ[l] = [0, 0, 0, 0, 0, 0, 0];
        var free = true; for (var i = s; i <= t; i++) if (occ[l][i]) { free = false; break; }
        if (free) { lane = l; break; }
      }
      for (var j = s; j <= t; j++) occ[lane][j] = 1;
      if (lane < maxL) bars.push({ e: e, s: s, n: t - s + 1, lane: lane, cl: evS(e) < start, cr: evE(e) > end });
      else for (var k = s; k <= t; k++) more[k]++;
    });
    return { bars: bars, more: more };
  }
  /* ERP 정보: 그날 소비기한이 되는 재고 로트, 마감 안 한 달의 마지막 날, 그날 입출고 건수 */
  function erpDay(d) {
    var o = { exp: [], close: "", tin: 0, tout: 0 };
    try {
      if (typeof st === "undefined" || !st.lots) return o;
      st.lots.forEach(function (L) { if (L && !L._missing && L.e === d && typeof totOf === "function" && qtyDelta3(totOf(L.id)) > 0) o.exp.push(L); });
      var dd = pd(d); if (add(dd, 1).getDate() === 1) { var ym = d.slice(0, 7); if (st.closings && !st.closings.has(ym)) o.close = ym; }
      (st.txs || []).forEach(function (t) { if (!t.vd && t.d === d) { if (t.k === "입고") o.tin++; else if (t.k === "출고") o.tout++; } });
    } catch (e) {}
    return o;
  }
  function erpMarks(from, to) {
    var out = {}; if (!S.erp) return out;
    for (var d = new Date(from); d < to; d = add(d, 1)) {
      var s = ymd(d), x = erpDay(s);
      if (x.exp.length || x.close) out[s] = x;
    }
    return out;
  }

  /* ---------- 불러오기 ---------- */
  async function loadUsers() {
    if (S.users.length) return;
    var r = await sb().from("profiles").select("id,name,status").eq("status", "approved").order("name");
    S.users = r.data || [];
    S.users.forEach(function (u) { S.uname[u.id] = u.name || "이름 없음"; });
  }
  var seq = 0;
  async function loadRange() {
    var my = ++seq, rg = range();
    var result = await Promise.all([sb().from("events").select("*,event_to(event_id,user_id,status,seen_at,done_at)")
      .lt("start_at", rg[1].toISOString()).gte("end_at", rg[0].toISOString()).order("start_at").limit(3000), window.ERPSheetSchedule ? window.ERPSheetSchedule.load() : []]);
    var r = result[0];
    if (my !== seq) return false;
    if (r.error) { say("일정을 불러오지 못했습니다"); return false; }
    S.ev = (r.data || []).concat(result[1]); S.loaded = true; return true;
  }
  async function loadTasks() {
    var a = await sb().from("event_to").select("status,seen_at,done_at,user_id,event:events(*,event_to(user_id,status,seen_at,done_at))").eq("user_id", S.me).limit(2000);
    var b = await sb().from("events").select("*,event_to(user_id,status,seen_at,done_at)").eq("owner", S.me).eq("kind", "task").order("start_at", { ascending: false }).limit(2000);
    S.recv = (a.data || []).map(function (x) { return x.event; }).filter(Boolean);
    S.sent = b.data || []; S.tloaded = true;
  }
  async function loadCounts() {
    if (!sb() || !S.me) return;
    var r = await sb().from("notices").select("id", { count: "exact", head: true }).eq("user_id", S.me).is("read_at", null);
    S.unread = r.count || 0; badges();
  }
  async function markRead(kinds) {
    var q = sb().from("notices").update({ read_at: new Date().toISOString() }).eq("user_id", S.me).is("read_at", null);
    if (kinds) q = q.in("kind", kinds);
    await q; loadCounts();
  }
  function badges() { document.querySelectorAll("[data-cl-badge]").forEach(function (b) { b.textContent = S.unread > 99 ? "99+" : S.unread; b.hidden = !S.unread; }); }

  /* ---------- 화면 갱신 ---------- */
  function draw() { var U = window.ERPCal.ui; if (!U) return; if (S.page === "cal") U.cal(); else if (S.page === "tasks") U.tasks(); }
  var rt = 0;
  function reload(now) {
    clearTimeout(rt);
    rt = setTimeout(async function () {
      if (S.page === "cal") { if (S.view === "day") await loadTasks(); if (await loadRange() && S.scr !== "form") draw(); }
      else if (S.page === "tasks") { await loadTasks(); if (!S.sheet || S.sheet.mode !== "edit") draw(); }
      if ($("#cvHome")) home();
      loadCounts();
    }, now ? 0 : 200);
  }

  /* ---------- 상세·입력 시트 ---------- */
  function findEv(id) { var a = S.ev.concat(S.recv, S.sent); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  async function fetchEv(id) { var r = await sb().from("events").select("*,event_to(event_id,user_id,status,seen_at,done_at)").eq("id", id).maybeSingle(); return r.data || null; }
  /* 일정관리 화면 이동 (팝업·시트 대신) */
  function onCal() { return S.page === "cal"; }
  /* 화면마다 브라우저 기록을 하나씩 남겨 휴대폰 뒤로가기로도 이전 화면에 돌아오게 합니다 (주소는 그대로) */
  function goScr(scr, id) {
    S.stack.push({ scr: S.scr, id: S.evId, y: window.scrollY }); S.scr = scr; S.evId = id || null;
    try { history.pushState({ cvScr: S.stack.length }, ""); } catch (e) {}
    draw(); try { window.scrollTo(0, 0); } catch (e) {}
  }
  function popScr() {
    var p = S.stack.pop() || { scr: "", id: null, y: 0 };
    S.scr = p.scr; S.evId = p.id; if (S.scr !== "form") S.sheet = null;
    draw(); try { window.scrollTo(0, p.y || 0); } catch (e) {}
  }
  function goBack() {
    var hs = history.state;
    if (hs && hs.cvScr === S.stack.length && S.stack.length) { history.back(); return; }   /* popstate에서 처리 */
    popScr();
  }
  window.addEventListener("popstate", function (ev) {
    if (S.page !== "cal" || !S.stack.length) return;
    var want = (ev.state && ev.state.cvScr) || 0;
    if (want >= S.stack.length) return;
    while (S.stack.length > want + 1) S.stack.pop();
    popScr();
  });
  function showSheet() { if (onCal()) { if (S.scr === "form" && UI().form) UI().form(); return; } try { if (typeof st !== "undefined") st.sheet = { cv: 1, editing: true }; } catch (e) {} window.ERPCal.ui.sheet(); }
  function UI() { return window.ERPCal.ui || {}; }
  function usePop() { return !!(UI().pop && UI().popOk && UI().popOk()); }
  function popClose() { if (UI().popClose) UI().popClose(); }
  async function openEvent(id, anchor) {
    var e = findEv(id);
    if (e && e._sheetSchedule) { window.ERPSheetSchedule.openDetail(e); return; }
    if (String(id).indexOf("sheet-cal:") === 0) { say("일정이 갱신되었습니다. 다시 선택해주세요."); return; }
    e = e || await fetchEv(id);
    if (!e) { say("일정을 찾지 못했습니다. 삭제되었을 수 있습니다."); return; }
    S.focus = e;
    var m = myRow(e);
    if (m && m.status === "new") m.status = "seen";
    if (onCal()) { if (S.scr === "ev" && S.evId === e.id) draw(); else goScr("ev", e.id); }
    else if (usePop()) UI().pop({ type: "ev", e: e, anchor: anchor });
    else { popClose(); S.sheet = { mode: "view", e: e }; showSheet(); }
    if (m && m.status === "seen" && !m.seen_at) { m.seen_at = new Date().toISOString(); await sb().rpc("set_task_status", { p_event: e.id, p_status: "seen" }); reload(); }
  }
  function formFrom(e, copy) {
    var s = new Date(e.start_at), t = new Date(e.end_at);
    return { mode: "edit", id: copy ? null : e.id, e: copy ? null : e, kind: e.kind, title: e.title, memo: e.memo || "", all_day: e.all_day,
      sd: evS(e), ed: evE(e), st: hm(s), et: e.all_day ? "18:00" : hm(t), cat: copy ? categoryColor(e.color) : e.color, shared: !!e.shared,
      remind: e.remind_min == null ? "" : String(e.remind_min), to: tos(e).map(function (x) { return x.user_id; }) };
  }
  function openNew(kind, date, hour) {
    var d = date || S.sel || today(), h = hour == null ? 9 : hour;
    S.sheet = { mode: "edit", id: null, kind: kind, title: "", memo: "", all_day: kind !== "task" && hour == null, sd: d, ed: d, st: pad(h) + ":00", et: pad(Math.min(23, h + 1)) + ":00",
      cat: kind === "task" ? "violet" : "green", shared: false, remind: kind === "task" ? "0" : "", to: [] };
    if (onCal()) goScr("form"); else showSheet();
    setTimeout(function () { var t = $("#cvForm [name=title]"); if (t) try { t.focus(); } catch (e) {} }, 60);
  }
  function syncForm() {
    var f = $("#cvForm"), M = S.sheet; if (!f || !M) return;
    var g = function (n) { return f.elements[n]; };
    M.title = g("title").value; M.memo = g("memo").value; M.all_day = !!(g("all_day") && g("all_day").checked);
    var p = function (n) { var el = g(n); if (!el) return null; var r = (typeof parseDateTxt === "function") ? parseDateTxt(el.value) : { iso: el.value }; return r.iso || null; };
    M.sd = p("sd") || M.sd; if (M.kind === "task") M.ed = M.sd; else M.ed = p("ed") || M.ed;
    if (g("st")) M.st = g("st").value; if (g("et")) M.et = g("et").value;
    if (g("remind")) M.remind = g("remind").value;
  }
  function ferr(m) { var b = $("#cvErr"); if (b) b.textContent = m; return false; }
  async function save() {
    var f = $("#cvForm"), M = S.sheet; if (!f || !M || S.busy) return;
    if (window.erpAppendOnly && erpAppendOnly() && M.id) return ferr("기존 일정은 수정할 수 없습니다.");
    var chk = function (n) { var el = f.elements[n]; if (!el) return true; var r = parseDateTxt(el.value); return !r.err && !r.empty; };
    if (!chk("sd") || (M.kind !== "task" && !chk("ed"))) return ferr("날짜를 확인하세요. 예: 12/15, 1215");
    syncForm();
    if (!M.title.trim()) return ferr("제목을 입력하세요.");
    if (M.kind === "task" && !M.to.length) return ferr("받는 사람을 고르세요.");
    var s, e;
    if (M.all_day) { s = pd(M.sd); e = new Date(+add(pd(M.ed), 1) - 1); }
    else { s = new Date(M.sd + "T" + M.st); e = new Date(M.ed + "T" + M.et); if (M.kind === "task" && +e < +s) return ferr("종료 시간이 시작 시간보다 빠릅니다."); if (M.kind !== "task" && +e <= +s) { if (M.sd === M.ed) e = new Date(+s + 3600000); else return ferr("끝나는 때가 시작보다 빠릅니다."); } }
    if (!Number.isFinite(+s) || !Number.isFinite(+e)) return ferr("시간을 확인하세요.");
    if (+e < +s) return ferr("끝나는 날이 시작보다 빠릅니다.");
    if (M.all_day && ["", "0", "1440"].indexOf(M.remind) < 0) M.remind = "0";
    var row = { kind: M.kind, title: M.title.trim(), memo: M.memo.trim(), all_day: M.all_day, start_at: s.toISOString(), end_at: e.toISOString(), color: M.cat,
      shared: M.kind === "event" ? !!M.shared : false, remind_min: M.remind === "" ? null : +M.remind };
    S.busy = true; var btn = $("#cvSave"); if (btn) btn.disabled = true;
    try {
      if (window.erpAppendOnly && erpAppendOnly()) {
        var writerId = M.draftId || (M.draftId = crypto.randomUUID());
        var create = await sb().rpc("erp_append_event", {
          p_id: writerId, p_row: row, p_recipients: M.kind === "task" ? Array.from(new Set(M.to)) : []
        });
        if (create.error) throw create.error;
        say(M.kind === "task" ? names(M.to) + "님에게 업무를 보냈습니다" : "일정을 등록했습니다");
        if (!onCal()) S.sel=M.sd;
        closeSheet(); reload(true); S.busy=false; return;
      }
      // Keep the same ID for this draft, including a retry after a lost response.
      var id = M.id || M.draftId, existing = M.e;
      if (M.retrySave && id) {
        var read = await sb().from("events").select("*,event_to(user_id)").eq("id", id).maybeSingle();
        if (read.error) throw read.error;
        existing = read.data;
        if (M.id && !existing) throw new Error("missing event");
      }
      if (!M.id && !existing) {
        if (M.kind === "task" && !id) id = M.draftId = crypto.randomUUID();
        M.retrySave = !!id;
        var ins = await sb().from("events").insert(id ? Object.assign({id:id},row) : row).select("id").single();
        if (ins.error) throw ins.error;
        id = ins.data.id;
      } else {
        // Avoid firing update notifications again when only delivery needs retrying.
        var changed = !M.retrySave || Object.keys(row).some(function (key) {
          if (key === "start_at" || key === "end_at") return Date.parse(existing[key]) !== Date.parse(row[key]);
          return existing[key] !== row[key];
        });
        M.retrySave = true;
        if (changed) {
          var u = await sb().from("events").update(row).eq("id", id).select("id").single();
          if (u.error) throw u.error;
        }
      }
      if (M.kind === "task" || (existing && existing.kind === "task")) {
        var had = existing ? tos(existing).map(function (t) { return t.user_id; }) : [];
        var wanted = M.kind === "task" ? Array.from(new Set(M.to)) : [];
        var a = wanted.filter(function (x) { return had.indexOf(x) < 0; }), d = had.filter(function (x) { return wanted.indexOf(x) < 0; });
        if (a.length) { var r1 = await sb().from("event_to").insert(a.map(function (x) { return { event_id: id, user_id: x }; })); if (r1.error) throw r1.error; }
        if (d.length) { var r2 = await sb().from("event_to").delete().eq("event_id", id).in("user_id", d); if (r2.error) throw r2.error; }
      }
      say(M.id ? "저장했습니다" : M.kind === "task" ? names(M.to) + "님에게 업무를 보냈습니다" : "일정을 등록했습니다");
      if (!onCal()) S.sel = M.sd;   /* 일정관리는 보던 날짜·화면을 그대로 둡니다 */
      closeSheet(); reload(true);
    } catch (x) { ferr(M.kind === "task" ? "업무 전송을 확인하지 못했습니다. 이 창에서 다시 저장하면 이전 전송을 확인하고 이어서 처리합니다." : "저장하지 못했습니다. 잠시 후 다시 시도하세요."); if (btn) btn.disabled = false; }
    S.busy = false;
  }
  function closeSheet() { if (onCal() && S.scr === "form") { S.sheet = null; goBack(); return; } S.sheet = null; if (typeof window.closeSheet === "function") window.closeSheet(); else { var el = $("#sheet"); if (el) el.innerHTML = ""; } }
  async function confirmBox(title, body, ok) {
    if (typeof ask === "function") return (await ask(title, body, "", ok)) !== null;
    return window.confirm(title);
  }
  function focusEv() { return (S.sheet && S.sheet.e) || S.focus || null; }
  async function del() {
    if (window.erpAppendOnly && erpAppendOnly()) return say("기존 일정은 삭제할 수 없습니다.");
    var e = focusEv(); if (!e) return;
    var isT = e.kind === "task";
    if (!await confirmBox(isT ? "이 업무를 취소할까요?" : "이 일정을 삭제할까요?", esc(e.title) + (isT ? "<br>받은 사람에게 취소 알림이 갑니다." : ""), isT ? "업무 취소" : "삭제")) return;
    var r = await sb().from("events").delete().eq("id", e.id);
    if (r.error) { say("삭제하지 못했습니다"); return; }
    say(isT ? "업무를 취소했습니다" : "삭제했습니다"); popClose();
    if (onCal()) { if (S.scr === "ev") goBack(); } else closeSheet();
    reload(true);
  }
  async function setStatus(id, v) {
    var r = await sb().rpc("set_task_status", { p_event: id, p_status: v });
    if (r.error) { say("바꾸지 못했습니다"); return; }
    say(v === "done" ? "완료로 표시했습니다. 보낸 사람에게 알림이 갑니다." : "완료를 취소했습니다");
    [S.ev, S.recv].forEach(function (arr) { arr.forEach(function (e) { if (e.id === id) { var m = myRow(e); if (m) m.status = v; } }); });
    if (S.focus && S.focus.id === id) { var mf = myRow(S.focus); if (mf) mf.status = v; }
    if (S.sheet && S.sheet.e && S.sheet.e.id === id && S.sheet.mode === "view") { var m = myRow(S.sheet.e); if (m) m.status = v; showSheet(); }
    draw(); reload();
  }
  async function quickAdd(title) {
    title = (title || "").trim(); if (!title) return;
    var s = pd(S.sel), e = new Date(+add(s, 1) - 1);
    var row={ kind: "event", title: title, memo: "", all_day: true, start_at: s.toISOString(), end_at: e.toISOString(), color: "blue", shared: false, remind_min: null };
    var r = window.erpAppendOnly && erpAppendOnly()
      ? await sb().rpc("erp_append_event", {p_id:crypto.randomUUID(),p_row:row,p_recipients:[]})
      : await sb().from("events").insert(row);
    if (r.error) { say("등록하지 못했습니다"); return; }
    say(longD(S.sel, true) + "에 등록했습니다"); reload(true);
  }

  /* ---------- 알림 ---------- */
  function pushState() {
    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) return ios && !navigator.standalone ? "ios" : "none";
    if (Notification.permission === "denied") return "denied";
    if (Notification.permission === "granted" && S.hasPush) return "on";
    return "off";
  }
  var PUSHMSG = {
    off: "이 기기에서 알림을 켜면 업무를 전달받거나 일정 시간이 됐을 때 소리와 함께 알려 드립니다.",
    ios: "아이폰은 Safari 공유 버튼 → 홈 화면에 추가 후, 홈 화면의 앱으로 열어야 알림을 받을 수 있습니다.",
    denied: "이 브라우저에서 알림이 차단되어 있습니다. 주소창 왼쪽 사이트 설정에서 알림을 허용으로 바꾼 뒤 새로고침하세요.",
    none: "이 브라우저는 알림을 지원하지 않습니다. 크롬, 엣지, 삼성 인터넷에서 열어 주세요."
  };
  function b64(s) { var p = "=".repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  async function ensurePush(ask2) {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return false;
    if (Notification.permission !== "granted") {
      if (!ask2) return false;
      var p = await Notification.requestPermission(); if (p !== "granted") { draw(); return false; }
    }
    try {
      var reg = await navigator.serviceWorker.register(C.sw, { scope: C.scope });
      await navigator.serviceWorker.ready;
      var sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID) });
      var j = sub.toJSON();
      var r = await sb().rpc("save_push_sub", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_base: location.pathname.replace(/[^/]*$/, ""), p_ua: navigator.userAgent });
      if (r.error) throw r.error;
      S.hasPush = true; return true;
    } catch (e) { if (ask2) say("알림을 켜지 못했습니다. 잠시 후 다시 시도하세요."); return false; }
  }
  // Device preferences are local; schedule timing stays in events.remind_min.
  var ALARM_KEYS = { sound: "erp.cv.alarm.sound", popup: "erp.cv.alarm.popup" };
  function alarmEnabled(k) { return ls(ALARM_KEYS[k]) !== "0"; }
  function alarmControls() {
    var p = pushState();
    var controls = ["sound", "popup"].map(function (k) {
      var n = alarmEnabled(k), lab = k === "sound" ? "소리" : "팝업";
      return '<button type="button" class="cv-alarm-toggle" data-cv="alarm-pref" data-v="' + k + '" aria-pressed="' + n + '">' + lab + " " + (n ? "켜짐" : "꺼짐") + "</button>";
    }).join("");
    return '<div class="cv-alarm-settings"><strong>이 기기 알림</strong><div class="cv-alarm-buttons">' + controls +
      '<button type="button" data-cv="alarm-local-test">소리·팝업 테스트</button></div><small>앱 사용 중 알림 설정입니다. 앱이 닫혀 있어도 받으려면 기기 푸시를 허용하세요.</small>' +
      '<div class="cv-alarm-buttons">' + (p === "on" ? '<span>기기 푸시 켜짐</span><button type="button" data-cv="push-test">기기 푸시 테스트</button>' : p === "off" ? '<button type="button" data-cv="push-on">기기 푸시 켜기</button>' : '<small>' + esc(PUSHMSG[p] || "") + "</small>") +
      '</div></div>';
  }
  function refreshAlarmControls() {
    document.querySelectorAll(".cv-alarm-settings").forEach(function (el) { el.outerHTML = alarmControls(); });
  }
  function showAlarm(title, body) {
    if (!alarmEnabled("popup") || document.visibilityState === "hidden") return;
    var host = $("#cvAlarmPopup");
    if (!host) {
      host = document.createElement("aside"); host.id = "cvAlarmPopup";
      host.setAttribute("aria-label", "ERP 알림"); document.body.appendChild(host);
    }
    var box = document.createElement("div"); box.className = "cv-alarm-popup"; box.setAttribute("role", "alert");
    var label = document.createElement("strong"); label.textContent = title || "ERP 알림";
    var text = document.createElement("div"); text.textContent = body || "";
    var close = document.createElement("button"); close.type = "button"; close.textContent = "닫기";
    close.addEventListener("click", function () { box.remove(); if (!host.children.length) host.remove(); });
    box.append(label, text, close); host.appendChild(box);
    while (host.children.length > 5) host.firstElementChild.remove();
  }
  function deliverAlarm(title, body) {
    if (document.visibilityState === "hidden") return;  // Native push handles the background; browser timers are not reliable there.
    if (alarmEnabled("sound")) ding();
    showAlarm(title, body);
  }
  var actx = null;
  function unlock() { try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch (e) {} }
  function ding() {
    try {
      unlock(); if (!actx) return; var t = actx.currentTime;
      [[880, 0], [1318.5, 0.16]].forEach(function (n) {
        var o = actx.createOscillator(), g = actx.createGain(); o.type = "sine"; o.frequency.value = n[0]; o.connect(g); g.connect(actx.destination);
        g.gain.setValueAtTime(0.0001, t + n[1]); g.gain.exponentialRampToValueAtTime(0.25, t + n[1] + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + n[1] + 0.5);
        o.start(t + n[1]); o.stop(t + n[1] + 0.55);
      });
    } catch (e) {}
  }
  function onNotice(n) {
    if (!n || n.user_id !== S.me) return;
    S.unread++; badges();
    deliverAlarm(n.title, n.body);
    reload();
  }
  var live = false;
  function startLive() {
    if (live || !sb() || !S.me) return; live = true;
    sb().channel("cal-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, function () { if (S.page || $("#cvHome")) reload(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "event_to" }, function () { if (S.page || $("#cvHome")) reload(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "docs", filter: "id=eq.calendar_schedule_v1" }, function () { if (S.page === "cal" && !S.scr) reload(); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notices", filter: "user_id=eq." + S.me }, function (p) { onNotice(p.new); })
      .subscribe();
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") { loadCounts(); if (S.page) reload(); } });
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", function (ev) { if (ev.data && ev.data.erpNav != null) { if (typeof erpNavInternal === "function") erpNavInternal(); location.hash = ev.data.erpNav; } });
  }
  async function boot() {
    if (S.me || !sb() || !window.erpMe) return;
    S.me = window.erpMe.id;
    await loadUsers(); startLive(); loadCounts();
    if ("Notification" in window && Notification.permission === "granted") ensurePush(false).then(function (ok) { if (ok) { if (S.sheet && S.sheet.mode === "edit") refreshAlarmControls(); else draw(); } });
  }

  /* ---------- 대시보드 ---------- */
  async function home() {
    var U = window.ERPCal.ui; if (!U || !sb() || !S.me) return;
    var T = today(), d0 = pd(T), d1 = add(d0, 1);
    var r = await sb().from("events").select("*,event_to(event_id,user_id,status)").lt("start_at", d1.toISOString()).gte("end_at", d0.toISOString()).order("start_at").limit(200);
    var q = await sb().from("event_to").select("event_id,status").eq("user_id", S.me).neq("status", "done");
    var evs = (r.data || []).sort(sortEv);
    U.home({ evs: evs, open: (q.data || []).length, fresh: (q.data || []).filter(function (x) { return x.status === "new"; }).length, today: T });
  }

  /* ---------- 클릭 처리 (화면 쪽은 data-cv 속성만 붙이면 됨) ---------- */
  function nav(dir) {
    var c = pd(S.cur);
    if (S.view === "month") { c = new Date(c.getFullYear(), c.getMonth() + dir, 1); S.cur = ymd(c); S.sel = S.cur.slice(0, 7) === today().slice(0, 7) ? today() : S.cur; }
    else if (S.view === "week") { S.cur = ymd(add(c, 7 * dir)); S.sel = ymd(add(pd(S.sel), 7 * dir)); }
    else { S.cur = S.sel = ymd(add(c, dir)); }
  }
  document.addEventListener("click", function (ev) {
    unlock();
    var a = ev.target.closest("[data-cv]"); if (!a) return;
    var k = a.dataset.cv, v = a.dataset.v;
    if (["prev", "next", "today", "view", "dayview", "new", "newtask", "tab", "tfilt", "push-on", "push-hide"].indexOf(k) >= 0) popClose();
    if (k === "prev" || k === "next") { nav(k === "prev" ? -1 : 1); draw(); reload(true); }
    else if (k === "today") { S.cur = S.sel = today(); draw(); reload(true); }
    else if (k === "view") { S.view = v; ls("erp.cv.view", v); S.cur = S.sel; draw(); reload(true); }
    else if (k === "day") {
      S.sel = v;
      if (S.view === "month") { S.cur = v; S.view = "day"; ls("erp.cv.view", "day"); draw(); reload(true); return; }
      var rg = range(), out = v < ymd(rg[0]) || v >= ymd(rg[1]);
      if (out) { S.cur = v; draw(); reload(true); } else draw();
    }
    else if (k === "dayview") { S.sel = S.cur = v; S.view = "day"; ls("erp.cv.view", "day"); draw(); reload(true); }
    else if (k === "open") { ev.preventDefault(); ev.stopPropagation(); openEvent(a.dataset.id, a); }
    else if (k === "new") openNew("event", v || S.sel, a.dataset.h != null ? +a.dataset.h : null);
    else if (k === "newtask") openNew("task", v || (S.page === "cal" ? S.sel : today()));
    else if (k === "edit") { var fe = (a.dataset.id && findEv(a.dataset.id)) || focusEv(); if (fe && !fe._sheetSchedule) { popClose(); if (onCal()) S.focus = fe; S.sheet = formFrom(fe, false); if (onCal()) goScr("form"); else showSheet(); } }
    else if (k === "copy") { var fc = focusEv(); if (fc) { popClose(); S.sheet = formFrom(fc, true); if (onCal()) goScr("form"); else showSheet(); say("복사했습니다. 날짜를 바꿔 저장하세요."); } }
    else if (k === "cancel") { if (onCal() && S.scr === "form") { S.sheet = null; goBack(); } else closeSheet(); }
    else if (k === "back" && onCal() && S.scr) goBack();
    else if (k === "back") { if (S.sheet && S.sheet.e && !usePop()) { S.sheet = { mode: "view", e: S.sheet.e }; showSheet(); } else closeSheet(); }
    else if (k === "del") del();
    else if (k === "status") { ev.preventDefault(); ev.stopPropagation(); var fs = focusEv(); setStatus(a.dataset.id || (fs && fs.id), v); }
    else if (k === "kind") {
      if (!S.sheet || S.sheet.id || ["event", "task"].indexOf(v) < 0 || v === S.sheet.kind) return;
      syncForm();
      if (v === "task") {
        S.sheet.eventCat = S.sheet.cat;
        S.sheet.eventAllDay = S.sheet.all_day;
        S.sheet.all_day = false;
        S.sheet.cat = "violet";
        S.sheet.ed = S.sheet.sd;
        if (S.sheet.remind === "") S.sheet.remind = "0";
      } else {
        S.sheet.cat = S.sheet.eventCat || "green";
        if (S.sheet.eventAllDay != null) S.sheet.all_day = S.sheet.eventAllDay;
      }
      S.sheet.kind = v;
      showSheet();
    }
    else if (k === "to") { var i = S.sheet.to.indexOf(v); if (i >= 0) S.sheet.to.splice(i, 1); else S.sheet.to.push(v); a.setAttribute("aria-pressed", String(i < 0)); }
    else if (k === "cat") { if (categoryColor(S.sheet.cat) !== v) S.sheet.cat = v; a.parentNode.querySelectorAll("[data-cv=cat]").forEach(function (b) { b.setAttribute("aria-pressed", String(b === a)); }); }
    else if (k === "shared") { S.sheet.shared = v === "1"; a.parentNode.querySelectorAll("[data-cv=shared]").forEach(function (b) { b.setAttribute("aria-pressed", String(b === a)); }); }
    else if (k === "tab") { S.tab = v; ls("erp.cv.tab", v); draw(); }
    else if (k === "tfilt") { S.tfilt = v; draw(); }
    else if (k === "alarm-pref" && Object.prototype.hasOwnProperty.call(ALARM_KEYS, v)) { ls(ALARM_KEYS[v], alarmEnabled(v) ? "0" : "1"); refreshAlarmControls(); }
    else if (k === "alarm-local-test") {
      if (alarmEnabled("sound") || alarmEnabled("popup")) deliverAlarm("ERP 알림 테스트", "설정되어 있는 소리·팝업입니다.");
      else say("소리와 팝업이 모두 꺼져 있습니다.");
    }
    else if (k === "push-on") ensurePush(true).then(function (ok) {
      if (ok) say("기기 푸시를 켰습니다. 기기 푸시 테스트로 확인하세요.");
      if (S.sheet && S.sheet.mode === "edit") refreshAlarmControls(); else draw();
    });
    else if (k === "push-hide") { ls("erp.cv.pushhide", "1"); draw(); }
    else if (k === "push-test") sb().rpc("send_test_notice").then(function (r) { say(r.error ? "테스트 알림을 보내지 못했습니다." : "테스트 알림을 요청했습니다. 이 기기에서 도착하는지 확인하세요."); });
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target; if (!t || !t.dataset) return;
    if (t.dataset.cvf === "filt") { S.filt = t.value; ls("erp.cv.filt", t.value); draw(); return; }
    if (t.dataset.cvf === "erp") { S.erp = t.checked; ls("erp.cv.erp", t.checked ? "1" : "0"); draw(); return; }
    if (t.form && t.form.id === "cvForm" && t.name === "all_day") { syncForm(); if (S.sheet.all_day && ["", "0", "1440"].indexOf(S.sheet.remind) < 0) S.sheet.remind = "0"; showSheet(); }
  });
  document.addEventListener("input", function (ev) { var t = ev.target; if (t && t.dataset && t.dataset.cvf === "tq") { S.tq = t.value; if (window.ERPCal.ui.tasksList) window.ERPCal.ui.tasksList(); } });
  document.addEventListener("submit", function (ev) {
    var f = ev.target; if (!f) return;
    if (f.id === "cvForm") { ev.preventDefault(); ev.stopImmediatePropagation(); save(); }
    else if (f.id === "cvQuick") { ev.preventDefault(); ev.stopImmediatePropagation(); var i = f.elements.q; if (f.dataset.d) S.sel = f.dataset.d; quickAdd(i.value); i.value = ""; }
  }, true);
  document.addEventListener("erp:ready", boot);

  /* ---------- 앱에서 부르는 곳 ---------- */
  window.ERPCal = {
    S: S, CATS: CATS, CATN: CATN, categoryColor: categoryColor, categoryBars: categoryBars, HOL: HOL, WD: WD, STN: STN, FILTS: FILTS, REMIND_T: REMIND_T, REMIND_D: REMIND_D, PUSHMSG: PUSHMSG,
    u: { ymd: ymd, pd: pd, add: add, addS: addS, today: today, sow: sow, hm: hm, md: md, mdw: mdw, longD: longD, esc: esc, pad: pad, dayDiff: dayDiff },
    m: { evS: evS, evE: evE, multi: multi, role: role, myRow: myRow, tos: tos, isDone: isDone, statusOf: statusOf, names: names, dayEvents: dayEvents, timeOn: timeOn,
      whenText: whenText, whoText: whoText, weekLanes: weekLanes, range: range, erpDay: erpDay, erpMarks: erpMarks, filtOk: filtOk },
    pushState: pushState, alarmControls: alarmControls, findEv: findEv,
    ui: null,
    config: function (o) { for (var k in o) C[k] = o[k]; },
    render: async function (page) {
      if (S.page !== page) { S.scr = ""; S.evId = null; S.stack = []; if (page === "cal") S.sheet = null; }
      S.page = page;
      var main = $("#main"); if (!main) return;
      if (!sb() || !window.erpMe) { S.loaded = S.tloaded = false; draw(); setTimeout(function () { if (S.page === page) window.ERPCal.render(page); }, 400); return; }
      await boot();
      var param = (location.hash.split("/")[1] || "").trim();
      if (param) { try { history.replaceState(Object.assign({}, history.state || {}, { erpNav: 1 }), "", "#" + page); } catch (e) {} }
      draw();
      if (page === "cal") { if (S.view === "day") await loadTasks(); await loadRange(); markRead(null); }
      else { await loadTasks(); markRead(null); }
      if (S.page === page) draw();
      if (/^[0-9a-f-]{36}$/.test(param)) openEvent(param);
    },
    leave: function () { if (S.page === "cal") { S.scr = ""; S.evId = null; S.stack = []; S.sheet = null; } S.page = ""; popClose(); },
    home: function () { if (S.me) home(); else document.addEventListener("erp:ready", function () { setTimeout(home, 50); }, { once: true }); },
    badge: function () { return '<span class="cl-badge" data-cl-badge' + (S.unread ? "" : " hidden") + ">" + S.unread + "</span>"; },
    redraw: draw, reload: function(){reload(true);}
  };
})();
