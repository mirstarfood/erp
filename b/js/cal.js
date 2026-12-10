/* MirstarFood ERP 캘린더: 일정관리(일·주·월), 업무공유(받은 업무·보낸 업무), 알림.
   1안(js/cal.js)과 2안(b/js/cal.js)은 같은 파일을 각각 둡니다. 데이터는 Supabase의 events, event_to, notices 테이블. */
(function () {
  "use strict";
  var VAPID = "BP26nEc_2wAoH1cu36Kw6_02fQn-ocpvoWOO4jC00ztaAiZdorAJWldYUfqwUYNZDfO12UhTBm9fiD5WRoBk3k4";
  var WD = ["일", "월", "화", "수", "목", "금", "토"];
  var COLORS = [["blue", "파랑"], ["red", "빨강"], ["orange", "주황"], ["green", "초록"], ["violet", "보라"], ["gray", "회색"]];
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
  var REMIND_T = [["", "없음"], ["0", "정시"], ["10", "10분 전"], ["30", "30분 전"], ["60", "1시간 전"], ["1440", "하루 전"]];
  var REMIND_D = [["", "없음"], ["0", "당일 오전 8시"], ["1440", "하루 전 오전 8시"]];
  var ST = { new: "안 읽음", seen: "확인", done: "완료" };

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function pd(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function add(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; }
  function today() { return ymd(new Date()); }
  function sow(d) { return add(d, -d.getDay()); }
  function hm(d) { return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function mdw(s) { var d = pd(s); return (d.getMonth() + 1) + "/" + d.getDate() + " (" + WD[d.getDay()] + ")"; }
  function longD(s) { var d = pd(s); return d.getFullYear() + "년 " + (d.getMonth() + 1) + "월 " + d.getDate() + "일 (" + WD[d.getDay()] + ")"; }
  function $(s, r) { return (r || document).querySelector(s); }
  function toastMsg(m) { try { if (typeof window.toast === "function") window.toast(m); else if (typeof toast === "function") toast(m); } catch (e) {} }

  var IC = {
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/></svg>',
    send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-2.5-6.5z"/></svg>',
    inbox: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l2.5-8h11L20 13v6H4zM4 13h5l1 2h4l1-2h5"/></svg>'
  };

  var C = { sw: "sw.js", scope: "./" };
  var S = {
    view: ["month", "week", "day"].indexOf(ls("erp.calview")) >= 0 ? ls("erp.calview") : "month",
    cur: today(), sel: today(), ev: [], users: [], uname: {}, me: null, unread: 0, newIn: 0,
    tab: ls("erp.tasktab") === "out" ? "out" : "in", filt: "open", erp: ls("erp.calerp") !== "0",
    recv: [], sent: [], hasPush: false, page: "", busy: false, loadSeq: 0, modal: null
  };
  function sb() { return window.erpSB || null; }

  /* ---------- 날짜 범위와 이벤트 ---------- */
  function range() {
    var c = pd(S.cur);
    if (S.view === "month") { var f = sow(new Date(c.getFullYear(), c.getMonth(), 1)); return [f, add(f, 42)]; }
    if (S.view === "week") { var w = sow(c); return [w, add(w, 7)]; }
    return [c, add(c, 1)];
  }
  function evStartD(e) { return ymd(new Date(e.start_at)); }
  function evEndD(e) { var x = new Date(e.end_at); if (!e.all_day && x.getHours() === 0 && x.getMinutes() === 0 && +x > +new Date(e.start_at)) x = new Date(+x - 1); return ymd(x); }
  function onDay(e, d) { return evStartD(e) <= d && evEndD(e) >= d; }
  function myRow(e) { return (e.event_to || []).filter(function (t) { return t.user_id === S.me; })[0] || null; }
  function role(e) { if (e.owner === S.me) return e.kind === "task" ? "sent" : "mine"; if (myRow(e)) return "recv"; return "shared"; }
  function dayEvents(d) {
    return S.ev.filter(function (e) { return onDay(e, d); }).sort(function (a, b) {
      if (a.all_day !== b.all_day) return a.all_day ? -1 : 1;
      return a.start_at < b.start_at ? -1 : a.start_at > b.start_at ? 1 : 0;
    });
  }
  function names(ids) { return ids.map(function (i) { return S.uname[i] || "?"; }).join(", "); }
  function evWho(e) {
    var r = role(e);
    if (r === "recv") return "보낸 사람 " + (S.uname[e.owner] || "?");
    if (r === "sent") return "받는 사람 " + names((e.event_to || []).map(function (t) { return t.user_id; }));
    if (r === "shared") return (S.uname[e.owner] || "?") + " · 전체 공개";
    return e.shared ? "전체 공개" : "";
  }
  function evTime(e, d) {
    if (e.all_day) { var a = evStartD(e), b = evEndD(e); return a === b ? "종일" : "종일 · " + mdw(a) + " ~ " + mdw(b); }
    var s = new Date(e.start_at), t = new Date(e.end_at);
    var sd = ymd(s), td = ymd(t);
    if (sd === td) return hm(s) + " ~ " + hm(t);
    return mdw(sd) + " " + hm(s) + " ~ " + mdw(td) + " " + hm(t);
  }
  function tag(e) {
    var r = role(e);
    if (r === "recv") { var m = myRow(e); return '<span class="cl-tag t-' + (m.status === "done" ? "done" : m.status === "new" ? "new" : "in") + '">' + (m.status === "done" ? "완료" : "받은 업무") + "</span>"; }
    if (r === "sent") { var all = (e.event_to || []), dn = all.filter(function (t) { return t.status === "done"; }).length; return '<span class="cl-tag t-out">' + (all.length && dn === all.length ? "완료" : "보낸 업무") + "</span>"; }
    if (r === "shared" || e.shared) return '<span class="cl-tag t-pub">공개</span>';
    return "";
  }

  /* ERP 표시: 소비기한이 그날인 재고 로트, 마감 안 한 달의 마지막 날 */
  function erpMarks(from, to) {
    var out = {};
    if (!S.erp) return out;
    try {
      if (typeof st === "undefined" || !st.lots) return out;
      var f = ymd(from), t = ymd(add(to, -1));
      st.lots.forEach(function (L) {
        if (!L || L._missing || !L.e || L.e < f || L.e > t) return;
        var q = typeof totOf === "function" ? totOf(L.id) : 0;
        if (!(q > 0.004)) return;
        (out[L.e] = out[L.e] || { exp: [] }).exp.push(L);
      });
      for (var d = new Date(from); d < to; d = add(d, 1)) {
        var nx = add(d, 1);
        if (nx.getDate() === 1) {
          var ym = d.getFullYear() + "-" + pad(d.getMonth() + 1);
          if (st.closings && !st.closings.has(ym)) (out[ymd(d)] = out[ymd(d)] || { exp: [] }).close = ym;
        }
      }
    } catch (e) {}
    return out;
  }

  async function loadUsers() {
    if (S.users.length) return;
    var r = await sb().from("profiles").select("id,name,status").eq("status", "approved").order("name");
    S.users = (r.data || []);
    S.users.forEach(function (u) { S.uname[u.id] = u.name || "이름 없음"; });
  }
  async function loadRange() {
    var seq = ++S.loadSeq, rg = range();
    var r = await sb().from("events").select("*,event_to(event_id,user_id,status,seen_at,done_at)")
      .lt("start_at", rg[1].toISOString()).gte("end_at", rg[0].toISOString()).order("start_at").limit(3000);
    if (seq !== S.loadSeq) return false;
    if (r.error) { toastMsg("일정을 불러오지 못했습니다"); return false; }
    S.ev = r.data || [];
    return true;
  }
  async function loadTasks() {
    var a = await sb().from("event_to").select("status,seen_at,done_at,user_id,event:events(*,event_to(user_id,status,seen_at,done_at))").eq("user_id", S.me).limit(1000);
    var b = await sb().from("events").select("*,event_to(user_id,status,seen_at,done_at)").eq("owner", S.me).eq("kind", "task").order("start_at", { ascending: false }).limit(1000);
    S.recv = (a.data || []).filter(function (x) { return x.event; }).map(function (x) { var e = x.event; e._my = { status: x.status, seen_at: x.seen_at, done_at: x.done_at }; return e; });
    S.sent = b.data || [];
    S.newIn = S.recv.filter(function (e) { return e._my.status === "new"; }).length;
  }
  async function loadCounts() {
    if (!sb() || !S.me) return;
    var r = await sb().from("notices").select("id", { count: "exact", head: true }).eq("user_id", S.me).is("read_at", null);
    S.unread = r.count || 0;
    badges();
  }
  async function markRead(kinds) {
    var q = sb().from("notices").update({ read_at: new Date().toISOString() }).eq("user_id", S.me).is("read_at", null);
    if (kinds) q = q.in("kind", kinds);
    await q;
    loadCounts();
  }
  function badges() {
    document.querySelectorAll("[data-cl-badge]").forEach(function (b) { b.textContent = S.unread > 99 ? "99+" : S.unread; b.hidden = !S.unread; });
  }

  /* ---------- 화면 공통 ---------- */
  function shell(title, sub, actions, body) {
    return '<div class="cl" data-cl-root>' +
      '<div class="cl-head"><div class="cl-ht"><h1>' + title + "</h1>" + (sub ? "<p>" + sub + "</p>" : "") + '</div><div class="cl-ha">' + (pushState() === "on" ? '<button type="button" class="cl-btn" data-cl="push-test" title="이 기기로 테스트 알림을 보냅니다">' + IC.bell + "알림 테스트</button>" : "") + actions + "</div></div>" +
      pushBanner() + body + "</div>";
  }
  function pushState() {
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      var ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      return ios && !navigator.standalone ? "ios" : "none";
    }
    if (Notification.permission === "denied") return "denied";
    if (Notification.permission === "granted" && S.hasPush) return "on";
    return "off";
  }
  function pushBanner() {
    var s = pushState();
    if (s === "on") return "";
    if (ls("erp.pushhide") === "1" && s !== "off") return "";
    var msg = {
      off: "이 기기에서 알림을 켜면 업무를 전달받거나 일정 시간이 됐을 때 소리와 함께 알려 드립니다.",
      ios: "아이폰은 Safari에서 공유 버튼 → <b>홈 화면에 추가</b>를 한 뒤, 홈 화면의 앱으로 열어야 알림을 받을 수 있습니다.",
      denied: "이 브라우저에서 알림이 차단되어 있습니다. 주소창 왼쪽 자물쇠(사이트 설정)에서 알림을 <b>허용</b>으로 바꾼 뒤 새로고침하세요.",
      none: "이 브라우저는 알림을 지원하지 않습니다. 크롬, 엣지, 삼성 인터넷에서 열어 주세요."
    }[s];
    return '<div class="cl-push is-' + s + '">' + IC.bell + "<span>" + msg + "</span>" +
      (s === "off" ? '<button type="button" class="cl-btn is-pr" data-cl="push-on">알림 켜기</button>' : '<button type="button" class="cl-btn" data-cl="push-hide">닫기</button>') + "</div>";
  }

  /* ---------- 일정관리 ---------- */
  function calTitle() {
    var c = pd(S.cur);
    if (S.view === "month") return c.getFullYear() + "년 " + (c.getMonth() + 1) + "월";
    if (S.view === "week") { var a = sow(c), b = add(a, 6); return a.getFullYear() + "년 " + (a.getMonth() + 1) + "월 " + a.getDate() + "일 ~ " + (b.getMonth() !== a.getMonth() ? (b.getMonth() + 1) + "월 " : "") + b.getDate() + "일"; }
    return longD(S.cur);
  }
  function renderCal() {
    var main = $("#main"); if (!main) return;
    var acts = '<button type="button" class="cl-btn is-pr" data-cl="new">' + IC.plus + "일정 등록</button>";
    var bar = '<div class="cl-bar"><div class="cl-nav"><button type="button" class="cl-ib" data-cl="prev" aria-label="이전">' + IC.prev + '</button><button type="button" class="cl-btn" data-cl="today">오늘</button><button type="button" class="cl-ib" data-cl="next" aria-label="다음">' + IC.next + '</button><b class="cl-title">' + esc(calTitle()) + "</b></div>" +
      '<div class="cl-seg" role="group" aria-label="보기">' + [["day", "일"], ["week", "주"], ["month", "월"]].map(function (o) { return '<button type="button" data-cl="view" data-v="' + o[0] + '" aria-pressed="' + (S.view === o[0]) + '">' + o[1] + "</button>"; }).join("") + "</div>" +
      '<label class="cl-chk"><input type="checkbox" data-cl-erp' + (S.erp ? " checked" : "") + ">소비기한·마감 표시</label></div>";
    var grid = S.view === "month" ? monthHtml() : timeHtml();
    main.innerHTML = shell("일정관리", "날짜를 누르면 그날 일정이 보입니다. 다른 사람에게 일을 맡기려면 업무공유를 쓰세요.", acts,
      bar + '<div class="cl-body cl-v-' + S.view + '"><div class="cl-grid" style="--n:' + (S.view === "day" ? 1 : 7) + '">' + grid + '</div><aside class="cl-day" id="clDay">' + dayPanel() + "</aside></div>");
    if (S.view !== "month") { var sc = $(".cl-tscroll"); if (sc && !sc.__set) { sc.scrollTop = 7.5 * 44; sc.__set = 1; } }
  }
  function cellChips(evs, max) {
    var h = evs.slice(0, max).map(function (e) {
      return '<span class="cl-chip c-' + esc(e.color) + (e.all_day ? " is-ad" : "") + (role(e) === "recv" && myRow(e).status === "new" ? " is-nw" : "") + '">' + (e.all_day ? "" : '<i>' + hm(new Date(e.start_at)) + "</i>") + esc(e.title) + "</span>";
    }).join("");
    if (evs.length > max) h += '<span class="cl-more">+' + (evs.length - max) + "</span>";
    return h;
  }
  function monthHtml() {
    var rg = range(), c = pd(S.cur), T = today(), mk = erpMarks(rg[0], rg[1]), h = '<div class="cl-mh">' + WD.map(function (w, i) { return '<span class="' + (i === 0 ? "is-sun" : i === 6 ? "is-sat" : "") + '">' + w + "</span>"; }).join("") + '</div><div class="cl-mg">';
    for (var i = 0; i < 42; i++) {
      var d = add(rg[0], i), s = ymd(d), evs = dayEvents(s), hol = HOL[s], m = mk[s];
      var cls = ["cl-c"]; if (d.getMonth() !== c.getMonth()) cls.push("is-out"); if (s === T) cls.push("is-today"); if (s === S.sel) cls.push("is-sel"); if (d.getDay() === 0 || hol) cls.push("is-sun"); else if (d.getDay() === 6) cls.push("is-sat");
      h += '<button type="button" class="' + cls.join(" ") + '" data-cl="day" data-v="' + s + '"><span class="cl-dn"><b>' + d.getDate() + "</b>" + (hol ? "<em>" + esc(hol) + "</em>" : "") + "</span>" +
        '<span class="cl-cev">' + cellChips(evs, 3) + (m && m.exp.length ? '<span class="cl-chip is-erp">소비기한 ' + m.exp.length + "</span>" : "") + (m && m.close ? '<span class="cl-chip is-erp cl-close">월마감</span>' : "") + "</span></button>";
    }
    return h + "</div>";
  }
  function layout(evs, d) {
    var items = evs.filter(function (e) { return !e.all_day; }).map(function (e) {
      var s = new Date(e.start_at), t = new Date(e.end_at), d0 = pd(d), d1 = add(d0, 1);
      var a = Math.max(+s, +d0), b = Math.min(+t, +d1);
      return { e: e, a: (a - d0) / 60000, b: Math.max((b - d0) / 60000, (a - d0) / 60000 + 30) };
    }).sort(function (x, y) { return x.a - y.a || y.b - x.b; });
    var cols = [], groups = [], cur = [], end = -1;
    items.forEach(function (it) {
      if (it.a >= end && cur.length) { groups.push(cur); cur = []; cols = []; }
      var ci = cols.findIndex(function (x) { return x <= it.a; });
      if (ci < 0) { ci = cols.length; cols.push(it.b); } else cols[ci] = it.b;
      it.col = ci; cur.push(it); end = Math.max(end, it.b);
      cur.n = cols.length;
    });
    if (cur.length) groups.push(cur);
    groups.forEach(function (g) { g.forEach(function (it) { it.n = g.n; }); });
    return items;
  }
  function timeHtml() {
    var rg = range(), days = [], T = today(), mk = erpMarks(rg[0], rg[1]);
    for (var d = new Date(rg[0]); d < rg[1]; d = add(d, 1)) days.push(ymd(d));
    var head = '<div class="cl-th"><span class="cl-tg"></span>' + days.map(function (s) {
      var d = pd(s), hol = HOL[s], cls = (d.getDay() === 0 || hol ? "is-sun" : d.getDay() === 6 ? "is-sat" : "") + (s === T ? " is-today" : "") + (s === S.sel ? " is-sel" : "");
      return '<button type="button" class="cl-thd ' + cls + '" data-cl="day" data-v="' + s + '"><small>' + WD[d.getDay()] + "</small><b>" + d.getDate() + "</b>" + (hol ? "<em>" + esc(hol) + "</em>" : "") + "</button>";
    }).join("") + "</div>";
    var allday = '<div class="cl-ad"><span class="cl-tg">종일</span>' + days.map(function (s) {
      var evs = dayEvents(s).filter(function (e) { return e.all_day; }), m = mk[s];
      return '<div class="cl-adc" data-cl="slot" data-v="' + s + '" data-h="ad">' + evs.map(function (e) { return '<button type="button" class="cl-chip c-' + esc(e.color) + ' is-ad" data-cl="open" data-id="' + e.id + '">' + esc(e.title) + "</button>"; }).join("") +
        (m && m.exp.length ? '<span class="cl-chip is-erp">소비기한 ' + m.exp.length + "</span>" : "") + (m && m.close ? '<span class="cl-chip is-erp">월마감</span>' : "") + "</div>";
    }).join("") + "</div>";
    var hours = ""; for (var hh = 0; hh < 24; hh++) hours += '<span class="cl-hl">' + (hh === 0 ? "" : "<i>" + (hh < 12 ? "오전 " : "오후 ") + "</i>" + (hh <= 12 ? hh : hh - 12) + "시") + "</span>";
    var now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
    var colsH = days.map(function (s) {
      var its = layout(dayEvents(s), s), slots = "";
      for (var hh = 0; hh < 24; hh++) slots += '<div class="cl-slot" data-cl="slot" data-v="' + s + '" data-h="' + hh + '"></div>';
      return '<div class="cl-col' + (s === T ? " is-today" : "") + '">' + slots + its.map(function (it) {
        var w = 100 / it.n;
        return '<button type="button" class="cl-te c-' + esc(it.e.color) + '" data-cl="open" data-id="' + it.e.id + '" style="top:' + (it.a * 44 / 60) + "px;height:" + Math.max(20, (it.b - it.a) * 44 / 60 - 2) + "px;left:calc(" + (it.col * w) + "% + 1px);width:calc(" + w + '% - 3px)"><b>' + esc(it.e.title) + "</b><small>" + hm(new Date(it.e.start_at)) + "</small></button>";
      }).join("") + (s === T ? '<i class="cl-now" style="top:' + (nowMin * 44 / 60) + 'px"></i>' : "") + "</div>";
    }).join("");
    return head + allday + '<div class="cl-tscroll"><div class="cl-tb"><div class="cl-hrs">' + hours + "</div>" + colsH + "</div></div>";
  }
  function evRow(e, showDate) {
    var r = role(e), w = evWho(e);
    return '<button type="button" class="cl-er c-' + esc(e.color) + '" data-cl="open" data-id="' + e.id + '"><span class="cl-bar2"></span><span class="cl-et"><b>' + esc(e.title) + "</b>" + tag(e) +
      "<small>" + esc((showDate ? mdw(evStartD(e)) + " · " : "") + evTime(e)) + (w ? " · " + esc(w) : "") + "</small></span></button>";
  }
  function dayPanel() {
    var d = S.sel, evs = dayEvents(d), hol = HOL[d], dd = pd(d), mk = erpMarks(dd, add(dd, 1))[d];
    var h = '<div class="cl-dh"><div><b>' + esc(longD(d)) + "</b>" + (hol ? '<span class="cl-hol">' + esc(hol) + "</span>" : "") + '</div><button type="button" class="cl-btn is-sm" data-cl="new" data-v="' + d + '">' + IC.plus + "추가</button></div>";
    h += evs.length ? '<div class="cl-el">' + evs.map(function (e) { return evRow(e, false); }).join("") + "</div>" : '<p class="cl-empty">일정이 없습니다.</p>';
    if (mk && mk.exp.length) {
      h += '<div class="cl-erp"><b>소비기한 도래 ' + mk.exp.length + "건</b>" + mk.exp.slice(0, 12).map(function (L) {
        var q = typeof totOf === "function" ? totOf(L.id) : 0, u = typeof unitOf === "function" ? unitOf(L) : "kg";
        return '<a href="#stock" class="cl-erpr"><span>' + esc(L.n) + (L.o ? " · " + esc(L.o) : "") + (L.v ? " · " + esc(L.v) : "") + "</span><em>" + (Math.round(q * 100) / 100) + " " + esc(u) + "</em></a>";
      }).join("") + (mk.exp.length > 12 ? '<small>' + (mk.exp.length - 12) + "건 더 있습니다</small>" : "") + "</div>";
    }
    if (mk && mk.close) h += '<div class="cl-erp"><b>' + (+mk.close.slice(5)) + '월 마감 전</b><a href="#report" class="cl-erpr"><span>분석·마감에서 이달 마감하기</span></a></div>';
    return h;
  }

  /* ---------- 업무공유 ---------- */
  function renderTasks() {
    var main = $("#main"); if (!main) return;
    var list = S.tab === "in" ? S.recv : S.sent;
    var isDone = function (e) { return S.tab === "in" ? e._my.status === "done" : (e.event_to || []).length > 0 && (e.event_to || []).every(function (t) { return t.status === "done"; }); };
    var shown = list.filter(function (e) { return S.filt === "all" ? true : S.filt === "done" ? isDone(e) : !isDone(e); });
    shown.sort(function (a, b) { var x = a.start_at, y = b.start_at; return S.filt === "done" ? (x < y ? 1 : -1) : (x < y ? -1 : 1); });
    var openIn = S.recv.filter(function (e) { return e._my.status !== "done"; }).length, openOut = S.sent.filter(function (e) { return !isDoneOut(e); }).length;
    var acts = '<button type="button" class="cl-btn is-pr" data-cl="newtask">' + IC.send + "업무 전달</button>";
    var tabs = '<div class="cl-tabs" role="tablist">' +
      '<button type="button" role="tab" data-cl="tab" data-v="in" aria-selected="' + (S.tab === "in") + '">' + IC.inbox + "받은 업무<span>" + openIn + "</span>" + (S.newIn ? '<em>새 ' + S.newIn + "</em>" : "") + "</button>" +
      '<button type="button" role="tab" data-cl="tab" data-v="out" aria-selected="' + (S.tab === "out") + '">' + IC.send + "보낸 업무<span>" + openOut + "</span></button></div>";
    var filt = '<div class="cl-seg is-sm" role="group" aria-label="상태">' + [["open", "진행 중"], ["done", "완료"], ["all", "전체"]].map(function (o) { return '<button type="button" data-cl="filt" data-v="' + o[0] + '" aria-pressed="' + (S.filt === o[0]) + '">' + o[1] + "</button>"; }).join("") + "</div>";
    var rows = shown.map(function (e) {
      var st2, who;
      if (S.tab === "in") { st2 = '<span class="cl-st s-' + e._my.status + '">' + ST[e._my.status] + "</span>"; who = "보낸 사람 " + (S.uname[e.owner] || "?"); }
      else {
        var ts = e.event_to || [];
        st2 = ts.map(function (t) { return '<span class="cl-st s-' + t.status + '" title="' + esc(ST[t.status]) + '">' + esc(S.uname[t.user_id] || "?") + " " + ST[t.status] + "</span>"; }).join("");
        who = "";
      }
      var od = !isDone(e) && evEndD(e) < today();
      return '<button type="button" class="cl-tr' + (S.tab === "in" && e._my.status === "new" ? " is-nw" : "") + '" data-cl="open" data-id="' + e.id + '" data-src="' + S.tab + '"><span class="cl-td' + (od ? " is-od" : "") + '"><b>' + esc(mdw(evStartD(e))) + "</b><small>" + esc(e.all_day ? "종일" : hm(new Date(e.start_at))) + (od ? " · 기한 지남" : "") + "</small></span>" +
        '<span class="cl-tt"><b>' + esc(e.title) + "</b>" + (e.memo ? "<small>" + esc(e.memo.split("\n")[0]) + "</small>" : "") + (who ? '<small class="cl-who">' + esc(who) + "</small>" : "") + '</span><span class="cl-ts">' + st2 + "</span></button>";
    }).join("");
    main.innerHTML = shell("업무공유", "다른 사람에게 전달할 일을 날짜와 함께 보냅니다. 받는 사람에게 알림이 가고 그 사람 달력에도 들어갑니다.", acts,
      tabs + '<div class="cl-tbar">' + filt + '<span class="cl-cnt">' + shown.length + "건</span></div>" +
      '<div class="cl-tl">' + (rows || '<p class="cl-empty">' + (S.tab === "in" ? "받은 업무가 없습니다." : "보낸 업무가 없습니다. 오른쪽 위 업무 전달을 눌러 보내 보세요.") + "</p>") + "</div>");
  }
  function isDoneOut(e) { var ts = e.event_to || []; return ts.length > 0 && ts.every(function (t) { return t.status === "done"; }); }

  /* ---------- 일정·업무 창 ---------- */
  function findEv(id) {
    var all = S.ev.concat(S.recv, S.sent);
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }
  async function fetchEv(id) {
    var r = await sb().from("events").select("*,event_to(event_id,user_id,status,seen_at,done_at)").eq("id", id).maybeSingle();
    return r.data || null;
  }
  function localInput(iso) { var d = new Date(iso); return { d: ymd(d), t: hm(d) }; }
  function openNew(kind, date, hour) {
    var d = date || S.sel || today(), now = new Date();
    var h = hour != null ? hour : Math.min(23, now.getHours() + 1);
    S.modal = { id: null, kind: kind, title: "", memo: "", all_day: kind === "task" ? true : hour == null, sd: d, st: pad(h) + ":00", ed: d, et: pad(Math.min(23, h + 1)) + ":00",
      color: kind === "task" ? "orange" : "blue", shared: false, remind: kind === "task" ? "0" : "", to: [], edit: true };
    drawModal();
  }
  async function openEv(id) {
    var e = findEv(id) || await fetchEv(id);
    if (!e) { toastMsg("일정을 찾지 못했습니다. 삭제되었을 수 있습니다."); return; }
    var s = localInput(e.start_at), t = localInput(e.end_at);
    if (e.all_day) t = { d: evEndD(e), t: "23:59" };
    S.modal = { id: e.id, e: e, kind: e.kind, title: e.title, memo: e.memo || "", all_day: e.all_day, sd: s.d, st: s.t, ed: t.d, et: t.t, color: e.color, shared: e.shared,
      remind: e.remind_min == null ? "" : String(e.remind_min), to: (e.event_to || []).map(function (x) { return x.user_id; }), edit: e.owner === S.me };
    var m = myRow(e);
    if (m && m.status === "new") {
      m.status = "seen"; drawModal();
      await sb().rpc("set_task_status", { p_event: e.id, p_status: "seen" });
      refreshData();
    } else drawModal();
  }
  function drawModal() {
    var M = S.modal, host = $("#clModal");
    if (!M) { if (host) host.innerHTML = ""; return; }
    if (!host) { host = document.createElement("div"); host.id = "clModal"; document.body.appendChild(host); }
    var isTask = M.kind === "task", e = M.e;
    var title = M.id ? (M.edit ? (isTask ? "보낸 업무" : "일정") : (isTask ? "받은 업무" : "일정")) : (isTask ? "업무 전달" : "일정 등록");
    var body;
    if (!M.edit) {
      var my = e && myRow(e);
      body = '<div class="cl-view"><div class="cl-vt c-' + esc(M.color) + '"><i></i><b>' + esc(M.title) + "</b></div>" +
        '<dl><dt>날짜</dt><dd>' + esc(mdw(evStartD(e)) + " " + evTime(e)) + "</dd>" +
        "<dt>" + (isTask ? "보낸 사람" : "작성자") + "</dt><dd>" + esc(S.uname[e.owner] || "?") + "</dd>" +
        (isTask ? "<dt>받는 사람</dt><dd>" + esc(names((e.event_to || []).map(function (t) { return t.user_id; }))) + "</dd>" : "") +
        (my ? "<dt>내 상태</dt><dd><span class=\"cl-st s-" + my.status + "\">" + ST[my.status] + "</span></dd>" : "") +
        (M.memo ? "<dt>내용</dt><dd class=\"cl-memo\">" + esc(M.memo) + "</dd>" : "") + "</dl></div>" +
        '<div class="cl-mf">' + (my ? (my.status === "done" ? '<button type="button" class="cl-btn" data-cl="status" data-v="seen">완료 취소</button>' : '<button type="button" class="cl-btn is-pr" data-cl="status" data-v="done">완료했어요</button>') : "") +
        '<span class="cl-grow"></span><button type="button" class="cl-btn" data-cl="close">닫기</button></div>';
    } else {
      var others = S.users.filter(function (u) { return u.id !== S.me; });
      var rem = M.all_day ? REMIND_D : REMIND_T;
      body = '<form class="cl-form" id="clForm" novalidate>' +
        (M.id ? "" : '<div class="cl-seg is-wide" role="group">' + [["event", "내 일정"], ["task", "업무 전달"]].map(function (o) { return '<button type="button" data-cl="mkind" data-v="' + o[0] + '" aria-pressed="' + (M.kind === o[0]) + '">' + o[1] + "</button>"; }).join("") + "</div>") +
        '<label class="cl-f">제목<input type="text" name="title" maxlength="200" value="' + esc(M.title) + '" placeholder="' + (isTask ? "예: 내일 오전 목전지 300kg 해동" : "예: 거래처 미팅") + '" required></label>' +
        (isTask ? '<div class="cl-f"><span>받는 사람</span><div class="cl-people">' + (others.length ? others.map(function (u) { var on = M.to.indexOf(u.id) >= 0; return '<button type="button" data-cl="to" data-v="' + u.id + '" aria-pressed="' + on + '">' + esc(u.name || "이름 없음") + "</button>"; }).join("") : '<small class="cl-muted">다른 사용자가 아직 없습니다.</small>') + "</div></div>" : "") +
        (isTask && M.id && e ? '<div class="cl-f"><span>진행 상태</span><div class="cl-people is-ro">' + (e.event_to || []).map(function (t) { return '<span class="cl-st s-' + t.status + '">' + esc(S.uname[t.user_id] || "?") + " " + ST[t.status] + "</span>"; }).join("") + "</div></div>" : "") +
        '<label class="cl-chk"><input type="checkbox" name="all_day"' + (M.all_day ? " checked" : "") + ">종일</label>" +
        '<div class="cl-dt"><label class="cl-f">' + (isTask ? "날짜" : "시작") + '<input type="date" name="sd" value="' + M.sd + '" required></label>' + (M.all_day ? "" : '<label class="cl-f">시간<input type="time" name="st" value="' + M.st + '" step="300"></label>') + "</div>" +
        '<div class="cl-dt"><label class="cl-f">' + (isTask ? "기한" : "종료") + '<input type="date" name="ed" value="' + M.ed + '" required></label>' + (M.all_day ? "" : '<label class="cl-f">시간<input type="time" name="et" value="' + M.et + '" step="300"></label>') + "</div>" +
        '<label class="cl-f">미리 알림<select name="remind">' + rem.map(function (o) { return '<option value="' + o[0] + '"' + (String(M.remind) === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label>" +
        (!isTask ? '<div class="cl-f"><span>공개 범위</span><div class="cl-seg is-wide" role="group"><button type="button" data-cl="shared" data-v="0" aria-pressed="' + !M.shared + '">나만 보기</button><button type="button" data-cl="shared" data-v="1" aria-pressed="' + !!M.shared + '">전체 공개</button></div></div>' : "") +
        '<div class="cl-f"><span>색</span><div class="cl-colors">' + COLORS.map(function (c) { return '<button type="button" class="c-' + c[0] + '" data-cl="color" data-v="' + c[0] + '" aria-pressed="' + (M.color === c[0]) + '" aria-label="' + c[1] + '"></button>'; }).join("") + "</div></div>" +
        '<label class="cl-f">' + (isTask ? "전달 내용" : "메모") + '<textarea name="memo" rows="4" maxlength="4000">' + esc(M.memo) + "</textarea></label>" +
        '<div class="cl-err" id="clErr" role="alert"></div>' +
        '<div class="cl-mf">' + (M.id ? '<button type="button" class="cl-btn is-danger" data-cl="del">' + (isTask ? "업무 취소" : "삭제") + "</button>" : "") + '<span class="cl-grow"></span><button type="button" class="cl-btn" data-cl="close">닫기</button><button type="submit" class="cl-btn is-pr">' + (M.id ? "저장" : isTask ? "보내기" : "등록") + "</button></div></form>";
    }
    host.innerHTML = '<div class="cl-mbd" data-cl="close"></div><div class="cl-mp" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="cl-mhd"><b>' + esc(title) + '</b><button type="button" class="cl-ib" data-cl="close" aria-label="닫기">' + IC.x + '</button></div><div class="cl-mb">' + body + "</div></div>";
    var t = host.querySelector('input[name="title"]'); if (t && !M.id) setTimeout(function () { try { t.focus(); } catch (_) {} }, 30);
  }
  function syncForm() {
    var f = $("#clForm"), M = S.modal; if (!f || !M) return;
    M.title = f.title.value; M.memo = f.memo.value; M.all_day = f.all_day.checked; M.sd = f.sd.value || M.sd; M.ed = f.ed.value || M.ed;
    if (f.st) M.st = f.st.value || M.st; if (f.et) M.et = f.et.value || M.et; M.remind = f.remind.value;
  }
  function err(m) { var b = $("#clErr"); if (b) b.textContent = m; return false; }
  async function save() {
    syncForm();
    var M = S.modal; if (!M || S.busy) return;
    if (!M.title.trim()) return err("제목을 입력하세요.");
    if (!M.sd || !M.ed) return err("날짜를 입력하세요.");
    var s, e;
    if (M.all_day) { s = pd(M.sd); e = new Date(+add(pd(M.ed), 1) - 1); }
    else { s = new Date(M.sd + "T" + (M.st || "09:00")); e = new Date(M.ed + "T" + (M.et || M.st || "10:00")); }
    if (+e < +s) return err((M.kind === "task" ? "기한" : "종료") + "이 시작보다 빠릅니다.");
    if (M.kind === "task" && !M.to.length) return err("받는 사람을 고르세요.");
    if (M.all_day && M.remind !== "" && ["0", "1440"].indexOf(M.remind) < 0) M.remind = "0";
    var row = { kind: M.kind, title: M.title.trim(), memo: M.memo, all_day: M.all_day, start_at: s.toISOString(), end_at: e.toISOString(), color: M.color,
      shared: M.kind === "event" ? !!M.shared : false, remind_min: M.remind === "" ? null : +M.remind };
    S.busy = true;
    try {
      var id = M.id;
      if (id) { var u = await sb().from("events").update(row).eq("id", id); if (u.error) throw u.error; }
      else { var ins = await sb().from("events").insert(row).select("id").single(); if (ins.error) throw ins.error; id = ins.data.id; }
      if (M.kind === "task") {
        var had = M.e ? (M.e.event_to || []).map(function (t) { return t.user_id; }) : [];
        var addU = M.to.filter(function (x) { return had.indexOf(x) < 0; }), delU = had.filter(function (x) { return M.to.indexOf(x) < 0; });
        if (addU.length) { var a = await sb().from("event_to").insert(addU.map(function (x) { return { event_id: id, user_id: x }; })); if (a.error) throw a.error; }
        if (delU.length) { var d = await sb().from("event_to").delete().eq("event_id", id).in("user_id", delU); if (d.error) throw d.error; }
      }
      toastMsg(M.id ? "저장했습니다" : M.kind === "task" ? names(M.to) + "님에게 업무를 보냈습니다" : "일정을 등록했습니다");
      S.sel = M.sd; S.modal = null; drawModal(); refreshData();
    } catch (x) { err("저장하지 못했습니다. 잠시 후 다시 시도하세요."); }
    S.busy = false;
  }
  async function del() {
    var M = S.modal; if (!M || !M.id) return;
    if (!confirm(M.kind === "task" ? "이 업무를 취소할까요? 받은 사람에게 취소 알림이 갑니다." : "이 일정을 삭제할까요?")) return;
    var r = await sb().from("events").delete().eq("id", M.id);
    if (r.error) return err("삭제하지 못했습니다.");
    toastMsg(M.kind === "task" ? "업무를 취소했습니다" : "삭제했습니다"); S.modal = null; drawModal(); refreshData();
  }
  async function setStatus(v) {
    var M = S.modal; if (!M) return;
    var r = await sb().rpc("set_task_status", { p_event: M.id, p_status: v });
    if (r.error) { toastMsg("바꾸지 못했습니다"); return; }
    toastMsg(v === "done" ? "완료로 표시했습니다. 보낸 사람에게 알림이 갑니다." : "완료를 취소했습니다");
    S.modal = null; drawModal(); refreshData();
  }

  /* ---------- 알림 (푸시, 화면 알림, 소리) ---------- */
  function b64(s) { var p = "=".repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  async function ensurePush(ask) {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return false;
    if (Notification.permission !== "granted") {
      if (!ask) return false;
      var p = await Notification.requestPermission();
      if (p !== "granted") { rerender(); return false; }
    }
    try {
      var reg = await navigator.serviceWorker.register(C.sw, { scope: C.scope });
      await navigator.serviceWorker.ready;
      var sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID) });
      var j = sub.toJSON();
      var r = await sb().rpc("save_push_sub", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_base: location.pathname.replace(/[^/]*$/, ""), p_ua: navigator.userAgent });
      if (r.error) throw r.error;
      S.hasPush = true;
      return true;
    } catch (e) { if (ask) toastMsg("알림을 켜지 못했습니다. 잠시 후 다시 시도하세요."); return false; }
  }
  var actx = null;
  function unlockAudio() { try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch (e) {} }
  function ding() {
    try {
      unlockAudio(); if (!actx) return;
      var t = actx.currentTime;
      [[880, 0], [1318.5, 0.16]].forEach(function (n) {
        var o = actx.createOscillator(), g = actx.createGain();
        o.type = "sine"; o.frequency.value = n[0]; o.connect(g); g.connect(actx.destination);
        g.gain.setValueAtTime(0.0001, t + n[1]); g.gain.exponentialRampToValueAtTime(0.25, t + n[1] + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + n[1] + 0.5);
        o.start(t + n[1]); o.stop(t + n[1] + 0.55);
      });
    } catch (e) {}
  }
  function onNotice(n) {
    if (!n || n.user_id !== S.me) return;
    S.unread++; badges();
    toastMsg(n.title + (n.body ? " · " + n.body : ""));
    if (!S.hasPush) ding();
    refreshData();
  }

  /* ---------- 데이터 갱신, 실시간 ---------- */
  var rt = 0;
  function refreshData() {
    clearTimeout(rt);
    rt = setTimeout(async function () {
      if (S.page === "cal") { if (await loadRange()) renderCal(); }
      else if (S.page === "tasks") { await loadTasks(); renderTasks(); }
      else { var h = $("#clHome"); if (h) mountHome(); }
      loadCounts();
    }, 250);
  }
  function rerender() { if (S.page === "cal") renderCal(); else if (S.page === "tasks") renderTasks(); }
  var live = false;
  function startLive() {
    if (live || !sb() || !S.me) return; live = true;
    sb().channel("cal-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, function () { if (S.page) refreshData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "event_to" }, function () { if (S.page) refreshData(); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notices", filter: "user_id=eq." + S.me }, function (p) { onNotice(p.new); })
      .subscribe();
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") { loadCounts(); if (S.page) refreshData(); } });
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", function (ev) { if (ev.data && ev.data.erpNav != null) location.hash = ev.data.erpNav; });
  }
  async function boot() {
    if (S.me || !sb() || !window.erpMe) return;
    S.me = window.erpMe.id;
    await loadUsers();
    startLive(); loadCounts();
    if ("Notification" in window && Notification.permission === "granted") ensurePush(false).then(function (ok) { if (ok && S.page) rerender(); });
  }

  /* ---------- 대시보드 카드 ---------- */
  async function mountHome() {
    var main = $("#main"); if (!main || !sb() || !S.me) return;
    var el = $("#clHome");
    if (!el) { el = document.createElement("section"); el.id = "clHome"; el.className = "cl cl-home"; main.appendChild(el); }
    var T = today(), d0 = pd(T), d1 = add(d0, 1);
    var r = await sb().from("events").select("*,event_to(event_id,user_id,status)").lt("start_at", d1.toISOString()).gte("end_at", d0.toISOString()).order("start_at").limit(200);
    var q = await sb().from("event_to").select("event_id", { count: "exact", head: true }).eq("user_id", S.me).neq("status", "done");
    var evs = (r.data || []).sort(function (a, b) { if (a.all_day !== b.all_day) return a.all_day ? -1 : 1; return a.start_at < b.start_at ? -1 : 1; });
    el = $("#clHome"); if (!el) return;
    el.innerHTML = '<div class="cl-hh"><b>오늘 일정</b><span>' + esc(longD(T)) + '</span><a href="#cal">캘린더</a></div>' +
      (evs.length ? '<div class="cl-el">' + evs.slice(0, 6).map(function (e) { return evRow(e, false); }).join("") + "</div>" + (evs.length > 6 ? '<a class="cl-more2" href="#cal">' + (evs.length - 6) + "건 더 보기</a>" : "") : '<p class="cl-empty">오늘 일정이 없습니다.</p>') +
      '<a class="cl-hq" href="#tasks">' + IC.inbox + "<span>처리할 받은 업무</span><b>" + (q.count || 0) + "건</b></a>";
  }

  /* ---------- 이벤트 처리 ---------- */
  document.addEventListener("click", function (ev) {
    unlockAudio();
    var a = ev.target.closest("[data-cl]"); if (!a || !a.closest(".cl, #clModal")) return;
    var k = a.dataset.cl, v = a.dataset.v;
    if (k === "prev" || k === "next") {
      var c = pd(S.cur), n = k === "prev" ? -1 : 1;
      c = S.view === "month" ? new Date(c.getFullYear(), c.getMonth() + n, 1) : add(c, S.view === "week" ? 7 * n : n);
      S.cur = ymd(c); if (S.view !== "month" || pd(S.sel).getMonth() !== c.getMonth()) S.sel = S.view === "month" ? (ymd(c).slice(0, 7) === today().slice(0, 7) ? today() : ymd(c)) : S.cur;
      renderCal(); refreshData();
    } else if (k === "today") { S.cur = S.sel = today(); renderCal(); refreshData(); }
    else if (k === "view") { S.view = v; ls("erp.calview", v); S.cur = S.sel; renderCal(); refreshData(); }
    else if (k === "day") {
      if (S.sel === v && ev.detail >= 2) { openNew("event", v); return; }
      var inRange = (function () { var rg = range(); return v >= ymd(rg[0]) && v < ymd(rg[1]); })();
      S.sel = v;
      if (S.view === "month" && pd(v).getMonth() !== pd(S.cur).getMonth()) { S.cur = v; renderCal(); refreshData(); return; }
      if (!inRange) { S.cur = v; renderCal(); refreshData(); return; }
      if (S.view === "month") { document.querySelectorAll(".cl-c.is-sel").forEach(function (x) { x.classList.remove("is-sel"); }); a.classList.add("is-sel"); }
      else { document.querySelectorAll(".cl-thd.is-sel").forEach(function (x) { x.classList.remove("is-sel"); }); a.classList.add("is-sel"); }
      var p = $("#clDay"); if (p) { p.innerHTML = dayPanel(); if (window.innerWidth < 1000) p.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    }
    else if (k === "slot") { if (ev.target.closest('[data-cl="open"]')) return; S.sel = v; if (a.dataset.h === "ad") openNew("event", v); else openNew("event", v, +a.dataset.h); }
    else if (k === "new") openNew("event", v || S.sel);
    else if (k === "newtask") openNew("task", today());
    else if (k === "open") { ev.stopPropagation(); openEv(a.dataset.id); }
    else if (k === "close") { if (a.classList.contains("cl-mbd") && S.modal && S.modal.edit && $("#clForm") && ($("#clForm").title.value.trim() && !S.modal.id)) return; S.modal = null; drawModal(); }
    else if (k === "mkind") { syncForm(); var M = S.modal; M.kind = v; if (v === "task") { M.all_day = true; M.color = "orange"; if (M.remind === "") M.remind = "0"; } else { M.color = "blue"; } drawModal(); }
    else if (k === "to") { syncForm(); var i = S.modal.to.indexOf(v); if (i >= 0) S.modal.to.splice(i, 1); else S.modal.to.push(v); a.setAttribute("aria-pressed", String(i < 0)); }
    else if (k === "color") { S.modal.color = v; a.parentNode.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b === a)); }); }
    else if (k === "shared") { S.modal.shared = v === "1"; a.parentNode.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b === a)); }); }
    else if (k === "del") del();
    else if (k === "status") setStatus(v);
    else if (k === "tab") { S.tab = v; ls("erp.tasktab", v); renderTasks(); }
    else if (k === "filt") { S.filt = v; renderTasks(); }
    else if (k === "push-on") ensurePush(true).then(function (ok) { if (ok) { toastMsg("알림을 켰습니다. 테스트 알림을 보냅니다."); sb().rpc("send_test_notice"); } rerender(); });
    else if (k === "push-hide") { ls("erp.pushhide", "1"); rerender(); }
    else if (k === "push-test") sb().rpc("send_test_notice").then(function () { toastMsg("테스트 알림을 보냈습니다"); });
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target;
    if (t.matches && t.matches("[data-cl-erp]")) { S.erp = t.checked; ls("erp.calerp", t.checked ? "1" : "0"); renderCal(); return; }
    if (t.form && t.form.id === "clForm" && t.name === "all_day") { syncForm(); var M = S.modal; if (M.all_day && ["", "0", "1440"].indexOf(M.remind) < 0) M.remind = "0"; drawModal(); }
  });
  document.addEventListener("submit", function (ev) { if (ev.target && ev.target.id === "clForm") { ev.preventDefault(); ev.stopPropagation(); save(); } }, true);
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && S.modal) { ev.stopPropagation(); S.modal = null; drawModal(); } }, true);
  document.addEventListener("erp:ready", boot);

  /* ---------- 앱에서 부르는 곳 ---------- */
  window.ERPCal = {
    config: function (o) { for (var k in o) C[k] = o[k]; },
    render: async function (page) {
      S.page = page;
      var main = $("#main"); if (!main) return;
      if (!sb() || !window.erpMe) { main.innerHTML = '<div class="cl"><p class="cl-empty">불러오는 중입니다.</p></div>'; setTimeout(function () { if (S.page === page) window.ERPCal.render(page); }, 400); return; }
      await boot();
      var param = (location.hash.split("/")[1] || "").trim();
      if (page === "cal") { renderCal(); await loadRange(); if (S.page === "cal") renderCal(); markRead(["remind", "test"]); }
      else { renderTasks(); await loadTasks(); if (S.page === "tasks") renderTasks(); markRead(null); }
      if (param && /^[0-9a-f-]{36}$/.test(param)) { try { history.replaceState(null, "", "#" + page); } catch (e) {} openEv(param); }
    },
    leave: function () { S.page = ""; },
    home: function () { if (S.me) mountHome(); else document.addEventListener("erp:ready", function () { setTimeout(mountHome, 50); }, { once: true }); },
    badge: function () { return '<span class="cl-badge" data-cl-badge' + (S.unread ? "" : " hidden") + ">" + S.unread + "</span>"; },
    test: function () { return sb().rpc("send_test_notice"); }
  };
})();
