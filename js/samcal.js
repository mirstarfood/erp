/* MirstarFood ERP 휴대폰 일정관리 (삼성 캘린더 방식).
   - 폭 759px 이하에서만 씁니다. PC는 기존 일정관리 화면(cv-ref)을 그대로 씁니다.
   - 전체 화면 월간 달력: 좌우로 밀면 앞뒤 달이 손가락을 1:1로 따라 움직입니다.
   - 위로 밀거나 날짜를 누르면 달력이 접히고 아래에 그날 일정 창이 열립니다. 그 창도 좌우로 밀면 날짜가 바뀝니다.
   - 일정 등록·수정은 화면을 꽉 채우는 편집 화면에서 하고, 시각은 무한 순환 시·분 휠로 고릅니다.
   - 데이터는 ERPCal(events, event_to)을 그대로 씁니다. 저장·삭제·완료도 ERPCal이 합니다. */
(function () {
  "use strict";
  var K = window.ERPCal; if (!K) return;
  var S = K.S, u = K.u, m = K.m, E = u.esc, WD = K.WD;
  var LS_LUNAR = "erp.sam.lunar";

  var ST = { collapse: false, lunar: localStorage.getItem(LS_LUNAR) !== "0", wheel: null, catopen: false, pickYear: 0, navH: 0 };

  function phone() { return window.matchMedia("(max-width:759px)").matches; }
  function sb() { return window.erpSB || null; }
  function $(s) { return document.querySelector(s); }
  function pad(n) { return u.pad(n); }
  function svg(d, w) { return '<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="' + (w || 1.9) + '" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>'; }
  var IC = {
    left: svg("M15 5l-7 7 7 7"), right: svg("M9 5l7 7-7 7"), dot: svg("M5 12h.01M12 12h.01M19 12h.01", 2.6),
    bell: svg("M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"),
    clock: svg("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2"),
    cal: svg("M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"),
    people: svg("M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7"),
    send: svg("M4 12l16-8-6 16-2.5-6.5z"), check: svg("M5 12.5l4.5 4.5L19 7.5"), x: svg("M6 6l12 12M18 6L6 18"),
    note: svg("M5 4h11l3 3v13H5zM9 11h6M9 15h6"), back: svg("M15 5l-7 7 7 7"),
    home: svg("M4 11l8-7 8 7v9h-5v-6H9v6H4z")
  };

  /* ---------- 날짜 도우미 ---------- */
  function dim(y, mo) { return new Date(y, mo + 1, 0).getDate(); }
  function monthOf(d) { var x = u.pd(d); return new Date(x.getFullYear(), x.getMonth(), 1); }
  function shiftMonthStr(base, n) {
    var c = u.pd(base), y = c.getFullYear(), mo = c.getMonth() + n, d = c.getDate();
    return u.ymd(new Date(y, mo, Math.min(d, dim(y, mo))));
  }
  function lunar(d, full) {
    try {
      var s = new Intl.DateTimeFormat("ko-KR-u-ca-chinese", { month: "numeric", day: "numeric" }).format(d);
      var n = String(s).match(/\d+/g);
      if (n && n.length >= 2) return full ? "음력 " + n[0] + "월 " + n[1] + "일" : n[0] + "." + n[1];
    } catch (e) {}
    return "";
  }
  function eStart(e) { return new Date(e.start_at); }
  function cmp(a, b) {
    var ma = m.multi(a) ? 0 : 1, mb = m.multi(b) ? 0 : 1;
    if (ma !== mb) return ma - mb;
    if (a.all_day !== b.all_day) return a.all_day ? -1 : 1;
    return a.start_at < b.start_at ? -1 : a.start_at > b.start_at ? 1 : (a.title < b.title ? -1 : 1);
  }

  /* ---------- 일정 데이터 (앞뒤 달까지) ---------- */
  var cache = {}, busy = {}, evRef = null, paintT = 0;
  function gridStart(y, mo) { var f = new Date(y, mo, 1); return new Date(y, mo, 1 - f.getDay()); }
  function weeksOf(y, mo) { var f = new Date(y, mo, 1), l = new Date(y, mo + 1, 0); return Math.ceil((f.getDay() + l.getDate()) / 7); }
  function allEv() {
    var seen = {}, out = [];
    function add(e) { if (e && e.id && !seen[e.id]) { seen[e.id] = 1; out.push(e); } }
    (S.ev || []).forEach(add);
    for (var k in cache) (cache[k] || []).forEach(add);
    return out;
  }
  function evsOn(d) {
    return allEv().filter(function (e) { return m.filtOk(e) && m.evS(e) <= d && m.evE(e) >= d; }).sort(cmp);
  }
  function ensure(y, mo) {
    var key = y + "-" + pad(mo + 1);
    if (cache[key] || busy[key] || !sb()) return;
    var from = gridStart(y, mo), to = u.add(from, weeksOf(y, mo) * 7);
    busy[key] = 1;
    sb().from("events").select("*,event_to(event_id,user_id,status,seen_at,done_at)")
      .gte("end_at", from.toISOString()).lt("start_at", to.toISOString()).order("start_at").limit(3000)
      .then(function (r) {
        delete busy[key];
        if (r && !r.error) { cache[key] = r.data || []; later(); }
      }, function () { delete busy[key]; });
  }
  function later() { clearTimeout(paintT); paintT = setTimeout(function () { if (S.page === "cal" && !S.scr && phone()) render(); }, 60); }

  /* ---------- 화면 ---------- */
  function title(y, mo) { return (y === new Date().getFullYear() ? "" : y + "년 ") + (mo + 1) + "월"; }

  function navEl() {
    var tb = document.querySelector(".tabbar"), nv = document.querySelector(".nav, .bnav");
    if (tb && getComputedStyle(tb).display !== "none") return tb;
    if (nv && getComputedStyle(nv).display !== "none" && getComputedStyle(nv).position === "fixed") return nv;
    return null;
  }
  function topBar(y, mo) {
    var t = u.pd(u.today());
    return '<div class="sam-top">' +
      (navEl() ? "" : '<a class="sam-ic" href="#home" aria-label="홈">' + IC.home + '</a>') +
      '<button type="button" class="sam-ic" data-sam="prev" aria-label="이전 달">' + IC.left + '</button>' +
      '<button type="button" class="sam-mo" data-sam="pick">' + title(y, mo) + '<i></i></button>' +
      '<button type="button" class="sam-ic" data-sam="next" aria-label="다음 달">' + IC.right + '</button>' +
      '<span class="grow"></span>' +
      '<button type="button" class="sam-today" data-sam="today" aria-label="오늘">' + t.getDate() + '</button>' +
      '<button type="button" class="sam-ic" data-sam="menu" aria-label="더보기">' + IC.dot + '</button>' +
      '</div>';
  }

  function evLine(e) {
    var c = "c-" + E(e.color || "blue");
    if (e.all_day || m.multi(e)) return '<span class="sam-epill ' + c + '">' + E(e.title) + '</span>';
    return '<span class="sam-line"><i class="' + c + '"></i><span>' + E(e.title) + '</span></span>';
  }
  function cell(y, mo, marks) {
    var T = u.today(), dd = y.getDate(), key = u.ymd(y), hol = K.HOL[key];
    var evs = evsOn(key), mk = marks ? marks[key] : null;
    var cls = "sam-d";
    if (y.getMonth() !== mo) cls += " out";
    if (key === T) cls += " today";
    if (key === S.sel) cls += " sel";
    if (y.getDay() === 0 || hol) cls += " sun"; else if (y.getDay() === 6) cls += " sat";
    if (evs.length) cls += " has";
    var h = '<div class="' + cls + '" data-sam="day" data-d="' + key + '" role="button" tabindex="0" aria-label="' + E(u.longD(key) + (evs.length ? ", 일정 " + evs.length + "건" : "")) + '">' +
      '<span class="sam-dh"><b>' + dd + '</b>' + (mk ? '<i class="sam-mk" title="' + (mk.exp.length ? "소비기한 " + mk.exp.length + "건 " : "") + (mk.close ? "월마감 전" : "") + '"></i>' : '') + '</span>';
    if (ST.lunar) { var lu = (y.getDay() === 0 || key === T) ? lunar(y) : ""; if (lu) h += '<span class="sam-lu">' + E(lu) + '</span>'; }
    h += '<span class="sam-ce">' + evs.slice(0, 3).map(evLine).join("") + (evs.length > 3 ? '<span class="sam-more">+' + (evs.length - 3) + '</span>' : "") + '</span>';
    h += '<span class="sam-cb">' + evs.slice(0, 4).map(function (e) { return '<i class="c-' + E(e.color || "blue") + '"></i>'; }).join("") + '</span>';
    return h + '</div>';
  }
  function pane(y, mo) {
    var first = gridStart(y, mo), weeks = weeksOf(y, mo), h = '<div class="sam-pane">';
    var marks = S.erp ? m.erpMarks(first, u.add(first, weeks * 7)) : null;
    for (var w = 0; w < weeks; w++) {
      h += '<div class="sam-week">';
      for (var i = 0; i < 7; i++) h += cell(u.add(first, w * 7 + i), mo, marks);
      h += '</div>';
    }
    return h + '</div>';
  }

  function statusChip(e) {
    var r = m.role(e); if (e.kind !== "task") return "";
    var st = m.statusOf(e); if (!st) return "";
    return '<em class="sam-st s-' + st + '">' + E(K.STN[st]) + '</em>';
  }
  function dayRow(e, d) {
    var tm = m.timeOn(e, d), sub = [];
    if (!e.all_day) sub.push(m.timeOn(e, d));
    var who = m.whoText(e); if (who) sub.push(who);
    if (e.memo) sub.push(e.memo.split("\n")[0]);
    return '<button type="button" class="sam-dr c-' + E(e.color || "blue") + (m.isDone(e) ? " done" : "") + '" data-cv="open" data-id="' + E(e.id) + '">' +
      '<span class="sam-dt">' + E(tm) + '</span>' +
      '<i class="sam-dbar"></i>' +
      '<span class="sam-di"><span class="sam-dt1">' + (e.kind === "task" ? '<em class="sam-tk">' + (m.role(e) === "recv" ? "받은 업무" : "보낸 업무") + '</em>' : "") + '<b>' + E(e.title) + '</b>' + statusChip(e) + '</span>' +
      (sub.length ? '<small>' + E(sub.join(" · ")) + '</small>' : "") + '</span></button>';
  }
  function erpBlock(d) {
    if (!S.erp) return "";
    var x = m.erpDay(d), h = "";
    if (x.exp.length) h += '<a class="sam-erp" href="#stock"><b>소비기한 되는 재고 ' + x.exp.length + '건</b><span>재고현황</span></a>';
    if (x.close) h += '<a class="sam-erp" href="#report"><b>' + (+x.close.slice(5)) + '월 마감 전</b><span>분석·마감</span></a>';
    return h;
  }
  function dayPane(d) {
    var dd = u.pd(d), evs = evsOn(d), hol = K.HOL[d];
    var h = '<div class="sam-dp"><div class="sam-dhead">' +
      '<div class="sam-dh2"><b>' + dd.getDate() + '</b><span>' + WD[dd.getDay()] + '요일</span>' +
      (ST.lunar ? '<em>' + E(lunar(dd, true)) + '</em>' : "") +
      (hol ? '<em class="sam-hol">' + E(hol) + '</em>' : "") + '</div>' +
      '<button type="button" class="sam-task" data-cv="newtask" data-v="' + d + '">' + IC.send + '</button>' +
      '</div>';
    h += '<div class="sam-dlist">';
    if (!S.loaded && !evs.length) h += '<div class="sam-dempty"><span>불러오는 중입니다.</span></div>';
    else if (!evs.length) h += '<button type="button" class="sam-dempty" data-cv="new" data-v="' + d + '" data-h="9">' + IC.note + '<span>여기를 눌러 일정을 추가해 보세요.</span></button>';
    else h += evs.map(function (e) { return dayRow(e, d); }).join("");
    h += erpBlock(d) + '</div></div>';
    return h;
  }

  /* 화면을 #main 안이 아니라 body 바로 아래에 그립니다. 2안 main에는 container(contain: layout)가 걸려 있어
     그 안의 position:fixed가 화면이 아니라 main을 기준으로 잡히기 때문입니다. */
  function host() {
    var r = document.getElementById("samRoot");
    if (!r) { r = document.createElement("div"); r.id = "samRoot"; document.body.appendChild(r); }
    return r;
  }
  function render() {
    var main = $("#main"); if (!main) return;
    if (evRef !== S.ev) { evRef = S.ev; cache = {}; }
    var cur = u.pd(S.cur), y = cur.getFullYear(), mo = cur.getMonth();
    var pm = new Date(y, mo - 1, 1), nm = new Date(y, mo + 1, 1);
    var sdp = u.pd(S.sel), prevD = u.ymd(u.add(sdp, -1)), nextD = u.ymd(u.add(sdp, 1));
    var html = '<div class="sam' + (ST.collapse ? " is-collapsed" : "") + '" id="sam">' +
      topBar(y, mo) +
      '<div class="sam-stage">' +
      '<div class="sam-cal" id="samCal"><div class="sam-wd">' +
      ["일", "월", "화", "수", "목", "금", "토"].map(function (w, i) { return '<span' + (i === 0 ? ' class="sun"' : i === 6 ? ' class="sat"' : '') + '>' + w + '</span>'; }).join("") +
      '</div><div class="sam-vp"><div class="sam-slide" id="samWeeks">' +
      pane(pm.getFullYear(), pm.getMonth()) + pane(y, mo) + pane(nm.getFullYear(), nm.getMonth()) +
      '</div></div></div>' +
      '<div class="sam-detail" id="samDetail"><div class="sam-dslide" id="samDays">' +
      dayPane(prevD) + dayPane(S.sel) + dayPane(nextD) +
      '</div></div>' +
      '</div>' +
      '<button type="button" class="sam-pill" data-cv="new" data-v="' + S.sel + '" data-h="9"><span>' + (sdp.getMonth() + 1) + '월 ' + sdp.getDate() + '일에 추가</span><b>+</b></button>' +
      sheets(y, mo) +
      '</div>';
    main.innerHTML = "";
    host().innerHTML = html;
    document.body.classList.add("sam-on", "sam-lock");
    navInset();
    bind();
    ensure(pm.getFullYear(), pm.getMonth()); ensure(y, mo); ensure(nm.getFullYear(), nm.getMonth());
  }

  function navInset() {
    var el = navEl(), h = 0;
    try { if (el) h = el.offsetHeight; } catch (e) {}
    ST.navH = h;
    document.documentElement.style.setProperty("--sam-nav", h + "px");
  }

  /* ---------- 겹쳐 뜨는 창 ---------- */
  function sheets(y, mo) {
    return '<div class="sam-back" id="samBack" data-sam="close"></div>' +
      '<div class="sam-sheet" id="samPick"><div class="sam-sh"><button type="button" data-sam="py" data-v="-1">‹</button><b id="samPickYear">' + y + '년</b><button type="button" data-sam="py" data-v="1">›</button></div><div class="sam-pgrid" id="samPickGrid"></div></div>' +
      '<div class="sam-sheet" id="samMenu"><div class="sam-sh"><b>일정관리 설정</b><button type="button" class="sam-x" data-sam="close">' + IC.x + '</button></div>' +
      '<div class="sam-mrow"><span>보기 범위</span><select data-cvf="filt" aria-label="보기 범위">' + K.FILTS.map(function (f) { return '<option value="' + f[0] + '"' + (S.filt === f[0] ? " selected" : "") + '>' + f[1] + '</option>'; }).join("") + '</select></div>' +
      '<div class="sam-mrow"><span>음력 표시</span><label class="sam-sw"><input type="checkbox" data-sam="lunar"' + (ST.lunar ? " checked" : "") + '><i></i></label></div>' +
      '<div class="sam-mrow"><span>소비기한·월마감 표시</span><label class="sam-sw"><input type="checkbox" data-cvf="erp"' + (S.erp ? " checked" : "") + '><i></i></label></div>' +
      '<div class="sam-mrow"><span>기기 알림</span>' +
      (K.pushState() === "on" ? '<b class="sam-on-b">켜짐</b>' : '<button type="button" class="sam-mini" data-cv="push-on">켜기</button>') +
      '</div>' +
      (K.pushState() === "on" ? '<button type="button" class="sam-wide" data-cv="push-test">알림 테스트 보내기</button>' : "") +
      '</div>';
  }
  function pickGrid(year, curM) {
    var g = $("#samPickGrid"); if (!g) return;
    var h = "";
    for (var i = 0; i < 12; i++) h += '<button type="button" class="sam-pb' + (i === curM ? " on" : "") + '" data-sam="pmon" data-v="' + i + '">' + (i + 1) + '월</button>';
    g.innerHTML = h;
    var t = $("#samPickYear"); if (t) t.textContent = year + "년";
  }
  function openSheet(id) {
    var b = $("#samBack"), el = document.getElementById(id);
    if (b) b.classList.add("on"); if (el) el.classList.add("on");
  }
  function closeSheets() {
    ["samBack", "samPick", "samMenu"].forEach(function (id) { var el = document.getElementById(id); if (el) el.classList.remove("on"); });
  }

  /* ---------- 손가락 ---------- */
  var swiped = 0;
  function attach(el, slide, onH, onV) {
    if (!el || !slide) return;
    var sx = 0, sy = 0, mode = null, anim = false;
    el.addEventListener("touchstart", function (e) {
      if (anim || e.touches.length !== 1) return;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; mode = null;
      slide.style.transition = "none";
    }, { passive: true });
    el.addEventListener("touchmove", function (e) {
      if (anim || e.touches.length !== 1) return;
      var dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
      if (!mode && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) mode = Math.abs(dx) > Math.abs(dy) ? "h" : "v";
      if (mode === "h") slide.style.transform = "translateX(calc(-33.333333% + " + dx + "px))";
    }, { passive: true });
    el.addEventListener("touchend", function (e) {
      var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (mode === "h") {
        var th = Math.min(75, el.clientWidth * 0.2);
        slide.style.transition = "transform .28s cubic-bezier(.22,1,.36,1)";
        if (Math.abs(dx) > th) {
          anim = true; swiped = Date.now();
          var dir = dx < 0 ? 1 : -1;
          slide.style.transform = dir > 0 ? "translateX(-66.666667%)" : "translateX(0%)";
          setTimeout(function () { anim = false; onH(dir); }, 290);
        } else slide.style.transform = "translateX(-33.333333%)";
      } else if (mode === "v" && Math.abs(dy) > 40) {
        swiped = Date.now(); onV(dy < 0 ? -1 : 1);
      }
    }, { passive: true });
  }
  function bind() {
    attach($("#samCal"), $("#samWeeks"), function (dir) {
      S.sel = shiftMonthStr(S.sel, dir); S.cur = u.ymd(monthOf(S.sel));
      K.redraw();
    }, function (dir) {
      if ((dir < 0 && !ST.collapse) || (dir > 0 && ST.collapse)) { ST.collapse = !ST.collapse; K.redraw(); }
    });
    attach($("#samDetail"), $("#samDays"), function (dir) {
      S.sel = u.ymd(u.add(u.pd(S.sel), dir)); S.cur = u.ymd(monthOf(S.sel));
      K.redraw();
    }, function (dir) {
      if (dir > 0 && ST.collapse) { ST.collapse = false; K.redraw(); }
    });
  }

  /* ---------- 누르기 ---------- */
  document.addEventListener("click", function (ev) {
    var t = ev.target; if (!t || !t.closest) return;
    var a = t.closest("[data-sam]"); if (!a) return;
    if (!a.closest(".sam") && !a.closest(".samf")) return;
    if (Date.now() - swiped < 350) { ev.preventDefault(); return; }
    var k = a.getAttribute("data-sam"), v = a.getAttribute("data-v");
    if (k === "day") {
      var d = a.getAttribute("data-d");
      if (d === S.sel) ST.collapse = !ST.collapse;
      else { S.sel = d; if (d.slice(0, 7) !== S.cur.slice(0, 7)) S.cur = d; ST.collapse = true; }
      K.redraw();
    } else if (k === "prev" || k === "next") {
      var dir = k === "prev" ? -1 : 1;
      S.sel = shiftMonthStr(S.sel, dir); S.cur = u.ymd(monthOf(S.sel)); K.redraw();
    } else if (k === "today") {
      S.sel = S.cur = u.today(); K.redraw();
    } else if (k === "pick") {
      ST.pickYear = u.pd(S.cur).getFullYear(); pickGrid(ST.pickYear, u.pd(S.cur).getMonth()); openSheet("samPick");
    } else if (k === "py") {
      ST.pickYear += +v;
      pickGrid(ST.pickYear, ST.pickYear === u.pd(S.cur).getFullYear() ? u.pd(S.cur).getMonth() : -1);
    } else if (k === "pmon") {
      var yy = ST.pickYear, mm = +v, c = u.pd(S.sel);
      S.sel = u.ymd(new Date(yy, mm, Math.min(c.getDate(), dim(yy, mm))));
      S.cur = u.ymd(new Date(yy, mm, 1));
      closeSheets(); K.redraw();
    } else if (k === "menu") {
      openSheet("samMenu");
    } else if (k === "close") {
      closeSheets();
    } else if (k === "lunar") {
      ST.lunar = !!a.checked;
      localStorage.setItem(LS_LUNAR, ST.lunar ? "1" : "0");
      closeSheets(); K.redraw();
    } else if (k === "catopen") {
      var row = a.closest(".samf") && a.closest(".samf").querySelector(".samf-cats");
      if (row) row.hidden = !row.hidden;
    } else if (k === "wheel") {
      openWheel(a.getAttribute("data-k"));
    } else if (k === "del") {
      doDelete();
    }
  });
  document.addEventListener("click", function (ev) {
    var t = ev.target; if (!t || !t.closest) return;
    var c = t.closest(".samf [data-cv=\"cat\"]"); if (!c) return;
    var f = t.closest(".samf"), M = S.sheet; if (!f || !M) return;
    var dot = f.querySelector(".samf-dot");
    if (dot) dot.className = "samf-dot c-" + M.cat;
    var row = f.querySelector(".samf-cats"); if (row) row.hidden = true;
  });

  document.addEventListener("keydown", function (ev) {
    var a = ev.target; if (!a || !a.closest || !a.closest(".sam")) return;
    if ((ev.key === "Enter" || ev.key === " ") && a.getAttribute("data-sam") === "day") { ev.preventDefault(); a.click(); }
  });

  /* ---------- 편집 화면 ---------- */
  function remOpts(M) { return (M.all_day ? K.REMIND_D : K.REMIND_T).map(function (o) { return '<option value="' + o[0] + '"' + (String(M.remind) === o[0] ? " selected" : "") + '>' + o[1] + '</option>'; }).join(""); }
  function dateLab(s) { var d = u.pd(s); return d.getFullYear() + "년<br>" + (d.getMonth() + 1) + "월 " + d.getDate() + "일 (" + WD[d.getDay()] + ")"; }
  function dateBlock(M, isT) {
    var sd = '<label class="samf-date"><span id="samSdLab">' + dateLab(M.sd) + '</span><input type="date" name="sd" value="' + M.sd + '" aria-label="' + (isT ? "기한" : "시작일") + '"></label>';
    var ed = isT ? "" : '<label class="samf-date"><span id="samEdLab">' + dateLab(M.ed) + '</span><input type="date" name="ed" value="' + M.ed + '" aria-label="종료일"></label>';
    var st = '<button type="button" class="samf-time' + (ST.wheel === "st" ? " on" : "") + '" data-sam="wheel" data-k="st" id="samStBtn">' + E(M.st) + '</button>';
    var et = isT ? "" : '<button type="button" class="samf-time' + (ST.wheel === "et" ? " on" : "") + '" data-sam="wheel" data-k="et" id="samEtBtn">' + E(M.et) + '</button>';
    if (isT) return '<div class="samf-times one"><div class="samf-tc">' + sd + st + '</div></div>';
    return '<div class="samf-times"><div class="samf-tc">' + sd + st + '</div><div class="samf-arrow">→</div><div class="samf-tc">' + ed + et + '</div></div>';
  }
  function form() {
    var main = $("#main"), M = S.sheet; if (!main || !M) return;
    var isT = M.kind === "task", others = (S.users || []).filter(function (x) { return x.id !== S.me; });
    var ttl = M.id ? (isT ? "업무 수정" : "일정 수정") : (isT ? "업무 전달" : "일정 등록");
    var cats = K.CATS.map(function (c) { return '<button type="button" class="samf-cat c-' + c[0] + '" data-cv="cat" data-v="' + c[0] + '" aria-pressed="' + (M.cat === c[0]) + '"><i></i>' + c[1] + '</button>'; }).join("");
    var ppl = isT ? '<div class="samf-sec"><h4>받는 사람 <span>(여러 명 가능)</span></h4><div class="samf-chips">' +
      (others.length ? others.map(function (x) { return '<button type="button" class="samf-chip" data-cv="to" data-v="' + x.id + '" aria-pressed="' + (M.to.indexOf(x.id) >= 0) + '">' + E(x.name || "이름 없음") + '</button>'; }).join("") : '<span class="samf-none">다른 사용자가 없습니다.</span>') +
      '</div></div>' : "";
    var kind = M.id ? "" : '<div class="samf-kind">' + [["event", "내 일정"], ["task", "업무 전달"]].map(function (o) {
      return '<button type="button" data-cv="kind" data-v="' + o[0] + '" aria-pressed="' + (M.kind === o[0]) + '">' + o[1] + '</button>';
    }).join("") + '</div>';
    var share = isT ? "" : '<div class="samf-row"><span>공개 범위</span><div class="samf-seg">' +
      '<button type="button" data-cv="shared" data-v="0" aria-pressed="' + !M.shared + '">나만 보기</button>' +
      '<button type="button" data-cv="shared" data-v="1" aria-pressed="' + !!M.shared + '">전체 공개</button></div></div>';
    main.innerHTML = "";
    host().innerHTML = '<form id="cvForm" class="samf" novalidate autocomplete="off">' +
      '<div class="samf-top"><button type="button" class="samf-x" data-cv="cancel" aria-label="취소">' + IC.back + '</button><b>' + ttl + '</b><span></span></div>' +
      '<div class="samf-body">' +
      kind +
      '<div class="samf-trow"><input type="text" name="title" maxlength="200" value="' + E(M.title) + '" placeholder="' + (isT ? "업무 내용" : "제목") + '"><button type="button" class="samf-dot c-' + E(M.cat) + '" data-sam="catopen" aria-label="색상·분류"></button></div>' +
      '<div class="samf-cats"' + (ST.catopen ? "" : " hidden") + '>' + cats + '</div>' +
      '<div class="samf-row"><span>하루 종일</span><label class="samf-sw"><input type="checkbox" name="all_day"' + (M.all_day ? " checked" : "") + '><i></i></label></div>' +
      (M.all_day ? "" : dateBlock(M, isT)) +
      '<div class="samf-wheel" id="samWheel"' + (ST.wheel ? "" : " hidden") + '><div class="samf-wc" id="wmH"></div><b>:</b><div class="samf-wc" id="wmM"></div></div>' +
      '<div class="samf-row"><span>미리 알림</span><select name="remind">' + remOpts(M) + '</select></div>' +
      share +
      ppl +
      '<div class="samf-sec"><h4>메모</h4><textarea name="memo" rows="4" maxlength="4000" placeholder="메모를 남겨 두세요">' + E(M.memo) + '</textarea></div>' +
      '<div class="samf-err" id="cvErr" role="alert"></div>' +
      '</div>' +
      '<div class="samf-float"><div class="samf-pill">' +
      '<button type="button" data-cv="cancel">취소</button><i></i>' +
      (M.id ? '<button type="button" class="del" data-sam="del">삭제</button><i></i>' : '') +
      '<button type="submit" id="cvSave">저장</button>' +
      '</div></div>' +
      '</form>';
    document.body.classList.add("sam-on", "sam-lock");
    navInset();
    bindForm();
  }
  function bindForm() {
    var f = $("#cvForm"); if (!f) return;
    f.addEventListener("change", function (ev) {
      var t = ev.target;
      if (t && t.name === "sd") { var l = $("#samSdLab"); if (l) l.innerHTML = dateLab(t.value); }
      if (t && t.name === "ed") { var l2 = $("#samEdLab"); if (l2) l2.innerHTML = dateLab(t.value); }
    });
    buildWheel();
    if (ST.wheel) placeWheel(ST.wheel);
  }

  /* ---------- 무한 순환 시·분 휠 ---------- */
  var WH = 48, REPS = 5, MID = 2, wLock = false, wT = 0, wTimer = 0;
  function buildWheel() {
    var h = $("#wmH"), mi = $("#wmM"); if (!h || !mi) return;
    var s = '<i class="samf-wp"></i>', r, i;
    for (r = 0; r < REPS; r++) for (i = 0; i < 24; i++) s += '<span class="samf-wi" data-i="' + (r * 24 + i) + '">' + pad(i) + '</span>';
    h.innerHTML = s + '<i class="samf-wp"></i>';
    s = '<i class="samf-wp"></i>';
    for (r = 0; r < REPS; r++) for (i = 0; i < 12; i++) s += '<span class="samf-wi" data-i="' + (r * 12 + i) + '">' + pad(i * 5) + '</span>';
    mi.innerHTML = s + '<i class="samf-wp"></i>';
    h.addEventListener("scroll", onWheel, { passive: true });
    mi.addEventListener("scroll", onWheel, { passive: true });
    h.addEventListener("click", function (e) { var it = e.target.closest(".samf-wi"); if (it) h.scrollTo({ top: (+it.dataset.i) * WH, behavior: "smooth" }); });
    mi.addEventListener("click", function (e) { var it = e.target.closest(".samf-wi"); if (it) mi.scrollTo({ top: (+it.dataset.i) * WH, behavior: "smooth" }); });
  }
  function openWheel(k) {
    var M = S.sheet; if (!M) return;
    ST.wheel = ST.wheel === k ? null : k;
    var w = $("#samWheel");
    if (!w) return;
    if (!ST.wheel) { w.hidden = true; markTimeBtn(); return; }
    w.hidden = false;
    markTimeBtn();
    placeWheel(ST.wheel);
  }
  function markTimeBtn() {
    var a = $("#samStBtn"), b = $("#samEtBtn");
    if (a) a.classList.toggle("on", ST.wheel === "st");
    if (b) b.classList.toggle("on", ST.wheel === "et");
  }
  function placeWheel(k) {
    var h = $("#wmH"), mi = $("#wmM"), M = S.sheet; if (!h || !mi || !M) return;
    var v = k === "et" ? M.et : M.st, p = String(v || "09:00").split(":"), hh = +p[0] || 0, mm = Math.round((+p[1] || 0) / 5);
    var hi = MID * 24 + hh, mi2 = MID * 12 + Math.max(0, Math.min(11, mm));
    wLock = true;
    h.scrollTop = hi * WH; mi.scrollTop = mi2 * WH;
    paintChoice(h, hi); paintChoice(mi, mi2);
    setTimeout(function () { wLock = false; }, 80);
  }
  function paintChoice(col, idx) {
    col.querySelectorAll(".samf-wi").forEach(function (el) { el.classList.toggle("on", +el.dataset.i === idx); });
  }
  function onWheel() {
    if (wLock) return;
    clearTimeout(wT); wT = setTimeout(applyWheel, 90);
  }
  function applyWheel() {
    var h = $("#wmH"), mi = $("#wmM"), M = S.sheet; if (!h || !mi || !M || !ST.wheel) return;
    var hi = Math.max(0, Math.min(REPS * 24 - 1, Math.round(h.scrollTop / WH)));
    var mi2 = Math.max(0, Math.min(REPS * 12 - 1, Math.round(mi.scrollTop / WH)));
    var v = pad(((hi % 24) + 24) % 24) + ":" + pad((((mi2 % 12) + 12) % 12) * 5);
    if (ST.wheel === "st") {
      M.st = v; var sb1 = $("#samStBtn"); if (sb1) sb1.textContent = v;
      if (String(M.et) <= v) { M.et = plusHour(v); var eb = $("#samEtBtn"); if (eb) eb.textContent = M.et; }
    } else {
      M.et = v; var eb2 = $("#samEtBtn"); if (eb2) eb2.textContent = v;
    }
    paintChoice(h, hi); paintChoice(mi, mi2);
    var hT = MID * 24 + (((hi % 24) + 24) % 24), mT = MID * 12 + (((mi2 % 12) + 12) % 12);
    if (hi < 24 || hi >= 24 * (REPS - 1) || mi2 < 12 || mi2 >= 12 * (REPS - 1)) {
      wLock = true;
      h.scrollTop = hT * WH; mi.scrollTop = mT * WH;
      paintChoice(h, hT); paintChoice(mi, mT);
      requestAnimationFrame(function () { wLock = false; });
    }
  }
  function plusHour(v) {
    var p = v.split(":"), t = Math.min(23 * 60 + 30, (+p[0]) * 60 + (+p[1]) + 60);
    return pad(Math.floor(t / 60)) + ":" + pad(t % 60);
  }

  /* ---------- 삭제 ---------- */
  function say(m2) { try { if (typeof toast === "function") toast(m2); } catch (e) {} }
  function doDelete() {
    var M = S.sheet; if (!M || !M.id) return;
    var id = M.id, isT = M.kind === "task";
    var title = isT ? "이 업무를 취소할까요?" : "이 일정을 삭제할까요?";
    var body = E(M.title || "") + (isT ? "<br>받은 사람에게 취소 알림이 갑니다." : "");
    var ok = isT ? "업무 취소" : "삭제";
    var run = function () {
      if (!sb()) return;
      sb().from("events").delete().eq("id", id).then(function (r) {
        if (r && r.error) { say("삭제하지 못했습니다"); return; }
        say(isT ? "업무를 취소했습니다" : "삭제했습니다");
        [S.ev, S.recv, S.sent].forEach(function (arr) {
          if (!arr) return;
          for (var i = arr.length - 1; i >= 0; i--) if (arr[i].id === id) arr.splice(i, 1);
        });
        if (S.focus && S.focus.id === id) S.focus = null;
        S.sheet = null; S.scr = ""; S.evId = null; S.stack = [];
        cache = {};
        K.redraw();
      });
    };
    if (typeof ask === "function") {
      ask(title, body, "", ok).then(function (v) { if (v !== null) run(); });
    } else if (window.confirm(title)) run();
  }

  /* ---------- 정리 ---------- */
  function off() {
    document.body.classList.remove("sam-on", "sam-lock");
    ST.wheel = null;
    var r = document.getElementById("samRoot");
    if (r) r.innerHTML = "";
  }
  function clean() { off(); ST.collapse = false; }

  var leave0 = K.leave;
  K.leave = function () { off(); try { leave0.call(K); } catch (e) {} };

  var rz = 0;
  window.addEventListener("resize", function () {
    clearTimeout(rz);
    rz = setTimeout(function () {
      if (!document.body.classList.contains("sam-on")) return;
      navInset();
      if (S.page === "cal" && !S.scr) K.redraw();
    }, 160);
  });

  window.ERPSam = { on: phone, month: render, form: form, off: off, clean: clean };
})();
