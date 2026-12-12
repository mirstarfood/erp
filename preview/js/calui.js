/* MirstarFood ERP 캘린더 화면 (일정관리, 업무공유). 로직은 cal.js.
   1안(js/calui.js)과 2안(b/js/calui.js)은 같은 파일이고, 각 화면의 부품을 씁니다:
   1안은 ph·b1·dc·ctabs·seg2, 2안(body.skin-b)은 bb·bs·표. 색과 선은 각 앱의 cal.css.
   일정관리는 팝업·시트 없이 전체 화면으로 바뀝니다: 월(주) 보기 → 날짜 누르면 그날 일정 화면,
   일정 누르면 상세 화면, 등록·수정도 별도 화면. 저장·취소하면 이전 화면으로 돌아갑니다 (S.scr, S.stack).
   업무공유·대시보드는 예전처럼 옆 카드(PC)·시트(휴대폰)를 씁니다. */
(function () {
  "use strict";
  var K = window.ERPCal, S = K.S, u = K.u, m = K.m, E = u.esc;
  function $(s) { return document.querySelector(s); }
  function B2() { return document.body && document.body.classList.contains("skin-b"); }
  function ic(d) { return '<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var I = {
    prev: ic("M15 6l-6 6 6 6"), next: ic("M9 6l6 6-6 6"), plus: ic("M12 5v14M5 12h14"), send: ic("M4 12l16-8-6 16-2.5-6.5z"),
    bell: ic("M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"), filt: ic("M4 6h16M7 12h10M10 18h4"), search: ic("M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4"),
    check: ic("M5 12.5l4.5 4.5L19 7.5"), x: ic("M6 6l12 12M18 6L6 18"), day: ic("M4 5h16v15H4zM4 10h16M9 14h6"), back: ic("M15 6l-6 6 6 6")
  };
  /* ---------- 앱별 부품 ---------- */
  function bt(k) { return (B2() ? { b: "bb", p: "bb pr", sm: "bb sm", psm: "bb pr sm", ic: "bb ic", d: "bb danger", dsm: "bb danger sm" } : { b: "b1", p: "b1 p", sm: "b1 sm", psm: "b1 p sm", ic: "b1 ic", d: "b1 danger", dsm: "b1 danger sm" })[k]; }
  function head(title, sub, acts) {
    if (B2()) return '<div class="cvb-head"><p>' + sub + '</p><div class="cvb-acts">' + acts + "</div></div>";
    return ph(title, sub, acts);
  }
  function sec(title, right, body, cls, id) {
    if (B2()) return '<section class="bs ' + (cls || "") + '"' + (id ? ' id="' + id + '"' : "") + '><div class="bs-h"><h2><i aria-hidden="true"></i>' + title + "</h2>" + (right || "") + '</div><div class="bs-b">' + body + "</div></section>";
    return '<section class="dc ' + (cls || "") + '"' + (id ? ' id="' + id + '"' : "") + '><div class="dh"><h2>' + title + "</h2>" + (right || "") + "</div>" + body + "</section>";
  }
  function seg(k, opts, cur, cls) { return '<div class="' + (B2() ? "cvb-seg" : "seg2") + " " + (cls || "") + '" role="group">' + opts.map(function (o) { return '<button type="button" data-cv="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(cur) === String(o[0])) + '">' + o[1] + "</button>"; }).join("") + "</div>"; }
  function phone() { return window.matchMedia(document.body && document.body.classList.contains("skin-b") ? "(max-width:859px)" : "(max-width:759px)").matches; }
  function empty(t) { return '<p class="' + (B2() ? "bempty" : "dempty") + '">' + t + "</p>"; }
  function stChip(s) { return s ? '<span class="cv-st s-' + s + '">' + K.STN[s] + "</span>" : ""; }
  function catTag(c) { return '<span class="cv-cat c-' + E(c) + '"><i></i>' + E(K.CATN[c] || "일반") + "</span>"; }
  function pushBar() {
    var s = K.pushState();
    if (s === "on" || (s !== "off" && localStorage.getItem("erp.cv.pushhide") === "1")) return "";
    return '<div class="cv-note n-' + s + '">' + I.bell + "<span>" + K.PUSHMSG[s] + "</span>" +
      (s === "off" ? '<button type="button" class="' + bt("psm") + '" data-cv="push-on">알림 켜기</button>' : '<button type="button" class="' + bt("sm") + '" data-cv="push-hide">닫기</button>') + "</div>";
  }
  function testBtn() { return K.pushState() === "on" ? '<button type="button" class="' + bt("b") + '" data-cv="push-test">' + I.bell + "알림 테스트</button>" : ""; }
  /* 화면에서 쓸 수 있는 높이: 요소 위치부터 화면 아래(휴대폰 하단 메뉴 제외)까지 */
  function availH(el, extra) {
    var top = el.getBoundingClientRect().top, tb = document.querySelector(".tabbar"), bottom = 14;
    if (tb && getComputedStyle(tb).display !== "none" && getComputedStyle(tb).position === "fixed") bottom += tb.offsetHeight;
    return Math.max(260, window.innerHeight - top - bottom - (extra || 0));
  }

  /* 한 줄 일정 (목록, 주간, 대시보드, 카드 공용) */
  function item(e, d, full) {
    var r = m.role(e), sst = m.statusOf(e), done = m.isDone(e), who = m.whoText(e);
    var act = r === "recv" && !done ? '<button type="button" class="' + bt("sm") + ' cv-done" data-cv="status" data-v="done" data-id="' + e.id + '">' + I.check + "완료</button>" : "";
    var memo = e.memo ? (full ? '<span class="cv-memo">' + E(e.memo) + "</span>" : '<span class="cv-memo1">' + E(e.memo.split("\n")[0]) + "</span>") : "";
    return '<div class="cv-item c-' + E(e.color) + (done ? " is-done" : "") + (r === "recv" && sst === "new" ? " is-new" : "") + '" role="button" tabindex="0" data-cv="open" data-id="' + e.id + '">' +
      '<i class="cv-bar2"></i><span class="cv-it"><span class="cv-t1">' + (e.kind === "task" ? '<span class="cv-tk">' + (r === "recv" ? "받은 업무" : "보낸 업무") + "</span>" : "") + "<b>" + E(e.title) + "</b></span>" +
      "<small>" + E(m.timeOn(e, d)) + (who ? " · " + E(who) : "") + "</small>" + memo + "</span>" +
      '<span class="cv-ia">' + (e.kind === "task" ? stChip(sst) : "") + act + "</span></div>";
  }
  function erpBlock(d, big) {
    if (!S.erp) return "";
    var x = m.erpDay(d), h = "", lim = big ? 40 : 6;
    if (x.exp.length) h += '<div class="cv-erp"><b>소비기한 되는 재고 ' + x.exp.length + "건</b>" + x.exp.slice(0, lim).map(function (L) {
      var q = typeof totOf === "function" ? totOf(L.id) : 0;
      return '<a href="#stock" class="cv-erpr"><span>' + E(L.n) + (L.o ? " · " + E(L.o) : "") + (L.v ? " · " + E(L.v) : "") + "</span><em>" + (typeof kg === "function" ? kg(q) : q) + " " + E(typeof unitOf === "function" ? unitOf(L) : "kg") + "</em></a>";
    }).join("") + (x.exp.length > lim ? "<small>외 " + (x.exp.length - lim) + "건</small>" : "") + "</div>";
    if (x.close) h += '<div class="cv-erp"><b>' + (+x.close.slice(5)) + '월 마감 전</b><a href="#report" class="cv-erpr"><span>분석·마감에서 이달 마감하기</span></a></div>';
    if (big) h += '<div class="cv-erp gray"><b>이날 입출고</b><a href="#ledger" class="cv-erpr"><span>입고 ' + x.tin + "건 · 출고 " + x.tout + "건</span><em>입출고 내역</em></a></div>";
    return h;
  }
  function quick(d) { return '<form id="cvQuick" class="cv-quick" data-d="' + d + '" autocomplete="off"><input type="text" class="' + (B2() ? "bi" : "") + '" name="q" placeholder="빠른 추가: 제목 쓰고 Enter (이날 종일 일정)" aria-label="빠른 추가"></form>'; }
  function dayList(d, full) {
    var evs = m.dayEvents(d);
    return evs.length ? '<div class="cv-list">' + evs.map(function (e) { return item(e, d, full); }).join("") + "</div>" : empty(S.loaded ? "일정이 없습니다." : "불러오는 중입니다.");
  }
  function dayTitle(d) { var hol = K.HOL[d]; return E(u.longD(d, true)) + (hol ? ' <span class="cv-hol">' + E(hol) + "</span>" : "") + (d === u.today() ? ' <span class="cv-td">오늘</span>' : ""); }

  /* ---------- 월 ---------- */
  function monthHtml(rowH) {
    var rg = m.range(), T = u.today(), curM = S.cur.slice(0, 7), ph2 = phone();
    var headH = ph2 ? 24 : 28, moreH = ph2 ? 15 : 20, laneH = ph2 ? 17 : 23, gap = ph2 ? 1 : 2;
    var maxL = Math.max(1, Math.floor((rowH - headH - moreH - 4) / (laneH + gap)));
    var marks = m.erpMarks(rg[0], rg[1]);
    var h = '<div class="cv-month"><div class="cv-wh">' + K.WD.map(function (w, i) { return '<span class="' + (i === 0 ? "is-sun" : i === 6 ? "is-sat" : "") + '">' + w + "</span>"; }).join("") + "</div>";
    for (var ws = new Date(rg[0]); ws < rg[1]; ws = u.add(ws, 7)) {
      var L = m.weekLanes(ws, maxL);
      var row = '<div class="cv-wk" style="height:' + rowH + "px;grid-template-rows:" + headH + "px repeat(" + maxL + "," + laneH + "px) " + moreH + 'px 1fr">';
      for (var i = 0; i < 7; i++) {
        var d = u.ymd(u.add(ws, i)), dd = u.pd(d), hol = K.HOL[d], mk = marks[d];
        var cls = "cv-d" + (d.slice(0, 7) !== curM ? " is-out" : "") + (d === T ? " is-today" : "") + (d === S.sel ? " is-sel" : "") + (dd.getDay() === 0 || hol ? " is-sun" : dd.getDay() === 6 ? " is-sat" : "") + (mk ? " has-mk" : "");
        row += '<button type="button" class="' + cls + '" style="grid-column:' + (i + 1) + '" data-cv="day" data-v="' + d + '" aria-label="' + E(u.longD(d)) + '"><span class="cv-dh"><b>' + dd.getDate() + "</b>" + (hol ? "<em>" + E(hol) + "</em>" : "") +
          (mk ? '<span class="cv-mk" title="' + (mk.exp.length ? "소비기한 되는 재고 " + mk.exp.length + "건" : "") + (mk.close ? " 월마감 전" : "") + '">' + (mk.exp.length ? "소비기한 " + mk.exp.length : "마감") + "</span>" : "") + "</span></button>";
      }
      L.bars.forEach(function (b) {
        var e = b.e, timed = !e.all_day && !m.multi(e), r = m.role(e);
        row += '<button type="button" class="cv-ev c-' + E(e.color) + (timed ? " is-timed" : "") + (b.cl ? " is-cl" : "") + (b.cr ? " is-cr" : "") + (m.isDone(e) ? " is-done" : "") + (r === "recv" && m.statusOf(e) === "new" ? " is-new" : "") + '" style="grid-column:' + (b.s + 1) + " / span " + b.n + ";grid-row:" + (b.lane + 2) + '" data-cv="open" data-id="' + e.id + '" title="' + E(e.title + " · " + m.whenText(e)) + '">' +
          (timed ? '<i></i><span class="cv-tm">' + u.hm(new Date(e.start_at)) + "</span>" : "") + (e.kind === "task" ? '<span class="cv-tk">업무</span>' : "") + "<span>" + E(e.title) + "</span></button>";
      });
      L.more.forEach(function (n, k) { if (n) { var d2 = u.ymd(u.add(ws, k)); row += '<button type="button" class="cv-more" style="grid-column:' + (k + 1) + ";grid-row:" + (maxL + 2) + '" data-cv="day" data-v="' + d2 + '">+' + n + (ph2 ? "" : "개 더") + "</button>"; } });
      h += row + "</div>";
    }
    return h + "</div>";
  }
  /* ---------- 주 (주간 업무표, 화면 높이만큼) ---------- */
  function weekHtml() {
    var rg = m.range(), T = u.today(), h = '<div class="cv-week" id="cvWeek">';
    for (var i = 0; i < 7; i++) {
      var d = u.ymd(u.add(rg[0], i)), dd = u.pd(d), hol = K.HOL[d], evs = m.dayEvents(d), x = S.erp ? m.erpDay(d) : null;
      h += '<section class="cv-wc' + (d === T ? " is-today" : "") + (d === S.sel ? " is-sel" : "") + (dd.getDay() === 0 || hol ? " is-sun" : dd.getDay() === 6 ? " is-sat" : "") + '">' +
        '<button type="button" class="cv-wch" data-cv="dayview" data-v="' + d + '" title="이 날 크게 보기"><b>' + dd.getDate() + "</b><span>" + K.WD[dd.getDay()] + "요일</span>" + (hol ? "<em>" + E(hol) + "</em>" : "") + (evs.length ? '<i class="cv-wn">' + evs.length + "</i>" : "") + "</button>" +
        '<div class="cv-wl">' + evs.map(function (e) { return item(e, d, false); }).join("") +
        (x && x.exp.length ? '<a class="cv-wmk" href="#stock">소비기한 되는 재고 ' + x.exp.length + "건</a>" : "") + (x && x.close ? '<a class="cv-wmk" href="#report">' + (+x.close.slice(5)) + "월 마감 전</a>" : "") +
        '<button type="button" class="cv-wfill needs-write" data-cv="new" data-v="' + d + '" aria-label="' + E(u.longD(d)) + ' 일정 추가"><span>' + I.plus + "추가</span></button></div></section>";
    }
    return h + "</div>";
  }
  /* ---------- 일 (그날 일정 화면) ---------- */
  function lbl(k, v) { return '<span class="cv-k">' + k + "</span><b>" + E(v || "-") + "</b>"; }
  function whoCell(e) {
    var r = m.role(e);
    if (e.kind === "task") return r === "recv" ? lbl("보낸 사람", S.uname[e.owner] || "?") : lbl("받는 사람", m.names(m.tos(e).map(function (t) { return t.user_id; })));
    return lbl("작성자", S.uname[e.owner] || (e.owner === S.me ? "나" : "?"));
  }
  function stCell(e) {
    var r = m.role(e);
    if (e.kind !== "task") return '<span class="cv-na">' + (r === "mine" ? (e.shared ? "전체 공개" : "나만 보기") : "공개 일정") + "</span>";
    if (r === "recv") return stChip(m.myRow(e).status);
    return m.tos(e).map(function (t) { return '<span class="cv-st s-' + t.status + '">' + E(S.uname[t.user_id] || "?") + " · " + K.STN[t.status] + "</span>"; }).join("");
  }
  function actCell2(e) {
    var r = m.role(e), h = "";
    if (r === "recv" && !m.isDone(e)) h += '<button type="button" class="' + bt("psm") + ' cv-done" data-cv="status" data-v="done" data-id="' + e.id + '">' + I.check + "완료</button>";
    if (e.owner === S.me) h += '<button type="button" class="' + bt("sm") + ' needs-write" data-cv="edit" data-id="' + e.id + '">수정</button>';
    return h;
  }
  function dayRow(e, d) {
    var r = m.role(e);
    return '<div class="cv-dtr c-' + E(e.color) + (m.isDone(e) ? " is-done" : "") + (r === "recv" && m.statusOf(e) === "new" ? " is-new" : "") + '" role="button" tabindex="0" data-cv="open" data-id="' + e.id + '">' +
      '<span class="cv-c-tm">' + E(m.timeOn(e, d)) + "</span>" +
      '<span class="cv-c-cat">' + catTag(e.color) + "</span>" +
      '<span class="cv-c-tt"><span class="cv-t1">' + (e.kind === "task" ? '<span class="cv-tk">' + (r === "recv" ? "받은 업무" : "보낸 업무") + "</span>" : "") + "<b>" + E(e.title) + "</b></span>" + (e.memo ? '<small>' + E(e.memo) + "</small>" : "") + "</span>" +
      '<span class="cv-c-who">' + whoCell(e) + "</span>" +
      '<span class="cv-c-st">' + stCell(e) + "</span>" +
      '<span class="cv-c-act">' + actCell2(e) + "</span></div>";
  }
  function dayTable(title, arr, d, none) {
    return '<section class="cv-dsec2"><h3>' + title + "<span>" + arr.length + "건</span></h3>" +
      (arr.length ? '<div class="cv-dt"><div class="cv-dth"><span>시간</span><span>분류</span><span>업무 내용</span><span>담당자</span><span>확인 상태</span><span>관리</span></div>' + arr.map(function (e) { return dayRow(e, d); }).join("") + "</div>" : '<p class="cv-dnone">' + none + "</p>") + "</section>";
  }
  function dayHtml() {
    var d = S.sel, evs = m.dayEvents(d), allD = evs.filter(function (e) { return e.all_day || m.timeOn(e, d) === "종일"; }), timed = evs.filter(function (e) { return allD.indexOf(e) < 0; });
    var openRecv = (S.tloaded ? S.recv : S.ev).filter(function (e) { return m.role(e) === "recv" && !m.isDone(e); }).sort(function (a, b) { return a.start_at < b.start_at ? -1 : 1; });
    var main = '<div class="cv-dmain" id="cvDayMain"><div class="cv-day-summary"><h3>당일 일정<span>' + (S.loaded ? evs.length + "건" : "불러오는 중") + "</span></h3>" + quick(d) + "</div>" +
      (S.loaded ? dayTable("종일 일정", allD, d, "종일 일정이 없습니다.") + dayTable("시간 지정 일정", timed, d, "시간을 정한 일정이 없습니다.") : empty("불러오는 중입니다.")) + "</div>";
    var side = '<aside class="cv-dside">' +
      sec("이날 재고·입출고", "", erpBlock(d, true) || empty("소비기한·월마감 표시를 켜면 보입니다."), "cv-dbox") +
      sec("처리할 받은 업무", "", openRecv.length ? '<div class="cv-list">' + openRecv.slice(0, 8).map(function (e) { return item(e, m.evS(e), false); }).join("") + "</div>" : empty("처리할 받은 업무가 없습니다."), "cv-dbox") + "</aside>";
    return '<div class="cv-dayv">' + main + side + "</div>";
  }
  function dayBar(filt) {
    var d = S.sel, hol = K.HOL[d];
    return '<div class="cv-tb cv-dbar"><div class="cv-nav"><button type="button" class="' + bt("ic") + '" data-cv="prev" aria-label="이전 날짜">' + I.prev + '</button>' +
      '<h2 class="cv-ttl">' + E(u.longD(d)) + (hol ? ' <span class="cv-hol">' + E(hol) + "</span>" : "") + (d === u.today() ? ' <span class="cv-td">오늘</span>' : "") + "</h2>" +
      '<button type="button" class="' + bt("ic") + '" data-cv="next" aria-label="다음 날짜">' + I.next + "</button></div>" +
      '<div class="cv-dbtn"><button type="button" class="' + bt("b") + '" data-cv="today">오늘</button><button type="button" class="' + bt("b") + '" data-cv="view" data-v="month">' + I.day + "월 보기</button></div>" +
      filt + '<div class="cv-dadd"><button type="button" class="' + bt("b") + ' needs-write" data-cv="newtask" data-v="' + d + '">' + I.send + '업무 전달</button><button type="button" class="' + bt("p") + ' needs-write" data-cv="new" data-v="' + d + '">' + I.plus + "일정 등록</button></div></div>";
  }
  function title() {
    var c = u.pd(S.cur);
    if (S.view === "month") return c.getFullYear() + "년 " + (c.getMonth() + 1) + "월";
    if (S.view === "week") { var a = u.sow(c), b = u.add(a, 6); return a.getFullYear() + "년 " + (a.getMonth() + 1) + "월 " + a.getDate() + "일 ~ " + (b.getMonth() !== a.getMonth() ? (b.getMonth() + 1) + "월 " : "") + b.getDate() + "일"; }
    return u.longD(S.cur);
  }
  function legend() {
    return '<div class="cv-leg" id="cvLeg">' + K.CATS.map(function (c) { return '<span class="c-' + c[0] + '"><i></i>' + c[1] + "</span>"; }).join("") +
      '<label class="' + (B2() ? "bck" : "chk2") + '"><input type="checkbox" data-cvf="erp"' + (S.erp ? " checked" : "") + ">소비기한·월마감 표시</label></div>";
  }

  /* CGPT: 2026-12-01 reference layout. Calendar selection is presentation-only. */
  var refStats = null, refStatsTimer = 0;
  function refMetric(icon, label, id, n, notice) {
    return '<div class="cv-ref-metric" title="' + E(label === "할 일" ? "완료하지 않은 받은 업무" : label === "알림" ? "읽지 않은 알림" : "오늘 일정 및 업무") + '">' + icon + '<span>' + label + '</span><strong id="' + id + '"' + (notice ? ' data-cl-badge' : '') + '>' + E(n) + '</strong></div>';
  }
  function refPaintStats(D) {
    if (D) refStats = { today:D.today, total:D.evs.length, open:D.open };
    if (!refStats || refStats.today !== u.today()) return;
    var n = $("#cvRefToday"), q = $("#cvRefTodo");
    if (n) n.textContent = refStats.total;
    if (q) q.textContent = refStats.open;
  }
  function refRefreshStats() {
    if (!S.me) return;
    clearTimeout(refStatsTimer);
    refStatsTimer = setTimeout(function () { if (S.page === "cal" && S.view === "month" && !S.scr) K.home(); }, 180);
  }
  function referenceMonth(main) {
    var d = S.sel, today = u.today(), rg = m.range(), cm = S.cur.slice(0,7), evs = m.dayEvents(d);
    var stats = refStats && refStats.today === today ? refStats : null;
    var keepY = window.scrollY;
    var metrics = refMetric(I.day,"오늘의 업무","cvRefToday",stats ? stats.total : "—",false) +
      refMetric(ic("M4 5h16v15H4zM7 11l4 4 8-9"),"할 일","cvRefTodo",stats ? stats.open : "—",false) +
      refMetric(I.bell,"알림","cvRefNotice",S.unread > 99 ? "99+" : S.unread,true);
    var nav = '<div class="cv-ref-nav"><button type="button" class="' + bt("ic") + '" data-cv="prev" aria-label="이전 달">' + I.prev + '</button><h2>' + E(title()) + '</h2><div><button type="button" class="' + bt("b") + '" data-cv="today">오늘</button><button type="button" class="' + bt("ic") + '" data-cv="next" aria-label="다음 달">' + I.next + '</button></div></div>';
    var grid = '<div class="cv-ref-weekdays">' + K.WD.map(function(w){return '<span>'+w+'</span>';}).join("") + '</div><div class="cv-ref-grid" role="group" aria-label="월간 달력">';
    var marks = m.erpMarks(rg[0],rg[1]);
    for (var i=0;i<42;i++) {
      var date = u.ymd(u.add(rg[0],i)), dd = u.pd(date), hol = K.HOL[date], mk = marks[date], es = m.dayEvents(date);
      var cls = "cv-ref-cell" + (date.slice(0,7)!==cm ? " is-out" : "") + (date===d ? " is-sel" : "") + (date===today ? " is-today" : "") + (es.length ? " has-events" : "");
      grid += '<div class="' + cls + '"><button type="button" class="cv-ref-date" data-cv="monthpick" data-v="' + date + '" aria-pressed="' + (date===d) + '" aria-label="' + E(u.longD(date) + (es.length ? ", 일정 "+es.length+"건" : "")) + '"><b>' + dd.getDate() + '</b>' + (hol ? '<small class="cv-ref-holiday">' + E(hol) + '</small>' : "") + (mk ? '<small class="cv-ref-mark">' + (mk.exp.length ? "소비기한 "+mk.exp.length : "마감") + '</small>' : "") + '</button>';
      if (es.length) grid += '<button type="button" class="cv-ref-event c-' + E(es[0].color) + '" data-cv="open" data-id="' + E(es[0].id) + '" title="' + E(es[0].title) + '"><i></i><span>' + E(es[0].title) + '</span>' + (es.length>1 ? '<small>+'+(es.length-1)+'</small>' : "") + '</button>';
      grid += '</div>';
    }
    grid += '</div>';
    var list = !S.loaded ? '<div class="cv-ref-empty"><b>불러오는 중입니다.</b></div>' : evs.length ? '<div class="cv-ref-list">' + evs.map(function(e){return dayRow(e,d);}).join("") + '</div>' :
      '<div class="cv-ref-empty">' + I.day + '<b>등록된 업무가 없습니다.</b><span>업무를 등록하면 이곳에서 확인할 수 있습니다.</span></div>';
    var filter = '<select data-cvf="filt" class="' + (B2() ? "bsel" : "") + '" aria-label="보기 범위">' + K.FILTS.map(function(f){return '<option value="'+f[0]+'"'+(S.filt===f[0]?' selected':'')+'>'+f[1]+'</option>';}).join("") + '</select>';
    main.innerHTML = '<div class="cv cv-cal cv-ref cv-v-month"><header class="cv-ref-header"><div class="cv-ref-heading"><div><h1>캘린더</h1><button type="button" class="' + bt("p") + ' needs-write cv-ref-register" data-cv="new" data-v="' + d + '">' + I.plus + '업무 등록</button></div><p>개인 일정 및 팀 업무를 한곳에서 관리합니다.</p></div><div class="cv-ref-metrics">' + metrics + '</div></header>' +
      '<div class="cv-ref-tabs">' + seg("view",[["day","일간"],["week","주간"],["month","월간"]],S.view,"cv-ref-seg") + '</div>' + pushBar() +
      '<section class="cv-ref-calendar">' + nav + grid + '</section><section class="cv-ref-panel"><div class="cv-ref-panelhead"><h2>' + E(d) + '</h2><span>' + (S.loaded ? "업무 " + evs.length + "건" : "조회 중") + '</span></div>' + list + '</section>' +
      '<div class="cv-ref-extra"><div class="cv-ref-tools"><button type="button" class="' + bt("b") + ' needs-write" data-cv="newtask" data-v="' + d + '">' + I.send + '업무 전달</button>' + testBtn() + filter + '</div>' + legend() + '</div>' +
      (S.erp ? '<div class="cv-ref-erp">' + (erpBlock(d,false)||"") + '</div>' : "") + '</div>';
    if (Math.abs(window.scrollY-keepY)>2) window.scrollTo(0,keepY);
    refRefreshStats();
  }
  document.addEventListener("click",function(ev){
    var a = ev.target && ev.target.closest && ev.target.closest('[data-cv="monthpick"]');
    if (!a || S.page!=="cal" || S.view!=="month" || S.scr) return;
    ev.preventDefault();
    var d = a.dataset.v;
    S.sel = d;
    if (d.slice(0,7)!==S.cur.slice(0,7)) {
      S.loaded = false;
      var tab = $('.cv-ref [data-cv="view"][data-v="month"]');
      if (tab) { tab.click(); return; }
    }
    cal();
    var selected = $('.cv-ref [data-cv="monthpick"][aria-pressed="true"]');
    if (selected) try { selected.focus({preventScroll:true}); } catch(e) {}
  });

  function cal() {
    var main = $("#main"); if (!main) return;
    if (S.scr === "form") { if (!$("#cvForm")) formPage(); return; }
    if (S.scr === "ev") { if (window.ERPSam) ERPSam.off(); evPage(); return; }
    /* 휴대폰은 삼성 캘린더 방식 화면 (js/samcal.js) */
    if (window.ERPSam && ERPSam.on()) { ERPSam.month(); return; }
    if (window.ERPSam) ERPSam.off();
    if (S.view === "month") { referenceMonth(main); return; }
    var keepY = window.scrollY, keepFocus = document.activeElement && document.activeElement.closest && document.activeElement.closest("#cvQuick");
    var acts = testBtn() + '<button type="button" class="' + bt("b") + ' needs-write" data-cv="newtask">' + I.send + '업무 전달</button><button type="button" class="' + bt("p") + ' needs-write" data-cv="new">' + I.plus + "일정 등록</button>";
    var filt = '<select data-cvf="filt" class="' + (B2() ? "bsel" : "") + '" aria-label="보기 범위">' + K.FILTS.map(function (f) { return '<option value="' + f[0] + '"' + (S.filt === f[0] ? " selected" : "") + ">" + f[1] + "</option>"; }).join("") + "</select>";
    var fsel = B2() ? filt : '<label class="b1 sel cv-fs">' + I.filt + filt + "</label>";
    var bar = S.view === "day" ? dayBar(fsel) : '<div class="cv-tb"><div class="cv-nav"><button type="button" class="' + bt("ic") + '" data-cv="prev" aria-label="이전">' + I.prev + '</button><button type="button" class="' + bt("b") + '" data-cv="today">오늘</button><button type="button" class="' + bt("ic") + '" data-cv="next" aria-label="다음">' + I.next + '</button><h2 class="cv-ttl">' + E(title()) + "</h2></div>" +
      seg("view", [["month", "월"], ["week", "주"], ["day", "일"]], S.view, "cv-vs") +
      fsel + "</div>";
    var sub = S.view === "month" ? "날짜를 누르면 그날 일정 화면으로, 일정을 누르면 상세 화면으로 이동합니다." : S.view === "week" ? "한 주 일정·업무를 날짜별로 봅니다. 날짜를 누르면 그날 일정 화면으로 이동합니다." : "종일 일정과 시간 지정 일정을 나눠 봅니다. 줄을 누르면 상세 화면으로 이동합니다.";
    var body = S.view === "month" ? '<div id="cvGrid" class="cv-grid"></div>' + legend() : S.view === "week" ? weekHtml() + legend() : dayHtml();
    main.innerHTML = '<div class="cv cv-cal cv-v-' + S.view + '">' + head("캘린더", sub, S.view === "day" ? (B2() ? "" : testBtn()) : acts) + pushBar() + bar + body + "</div>";
    if (S.view === "month") {
      var g = $("#cvGrid"), lg = $("#cvLeg"), weeks = Math.round((m.range()[1] - m.range()[0]) / 604800000);
      var avail = availH(g, (lg ? lg.offsetHeight + 10 : 0) + (phone() ? 26 : 32) + 2);
      var rowH = Math.max(phone() ? 62 : 92, Math.floor(avail / weeks));
      g.innerHTML = monthHtml(rowH);
    } else if (S.view === "week") {
      var w = $("#cvWeek"), lg2 = $("#cvLeg"); if (w && !phone()) w.style.minHeight = availH(w, lg2 ? lg2.offsetHeight + 10 : 0) + "px";
    }
    if (Math.abs(window.scrollY - keepY) > 2) window.scrollTo(0, keepY);
    if (keepFocus) { var q = $("#cvQuick input"); if (q) q.focus(); }
  }

  /* ---------- 일정 상세 화면 ---------- */
  function backBar(label) {
    return '<div class="cv-back"><button type="button" class="' + bt("b") + '" data-cv="back">' + I.back + "돌아가기</button><span>" + label + "</span></div>";
  }
  function remText(e) { return e.remind_min == null ? "알림 없음" : ((e.all_day ? K.REMIND_D : K.REMIND_T).filter(function (x) { return x[0] === String(e.remind_min); })[0] || ["", e.remind_min + "분 전"])[1]; }
  function evPage() {
    var main = $("#main"), e = K.findEv(S.evId) || (S.focus && S.focus.id === S.evId ? S.focus : null);
    if (!e) { main.innerHTML = '<div class="cv cv-cal cv-pg">' + head("캘린더", "일정 상세", "") + backBar("일정 상세") + empty("일정을 찾지 못했습니다. 삭제되었을 수 있습니다.") + "</div>"; return; }
    S.focus = e;
    var r = m.role(e), my = m.myRow(e), isT = e.kind === "task", mine = e.owner === S.me, a = m.evS(e), b = m.evE(e);
    var tm = e.all_day ? "종일" : u.hm(new Date(e.start_at)) + " ~ " + u.hm(new Date(e.end_at));
    var kind = isT ? (r === "recv" ? "받은 업무" : r === "sent" ? "보낸 업무" : "업무") : (mine ? "내 일정" : "공개 일정");
    var f = function (k, v, cls) { return '<div class="cv-fc' + (cls ? " " + cls : "") + '"><span>' + k + "</span><b>" + v + "</b></div>"; };
    var facts = f("날짜", E(a === b ? u.longD(a) : u.longD(a) + " ~ " + u.longD(b, true))) + f("시간", E(tm)) + f("분류", catTag(e.color)) + f("종류", E(kind)) +
      f(isT ? "보낸 사람" : "작성자", E(S.uname[e.owner] || "?")) + (isT ? f("받는 사람", E(m.names(m.tos(e).map(function (t) { return t.user_id; }))) || "-") : f("공개 범위", e.shared ? "전체 공개" : "나만 보기")) +
      f("미리 알림", E(remText(e))) + (my ? f("내 상태", stChip(my.status)) : isT && r === "sent" ? f("확인 상태", stChip(m.statusOf(e)) || "-") : "");
    var tosH = isT ? '<h3 class="cv-sh">받는 사람별 확인 상태</h3><div class="cv-tos">' + m.tos(e).map(function (t) { return '<div class="cv-to"><b>' + E(S.uname[t.user_id] || "?") + "</b>" + stChip(t.status) + "<small>" + (t.done_at ? "완료 " + E(when2(t.done_at)) : t.seen_at ? "확인 " + E(when2(t.seen_at)) : "아직 확인 안 함") + "</small></div>"; }).join("") + "</div>" : "";
    var memo = '<h3 class="cv-sh">' + (isT ? "자세한 내용" : "메모") + "</h3>" + (e.memo ? '<p class="cv-mtext">' + E(e.memo) + "</p>" : '<p class="cv-mtext is-empty">내용 없음</p>');
    var acts = '<div class="cv-pacts">' + (my ? (my.status === "done" ? '<button type="button" class="' + bt("b") + '" data-cv="status" data-v="seen">완료 취소</button>' : '<button type="button" class="' + bt("p") + '" data-cv="status" data-v="done">' + I.check + "완료했어요</button>") : "") +
      (mine ? '<button type="button" class="' + bt(my ? "b" : "p") + ' needs-write" data-cv="edit">수정</button><button type="button" class="' + bt("b") + ' needs-write" data-cv="copy">복사해서 새로</button><button type="button" class="' + bt("d") + ' needs-write" data-cv="del">' + (isT ? "업무 취소" : "삭제") + "</button>" : "") + "</div>";
    main.innerHTML = '<div class="cv cv-cal cv-pg">' + head("캘린더", "", "") + backBar(E(u.longD(a, true)) + " 일정") +
      '<section class="cv-card c-' + E(e.color) + '"><div class="cv-eh"><i class="cv-pc"></i><div class="cv-et"><span class="cv-kind">' + E(kind) + "</span><h2>" + E(e.title) + "</h2><p>" + E(m.whenText(e)) + "</p></div></div>" +
      '<div class="cv-fcs">' + facts + "</div>" + tosH + memo + acts + "</section></div>";
  }

  /* ---------- 일정 등록·수정 화면 ---------- */
  function formPage() {
    var main = $("#main"), M = S.sheet; if (!main || !M) return;
    if (window.ERPSam && ERPSam.on()) { ERPSam.form(); return; }
    var isT2 = M.kind === "task", others = S.users.filter(function (x) { return x.id !== S.me; }), rems = M.all_day ? K.REMIND_D : K.REMIND_T, seg2 = B2() ? "cvb-seg" : "seg2";
    var ttl = M.id ? (isT2 ? "업무 수정" : "일정 수정") : (isT2 ? "업무 전달" : "일정 등록");
    var f = '<form id="cvForm" class="cv-fg' + (isT2 ? " is-task" : "") + (M.all_day ? " is-allday" : "") + '" novalidate autocomplete="off">' +
      (M.id ? "" : '<div class="f s12"><span class="fl">종류</span><div class="' + seg2 + ' cv-kseg">' + [["event", "내 일정"], ["task", "업무 전달"]].map(function (o) { return '<button type="button" data-cv="kind" data-v="' + o[0] + '" aria-pressed="' + (M.kind === o[0]) + '">' + o[1] + "</button>"; }).join("") + "</div></div>") +
      '<label class="f s12">' + (isT2 ? "업무 내용" : "제목") + '<input type="text" name="title" maxlength="200" value="' + E(M.title) + '" placeholder="' + (isT2 ? "예: 내일 오전 목전지 300kg 해동" : "예: 선우프레시 미팅, 냉동고 청소") + '"></label>' +
      (isT2 ? '<div class="f s12"><span class="fl">받는 사람 <span class="h">(여러 명 가능)</span></span><div class="cv-people">' + (others.length ? others.map(function (x) { return '<button type="button" data-cv="to" data-v="' + x.id + '" aria-pressed="' + (M.to.indexOf(x.id) >= 0) + '">' + E(x.name || "이름 없음") + "</button>"; }).join("") : '<span class="dempty">다른 사용자가 없습니다.</span>') + "</div></div>" : "") +
      '<div class="cv-c s3">' + dateField(isT2 ? "날짜 (기한)" : "시작일", "", { name: "sd", value: M.sd }) + "</div>" + (isT2 ? "" : '<div class="cv-c s3">' + dateField("종료일", "", { name: "ed", value: M.ed }) + "</div>") +
      '<div class="f s2 cv-adc"><span class="fl">종일</span><label class="' + (B2() ? "bck" : "chk2") + ' cv-ad"><input type="checkbox" name="all_day"' + (M.all_day ? " checked" : "") + ">시간 없음</label></div>" +
      (M.all_day ? "" : '<label class="f s2 cv-time">시작 시간<select name="st">' + timeOpts(M.st) + '</select></label><label class="f s2 cv-time">끝 시간<select name="et">' + timeOpts(M.et) + "</select></label>") +
      '<div class="f s6 cv-category"><span class="fl">분류</span><div class="cv-cats">' + K.CATS.map(function (c) { return '<button type="button" class="c-' + c[0] + '" data-cv="cat" data-v="' + c[0] + '" aria-pressed="' + (M.cat === c[0]) + '"><i></i>' + c[1] + "</button>"; }).join("") + "</div></div>" +
      '<label class="f s3 cv-rem">미리 알림<select name="remind">' + rems.map(function (o) { return '<option value="' + o[0] + '"' + (String(M.remind) === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label>" +
      (isT2 ? "" : '<div class="f s3 cv-share"><span class="fl">공개 범위</span><div class="' + seg2 + '"><button type="button" data-cv="shared" data-v="0" aria-pressed="' + !M.shared + '">나만 보기</button><button type="button" data-cv="shared" data-v="1" aria-pressed="' + !!M.shared + '">전체 공개</button></div></div>') +
      '<label class="f s12">' + (isT2 ? "자세한 내용" : "메모") + ' <span class="h">(선택)</span><textarea name="memo" rows="5" maxlength="4000">' + E(M.memo) + "</textarea></label>" +
      '<div class="err s12" id="cvErr" role="alert"></div>' +
      '<div class="cv-fbtn s12"><button type="submit" class="' + bt("p") + '" id="cvSave">' + (M.id ? "저장" : isT2 ? I.send + "보내기" : "등록") + '</button><button type="button" class="' + bt("b") + '" data-cv="cancel">취소</button></div></form>';
    main.innerHTML = '<div class="cv cv-cal cv-pg">' + head("캘린더", "", "") + backBar(E(u.longD(M.sd, true))) +
      '<section class="cv-card cv-fcard"><div class="cv-fhd"><h2>' + ttl + "</h2>" + (isT2 ? "<p>받는 사람 달력에 들어가고 알림이 갑니다.</p>" : "") + "</div>" + f + "</section></div>";
    main.querySelectorAll(".dt").forEach(function (x) { if (typeof dtHint === "function") dtHint(x); });
  }

  /* ---------- 옆에 뜨는 카드 (PC) ---------- */
  var P = null;
  function popOk() { return !phone(); }
  function popEl() { var el = $("#cvPop"); if (!el) { el = document.createElement("div"); el.id = "cvPop"; el.className = "cv-pop" + (B2() ? " is-b" : ""); el.setAttribute("role", "dialog"); document.body.appendChild(el); } return el; }
  function popClose() { P = null; var el = $("#cvPop"); if (el) el.remove(); document.querySelectorAll(".cv-anchor").forEach(function (x) { x.classList.remove("cv-anchor"); }); }
  function evCard(e) {
    var r = m.role(e), my = m.myRow(e), isT = e.kind === "task", mine = e.owner === S.me;
    var rem = e.remind_min == null ? "" : ((e.all_day ? K.REMIND_D : K.REMIND_T).filter(function (x) { return x[0] === String(e.remind_min); })[0] || ["", e.remind_min + "분 전"])[1];
    var h = '<div class="cv-ph c-' + E(e.color) + '">' + (P && P.from ? '<button type="button" class="cv-px" data-cvp="back" aria-label="그날 목록으로">' + I.back + "</button>" : "") + '<i class="cv-pc"></i><b>' + E(e.title) + '</b><button type="button" class="cv-px" data-cvp="close" aria-label="닫기">' + I.x + "</button></div>" +
      '<div class="cv-pb"><div class="cv-pw">' + E(m.whenText(e)) + "</div>" +
      '<div class="cv-pm">' + catTag(e.color) + "<span>" + (isT ? (r === "recv" ? "받은 업무 · 보낸 사람 " + E(S.uname[e.owner] || "?") : "보낸 업무") : (mine ? (e.shared ? "내 일정 · 전체 공개" : "내 일정 · 나만 보기") : E(S.uname[e.owner] || "?") + "님 일정 · 전체 공개")) + "</span>" + (rem ? "<span>알림 " + E(rem) + "</span>" : "") + "</div>" +
      (isT ? '<div class="cv-ptos">' + m.tos(e).map(function (t) { return '<span class="cv-st s-' + t.status + '">' + E(S.uname[t.user_id] || "?") + " · " + K.STN[t.status] + "</span>"; }).join("") + "</div>" : "") +
      (e.memo ? '<div class="cv-pmemo">' + E(e.memo) + "</div>" : "") + "</div>" +
      '<div class="cv-pf">' + (my ? (my.status === "done" ? '<button type="button" class="' + bt("sm") + '" data-cv="status" data-v="seen">완료 취소</button>' : '<button type="button" class="' + bt("psm") + '" data-cv="status" data-v="done">' + I.check + "완료했어요</button>") : "") +
      (mine ? '<button type="button" class="' + bt(my ? "sm" : "psm") + '" data-cv="edit">수정</button><button type="button" class="' + bt("sm") + '" data-cv="copy">복사해서 새로</button><span class="grow"></span><button type="button" class="' + bt("dsm") + '" data-cv="del">' + (isT ? "업무 취소" : "삭제") + "</button>" : "") + "</div>";
    return h;
  }
  function dayCard(d) {
    var x = S.erp ? m.erpDay(d) : null;
    return '<div class="cv-ph"><b>' + dayTitle(d) + '</b><button type="button" class="cv-px" data-cvp="close" aria-label="닫기">' + I.x + "</button></div>" +
      '<div class="cv-pb">' + quick(d) + dayList(d, false) + (x ? erpBlock(d, false) : "") + "</div>" +
      '<div class="cv-pf"><button type="button" class="' + bt("psm") + ' needs-write" data-cv="new" data-v="' + d + '">' + I.plus + '일정 추가</button><button type="button" class="' + bt("sm") + ' needs-write" data-cv="newtask" data-v="' + d + '">' + I.send + '업무 전달</button><span class="grow"></span><button type="button" class="' + bt("sm") + '" data-cv="dayview" data-v="' + d + '">' + I.day + "이날 크게 보기</button></div>";
  }
  function place(el, rect) {
    var W = window.innerWidth, H = window.innerHeight, w = el.offsetWidth, h = el.offsetHeight, gap = 8, x, y;
    if (rect.right + gap + w <= W - 8) x = rect.right + gap; else if (rect.left - gap - w >= 8) x = rect.left - gap - w; else x = Math.max(8, Math.min(W - w - 8, rect.left));
    y = Math.max(8, Math.min(H - h - 8, rect.top - 6));
    if (x === Math.max(8, Math.min(W - w - 8, rect.left)) && rect.bottom + gap + h <= H - 8) y = rect.bottom + gap;
    el.style.left = Math.round(x) + "px"; el.style.top = Math.round(y) + "px";
  }
  function anchorRect(a) { return a && a.getBoundingClientRect ? a.getBoundingClientRect() : { left: window.innerWidth / 2 - 170, right: window.innerWidth / 2 - 170, top: 120, bottom: 120 }; }
  function showPop() {
    if (!P) return;
    var el = popEl();
    el.innerHTML = P.type === "ev" ? evCard(P.e) : dayCard(P.d);
    document.querySelectorAll(".cv-anchor").forEach(function (x) { x.classList.remove("cv-anchor"); });
    if (P.a && document.body.contains(P.a)) P.a.classList.add("cv-anchor");
    place(el, P.rect);
  }
  function pop(o) {
    var from = P && P.type === "day" && o.anchor && o.anchor.closest && o.anchor.closest("#cvPop") ? { d: P.d, rect: P.rect, a: P.a } : null;
    P = { type: "ev", e: o.e, a: from ? from.a : o.anchor, rect: from ? from.rect : anchorRect(o.anchor), from: from };
    showPop();
  }
  function dayPop(d, a) {
    if (phone()) { daySheet(d); return; }
    if (P && P.type === "day" && P.d === d) { popClose(); return; }
    P = { type: "day", d: d, a: a, rect: anchorRect(a) };
    document.querySelectorAll(".cv-d.is-sel").forEach(function (x) { x.classList.remove("is-sel"); });
    if (a && a.classList && a.classList.contains("cv-d")) a.classList.add("is-sel");
    showPop();
    setTimeout(function () { var q = $("#cvPop #cvQuick input"); if (q && !q.value) try { q.focus({ preventScroll: true }); } catch (e) {} }, 30);
  }
  /* 다시 그린 뒤에도 카드는 같은 자리에서 새 내용으로 */
  function popAgain() {
    if (!P) return;
    if (P.type === "ev") { var e2 = K.findEv(P.e.id); if (!e2) { popClose(); return; } P.e = e2; S.focus = e2; var a2 = document.querySelector('.cv-ev[data-id="' + P.e.id + '"],.cv-item[data-id="' + P.e.id + '"]'); if (a2 && !P.from) { P.a = a2; P.rect = a2.getBoundingClientRect(); } }
    else { var a3 = document.querySelector('.cv-d[data-v="' + P.d + '"]'); if (a3) { P.a = a3; P.rect = a3.getBoundingClientRect(); a3.classList.add("is-sel"); } else { popClose(); return; } }
    showPop();
  }
  /* 휴대폰: 그날 목록은 아래에서 올라오는 창 */
  function daySheet(d) {
    var el = $("#sheet"); if (!el) return;
    try { if (typeof st !== "undefined") st.sheet = { cv: 1, editing: true }; } catch (e) {}
    S.sheet = { mode: "day", d: d };
    el.innerHTML = sheetWrap(dayTitle(d), "", "", quick(d) + dayList(d, false) + erpBlock(d, false) +
      '<div class="row cv-acts"><button type="button" class="' + bt("p") + ' needs-write" data-cv="new" data-v="' + d + '">' + I.plus + '일정 추가</button><button type="button" class="' + bt("b") + ' needs-write" data-cv="newtask" data-v="' + d + '">' + I.send + '업무 전달</button><span class="grow"></span><button type="button" class="' + bt("b") + '" data-cv="dayview" data-v="' + d + '">이날 크게</button></div>');
    document.querySelectorAll(".cv-d.is-sel").forEach(function (x) { x.classList.remove("is-sel"); });
    var c = document.querySelector('.cv-d[data-v="' + d + '"]'); if (c) c.classList.add("is-sel");
  }
  document.addEventListener("click", function (ev) {
    var t = ev.target;
    var pb = t.closest && t.closest("[data-cvp]");
    if (pb) { ev.preventDefault(); if (pb.dataset.cvp === "back" && P && P.from) { P = { type: "day", d: P.from.d, a: P.from.a, rect: P.from.rect }; showPop(); } else popClose(); return; }
    if (!P) return;
    if (t.closest && (t.closest("#cvPop") || t.closest("[data-cv]") || t.closest("#sheet") || t.closest("#modal"))) return;
    popClose();
  }, true);
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && P) { ev.stopPropagation(); popClose(); } }, true);
  window.addEventListener("scroll", function () { if (P && P.a && document.body.contains(P.a)) { P.rect = P.a.getBoundingClientRect(); var el = $("#cvPop"); if (el) place(el, P.rect); } }, { passive: true });

  /* ---------- 업무공유 ---------- */
  function taskArr() {
    var list = S.tab === "in" ? S.recv : S.sent, q = (S.tq || "").trim();
    var arr = list.filter(function (e) {
      var d = m.isDone(e);
      if (S.tfilt === "open" && d) return false; if (S.tfilt === "done" && !d) return false;
      if (q && typeof qMatch === "function" && !qMatch([e.title, e.memo, S.uname[e.owner], m.names(m.tos(e).map(function (t) { return t.user_id; })), K.CATN[e.color]], q)) return false;
      return true;
    });
    arr.sort(function (a, b) { return S.tfilt === "done" ? (a.start_at < b.start_at ? 1 : -1) : (a.start_at < b.start_at ? -1 : 1); });
    return arr;
  }
  function grpOf(e) {
    if (S.tfilt !== "open") return "";
    var T = u.today(), wEnd = u.ymd(u.add(u.sow(u.pd(T)), 6));
    if (m.evE(e) < T) return "기한 지남"; if (m.evS(e) <= T) return "오늘"; if (m.evS(e) === u.addS(T, 1)) return "내일"; if (m.evS(e) <= wEnd) return "이번 주"; return "다음 주 이후";
  }
  function people(e) { return S.tab === "in" ? (S.uname[e.owner] || "?") : m.names(m.tos(e).map(function (t) { return t.user_id; })); }
  function actCell(e) {
    if (S.tab === "in") return stChip(m.myRow(e).status) + (m.isDone(e) ? '<button type="button" class="' + bt("sm") + '" data-cv="status" data-v="seen" data-id="' + e.id + '">완료 취소</button>' : '<button type="button" class="' + bt("psm") + ' cv-done" data-cv="status" data-v="done" data-id="' + e.id + '">' + I.check + "완료</button>");
    return m.tos(e).map(function (t) { return '<span class="cv-st s-' + t.status + '">' + E(S.uname[t.user_id] || "?") + " · " + K.STN[t.status] + "</span>"; }).join("");
  }
  function taskRows() {
    var arr = taskArr(), T = u.today(), q = (S.tq || "").trim();
    if (!arr.length) return '<p class="' + (B2() ? "bempty" : "dempty pad") + '">' + (q ? "검색 결과가 없습니다." : S.tab === "in" ? (S.tfilt === "done" ? "완료한 업무가 없습니다." : "처리할 받은 업무가 없습니다.") : (S.tfilt === "done" ? "완료된 업무가 없습니다." : "진행 중인 보낸 업무가 없습니다. 업무 전달로 보내 보세요.")) + "</p>";
    var last = null, h = "";
    if (B2() && !phone()) {
      h = '<div class="bscroll"><table class="g gf cvb-tt"><thead><tr><th style="width:4%">No</th><th style="width:10%">날짜(기한)</th><th style="width:9%">분류</th><th>업무 내용</th><th style="width:14%">' + (S.tab === "in" ? "보낸 사람" : "받는 사람") + '</th><th style="width:22%">상태</th></tr></thead><tbody>';
      arr.forEach(function (e, i) {
        var g = grpOf(e); if (g && g !== last) { h += '<tr class="cvb-grp' + (g === "기한 지남" ? " is-over" : "") + '"><td colspan="6">' + g + "</td></tr>"; last = g; }
        var over = !m.isDone(e) && m.evE(e) < T;
        h += '<tr class="cv-trow' + (S.tab === "in" && m.myRow(e).status === "new" ? " is-new" : "") + (m.isDone(e) ? " is-done" : "") + '" data-cv="open" data-id="' + e.id + '" tabindex="0"><td class="c">' + (i + 1) + '</td><td class="c' + (over ? " cvb-over" : "") + '">' + E(u.mdw(m.evS(e))) + (e.all_day ? "" : " " + u.hm(new Date(e.start_at))) + '</td><td class="c">' + catTag(e.color) + '</td><td class="nt"><b>' + E(e.title) + "</b>" + (e.memo ? " <span class=\"cvb-memo\">" + E(e.memo.split("\n")[0]) + "</span>" : "") + '</td><td class="c">' + E(people(e)) + '</td><td><span class="cv-tr">' + actCell(e) + "</span></td></tr>";
      });
      return h + "</tbody></table></div>";
    }
    arr.forEach(function (e) {
      var g = grpOf(e); if (g && g !== last) { h += '<div class="cv-grp' + (g === "기한 지남" ? " is-over" : "") + '">' + g + "</div>"; last = g; }
      var over = !m.isDone(e) && m.evE(e) < T;
      h += '<div class="' + (B2() ? "" : "prow ") + "cv-trow c-" + E(e.color) + (S.tab === "in" && m.myRow(e).status === "new" ? " is-new" : "") + (m.isDone(e) ? " is-done" : "") + '" role="button" tabindex="0" data-cv="open" data-id="' + e.id + '">' +
        '<span class="cv-tdt' + (over ? " is-over" : "") + '"><b>' + E(u.mdw(m.evS(e))) + "</b><small>" + E(e.all_day ? "종일" : u.hm(new Date(e.start_at))) + (over ? " · 지남" : "") + "</small></span>" +
        '<span class="pm"><b>' + E(e.title) + "</b><small>" + E((S.tab === "in" ? "보낸 사람 " : "받는 사람 ") + people(e)) + (e.memo ? " · " + E(e.memo.split("\n")[0]) : "") + "</small></span>" +
        '<span class="cv-tr">' + actCell(e) + "</span></div>";
    });
    return B2() ? '<div class="cvb-list">' + h + "</div>" : '<div class="stk-body"><div class="plist">' + h + "</div></div>";
  }
  function tasks() {
    var main = $("#main"); if (!main) return;
    var keep = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.cvf === "tq";
    var openIn = S.recv.filter(function (e) { return !m.isDone(e); }).length, openOut = S.sent.filter(function (e) { return !m.isDone(e); }).length;
    var newIn = S.recv.filter(function (e) { var r = m.myRow(e); return r && r.status === "new"; }).length;
    var acts = testBtn() + '<button type="button" class="' + bt("p") + ' needs-write" data-cv="newtask">' + I.send + "업무 전달</button>";
    var tabs = '<nav class="' + (B2() ? "cvb-tabs" : "ctabs") + '" aria-label="업무 구분"><button type="button" data-cv="tab" data-v="in" aria-pressed="' + (S.tab === "in") + '">받은 업무<span>' + openIn + "</span>" + (newIn ? '<em class="cv-new">새 ' + newIn + "</em>" : "") + '</button><button type="button" data-cv="tab" data-v="out" aria-pressed="' + (S.tab === "out") + '">보낸 업무<span>' + openOut + "</span></button></nav>";
    var srch = B2() ? '<input type="search" class="bi cvb-q" data-cvf="tq" value="' + E(S.tq) + '" placeholder="제목, 사람, 내용 검색" aria-label="업무 검색">' : '<label class="srch">' + I.search + '<input type="search" data-cvf="tq" value="' + E(S.tq) + '" placeholder="제목, 사람, 내용 검색" aria-label="업무 검색"></label>';
    var tool = '<div class="' + (B2() ? "cvb-tool" : "tb1") + '">' + seg("tfilt", [["open", "진행 중"], ["done", "완료"], ["all", "전체"]], S.tfilt, "cv-ts") + srch + "</div>";
    var list = '<div id="cvTasks">' + (S.tloaded ? taskRows() : '<p class="' + (B2() ? "bempty" : "dempty pad") + '">불러오는 중입니다.</p>') + "</div>";
    main.innerHTML = '<div class="cv cv-tasks">' + head("업무공유", "다른 사람에게 일을 날짜와 함께 보내면 그 사람 달력에 들어가고 알림이 갑니다.", acts) + pushBar() + (B2() ? "" : '<div class="cv-mact">' + acts + "</div>") +
      (B2() ? '<section class="bs"><div class="bs-b">' + tabs + tool + list + "</div></section>" : tabs + tool + list) + "</div>";
    if (keep) { var q = document.querySelector('[data-cvf="tq"]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
    popAgain();
  }
  function tasksList() { var b = $("#cvTasks"); if (b) b.innerHTML = taskRows(); }

  /* ---------- 입력·수정 (오른쪽 시트), 휴대폰 상세 ---------- */
  function timeOpts(v) { var h = ""; for (var i = 0; i < 48; i++) { var t = u.pad(Math.floor(i / 2)) + ":" + (i % 2 ? "30" : "00"); h += '<option value="' + t + '"' + (t === v ? " selected" : "") + ">" + t + "</option>"; } if (v && h.indexOf('value="' + v + '"') < 0) h = '<option value="' + v + '" selected>' + v + "</option>" + h; return h; }
  function when2(iso) { return new Date(iso).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }); }
  function sheet() {
    var M = S.sheet, el = $("#sheet"); if (!M || !el) return;
    if (M.mode === "day") { daySheet(M.d); return; }
    var h, seg2 = B2() ? "cvb-seg" : "seg2";
    if (M.mode === "view") {
      var e = M.e, r = m.role(e), my = m.myRow(e), isT = e.kind === "task", mine = e.owner === S.me;
      var rem = e.remind_min == null ? "없음" : ((e.all_day ? K.REMIND_D : K.REMIND_T).filter(function (x) { return x[0] === String(e.remind_min); })[0] || ["", e.remind_min + "분 전"])[1];
      var body = '<div class="facts cv-facts"><div><span>분류</span><b>' + catTag(e.color) + "</b></div><div><span>종류</span><b>" + (isT ? (r === "recv" ? "받은 업무" : "보낸 업무") : "일정") + "</b></div>" +
        "<div><span>" + (isT ? "보낸 사람" : "작성자") + "</span><b>" + E(S.uname[e.owner] || "?") + "</b></div>" +
        (isT ? "" : "<div><span>공개 범위</span><b>" + (e.shared ? "전체 공개" : "나만 보기") + "</b></div>") + "<div><span>미리 알림</span><b>" + E(rem) + "</b></div>" +
        (my ? "<div><span>내 상태</span><b>" + stChip(my.status) + "</b></div>" : "") + "</div>" +
        (isT ? '<h2 class="sec">받는 사람</h2><div class="cv-tos">' + m.tos(e).map(function (t) { return '<div class="cv-to"><b>' + E(S.uname[t.user_id] || "?") + "</b>" + stChip(t.status) + "<small>" + (t.done_at ? "완료 " + E(when2(t.done_at)) : t.seen_at ? "확인 " + E(when2(t.seen_at)) : "") + "</small></div>"; }).join("") + "</div>" : "") +
        (e.memo ? '<h2 class="sec">' + (isT ? "전달 내용" : "메모") + '</h2><p class="cv-mtext">' + E(e.memo) + "</p>" : "") +
        '<div class="row cv-acts">' + (my ? (my.status === "done" ? '<button type="button" class="' + bt("b") + '" data-cv="status" data-v="seen">완료 취소</button>' : '<button type="button" class="' + bt("p") + '" data-cv="status" data-v="done">' + I.check + "완료했어요</button>") : "") +
        (mine ? '<button type="button" class="' + bt(my ? "b" : "p") + '" data-cv="edit">수정</button><button type="button" class="' + bt("b") + '" data-cv="copy">복사해서 새로</button>' : "") +
        '<span class="grow"></span>' + (mine ? '<button type="button" class="' + bt("d") + '" data-cv="del">' + (isT ? "업무 취소" : "삭제") + "</button>" : "") + '<button type="button" class="' + bt("b") + '" data-act="closeSheet">닫기</button></div>';
      h = sheetWrap(E(e.title), E(m.whenText(e)) + (m.whoText(e) ? " · " + E(m.whoText(e)) : ""), "", body);
    } else {
      var isT2 = M.kind === "task", others = S.users.filter(function (x) { return x.id !== S.me; }), rems = M.all_day ? K.REMIND_D : K.REMIND_T;
      var f = '<form id="cvForm" class="fgrid" novalidate autocomplete="off">' +
        (M.id ? "" : '<div class="f full"><span class="fl">종류</span><div class="' + seg2 + '">' + [["event", "내 일정"], ["task", "업무 전달"]].map(function (o) { return '<button type="button" data-cv="kind" data-v="' + o[0] + '" aria-pressed="' + (M.kind === o[0]) + '">' + o[1] + "</button>"; }).join("") + "</div></div>") +
        '<label class="f full">' + (isT2 ? "업무 내용" : "제목") + '<input type="text" name="title" maxlength="200" value="' + E(M.title) + '" placeholder="' + (isT2 ? "예: 내일 오전 목전지 300kg 해동" : "예: 선우프레시 미팅, 냉동고 청소") + '"></label>' +
        (isT2 ? '<div class="f full"><span class="fl">받는 사람 <span class="h">(여러 명 가능)</span></span><div class="cv-people">' + (others.length ? others.map(function (x) { return '<button type="button" data-cv="to" data-v="' + x.id + '" aria-pressed="' + (M.to.indexOf(x.id) >= 0) + '">' + E(x.name || "이름 없음") + "</button>"; }).join("") : '<span class="dempty">다른 사용자가 없습니다.</span>') + "</div></div>" : "") +
        dateField(isT2 ? "날짜 (기한)" : "시작일", "", { name: "sd", value: M.sd }) + (isT2 ? "<div></div>" : dateField("종료일", "", { name: "ed", value: M.ed })) +
        '<label class="chk2 full cv-ad"><input type="checkbox" name="all_day"' + (M.all_day ? " checked" : "") + ">종일 (시간 없음)</label>" +
        (M.all_day ? "" : '<label class="f">시작 시간<select name="st">' + timeOpts(M.st) + '</select></label><label class="f">끝 시간<select name="et">' + timeOpts(M.et) + "</select></label>") +
        '<div class="f full"><span class="fl">분류</span><div class="cv-cats">' + K.CATS.map(function (c) { return '<button type="button" class="c-' + c[0] + '" data-cv="cat" data-v="' + c[0] + '" aria-pressed="' + (M.cat === c[0]) + '"><i></i>' + c[1] + "</button>"; }).join("") + "</div></div>" +
        '<label class="f">미리 알림<select name="remind">' + rems.map(function (o) { return '<option value="' + o[0] + '"' + (String(M.remind) === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label>" +
        (isT2 ? "<div></div>" : '<div class="f"><span class="fl">공개 범위</span><div class="' + seg2 + '"><button type="button" data-cv="shared" data-v="0" aria-pressed="' + !M.shared + '">나만 보기</button><button type="button" data-cv="shared" data-v="1" aria-pressed="' + !!M.shared + '">전체 공개</button></div></div>') +
        '<label class="f full">' + (isT2 ? "자세한 내용" : "메모") + ' <span class="h">(선택)</span><textarea name="memo" rows="4" maxlength="4000">' + E(M.memo) + "</textarea></label>" +
        '<div class="err full" id="cvErr" role="alert"></div>' +
        '<div class="row full"><button type="submit" class="' + bt("p") + '" id="cvSave">' + (M.id ? "저장" : isT2 ? I.send + "보내기" : "등록") + '</button><button type="button" class="' + bt("b") + '" data-act="closeSheet">닫기</button></div></form>';
      h = sheetWrap(M.id ? (isT2 ? "업무 수정" : "일정 수정") : (isT2 ? "업무 전달" : "일정 등록"), isT2 ? "받는 사람 달력에 들어가고 알림이 갑니다" : "", "", f);
    }
    el.innerHTML = h;
    el.querySelectorAll(".dt").forEach(function (x) { if (typeof dtHint === "function") dtHint(x); });
  }

  /* ---------- 대시보드 카드 ---------- */
  function home(D) {
    if (S.page === "cal") { refPaintStats(D); return; }
    var main = $("#main"); if (!main || (typeof st !== "undefined" && st.ui.route !== "home")) return;
    var list = (D.evs.length ? '<div class="cv-list">' + D.evs.slice(0, 8).map(function (e) { return item(e, D.today, false); }).join("") + "</div>" + (D.evs.length > 8 ? '<a class="dlink" href="#cal">' + (D.evs.length - 8) + "건 더 보기</a>" : "") : empty("오늘 일정이 없습니다.")) +
      '<a class="cv-hq" href="#cal"><span><b>처리할 받은 업무</b><small>' + (D.fresh ? "새로 받은 업무 " + D.fresh + "건" : "받은 업무 중 완료하지 않은 것") + "</small></span><em>" + D.open + "건</em></a>";
    var html = sec("오늘 일정", '<a class="' + (B2() ? "bsh cvb-link" : "dlink") + '" href="#cal">캘린더 열기</a>', list, "cv cv-home");
    var el = $("#cvHome");
    if (el) el.outerHTML = html.replace("<section ", '<section id="cvHome" '); else main.insertAdjacentHTML("beforeend", html.replace("<section ", '<section id="cvHome" '));
  }

  /* 시작 시간을 바꾸면 끝 시간을 1시간 뒤로 맞춤 (23:30을 넘으면 23:30) */
  document.addEventListener("change", function (ev) {
    var t = ev.target; if (!t || t.name !== "st" || !t.form || t.form.id !== "cvForm") return;
    var et = t.form.elements.et; if (!et) return;
    var a = String(t.value).split(":"), mm = Math.min(23 * 60 + 30, (+a[0]) * 60 + (+a[1] || 0) + 60);
    var v = (mm < 600 ? "0" : "") + Math.floor(mm / 60) + ":" + (mm % 60 < 10 ? "0" : "") + (mm % 60);
    if (![].some.call(et.options, function (o) { return o.value === v; })) { var o = document.createElement("option"); o.value = v; o.textContent = v; et.insertBefore(o, et.firstChild); }
    et.value = v;
    if (K.S && K.S.sheet) { K.S.sheet.st = t.value; K.S.sheet.et = v; }
  });
  K.ui = { cal: cal, form: formPage, tasks: tasks, tasksList: tasksList, sheet: sheet, home: home, pop: pop, popOk: popOk, popClose: popClose, dayPop: dayPop };
  var rz = 0, lastW = window.innerWidth, lastH = window.innerHeight;
  window.addEventListener("resize", function () {
    clearTimeout(rz);
    rz = setTimeout(function () {
      if (Math.abs(window.innerWidth - lastW) < 2 && Math.abs(window.innerHeight - lastH) < 60) return;
      lastW = window.innerWidth; lastH = window.innerHeight;
      if (S.page === "cal") { popClose(); K.redraw(); } else if (S.page === "tasks") K.redraw();
    }, 150);
  });
  document.addEventListener("keydown", function (ev) {
    if ((ev.key === "Enter" || ev.key === " ") && ev.target && ev.target.matches && ev.target.matches('[data-cv="open"]:not(button)')) { ev.preventDefault(); ev.target.click(); }
  });
})();
