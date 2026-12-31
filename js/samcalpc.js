/* MirstarFood ERP 일정관리 — PC 삼성 캘린더 화면 (css/samcalpc.css 와 짝).
   - 폭 760px 이상에서만 씁니다. 휴대폰(760px 미만)은 js/samcal.js 그대로 씁니다.
   - 왼쪽 접이식 사이드바(새 일정·미니 달력·분류·보기 범위·선택일 요약), 위 막대(년/월/주/일/일정 전환, 검색·음력·다크),
     넓은 월간 그리드, 주·일 시간표, 년 보기, 일정 목록 보기, 가운데에서 뜨는 일정 창.
   - 월간 보기에서 마우스 휠을 위로 돌리면 이전 달, 아래로 돌리면 다음 달입니다. 한 번 돌릴 때 한 달만 넘어갑니다.
   - 데이터는 ERPCal(events, event_to) 그대로: S.ev, 저장·삭제·상태 변경도 cal.js 가 합니다.
     화면만 여기서 그리고, cal.js·calui.js 의 화면 함수(K.ui.cal·K.ui.form)를 감싸 끼워 넣습니다.
   ERP 화면에서 사용합니다. */
(function () {
  "use strict";
  var K = window.ERPCal; if (!K) return;
  var S = K.S, u = K.u, m = K.m, E = u.esc, WD = K.WD, pad = u.pad;
  var LS = { lunar: "erp.sam.lunar", cats: "erp.sampc.cats", dark: "erp.sampc.dark", side: "erp.sampc.side", view: "erp.sampc.view" };

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function pc() { return window.matchMedia("(min-width:760px)").matches; }
  function $(s, r) { return (r || document).querySelector(s); }
  function svg(d, w) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="' + (w || 1.9) + '" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  }
  var IC = {
    prev: svg("M15 5l-7 7 7 7"), next: svg("M9 5l7 7-7 7"), menu: svg("M4 7h16M4 12h16M4 17h16", 2),
    search: svg("M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4"), plus: svg("M12 5v14M5 12h14", 2),
    x: svg("M6 6l12 12M18 6L6 18", 2.1), send: svg("M4 12l16-8-6 16-2.5-6.5z"), check: svg("M5 12.5l4.5 4.5L19 7.5"),
    bell: svg("M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"),
    note: svg("M5 4h11l3 3v13H5zM9 11h6M9 15h6")
  };

  var ST = {
    view: (function () { var v = ls(LS.view); return ["month", "week", "day", "year", "agenda"].indexOf(v) >= 0 ? v : "month"; })(),
    lunar: ls(LS.lunar) !== "0",
    dark: ls(LS.dark) === "1",
    side: ls(LS.side) === null ? null : ls(LS.side) === "1",
    cats: (function () { try { return JSON.parse(ls(LS.cats) || "null") || {}; } catch (e) { return {}; } })(),
    q: "", colorOpen: false, wheelLock: 0, lastWheel: 0, tg: 0, qT: 0
  };
  function sideOpen() { return ST.side === null ? window.innerWidth >= 1120 : ST.side; }

  /* ---------- 날짜 도우미 ---------- */
  function dim(y, mo) { return new Date(y, mo + 1, 0).getDate(); }
  function gridStart(y, mo) { var f = new Date(y, mo, 1); return new Date(y, mo, 1 - f.getDay()); }
  function weeksOf(y, mo) { var f = new Date(y, mo, 1), l = new Date(y, mo + 1, 0); return Math.ceil((f.getDay() + l.getDate()) / 7); }
  function clampD(dt) { return new Date(dt.getFullYear(), dt.getMonth(), Math.min(dt.getDate(), dim(dt.getFullYear(), dt.getMonth()))); }
  function shiftMonth(ds, n) {
    var d = u.pd(ds);
    var target = new Date(d.getFullYear(), d.getMonth() + n, 1);
    target.setDate(Math.min(d.getDate(), dim(target.getFullYear(), target.getMonth())));
    return target;
  }
  function lunar(d, full) {
    try {
      var s = new Intl.DateTimeFormat("ko-KR-u-ca-chinese", { month: "numeric", day: "numeric" }).format(d);
      var n = String(s).match(/\d+/g);
      if (n && n.length >= 2) return full ? "음력 " + n[0] + "월 " + n[1] + "일" : n[0] + "." + n[1];
    } catch (e) {}
    return "";
  }

  /* ---------- 일정 고르기 ---------- */
  function catOn(c) { return ST.cats[K.categoryColor(c)] !== false; }
  function matchQ(e) {
    var q = ST.q.trim().toLowerCase(); if (!q) return true;
    return String(e.title || "").toLowerCase().indexOf(q) >= 0 || String(e.memo || "").toLowerCase().indexOf(q) >= 0;
  }
  function cmp(a, b) {
    var ma = m.multi(a) ? 0 : 1, mb = m.multi(b) ? 0 : 1;
    if (ma !== mb) return ma - mb;
    if (a.all_day !== b.all_day) return a.all_day ? -1 : 1;
    return a.start_at < b.start_at ? -1 : a.start_at > b.start_at ? 1 : (a.title < b.title ? -1 : 1);
  }
  function evsOn(ds) {
    return (S.ev || []).filter(function (e) { return m.filtOk(e) && catOn(e.color) && matchQ(e) && m.evS(e) <= ds && m.evE(e) >= ds; }).sort(cmp);
  }
  function dayCount(ds) { return (S.ev || []).filter(function (e) { return m.filtOk(e) && catOn(e.color) && matchQ(e) && m.evS(e) <= ds && m.evE(e) >= ds; }).length; }

  /* ---------- 위 막대 ---------- */
  function headerTitle() {
    var d = u.pd(S.sel), c = u.pd(S.cur), cy = new Date().getFullYear();
    if (ST.view === "year") return d.getFullYear() + "년";
    if (ST.view === "week") {
      var a = u.sow(d), b = u.add(a, 6);
      return (a.getFullYear() === cy ? "" : a.getFullYear() + "년 ") + (a.getMonth() + 1) + "월 " + a.getDate() + "일 – " +
        (b.getMonth() !== a.getMonth() ? (b.getMonth() + 1) + "월 " : "") + b.getDate() + "일";
    }
    if (ST.view === "day") return u.longD(u.ymd(d));
    return c.getFullYear() + "년 " + (c.getMonth() + 1) + "월";
  }
  var VIEWS = [["year", "년"], ["month", "월"], ["week", "주"], ["day", "일"], ["agenda", "일정"]];
  function header() {
    return '<header class="sp-header">' +
      '<div class="sp-hleft">' +
      '<button type="button" class="sp-ib" data-pcp="side" aria-label="사이드바 접기·펼치기" title="사이드바">' + IC.menu + '</button>' +
      '<span class="sp-brand">캘린더</span>' +
      '<div class="sp-navpill">' +
      '<button type="button" class="sp-ib sm" data-pcp="prev" aria-label="이전">' + IC.prev + '</button>' +
      '<button type="button" class="sp-today" data-cv="today">오늘</button>' +
      '<button type="button" class="sp-ib sm" data-pcp="next" aria-label="다음">' + IC.next + '</button>' +
      '</div>' +
      '<div class="sp-period">' + E(headerTitle()) + '</div>' +
      '</div>' +
      '<div class="sp-tabs" role="group" aria-label="보기 전환">' +
      VIEWS.map(function (v) { return '<button type="button" class="sp-tab' + (ST.view === v[0] ? " on" : "") + '" data-pcp="view" data-v="' + v[0] + '" aria-pressed="' + (ST.view === v[0]) + '">' + v[1] + "</button>"; }).join("") +
      '</div>' +
      '<div class="sp-hright">' + (window.ERPSheetSchedule ? window.ERPSheetSchedule.controls() : '') +
      '<label class="sp-search">' + IC.search + '<input type="text" id="spQ" value="' + E(ST.q) + '" placeholder="일정 검색" aria-label="일정 검색" autocomplete="off"></label>' +
      '<button type="button" class="sp-chip' + (ST.lunar ? " on" : "") + '" data-pcp="lunar" aria-pressed="' + ST.lunar + '">음력</button>' +
      '<button type="button" class="sp-chip' + (ST.dark ? " on" : "") + '" data-pcp="dark" aria-pressed="' + ST.dark + '">다크</button>' +
      '</div></header>';
  }

  /* ---------- 사이드바 ---------- */
  function miniCal() {
    var c = u.pd(S.cur), y = c.getFullYear(), mo = c.getMonth(), first = gridStart(y, mo), h = "";
    h += '<div class="sp-mini"><div class="sp-minihead"><b>' + y + "년 " + (mo + 1) + "월</b>" +
      '<div class="sp-mininav"><button type="button" class="sp-ib xs" data-pcp="prev" aria-label="이전 달">' + IC.prev + '</button>' +
      '<button type="button" class="sp-ib xs" data-pcp="next" aria-label="다음 달">' + IC.next + '</button></div></div>' +
      '<div class="sp-minigrid">' + WD.map(function (w, i) { return '<span class="sp-miniwd' + (i === 0 ? " sun" : i === 6 ? " sat" : "") + '">' + w + "</span>"; }).join("");
    for (var i = 0; i < 42; i++) {
      var d = u.add(first, i), ds = u.ymd(d);
      var cls = "sp-minid" + (d.getMonth() !== mo ? " out" : "") + (ds === u.today() ? " today" : "") + (ds === S.sel ? " sel" : "") +
        (d.getDay() === 0 || K.HOL[ds] ? " sun" : d.getDay() === 6 ? " sat" : "");
      h += '<button type="button" class="' + cls + '" data-pcp="miniday" data-v="' + ds + '">' + d.getDate() + "</button>";
    }
    return h + "</div></div>";
  }
  function sumHtml() {
    var d = u.pd(S.sel), evs = evsOn(S.sel), hol = K.HOL[S.sel];
    var h = '<div class="sp-sum"><div class="sp-sumhead"><b>' + (d.getMonth() + 1) + "월 " + d.getDate() + "일 (" + WD[d.getDay()] + ")</b>" +
      (ST.lunar ? '<span>' + E(lunar(d, true)) + "</span>" : "") + (hol ? '<em>' + E(hol) + "</em>" : "") + "</div>";
    h += '<div class="sp-sumlist">';
    if (!S.loaded) h += '<p class="sp-none">불러오는 중입니다.</p>';
    else if (!evs.length) h += '<p class="sp-none">일정이 없습니다.</p>';
    else h += evs.map(function (e) {
      return '<button type="button" class="sp-sumrow c-' + E(K.categoryColor(e.color)) + (m.isDone(e) ? " done" : "") + '" data-cv="open" data-id="' + E(e.id) + '">' +
        '<i class="sp-bar"></i><span class="sp-sumt">' + E(e.title) + '</span>' +
        '<em>' + E(e.all_day ? "종일" : u.hm(new Date(e.start_at))) + "</em></button>";
    }).join("");
    h += "</div>";
    if (S.erp) {
      var x = m.erpDay(S.sel);
      if (x.exp.length) h += '<a class="sp-erp" href="#stock"><b>소비기한 되는 재고 ' + x.exp.length + '건</b><span>재고현황</span></a>';
      if (x.close) h += '<a class="sp-erp" href="#report"><b>' + (+x.close.slice(5)) + '월 마감 전</b><span>분석·마감</span></a>';
    }
    return h + '<button type="button" class="sp-sumadd" data-cv="new" data-v="' + S.sel + '">' + IC.plus + "이 날에 일정 추가</button></div>";
  }
  function side() {
    return '<aside class="sp-side">' +
      '<button type="button" class="sp-addmain" data-cv="new" data-v="' + S.sel + '" data-h="9">' + IC.plus + "일정 추가</button>" +
      '<button type="button" class="sp-addtask" data-cv="newtask" data-v="' + S.sel + '">' + IC.send + "업무공지</button>" +
      miniCal() +
      '<div class="sp-cats"><div class="sp-sec">내 캘린더</div>' +
      K.CATS.map(function (c) {
        var on = catOn(c[0]);
        return '<button type="button" class="sp-cat c-' + c[0] + (on ? " on" : "") + '" data-pcp="cat" data-v="' + c[0] + '" aria-pressed="' + on + '"><i class="sp-chk">' + (on ? "✓" : "") + "</i><span>" + E(c[1]) + "</span></button>";
      }).join("") + "</div>" +
      '<div class="sp-opts">' +
      '<div class="sp-opt"><span>보기 범위</span><select data-cvf="filt" aria-label="보기 범위">' +
      K.FILTS.map(function (f) { return '<option value="' + f[0] + '"' + (S.filt === f[0] ? " selected" : "") + ">" + f[1] + "</option>"; }).join("") + "</select></div>" +
      '<div class="sp-opt"><span>소비기한·월마감</span><label class="sp-sw sm"><input type="checkbox" data-cvf="erp"' + (S.erp ? " checked" : "") + ' aria-label="소비기한·월마감 표시"><i></i></label></div>' +
      K.alarmControls() + "</div>" +
      sumHtml() +
      "</aside>";
  }

  /* ---------- 월간 ---------- */
  function pill(e, ds) {
    var timed = !e.all_day && !m.multi(e), start = m.evS(e) === ds;
    return '<button type="button" class="sp-pill c-' + E(K.categoryColor(e.color)) + (timed ? " timed" : "") + (m.isDone(e) ? " done" : "") + (e.kind === "task" ? " task" : "") +
      '" data-cv="open" data-id="' + E(e.id) + '" title="' + E(e.title + " · " + m.whenText(e)) + '">' +
      '<i class="sp-bar"></i>' + (timed && start ? '<span class="sp-time">' + u.hm(new Date(e.start_at)) + "</span>" : "") +
      (e.kind === "task" ? '<span class="sp-tk">업무</span>' : "") + '<span class="sp-tt">' + E(e.title) + "</span></button>";
  }
  function monthHtml() {
    var c = u.pd(S.cur), y = c.getFullYear(), mo = c.getMonth(), first = gridStart(y, mo), weeks = weeksOf(y, mo);
    var marks = S.erp ? m.erpMarks(first, u.add(first, weeks * 7)) : {};
    var maxP = weeks === 6 ? 2 : 3, T = u.today();
    var h = '<div class="sp-month"><div class="sp-wdrow">' + WD.map(function (w, i) { return '<span class="' + (i === 0 ? "sun" : i === 6 ? "sat" : "") + '">' + w + "</span>"; }).join("") + "</div>" +
      '<div class="sp-grid" style="grid-template-rows:repeat(' + weeks + ',minmax(0,1fr))">';
    for (var i = 0; i < weeks * 7; i++) {
      var d = u.add(first, i), ds = u.ymd(d), hol = K.HOL[ds], mk = marks[ds], evs = evsOn(ds), lu = ST.lunar ? lunar(d) : "";
      var cls = "sp-cell" + (d.getMonth() !== mo ? " out" : "") + (ds === T ? " today" : "") + (ds === S.sel ? " sel" : "") +
        (d.getDay() === 0 || hol ? " sun" : d.getDay() === 6 ? " sat" : "");
      h += '<div class="' + cls + '" data-pcp="cell" data-d="' + ds + '">' +
        '<div class="sp-ctop"><span class="sp-dn">' + d.getDate() + "</span>" +
        (hol ? '<span class="sp-hol">' + E(hol) + "</span>" : lu ? '<span class="sp-lu">' + E(lu) + "</span>" : "") +
        (mk ? '<i class="sp-mk" title="' + E((mk.exp.length ? "소비기한 " + mk.exp.length + "건 " : "") + (mk.close ? "월마감 전" : "")) + '"></i>' : "") +
        '<button type="button" class="sp-celladd" data-cv="new" data-v="' + ds + '" data-h="9" aria-label="' + E(u.longD(ds)) + ' 일정 추가" title="일정 추가">+</button></div>' +
        '<div class="sp-cpills">' + evs.slice(0, maxP).map(function (e) { return pill(e, ds); }).join("") +
        (evs.length > maxP ? '<button type="button" class="sp-more" data-pcp="day" data-d="' + ds + '">+' + (evs.length - maxP) + "개 더</button>" : "") +
        "</div></div>";
    }
    return h + "</div></div>";
  }

  /* ---------- 주·일 시간표 ---------- */
  function timegridHtml(n) {
    var base = u.pd(S.sel), start = n === 7 ? u.sow(base) : base, days = [], i, hh;
    for (i = 0; i < n; i++) days.push(u.add(start, i));
    var tpl = "64px repeat(" + n + ",minmax(0,1fr))", T = u.today();
    var h = '<div class="sp-tg">';
    h += '<div class="sp-tgh" style="grid-template-columns:' + tpl + '"><div class="sp-gut"></div>';
    days.forEach(function (d) {
      var ds = u.ymd(d), hol = K.HOL[ds];
      h += '<button type="button" class="sp-dh' + (ds === T ? " today" : "") + (ds === S.sel ? " sel" : "") + '" data-pcp="day" data-d="' + ds + '">' +
        '<span class="sp-dw' + (d.getDay() === 0 || hol ? " sun" : d.getDay() === 6 ? " sat" : "") + '">' + WD[d.getDay()] + "</span>" +
        '<span class="sp-dn2">' + d.getDate() + "</span></button>";
    });
    h += "</div>";
    h += '<div class="sp-adrow" style="grid-template-columns:' + tpl + '"><div class="sp-gut sp-adlab">종일</div>';
    days.forEach(function (d) {
      var ds = u.ymd(d), evs = evsOn(ds).filter(function (e) { return e.all_day || m.multi(e); });
      h += '<div class="sp-adcell">' + evs.map(function (e) { return pill(e, ds); }).join("") + "</div>";
    });
    h += "</div>";
    var hours = "";
    for (hh = 1; hh < 24; hh++) hours += '<div class="sp-hl" style="top:' + (hh * 60) + 'px">' + pad(hh) + ":00</div>";
    var now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes(), cols = "";
    days.forEach(function (d) {
      var ds = u.ymd(d), evs = evsOn(ds).filter(function (e) { return !e.all_day && !m.multi(e); }), slots = "";
      for (var k = 0; k < 24; k++) slots += '<div class="sp-slot" data-cv="new" data-v="' + ds + '" data-h="' + k + '"></div>';
      var blocks = evs.map(function (e) {
        var s = new Date(e.start_at), t = new Date(e.end_at);
        var top = s.getHours() * 60 + s.getMinutes();
        var bot = (u.ymd(t) === ds) ? t.getHours() * 60 + t.getMinutes() : 1440;
        var hgt = Math.max(26, bot - top);
        return '<button type="button" class="sp-block c-' + E(K.categoryColor(e.color)) + (m.isDone(e) ? " done" : "") + '" data-cv="open" data-id="' + E(e.id) + '" style="top:' + top + "px;height:" + hgt + 'px" title="' + E(e.title + " · " + m.whenText(e)) + '">' +
          "<b>" + E(e.title) + "</b><small>" + u.hm(s) + " – " + u.hm(t) + "</small></button>";
      }).join("");
      cols += '<div class="sp-tcol">' + slots + blocks + (ds === T ? '<div class="sp-now" style="top:' + nowMin + 'px"><i></i></div>' : "") + "</div>";
    });
    h += '<div class="sp-tgscroll" id="spTgScroll"><div class="sp-tgbody" style="grid-template-columns:' + tpl + '"><div class="sp-hours">' + hours + "</div>" + cols + "</div></div></div>";
    return h;
  }

  /* ---------- 년 ---------- */
  function yearHtml() {
    var y = u.pd(S.sel).getFullYear(), T = u.today(), h = '<div class="sp-year">';
    for (var mo = 0; mo < 12; mo++) {
      var first = gridStart(y, mo);
      h += '<button type="button" class="sp-ycard" data-pcp="ymonth" data-v="' + mo + '"><b>' + (mo + 1) + '월</b><div class="sp-ydays">';
      for (var i = 0; i < 42; i++) {
        var d = u.add(first, i), ds = u.ymd(d);
        h += '<span class="' + (d.getMonth() !== mo ? "out" : "") + (ds === T ? " today" : "") + (d.getDay() === 0 || K.HOL[ds] ? " sun" : d.getDay() === 6 ? " sat" : "") + '">' + d.getDate() + "</span>";
      }
      h += "</div></button>";
    }
    return h + "</div>";
  }

  /* ---------- 일정 목록 ---------- */
  function agendaHtml() {
    var c = u.pd(S.cur), first = new Date(c.getFullYear(), c.getMonth(), 1), last = new Date(c.getFullYear(), c.getMonth() + 1, 0);
    var f = u.ymd(first), l = u.ymd(last);
    var evs = (S.ev || []).filter(function (e) { return m.filtOk(e) && catOn(e.color) && matchQ(e) && m.evS(e) <= l && m.evE(e) >= f; }).sort(function (a, b) {
      var x = m.evS(a), y2 = m.evS(b);
      if (x !== y2) return x < y2 ? -1 : 1;
      return cmp(a, b);
    });
    if (!evs.length) return '<div class="sp-ag"><p class="sp-agempty">' + (S.loaded ? "이 달에 표시할 일정이 없습니다." : "불러오는 중입니다.") + "</p></div>";
    var groups = {}, order = [];
    evs.forEach(function (e) {
      var ds = m.evS(e) < f ? f : m.evS(e);
      if (!groups[ds]) { groups[ds] = []; order.push(ds); }
      groups[ds].push(e);
    });
    var h = '<div class="sp-ag">';
    order.forEach(function (ds) {
      var d = u.pd(ds), hol = K.HOL[ds];
      h += '<div class="sp-aggroup"><div class="sp-agdate"><b>' + (d.getMonth() + 1) + "월 " + d.getDate() + "일 (" + WD[d.getDay()] + ")</b>" +
        '<span>' + (hol ? E(hol) : ST.lunar ? E(lunar(d, true)) : "") + "</span></div><div class=\"sp-aglist\">";
      groups[ds].forEach(function (e) {
        h += '<button type="button" class="sp-agitem c-' + E(K.categoryColor(e.color)) + (m.isDone(e) ? " done" : "") + '" data-cv="open" data-id="' + E(e.id) + '">' +
          '<i class="sp-bar"></i><span class="sp-agt"><b>' + E(e.title) + "</b><small>" + E(m.whenText(e)) +
          (m.whoText(e) ? " · " + E(m.whoText(e)) : "") + "</small></span>" +
          (e.kind === "task" ? '<em class="sp-tk">업무</em>' : "") + "</button>";
      });
      h += "</div></div>";
    });
    return h + "</div>";
  }

  function stage() {
    if (ST.view === "week") return timegridHtml(7);
    if (ST.view === "day") return timegridHtml(1);
    if (ST.view === "year") return yearHtml();
    if (ST.view === "agenda") return agendaHtml();
    return monthHtml();
  }

  /* ---------- 겹쳐 뜨는 창 ---------- */
  function timeOpts(v) {
    var h = "";
    for (var i = 0; i < 48; i++) { var t = pad(Math.floor(i / 2)) + ":" + (i % 2 ? "30" : "00"); h += '<option value="' + t + '"' + (t === v ? " selected" : "") + ">" + t + "</option>"; }
    if (v && h.indexOf('value="' + v + '"') < 0) h = '<option value="' + v + '" selected>' + v + "</option>" + h;
    return h;
  }
  function remOpts(M) {
    return (M.all_day ? K.REMIND_D : K.REMIND_T).map(function (o) { return '<option value="' + o[0] + '"' + (String(M.remind) === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("");
  }
  function formHtml() {
    var M = S.sheet; if (!M) return "";
    var isT = M.kind === "task", others = (S.users || []).filter(function (x) { return x.id !== S.me; });
    var ttl = M.id ? (isT ? "업무공지 수정" : "일정 수정") : (isT ? "업무공지" : "일정 추가");
    var cats = K.CATS.map(function (c) {
      return '<button type="button" class="sp-cchip c-' + c[0] + '" data-cv="cat" data-v="' + c[0] + '" aria-pressed="' + (K.categoryColor(M.cat) === c[0]) + '"><i></i>' + E(c[1]) + "</button>";
    }).join("");
    var kind = M.id ? "" : '<div class="sp-kind">' + [["event", "일정 추가"], ["task", "업무공지"]].map(function (o) {
      return '<button type="button" data-cv="kind" data-v="' + o[0] + '" aria-pressed="' + (M.kind === o[0]) + '">' + o[1] + "</button>";
    }).join("") + "</div>";
    var share = isT ? "" : '<div class="sp-field sp-row2"><span class="sp-fl">공개 범위</span><div class="sp-seg">' +
      '<button type="button" data-cv="shared" data-v="0" aria-pressed="' + (!M.shared) + '">나만 보기</button>' +
      '<button type="button" data-cv="shared" data-v="1" aria-pressed="' + (!!M.shared) + '">전체 공개</button></div></div>';
    var ppl = isT ? '<div class="sp-field"><span class="sp-fl">받는 사람 <em>(여러 명 가능)</em></span><div class="sp-people">' +
      (others.length ? others.map(function (x) { return '<button type="button" class="sp-pchip" data-cv="to" data-v="' + x.id + '" aria-pressed="' + (M.to.indexOf(x.id) >= 0) + '">' + E(x.name || "이름 없음") + "</button>"; }).join("") : '<span class="sp-none">다른 사용자가 없습니다.</span>') +
      "</div></div>" : "";
    var dates = '<div class="sp-dates' + (isT ? " one" : "") + '"><div class="sp-dcol">' +
      '<input type="date" name="sd" value="' + E(M.sd) + '" aria-label="' + (isT ? "기한" : "시작일") + '">' +
      (M.all_day ? "" : isT ? '<div class="cv-task-time"><label>시작 시간<input type="time" name="st" value="' + E(M.st) + '" required></label><label>종료 시간<input type="time" name="et" value="' + E(M.et) + '" required></label></div>' : '<select name="st" aria-label="시작 시간">' + timeOpts(M.st) + "</select>") + "</div>" +
      (isT ? "" : '<span class="sp-arrow">→</span><div class="sp-dcol"><input type="date" name="ed" value="' + E(M.ed) + '" aria-label="종료일">' +
        (M.all_day ? "" : '<select name="et" aria-label="끝 시간">' + timeOpts(M.et) + "</select>") + "</div>") + "</div>";
    return '<div class="sp-back" data-cv="cancel" aria-hidden="true"></div>' +
      '<div class="sp-wrap"><form id="cvForm" class="sp-modal sp-form' + (isT ? " is-task" : "") + '" novalidate autocomplete="off">' +
      '<div class="sp-mhead"><b>' + ttl + '</b><button type="button" class="sp-x" data-cv="cancel" aria-label="닫기">' + IC.x + "</button></div>" +
      '<div class="sp-mbody">' +
      kind +
      '<div class="sp-trow"><input type="text" name="title" maxlength="200" value="' + E(M.title) + '" placeholder="' + (isT ? "업무 내용" : "제목") + '" aria-label="제목">' +
      '<button type="button" class="sp-dotbtn c-' + E(K.categoryColor(M.cat)) + '" data-pcp="colors" aria-label="색상·분류"></button></div>' +
      '<div class="sp-colors" id="spColors"' + (ST.colorOpen ? "" : " hidden") + ">" + cats + "</div>" +
      '<div class="sp-field sp-row2"><span class="sp-fl">하루 종일</span><label class="sp-sw"><input type="checkbox" name="all_day"' + (M.all_day ? " checked" : "") + ' aria-label="하루 종일"><i></i></label></div>' +
      dates +
      '<div class="sp-field sp-row2"><span class="sp-fl">미리 알림</span><select name="remind" aria-label="미리 알림">' + remOpts(M) + "</select></div>" +
      (isT ? K.alarmControls() : "") +
      share + ppl +
      '<div class="sp-field"><span class="sp-fl">메모</span><textarea name="memo" rows="3" maxlength="4000" placeholder="메모를 남겨 두세요">' + E(M.memo) + "</textarea></div>" +
      '<div class="sp-err" id="cvErr" role="alert"></div>' +
      "</div>" +
      '<div class="sp-mfoot">' + (M.id ? '<button type="button" class="sp-btn del" data-cv="del">삭제</button>' : "") +
      '<span class="grow"></span><button type="button" class="sp-btn" data-cv="cancel">취소</button>' +
      '<button type="submit" class="sp-btn prim" id="cvSave">저장</button></div>' +
      "</form></div>";
  }
  function detailHtml() {
    var e = K.findEv(S.evId) || (S.focus && S.focus.id === S.evId ? S.focus : null);
    var head = '<div class="sp-mhead"><b>일정</b><button type="button" class="sp-x" data-cv="back" aria-label="닫기">' + IC.x + "</button></div>";
    if (!e) return '<div class="sp-back" data-cv="back" aria-hidden="true"></div><div class="sp-wrap"><div class="sp-modal">' + head +
      '<div class="sp-mbody"><p class="sp-none">일정을 찾지 못했습니다. 삭제되었을 수 있습니다.</p></div></div></div>';
    var r = m.role(e), my = m.myRow(e), isT = e.kind === "task", mine = e.owner === S.me;
    var rem = e.remind_min == null ? "알림 없음" : ((e.all_day ? K.REMIND_D : K.REMIND_T).filter(function (x) { return x[0] === String(e.remind_min); })[0] || ["", e.remind_min + "분 전"])[1];
    var kind = isT ? (r === "recv" ? "받은 업무" : r === "sent" ? "보낸 업무" : "업무") : (mine ? "내 일정" : "공개 일정");
    var tos = isT ? '<div class="sp-field"><span class="sp-fl">' + (r === "recv" ? "보낸 사람 " + E(S.uname[e.owner] || "?") + " · 받는 사람" : "받는 사람") + '</span><div class="sp-tos">' + m.tos(e).map(function (t) {
      return '<span class="sp-st s-' + t.status + '">' + E(S.uname[t.user_id] || "?") + " · " + K.STN[t.status] + "</span>";
    }).join("") + "</div></div>" : "";
    return '<div class="sp-back" data-cv="back" aria-hidden="true"></div>' +
      '<div class="sp-wrap"><div class="sp-modal sp-detail c-' + E(K.categoryColor(e.color)) + '">' +
      head +
      '<div class="sp-mbody">' +
      '<div class="sp-dtitle"><i class="sp-bar"></i><h3>' + E(e.title) + "</h3>" +
      (isT ? '<em class="sp-tk">' + E(kind) + "</em>" : "") + (m.isDone(e) ? '<em class="sp-st s-done">완료</em>' : "") + "</div>" +
      '<p class="sp-dwhen">' + E(m.whenText(e)) + "</p>" +
      '<div class="sp-dtags"><span class="sp-cat2 c-' + E(K.categoryColor(e.color)) + '"><i></i>' + E(K.CATN[K.categoryColor(e.color)]) + "</span>" +
      '<span>' + E(isT ? "작성자 " + (S.uname[e.owner] || "?") : "") + "</span>" +
      '<span>' + E(rem) + "</span></div>" +
      tos +
      (e.memo ? '<div class="sp-field"><span class="sp-fl">' + (isT ? "자세한 내용" : "메모") + '</span><p class="sp-dmemo">' + E(e.memo) + "</p></div>" : "") +
      "</div>" +
      '<div class="sp-mfoot">' +
      (my ? (my.status === "done" ? '<button type="button" class="sp-btn" data-cv="status" data-v="seen">완료 취소</button>' : '<button type="button" class="sp-btn prim" data-cv="status" data-v="done">' + IC.check + "완료했어요</button>") : "") +
      (mine ? '<button type="button" class="sp-btn" data-cv="edit">수정</button><button type="button" class="sp-btn" data-cv="copy">복사</button>' +
        '<button type="button" class="sp-btn del" data-cv="del">' + (isT ? "업무 취소" : "삭제") + "</button>" : "") +
      '<span class="grow"></span><button type="button" class="sp-btn" data-cv="back">닫기</button></div>' +
      "</div></div>";
  }
  function host() {
    var h = document.getElementById("samPCHost");
    if (!h) { h = document.createElement("div"); h.id = "samPCHost"; document.body.appendChild(h); }
    return h;
  }
  // A fresh form opens centered. Re-rendering the same form preserves its offset.
  var formPos = null, formDrag = null;
  function stopFormDrag() {
    if (!formDrag) return;
    var drag = formDrag;
    formDrag = null;
    drag.handle.classList.remove("sp-moving");
    if (drag.handle.hasPointerCapture(drag.id)) drag.handle.releasePointerCapture(drag.id);
  }
  function placeForm(form, left, top) {
    var rect = form.getBoundingClientRect(), pad = 8, wrap = form.parentElement;
    formPos.left = Math.min(Math.max(pad, wrap.clientWidth - rect.width - pad), Math.max(pad, left));
    formPos.top = Math.min(Math.max(pad, wrap.clientHeight - rect.height - pad), Math.max(pad, top));
    form.style.position = "absolute";
    form.style.left = formPos.left + "px";
    form.style.top = formPos.top + "px";
  }
  var observeForm = typeof ResizeObserver === "function" ? new ResizeObserver(function () {
    var form = $("#samPCHost .sp-form");
    if (form && formPos && formPos.left != null && S.sheet === formPos.sheet) placeForm(form, formPos.left, formPos.top);
  }) : null;
  function bindFormDrag(form) {
    var handle = form.querySelector(".sp-mhead");
    if (formPos.left != null) placeForm(form, formPos.left, formPos.top);
    if (observeForm) { observeForm.observe(form); observeForm.observe(form.parentElement); }
    handle.addEventListener("pointerdown", function (ev) {
      if (ev.pointerType !== "mouse" || ev.button !== 0 || ev.target.closest("button,input,select,textarea,a,label,[contenteditable]")) return;
      var rect = form.getBoundingClientRect();
      handle.setPointerCapture(ev.pointerId);
      formDrag = { id: ev.pointerId, handle: handle, dx: ev.clientX - rect.left, dy: ev.clientY - rect.top };
      handle.classList.add("sp-moving");
      ev.preventDefault();
    });
    handle.addEventListener("pointermove", function (ev) {
      if (formDrag && ev.pointerId === formDrag.id) placeForm(form, ev.clientX - formDrag.dx, ev.clientY - formDrag.dy);
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (name) {
      handle.addEventListener(name, function (ev) { if (formDrag && ev.pointerId === formDrag.id) stopFormDrag(); });
    });
  }
  function renderModal(forceForm) {
    var h = host();
    // A background calendar refresh must not replace the live form or interrupt pointer capture.
    if (!forceForm && pc() && S.page === "cal" && S.scr === "form" && S.sheet &&
        formPos && formPos.sheet === S.sheet && $(".sp-form", h)) return;
    stopFormDrag(); if (observeForm) observeForm.disconnect();
    if (!pc() || S.page !== "cal") { h.innerHTML = ""; formPos = null; return; }
    var html = "";
    if (S.scr === "form" && S.sheet) html = formHtml();
    else if (S.scr === "ev") html = detailHtml();
    h.innerHTML = html;
    h.classList.toggle("dark", ST.dark);
    var form = $(".sp-form", h);
    if (form) {
      if (!formPos || formPos.sheet !== S.sheet) formPos = { sheet: S.sheet };
      bindFormDrag(form);
    } else formPos = null;
  }

  /* ---------- 화면 ---------- */
  function shell() {
    return '<div class="sampc' + (ST.dark ? " dark" : "") + (sideOpen() ? "" : " side-off") + '" id="samPC">' +
      header() +
      '<div class="cv-calendar-legend" role="group" aria-label="일정 색상 안내">' +
      K.CATS.map(function (c) { return '<span class="c-' + E(c[0]) + '"><i aria-hidden="true"></i>' + E(c[1]) + '</span>'; }).join("") +
      '</div>' +
      '<div class="sp-body">' + side() + '<div class="sp-main"><div class="sp-stage" id="spStage">' + stage() + "</div></div></div></div>";
  }
  function syncView() {
    var v = ST.view === "week" ? "week" : ST.view === "day" ? "day" : "month";
    if (S.view !== v) S.view = v;
    /* 주·일 보기는 선택한 날이 들어 있는 주·날을 불러옵니다 (월 보기에서는 S.cur 이 그 달 아무 날) */
    if ((v === "week" || v === "day") && S.cur !== S.sel) S.cur = S.sel;
  }
  function afterStage() {
    var sc = $("#spTgScroll");
    if (!sc) return;
    sc.scrollTop = ST.tg || 480;
    if (!sc.__sp) { sc.__sp = 1; sc.addEventListener("scroll", function () { ST.tg = sc.scrollTop; }, { passive: true }); }
  }
  function measure(main) {
    try {
      window.scrollTo(0, 0);
      var top = main.getBoundingClientRect().top;
      document.documentElement.style.setProperty("--sampc-h", Math.max(420, window.innerHeight - top) + "px");
    } catch (e) {}
  }
  function render(forceForm) {
    if (!pc() || S.page !== "cal") { off(); return; }
    var main = document.getElementById("main"); if (!main) return;
    if (window.ERPSam && ERPSam.off) { try { ERPSam.off(); } catch (e) {} }
    syncView();
    document.body.classList.add("sampc-on");
    document.documentElement.classList.add("sampc-on");
    measure(main);
    main.innerHTML = shell();
    var st = $("#spStage");
    if (st) st.addEventListener("wheel", onWheel, { passive: false });
    afterStage();
    renderModal(forceForm);
  }
  function off() {
    stopFormDrag(); if (observeForm) observeForm.disconnect(); formPos = null;
    document.body.classList.remove("sampc-on");
    document.documentElement.classList.remove("sampc-on");
    var h = document.getElementById("samPCHost"); if (h) h.innerHTML = "";
    try { document.documentElement.style.removeProperty("--sampc-h"); } catch (e) {}
  }

  /* ---------- 달 이동 ---------- */
  function setDate(dt) {
    dt = clampD(dt);
    S.sel = u.ymd(dt);
    S.cur = (ST.view === "month" || ST.view === "agenda") ? u.ymd(new Date(dt.getFullYear(), dt.getMonth(), 1)) : S.sel;
    K.render("cal");
  }
  function stepMonth(dir) { setDate(shiftMonth(S.sel, dir)); }
  function nav(dir) {
    var d = u.pd(S.sel);
    if (ST.view === "week") { setDate(u.add(d, 7 * dir)); return; }
    if (ST.view === "day") { setDate(u.add(d, dir)); return; }
    if (ST.view === "year") { setDate(shiftMonth(S.sel, 12 * dir)); return; }
    stepMonth(dir);
  }

  /* ---------- 마우스 휠로 달 넘기기 ---------- */
  function scrollable(t, stop) {
    for (var n = t; n && n !== stop; n = n.parentElement) {
      var cs;
      try { cs = getComputedStyle(n); } catch (e) { continue; }
      if ((cs.overflowY === "auto" || cs.overflowY === "scroll") && n.scrollHeight > n.clientHeight + 2) return true;
    }
    return false;
  }
  function onWheel(ev) {
    if (ST.view !== "month") return;                    /* 월간 보기에서만 달을 넘깁니다 */
    if (ev.ctrlKey || ev.metaKey) return;               /* 확대·축소는 그대로 */
    if (Math.abs(ev.deltaY) <= Math.abs(ev.deltaX)) return;
    if (!ev.deltaY) return;
    if (scrollable(ev.target, ev.currentTarget)) return; /* 안에서 스크롤할 곳은 건드리지 않습니다 */
    ev.preventDefault();
    var now = Date.now(), gap = now - ST.lastWheel;
    ST.lastWheel = now;
    if (gap < 170) return;                               /* 한 번에 이어지는 휠은 한 달만 */
    if (now < ST.wheelLock) return;
    ST.wheelLock = now + 340;
    stepMonth(ev.deltaY > 0 ? 1 : -1);
  }

  /* ---------- 누르기 ---------- */
  document.addEventListener("click", function (ev) {
    var t = ev.target; if (!t || !t.closest) return;
    var a = t.closest("[data-pcp]"); if (!a) return;
    if (!a.closest("#samPC") && !a.closest("#samPCHost")) return;
    var k = a.getAttribute("data-pcp"), v = a.getAttribute("data-v");
    if (k === "side") { ST.side = !sideOpen(); ls(LS.side, ST.side ? "1" : "0"); render(); }
    else if (k === "prev") nav(-1);
    else if (k === "next") nav(1);
    else if (k === "view") {
      if (ST.view === v) return;
      ST.view = v; ls(LS.view, v);
      K.render("cal");
    }
    else if (k === "lunar") { ST.lunar = !ST.lunar; ls(LS.lunar, ST.lunar ? "1" : "0"); render(); }
    else if (k === "dark") { ST.dark = !ST.dark; ls(LS.dark, ST.dark ? "1" : "0"); render(); }
    else if (k === "cat") {
      var c = v; if (catOn(c)) ST.cats[c] = false; else delete ST.cats[c];
      ls(LS.cats, JSON.stringify(ST.cats)); render();
    }
    else if (k === "colors") {
      ST.colorOpen = !ST.colorOpen;
      var row = $("#spColors"); if (row) row.hidden = !ST.colorOpen;
    }
    else if (k === "miniday") {
      S.sel = v;
      if (v.slice(0, 7) !== S.cur.slice(0, 7)) { setDate(u.pd(v)); return; }
      render();
    }
    else if (k === "cell" || k === "day") {
      if (k === "cell" && t.closest("[data-cv]")) return;
      var ds = a.getAttribute("data-d") || v; if (!ds) return;
      if (ST.view !== "month" || ds.slice(0, 7) !== S.cur.slice(0, 7)) { setDate(u.pd(ds)); return; }
      S.sel = ds; render();
    }
    else if (k === "ymonth") {
      var y = u.pd(S.sel).getFullYear(), sel = u.pd(S.sel);
      ST.view = "month"; ls(LS.view, "month");
      setDate(new Date(y, +v, Math.min(sel.getDate(), dim(y, +v))));
    }
  });
  document.addEventListener("click", function (ev) {
    var t = ev.target; if (!t || !t.closest) return;
    var c = t.closest("#samPCHost [data-cv=\"cat\"]"); if (!c) return;
    var dot = document.querySelector("#samPCHost .sp-dotbtn");
    if (dot) dot.className = "sp-dotbtn c-" + c.getAttribute("data-v");
  });
  document.addEventListener("input", function (ev) {
    var t = ev.target; if (!t || t.id !== "spQ") return;
    ST.q = t.value;
    clearTimeout(ST.qT);
    ST.qT = setTimeout(function () {
      var st = $("#spStage"); if (st) st.innerHTML = stage();
      var sum = $("#spSum"); if (sum) sum.innerHTML = sumHtml();
      afterStage();
    }, 150);
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target; if (!pc() || !t || !t.form || t.form.id !== "cvForm") return;
    if (t.name !== "sd" && t.name !== "ed") return;
    var v = String(t.value || ""); if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
    S.sel = v;
    S.cur = (ST.view === "month" || ST.view === "agenda") ? v.slice(0, 7) + "-01" : v;
  });
  document.addEventListener("dblclick", function (ev) {
    var t = ev.target; if (!t || !t.closest) return;
    var c = t.closest('#samPC [data-pcp="cell"]'); if (!c) return;
    var b = c.querySelector(".sp-celladd"); if (b) b.click();
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Escape") return;
    if (!pc() || S.page !== "cal" || !S.scr) return;
    var b = document.querySelector('#samPCHost [data-cv="cancel"]') || document.querySelector('#samPCHost [data-cv="back"]');
    if (b) { ev.preventDefault(); b.click(); }
  });

  /* ---------- cal.js·calui.js 화면 함수에 끼워 넣기 ---------- */
  if (K.ui) {
    var cal0 = K.ui.cal, form0 = K.ui.form;
    if (typeof cal0 === "function" && !cal0.__sp) {
      var wc = function () { if (pc() && S.page === "cal") { render(); return; } off(); return cal0.apply(this, arguments); };
      wc.__sp = 1; K.ui.cal = wc;
    }
    if (typeof form0 === "function" && !form0.__sp) {
      var wf = function () { if (pc() && S.page === "cal") { render(true); return; } return form0.apply(this, arguments); };
      wf.__sp = 1; K.ui.form = wf;
    }
  }
  var leave0 = K.leave;
  if (typeof leave0 === "function" && !leave0.__sp) {
    var wl = function () { off(); return leave0.apply(this, arguments); };
    wl.__sp = 1; K.leave = wl;
  }

  var rz = 0;
  window.addEventListener("resize", function () {
    clearTimeout(rz);
    rz = setTimeout(function () { if (S.page === "cal") render(); }, 180);
  });

  window.ERPSamPC = { on: pc, month: render, render: render, off: off };
})();
