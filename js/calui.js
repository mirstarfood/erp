/* MirstarFood ERP 캘린더 화면 (일정관리, 업무공유). 로직은 cal.js.
   1안(js/calui.js)과 2안(b/js/calui.js)은 같은 파일이고, 각 화면의 부품을 씁니다:
   1안은 ph·b1·dc·ctabs·seg2, 2안(body.skin-b)은 bb·bs·표. 색과 선은 각 앱의 cal.css. */
(function () {
  "use strict";
  var K = window.ERPCal, S = K.S, u = K.u, m = K.m, E = u.esc;
  function $(s) { return document.querySelector(s); }
  function B2() { return document.body && document.body.classList.contains("skin-b"); }
  function ic(d) { return '<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var I = {
    prev: ic("M15 6l-6 6 6 6"), next: ic("M9 6l6 6-6 6"), plus: ic("M12 5v14M5 12h14"), send: ic("M4 12l16-8-6 16-2.5-6.5z"),
    bell: ic("M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"), filt: ic("M4 6h16M7 12h10M10 18h4"), search: ic("M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4"),
    check: ic("M5 12.5l4.5 4.5L19 7.5")
  };
  /* ---------- 앱별 부품 ---------- */
  function bt(k) { return (B2() ? { b: "bb", p: "bb pr", sm: "bb sm", psm: "bb pr sm", ic: "bb ic", d: "bb danger" } : { b: "b1", p: "b1 p", sm: "b1 sm", psm: "b1 p sm", ic: "b1 ic", d: "b1 danger" })[k]; }
  function head(title, sub, acts) {
    if (B2()) return '<div class="cvb-head"><p>' + sub + '</p><div class="cvb-acts">' + acts + "</div></div>";
    return ph(title, sub, acts);
  }
  function sec(title, right, body, cls, id) {
    if (B2()) return '<section class="bs ' + (cls || "") + '"' + (id ? ' id="' + id + '"' : "") + '><div class="bs-h"><h2><i aria-hidden="true"></i>' + title + "</h2>" + (right || "") + '</div><div class="bs-b">' + body + "</div></section>";
    return '<section class="dc ' + (cls || "") + '"' + (id ? ' id="' + id + '"' : "") + '><div class="dh"><h2>' + title + "</h2>" + (right || "") + "</div>" + body + "</section>";
  }
  function seg(k, opts, cur, cls) { return '<div class="' + (B2() ? "cvb-seg" : "seg2") + " " + (cls || "") + '" role="group">' + opts.map(function (o) { return '<button type="button" data-cv="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(cur) === String(o[0])) + '">' + o[1] + "</button>"; }).join("") + "</div>"; }
  function wideM() { return window.matchMedia("(min-width:1100px)").matches; }
  function phone() { return window.matchMedia("(max-width:759px)").matches; }
  function stChip(s) { return s ? '<span class="cv-st s-' + s + '">' + K.STN[s] + "</span>" : ""; }
  function catTag(c) { return '<span class="cv-cat c-' + E(c) + '"><i></i>' + E(K.CATN[c] || "일반") + "</span>"; }
  function pushBar() {
    var s = K.pushState();
    if (s === "on" || (s !== "off" && localStorage.getItem("erp.cv.pushhide") === "1")) return "";
    return '<div class="cv-note n-' + s + '">' + I.bell + "<span>" + K.PUSHMSG[s] + "</span>" +
      (s === "off" ? '<button type="button" class="' + bt("psm") + '" data-cv="push-on">알림 켜기</button>' : '<button type="button" class="' + bt("sm") + '" data-cv="push-hide">닫기</button>') + "</div>";
  }
  function testBtn() { return K.pushState() === "on" ? '<button type="button" class="' + bt("b") + '" data-cv="push-test">' + I.bell + "알림 테스트</button>" : ""; }

  /* 한 줄 일정 (날짜 목록, 주간, 대시보드 공용) */
  function item(e, d, full) {
    var r = m.role(e), sst = m.statusOf(e), done = m.isDone(e), who = m.whoText(e);
    var act = r === "recv" && !done ? '<button type="button" class="' + bt("sm") + ' cv-done" data-cv="status" data-v="done" data-id="' + e.id + '">' + I.check + "완료</button>" : "";
    return '<div class="cv-item c-' + E(e.color) + (done ? " is-done" : "") + (r === "recv" && sst === "new" ? " is-new" : "") + '" role="button" tabindex="0" data-cv="open" data-id="' + e.id + '">' +
      '<i class="cv-bar2"></i><span class="cv-it"><span class="cv-t1">' + (e.kind === "task" ? '<span class="cv-tk">' + (r === "recv" ? "받은 업무" : "보낸 업무") + "</span>" : "") + "<b>" + E(e.title) + "</b></span>" +
      "<small>" + E(m.timeOn(e, d)) + (who ? " · " + E(who) : "") + "</small>" +
      (full && e.memo ? '<span class="cv-memo">' + E(e.memo) + "</span>" : "") + "</span>" +
      '<span class="cv-ia">' + (e.kind === "task" ? stChip(sst) : "") + act + "</span></div>";
  }
  function erpBlock(d, big) {
    if (!S.erp) return "";
    var x = m.erpDay(d), h = "", lim = big ? 30 : 8;
    if (x.exp.length) h += '<div class="cv-erp"><b>소비기한 되는 재고 ' + x.exp.length + "건</b>" + x.exp.slice(0, lim).map(function (L) {
      var q = typeof totOf === "function" ? totOf(L.id) : 0;
      return '<a href="#stock" class="cv-erpr"><span>' + E(L.n) + (L.o ? " · " + E(L.o) : "") + (L.v ? " · " + E(L.v) : "") + "</span><em>" + (typeof kg === "function" ? kg(q) : q) + " " + E(typeof unitOf === "function" ? unitOf(L) : "kg") + "</em></a>";
    }).join("") + (x.exp.length > lim ? "<small>외 " + (x.exp.length - lim) + "건</small>" : "") + "</div>";
    if (x.close) h += '<div class="cv-erp"><b>' + (+x.close.slice(5)) + '월 마감 전</b><a href="#report" class="cv-erpr"><span>분석·마감에서 이달 마감하기</span></a></div>';
    if (big && (x.tin || x.tout)) h += '<div class="cv-erp gray"><b>이날 입출고</b><a href="#ledger" class="cv-erpr"><span>입고 ' + x.tin + "건 · 출고 " + x.tout + "건</span><em>입출고 내역</em></a></div>";
    return h;
  }
  function agenda(d, big) {
    var evs = m.dayEvents(d), hol = K.HOL[d];
    var t = E(u.longD(d, true)) + (hol ? ' <span class="cv-hol">' + E(hol) + "</span>" : "") + (d === u.today() ? ' <span class="cv-td">오늘</span>' : "");
    var body = '<form id="cvQuick" class="cv-quick" autocomplete="off"><input type="text" class="' + (B2() ? "bi" : "") + '" name="q" placeholder="빠른 추가: 제목 쓰고 Enter (이날 종일 일정)" aria-label="빠른 추가"></form>' +
      (evs.length ? '<div class="cv-list">' + evs.map(function (e) { return item(e, d, big); }).join("") + "</div>" : '<p class="' + (B2() ? "bempty" : "dempty") + '">' + (S.loaded ? "일정이 없습니다." : "불러오는 중입니다.") + "</p>") + erpBlock(d, big);
    return sec(t, '<button type="button" class="' + bt("sm") + ' needs-write" data-cv="new" data-v="' + d + '">' + I.plus + "일정</button>", body, big ? "cv-dayc" : "cv-side", big ? "" : "cvSide");
  }

  /* ---------- 월 ---------- */
  function monthHtml() {
    var rg = m.range(), T = u.today(), curM = S.cur.slice(0, 7), maxL = phone() ? 2 : wideM() ? 4 : 3, marks = m.erpMarks(rg[0], rg[1]);
    var h = '<div class="cv-month"><div class="cv-wh">' + K.WD.map(function (w, i) { return '<span class="' + (i === 0 ? "is-sun" : i === 6 ? "is-sat" : "") + '">' + w + "</span>"; }).join("") + "</div>";
    for (var ws = new Date(rg[0]); ws < rg[1]; ws = u.add(ws, 7)) {
      var L = m.weekLanes(ws, maxL), row = '<div class="cv-wk" style="--lanes:' + maxL + '">';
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
      L.more.forEach(function (n, k) { if (n) { var d2 = u.ymd(u.add(ws, k)); row += '<button type="button" class="cv-more" style="grid-column:' + (k + 1) + ";grid-row:" + (maxL + 2) + '" data-cv="day" data-v="' + d2 + '">+' + n + (phone() ? "" : "개 더") + "</button>"; } });
      h += row + "</div>";
    }
    return h + "</div>";
  }
  /* ---------- 주 (주간 업무표) ---------- */
  function weekHtml() {
    var rg = m.range(), T = u.today(), h = '<div class="cv-week">';
    for (var i = 0; i < 7; i++) {
      var d = u.ymd(u.add(rg[0], i)), dd = u.pd(d), hol = K.HOL[d], evs = m.dayEvents(d), x = S.erp ? m.erpDay(d) : null;
      h += '<section class="cv-wc' + (d === T ? " is-today" : "") + (d === S.sel ? " is-sel" : "") + (dd.getDay() === 0 || hol ? " is-sun" : dd.getDay() === 6 ? " is-sat" : "") + '">' +
        '<button type="button" class="cv-wch" data-cv="dayview" data-v="' + d + '" title="이 날 자세히 보기"><b>' + dd.getDate() + "</b><span>" + K.WD[dd.getDay()] + "요일</span>" + (hol ? "<em>" + E(hol) + "</em>" : "") + "</button>" +
        '<div class="cv-wl">' + (evs.length ? evs.map(function (e) { return item(e, d, false); }).join("") : '<p class="cv-none">일정 없음</p>') +
        (x && x.exp.length ? '<a class="cv-wmk" href="#stock">소비기한 되는 재고 ' + x.exp.length + "건</a>" : "") + (x && x.close ? '<a class="cv-wmk" href="#report">' + (+x.close.slice(5)) + "월 마감 전</a>" : "") + "</div>" +
        '<button type="button" class="cv-wadd needs-write" data-cv="new" data-v="' + d + '">' + I.plus + "추가</button></section>";
    }
    return h + "</div>";
  }
  function title() {
    var c = u.pd(S.cur);
    if (S.view === "month") return c.getFullYear() + "년 " + (c.getMonth() + 1) + "월";
    if (S.view === "week") { var a = u.sow(c), b = u.add(a, 6); return (a.getMonth() + 1) + "월 " + a.getDate() + "일 ~ " + (b.getMonth() !== a.getMonth() ? (b.getMonth() + 1) + "월 " : "") + b.getDate() + "일"; }
    return u.longD(S.cur);
  }
  function legend() {
    return '<div class="cv-leg">' + K.CATS.map(function (c) { return '<span class="c-' + c[0] + '"><i></i>' + c[1] + "</span>"; }).join("") +
      '<label class="' + (B2() ? "bck" : "chk2") + '"><input type="checkbox" data-cvf="erp"' + (S.erp ? " checked" : "") + ">소비기한·월마감 표시</label></div>";
  }
  function cal() {
    var main = $("#main"); if (!main) return;
    var keepY = window.scrollY, keepFocus = document.activeElement && document.activeElement.name === "q" && document.activeElement.closest("#cvQuick");
    var acts = testBtn() + '<button type="button" class="' + bt("b") + ' needs-write" data-cv="newtask">' + I.send + '업무 전달</button><button type="button" class="' + bt("p") + ' needs-write" data-cv="new">' + I.plus + "일정 등록</button>";
    var filt = '<select data-cvf="filt" class="' + (B2() ? "bsel" : "") + '" aria-label="보기 범위">' + K.FILTS.map(function (f) { return '<option value="' + f[0] + '"' + (S.filt === f[0] ? " selected" : "") + ">" + f[1] + "</option>"; }).join("") + "</select>";
    var bar = '<div class="cv-tb"><div class="cv-nav"><button type="button" class="' + bt("ic") + '" data-cv="prev" aria-label="이전">' + I.prev + '</button><button type="button" class="' + bt("b") + '" data-cv="today">오늘</button><button type="button" class="' + bt("ic") + '" data-cv="next" aria-label="다음">' + I.next + '</button><h2 class="cv-ttl">' + E(title()) + "</h2></div>" +
      seg("view", [["month", "월"], ["week", "주"], ["day", "일"]], S.view, "cv-vs") +
      (B2() ? filt : '<label class="b1 sel cv-fs">' + I.filt + filt + "</label>") + "</div>";
    var body;
    if (S.view === "month") body = '<div class="cv-wrap"><div class="cv-main">' + monthHtml() + legend() + "</div>" + agenda(S.sel, false) + "</div>";
    else if (S.view === "week") body = weekHtml() + legend();
    else body = '<div class="cv-dayv">' + agenda(S.sel, true) + "</div>";
    var sub = S.view === "month" ? "날짜를 누르면 그날 일정이, 일정을 누르면 내용이 보입니다." : S.view === "week" ? "한 주 일정·업무를 날짜별로 봅니다. 날짜를 누르면 그날만 크게 봅니다." : "하루 일정·업무를 내용까지 봅니다. 화살표로 하루씩 넘깁니다.";
    main.innerHTML = '<div class="cv cv-cal">' + head("일정관리", sub, acts) + pushBar() + bar + body + "</div>";
    if (Math.abs(window.scrollY - keepY) > 2) window.scrollTo(0, keepY);
    if (keepFocus) { var q = $("#cvQuick input"); if (q) q.focus(); }
  }
  function afterPick() {
    if (wideM() || S.view !== "month") return;
    var sd = $("#cvSide"); if (!sd) return;
    var r = sd.getBoundingClientRect(), want = window.innerHeight * 0.5;
    if (r.top > want) window.scrollBy({ top: r.top - want, behavior: "smooth" });
  }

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
    main.innerHTML = '<div class="cv cv-tasks">' + head("업무공유", "다른 사람에게 일을 날짜와 함께 보내면 그 사람 달력에 들어가고 알림이 갑니다.", acts) + pushBar() +
      (B2() ? '<section class="bs"><div class="bs-b">' + tabs + tool + list + "</div></section>" : tabs + tool + list) + "</div>";
    if (keep) { var q = document.querySelector('[data-cvf="tq"]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
  }
  function tasksList() { var b = $("#cvTasks"); if (b) b.innerHTML = taskRows(); }

  /* ---------- 상세·입력 (오른쪽 시트) ---------- */
  function timeOpts(v) { var h = ""; for (var i = 0; i < 48; i++) { var t = u.pad(Math.floor(i / 2)) + ":" + (i % 2 ? "30" : "00"); h += '<option value="' + t + '"' + (t === v ? " selected" : "") + ">" + t + "</option>"; } if (v && h.indexOf('value="' + v + '"') < 0) h = '<option value="' + v + '" selected>' + v + "</option>" + h; return h; }
  function when2(iso) { return new Date(iso).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }); }
  function sheet() {
    var M = S.sheet, el = $("#sheet"); if (!M || !el) return;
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
        '<div class="row full"><button type="submit" class="' + bt("p") + '" id="cvSave">' + (M.id ? "저장" : isT2 ? I.send + "보내기" : "등록") + '</button><button type="button" class="' + bt("b") + '" data-cv="back">' + (M.id ? "돌아가기" : "닫기") + "</button></div></form>";
      h = sheetWrap(M.id ? (isT2 ? "업무 수정" : "일정 수정") : (isT2 ? "업무 전달" : "일정 등록"), isT2 ? "받는 사람 달력에 들어가고 알림이 갑니다" : "", "", f);
    }
    el.innerHTML = h;
    el.querySelectorAll(".dt").forEach(function (x) { if (typeof dtHint === "function") dtHint(x); });
  }

  /* ---------- 대시보드 카드 ---------- */
  function home(D) {
    var main = $("#main"); if (!main || (typeof st !== "undefined" && st.ui.route !== "home")) return;
    var list = (D.evs.length ? '<div class="cv-list">' + D.evs.slice(0, 8).map(function (e) { return item(e, D.today, false); }).join("") + "</div>" + (D.evs.length > 8 ? '<a class="dlink" href="#cal">' + (D.evs.length - 8) + "건 더 보기</a>" : "") : '<p class="' + (B2() ? "bempty" : "dempty") + '">오늘 일정이 없습니다.</p>') +
      '<a class="cv-hq" href="#tasks"><span><b>처리할 받은 업무</b><small>' + (D.fresh ? "새로 받은 업무 " + D.fresh + "건" : "받은 업무 중 완료하지 않은 것") + "</small></span><em>" + D.open + "건</em></a>";
    var html = sec("오늘 일정", '<a class="' + (B2() ? "bsh cvb-link" : "dlink") + '" href="#cal">캘린더 열기</a>', list, "cv cv-home");
    var el = $("#cvHome");
    if (el) el.outerHTML = html.replace("<section ", '<section id="cvHome" '); else main.insertAdjacentHTML("beforeend", html.replace("<section ", '<section id="cvHome" '));
  }

  K.ui = { cal: cal, tasks: tasks, tasksList: tasksList, sheet: sheet, home: home, afterPick: afterPick };
  var lastW = null;
  window.addEventListener("resize", function () { var w = (phone() ? "p" : "") + (wideM() ? "w" : ""); if (lastW !== null && w !== lastW && S.page) K.redraw(); lastW = w; });
  document.addEventListener("keydown", function (ev) {
    if ((ev.key === "Enter" || ev.key === " ") && ev.target && ev.target.matches && ev.target.matches('[data-cv="open"]:not(button)')) { ev.preventDefault(); ev.target.click(); }
  });
})();
