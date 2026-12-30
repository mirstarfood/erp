/* MirstarFood ERP 업무공유 — 삼성 캘린더·리마인더 톤의 전체 화면 (css/samtask.css 와 짝).
   - 일정관리(samcalpc)와 같은 표면·둥근 카드·파란 액션 색으로 맞춘 실무자 화면입니다.
   - 위: 업무 전달(프라이머리)·검색·다크 / 탭(전체·받은·보낸) / 상태·담당자 필터 / 숫자 요약
     가운데: 지연·오늘·내일·이번 주·다음 주·완료로 묶은 카드 목록, 오른쪽: 업무 상세, 창: 업무 전달·수정
   - 데이터는 ERPCal 그대로 씁니다: S.recv, S.sent, event_to 상태(안 읽음·확인함·완료).
     저장·상태 변경·수정·삭제·검색은 cal.js 가 하고, 이 파일은 화면만 그립니다.
     cal.js·calui.js 의 화면 함수(ui.tasks·ui.tasksList·ui.sheet·ui.pop …)를 감싸 끼워 넣습니다.
   ERP 화면에서 사용합니다. */
(function () {
  "use strict";
  var K = window.ERPCal; if (!K) return;
  var S = K.S, u = K.u, m = K.m, E = u.esc;
  var LS = { tab: "erp.samt.tab", filt: "erp.samt.filt", dark: "erp.sampc.dark" };
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function $(s, r) { return (r || document).querySelector(s); }
  function svg(d, w) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="' + (w || 1.9) + '" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  }
  var IC = {
    send: svg("M4 12l16-8-6 16-2.5-6.5z"), plus: svg("M12 5v14M5 12h14", 2), search: svg("M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4"),
    check: svg("M5 12.5l4.5 4.5L19 7.5", 2.1), x: svg("M6 6l12 12M18 6L6 18", 2.1), moon: svg("M20 14.5A8 8 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"),
    inbox: svg("M4 13l2-8h12l2 8M4 13v5h16v-5M4 13h5l1 2h4l1-2h5"), task: svg("M9 5h10M9 12h10M9 19h10M4 5h.01M4 12h.01M4 19h.01", 2.1),
    clock: svg("M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2"), cal: svg("M3.5 5h17v15h-17zM3.5 10h17M8 3v4M16 3v4"),
    alert: svg("M12 4l9 16H3zM12 10v4M12 17.5h.01"), flag: svg("M6 4v17M6 5h11l-2 4 2 4H6")
  };

  var ST = {
    tab: (function () { var v = ls(LS.tab); return v === "in" || v === "out" ? v : "all"; })(),
    filt: (function () { var v = ls(LS.filt); return v === "open" || v === "done" || v === "all" ? v : "open"; })(),
    person: "", quick: "", sel: null, scroll: 0, dark: ls(LS.dark) === "1"
  };
  var GROUPS = [
    ["late", "기한 지남", "late"], ["today", "오늘 마감", ""], ["tomorrow", "내일", ""],
    ["week", "이번 주", ""], ["later", "다음 주 이후", ""], ["done", "완료한 업무", "done"]
  ];

  /* ---------- 데이터 고르기 ---------- */
  function poolFor(tab) {
    var src = tab === "in" ? (S.recv || []) : tab === "out" ? (S.sent || []) : (S.recv || []).concat(S.sent || []);
    var seen = {}, out = [];
    src.forEach(function (e) { if (e && e.kind === "task" && !seen[e.id]) { seen[e.id] = 1; out.push(e); } });
    return out;
  }
  function stCode(e) {
    var r = m.role(e);
    if (r === "recv") { var x = m.myRow(e); return x ? x.status : ""; }
    if (r === "sent") return m.statusOf(e);
    return "";
  }
  function groupOf(e) {
    if (m.isDone(e)) return "done";
    var due = m.evE(e), T = u.today();
    if (due < T) return "late";
    if (due === T) return "today";
    if (due === u.addS(T, 1)) return "tomorrow";
    var wEnd = u.ymd(u.add(u.sow(u.pd(T)), 6));
    if (due <= wEnd) return "week";
    return "later";
  }
  function qText(e) {
    return [e.title, e.memo, K.CATN[e.color], S.uname[e.owner],
      m.names(m.tos(e).map(function (t) { return t.user_id; }))].join(" ").toLowerCase();
  }
  function pass(e, tab) {
    var done = m.isDone(e);
    if (ST.quick) {
      var g = groupOf(e);
      if (ST.quick === "late" && g !== "late") return false;
      if (ST.quick === "today" && g !== "today") return false;
      if (ST.quick === "week" && g !== "tomorrow" && g !== "week") return false;
      if (ST.quick === "done" && g !== "done") return false;
    } else {
      if (ST.filt === "open" && done) return false;
      if (ST.filt === "done" && !done) return false;
    }
    if (ST.person) {
      var owner = e.owner === ST.person;
      var recv = m.tos(e).some(function (t) { return t.user_id === ST.person; });
      if (tab === "in" ? !owner : tab === "out" ? !recv : (!owner && !recv)) return false;
    }
    var q = (S.tq || "").trim().toLowerCase();
    if (q && qText(e).indexOf(q) < 0) return false;
    return true;
  }
  function rowsFor(tab) {
    return poolFor(tab).filter(function (e) { return pass(e, tab); });
  }
  function countFor(tab) { return rowsFor(tab).length; }
  function newCount() {
    return (S.recv || []).filter(function (e) { return e.kind === "task" && !m.isDone(e) && m.myRow(e) && m.myRow(e).status === "new"; }).length;
  }
  function statsOf(tab) {
    var o = { late: 0, today: 0, week: 0, done: 0, open: 0, newn: 0 };
    poolFor(tab).forEach(function (e) {
      if (m.isDone(e)) { o.done++; return; }
      o.open++;
      if (m.role(e) === "recv" && m.myRow(e) && m.myRow(e).status === "new") o.newn++;
      var g = groupOf(e);
      if (g === "late") o.late++; else if (g === "today") o.today++; else if (g === "tomorrow" || g === "week") o.week++;
    });
    return o;
  }
  function cmpAsc(a, b) {
    var da = m.evE(a), db = m.evE(b);
    if (da !== db) return da < db ? -1 : 1;
    var na = stCode(a) === "new" ? 0 : 1, nb = stCode(b) === "new" ? 0 : 1;
    if (na !== nb) return na - nb;
    return String(a.title) < String(b.title) ? -1 : 1;
  }
  function cmpDone(a, b) {
    var da = m.evE(a), db = m.evE(b);
    if (da !== db) return da > db ? -1 : 1;
    return String(a.title) < String(b.title) ? -1 : 1;
  }
  function peopleOf(tab) {
    var map = {}, out = [];
    poolFor(tab).forEach(function (e) {
      var ids = [];
      if (tab !== "out") ids.push(e.owner);
      if (tab !== "in") m.tos(e).forEach(function (t) { ids.push(t.user_id); });
      ids.forEach(function (id) { if (id && !map[id]) { map[id] = 1; out.push(id); } });
    });
    out.sort(function (a, b) { return String(S.uname[a] || "").localeCompare(String(S.uname[b] || ""), "ko"); });
    return out;
  }

  /* ---------- 카드 한 장 ---------- */
  function whoText(e) {
    var r = m.role(e);
    if (r === "recv") return "보낸 사람 " + (S.uname[e.owner] || "?");
    return "받는 사람 " + (m.names(m.tos(e).map(function (t) { return t.user_id; })) || "?");
  }
  function badgeOf(e) {
    var st = stCode(e), done = m.isDone(e), r = m.role(e);
    if (done) return '<em class="stp-badge stp-b-done">완료</em>';
    if (r === "recv") {
      if (st === "new") return '<em class="stp-badge stp-b-new">안 읽음</em>';
      if (st === "seen") return '<em class="stp-badge stp-b-seen">확인함</em>';
      return "";
    }
    var t = m.tos(e), doneN = t.filter(function (x) { return x.status === "done"; }).length;
    if (st === "new") return '<em class="stp-badge stp-b-new">확인 전</em>';
    if (t.length && doneN === t.length) return '<em class="stp-badge stp-b-done">완료</em>';
    return '<em class="stp-badge stp-b-seen">' + doneN + "/" + t.length + " 완료</em>";
  }
  function dueText(e) {
    var due = m.evE(e), T = u.today();
    if (m.isDone(e)) return "기한 " + u.mdw(due);
    if (due < T) return "기한 " + u.mdw(due) + " · " + (u.dayDiff(due, T) ? "D+" + u.dayDiff(due, T) : "지남");
    if (due === T) return "기한 오늘 · " + u.mdw(due);
    if (due === u.addS(T, 1)) return "기한 내일 · " + u.mdw(due);
    return "기한 " + u.mdw(due);
  }
  function dueClass(e) {
    if (m.isDone(e)) return "";
    var due = m.evE(e), T = u.today();
    if (due < T) return " is-late";
    if (due === T) return " is-today";
    return "";
  }
  function card(e) {
    var done = m.isDone(e), r = m.role(e), st = stCode(e), isNew = r === "recv" && st === "new";
    var tail = "";
    if (r === "recv") {
      tail = done ? '<span class="stp-check ok" aria-hidden="true">' + IC.check + "</span>"
        : '<button type="button" class="stp-check" data-cv="status" data-v="done" data-id="' + E(e.id) + '" aria-label="' + E(e.title) + ' 완료로 표시" title="완료">' + IC.check + "</button>";
    } else {
      var t = m.tos(e), dn = t.filter(function (x) { return x.status === "done"; }).length;
      tail = (t.length ? '<span class="stp-prog">' + dn + "/" + t.length + " 완료</span>" : "") + (done ? '<span class="stp-check ok" aria-hidden="true">' + IC.check + "</span>" : "");
    }
    return '<div class="stp-card c-' + E(K.categoryColor(e.color)) + (done ? " is-done" : "") + (ST.sel === e.id ? " sel" : "") + '" role="button" tabindex="0" data-cv="open" data-id="' + E(e.id) + '"' +
      ' aria-label="' + E(e.title + ", " + (r === "recv" ? "받은 업무" : "보낸 업무") + ", " + dueText(e)) + '">' +
      '<i class="stp-cbar"></i>' +
      '<span class="stp-ct"><span class="stp-t1">' + (isNew ? '<i class="stp-newdot" aria-hidden="true"></i>' : "") +
      "<b>" + E(e.title) + "</b>" + badgeOf(e) + "</span>" +
      '<span class="stp-meta"><span>' + E(whoText(e)) + "</span><i>·</i>" +
      '<span class="stp-due' + dueClass(e) + '">' + E(dueText(e)) + "</span></span></span>" +
      '<span class="stp-tail"><span class="stp-pcat"><i></i>' + E(K.CATN[K.categoryColor(e.color)]) + "</span>" + tail + "</span></div>";
  }

  /* ---------- 위 머리·탭·요약 ---------- */
  function top() {
    return '<header class="stp-top">' +
      '<div class="stp-title"><h1>업무공유</h1><p>받은 업무를 처리하고, 보낸 업무의 확인 상태를 봅니다.</p></div>' +
      '<div class="stp-acts">' +
      '<label class="stp-search">' + IC.search + '<input type="text" id="stpQ" data-cvf="tq" value="' + E(S.tq || "") + '" placeholder="업무·사람 검색" aria-label="업무 검색" autocomplete="off"></label>' +
      '<button type="button" class="stp-ib' + (ST.dark ? " on" : "") + '" data-stp="dark" aria-pressed="' + ST.dark + '" aria-label="다크 모드" title="다크 모드">' + IC.moon + "</button>" +
      '<button type="button" class="stp-primary needs-write" data-cv="newtask">' + IC.plus + "업무 전달</button>" +
      "</div></header>";
  }
  function tools() {
    var newn = newCount();
    var tabBtn = function (v, label) {
      var on = ST.tab === v;
      return '<button type="button" class="stp-tab' + (on ? " on" : "") + '" data-stp="tab" data-v="' + v + '" aria-pressed="' + on + '">' + label +
        '<span class="stp-n">' + countFor(v) + "</span>" + (v === "in" && newn ? '<i class="stp-newdot" aria-hidden="true"></i>' : "") + "</button>";
    };
    var pf = peopleOf(ST.tab);
    var sel = pf.length > 1 ? '<select class="stp-sel" data-stp="person" aria-label="담당자 필터">' +
      '<option value="">' + (ST.tab === "in" ? "보낸 사람 전체" : ST.tab === "out" ? "받는 사람 전체" : "담당자 전체") + "</option>" +
      pf.map(function (id) { return '<option value="' + E(id) + '"' + (ST.person === id ? " selected" : "") + ">" + E(S.uname[id] || "?") + "</option>"; }).join("") + "</select>" : "";
    return '<div class="stp-tools"><div class="stp-tabs" role="group" aria-label="업무 구분">' +
      tabBtn("all", "전체") + tabBtn("in", "받은 업무") + tabBtn("out", "보낸 업무") + "</div>" +
      '<span class="grow"></span>' +
      '<div class="stp-seg" role="group" aria-label="진행 상태">' +
      [["open", "진행 중"], ["done", "완료"], ["all", "전체"]].map(function (o) {
        return '<button type="button" data-stp="filt" data-v="' + o[0] + '" aria-pressed="' + (!ST.quick && ST.filt === o[0]) + '">' + o[1] + "</button>";
      }).join("") + "</div>" + sel + "</div>";
  }
  function kpis() {
    var s = statsOf(ST.tab);
    var k = function (v, label, n, cls, sub) {
      return '<button type="button" class="stp-kpi ' + cls + (ST.quick === v ? " on" : "") + '" data-stp="quick" data-v="' + v + '" aria-pressed="' + (ST.quick === v) + '">' +
        "<span>" + label + "</span><b>" + n + "</b><small>" + sub + "</small></button>";
    };
    return '<div class="stp-kpis">' +
      k("late", IC.alert + "기한 지남", s.late, "late", s.late ? "먼저 처리할 업무" : "지난 업무 없음") +
      k("today", IC.clock + "오늘 마감", s.today, "today", "오늘 안에 마칠 일") +
      k("week", IC.cal + "이번 주", s.week, "week", "내일부터 주말까지") +
      k("done", IC.check + "완료", s.done, "done", "마친 업무") + "</div>";
  }

  /* ---------- 목록 ---------- */
  function emptyHtml() {
    var q = (S.tq || "").trim();
    if (q) return '<div class="stp-empty"><span class="stp-ei">' + IC.search + "</span><b>검색 결과가 없습니다.</b><span>다른 말로 찾아보거나 검색어를 지워 보세요.</span></div>";
    if (ST.quick || ST.filt === "done" || ST.person) return '<div class="stp-empty"><span class="stp-ei">' + IC.flag + "</span><b>조건에 맞는 업무가 없습니다.</b><span>위의 숫자를 다시 누르면 전체 업무로 돌아갑니다.</span></div>";
    if (ST.tab === "out") return '<div class="stp-empty"><span class="stp-ei">' + IC.send + "</span><b>보낸 업무가 없습니다.</b><span>업무 전달로 일을 보내면 받는 사람 달력에 들어가고 알림이 갑니다.</span>" +
      '<button type="button" class="stp-primary needs-write" data-cv="newtask">' + IC.plus + "업무 전달</button></div>";
    if (ST.tab === "in") return '<div class="stp-empty"><span class="stp-ei">' + IC.inbox + "</span><b>받은 업무가 없습니다.</b><span>다른 사람이 보낸 업무가 이곳에 모입니다.</span></div>";
    return '<div class="stp-empty"><span class="stp-ei">' + IC.task + "</span><b>업무가 없습니다.</b><span>업무 전달로 일을 보내면 이곳에서 확인할 수 있습니다.</span></div>";
  }
  function listHtml() {
    if (!S.tloaded) return '<div class="stp-list" id="stpList"><p class="stp-loading">업무를 불러오는 중입니다.</p></div>';
    var rows = rowsFor(ST.tab);
    if (!rows.length) return '<div class="stp-list" id="stpList">' + emptyHtml() + "</div>";
    var html = "";
    GROUPS.forEach(function (g) {
      var arr = rows.filter(function (e) { return groupOf(e) === g[0]; });
      if (!arr.length) return;
      arr.sort(g[0] === "done" ? cmpDone : cmpAsc);
      html += '<section class="stp-group"><div class="stp-gh ' + g[2] + '">' + g[1] + '<span class="stp-n">' + arr.length + "</span></div>" +
        '<div class="stp-cards">' + arr.map(card).join("") + "</div></section>";
    });
    return '<div class="stp-list" id="stpList">' + html + "</div>";
  }

  /* ---------- 상세 ---------- */
  function remText(e) {
    if (e.remind_min == null) return "알림 없음";
    var list = e.all_day ? K.REMIND_D : K.REMIND_T;
    var hit = list.filter(function (x) { return x[0] === String(e.remind_min); })[0];
    return hit ? hit[1] : e.remind_min + "분 전";
  }
  function detailHtml() {
    var e = ST.sel ? (K.findEv(ST.sel) || (S.focus && S.focus.id === ST.sel ? S.focus : null)) : null;
    if (!e) return "";
    var r = m.role(e), mine = e.owner === S.me, my = m.myRow(e), done = m.isDone(e);
    var s = m.evS(e), due = m.evE(e);
    var when = (s === due ? u.longD(due, true) : u.longD(s, true) + " ~ " + u.longD(due, true)) + " · " +
      (e.all_day ? "종일" : u.hm(new Date(e.start_at)) + " ~ " + u.hm(new Date(e.end_at)));
    var kind = r === "recv" ? "받은 업무" : r === "sent" ? "보낸 업무" : "업무";
    var people = "";
    if (r === "recv") people = '<div class="stp-dsec"><span>보낸 사람</span><b>' + E(S.uname[e.owner] || "?") + "</b></div>";
    else {
      var tos = m.tos(e);
      people = '<div class="stp-dsec"><span>받는 사람 ' + (tos.length ? tos.length + "명" : "") + '</span><div class="stp-people">' +
        (tos.length ? tos.map(function (t) {
          return '<span class="stp-pchip s-' + t.status + '">' + E(S.uname[t.user_id] || "?") + "<em>" + E(K.STN[t.status] || "") + "</em></span>";
        }).join("") : '<span class="stp-memo none">받는 사람 없음</span>') + "</div>" +
        (my ? '<span class="stp-pchip s-' + my.status + '">내 상태<em>' + E(K.STN[my.status] || "") + "</em></span>" : "") + "</div>";
    }
    var acts = "";
    if (my) acts += done ? '<button type="button" class="stp-btn ghost" data-cv="status" data-v="seen" data-id="' + E(e.id) + '">완료 취소</button>'
      : '<button type="button" class="stp-btn prim" data-cv="status" data-v="done" data-id="' + E(e.id) + '">' + IC.check + "완료했어요</button>";
    if (mine) acts += '<button type="button" class="stp-btn needs-write" data-cv="edit" data-id="' + E(e.id) + '">수정</button>' +
      '<button type="button" class="stp-btn needs-write" data-cv="copy" data-id="' + E(e.id) + '">복사</button>' +
      '<button type="button" class="stp-btn del needs-write" data-cv="del" data-id="' + E(e.id) + '">업무 취소</button>';
    return '<div class="stp-backdrop' + (ST.sel ? " on" : "") + '" data-stp="close" aria-hidden="true"></div>' +
      '<aside class="stp-detail c-' + E(K.categoryColor(e.color)) + '" role="dialog" aria-label="업무 상세">' +
      '<div class="stp-dh"><b>' + E(kind) + '</b><button type="button" class="stp-dx" data-stp="close" aria-label="닫기">' + IC.x + "</button></div>" +
      '<div class="stp-dbody">' +
      '<div class="stp-dtitle"><i class="stp-cbar"></i><h2>' + E(e.title) + "</h2></div>" +
      '<div class="stp-dwhen">' + E(when) + (mine ? "" : "") + "</div>" +
      '<div class="stp-dchips">' + badgeOf(e) + '<span class="stp-pcat"><i></i>' + E(K.CATN[K.categoryColor(e.color)]) + "</span>" +
      '<span class="stp-pcat" style="background:var(--stp-surface2);color:var(--stp-text2)">' + E(remText(e)) + "</span></div>" +
      people +
      '<div class="stp-dsec"><span>' + (mine ? "자세한 내용" : "전달 내용") + "</span>" +
      (e.memo ? '<p class="stp-memo">' + E(e.memo) + "</p>" : '<p class="stp-memo none">내용 없음</p>') + "</div>" +
      "</div>" +
      '<div class="stp-dacts">' + acts + '<span class="grow"></span><button type="button" class="stp-btn ghost" data-stp="close">닫기</button></div>' +
      "</aside>";
  }

  /* ---------- 업무 전달·수정 창 ---------- */
  function timeOpts(v) {
    var h = "";
    for (var i = 0; i < 48; i++) { var t = u.pad(Math.floor(i / 2)) + ":" + (i % 2 ? "30" : "00"); h += '<option value="' + t + '"' + (t === v ? " selected" : "") + ">" + t + "</option>"; }
    if (v && h.indexOf('value="' + v + '"') < 0) h = '<option value="' + v + '" selected>' + v + "</option>" + h;
    return h;
  }
  function formHtml() {
    var M = S.sheet; if (!M) return "";
    var isT = M.kind !== "event";
    var ttl = M.id ? "업무 수정" : "업무 전달";
    var others = (S.users || []).filter(function (x) { return x.id !== S.me; });
    var rems = M.all_day ? K.REMIND_D : K.REMIND_T;
    var tos = M.to || (M.to = []);
    return '<div class="stp-back" data-stp="cancel" aria-hidden="true"></div>' +
      '<div class="stp-wrap"><form id="cvForm" class="stp-modal" novalidate autocomplete="off">' +
      '<div class="stp-mh"><b>' + ttl + '</b><button type="button" class="stp-dx" data-stp="cancel" aria-label="닫기">' + IC.x + "</button></div>" +
      '<div class="stp-mbody">' +
      '<div class="stp-field"><span class="stp-flabel">' + (isT ? "업무 내용" : "제목") + "</span>" +
      '<input class="stp-tinput" type="text" name="title" maxlength="200" value="' + E(M.title || "") + '" placeholder="예: 내일 오전 목전지 300kg 해동" aria-label="' + (isT ? "업무 내용" : "제목") + '"></div>' +
      '<div class="stp-field"><span class="stp-flabel">받는 사람 <em>(여러 명 가능)</em></span><div class="stp-chips">' +
      (others.length ? others.map(function (x) {
        return '<button type="button" class="stp-chip" data-cv="to" data-v="' + x.id + '" aria-pressed="' + (tos.indexOf(x.id) >= 0) + '">' + E(x.name || "이름 없음") + "</button>";
      }).join("") : '<span class="stp-memo none">다른 사용자가 없습니다.</span>') + "</div></div>" +
      '<div class="stp-field"><span class="stp-flabel">기한</span><div class="stp-dt">' +
      '<input type="date" name="sd" value="' + E(M.sd || u.today()) + '" aria-label="기한">' +
      (M.all_day ? "" : '<select name="st"' + ' aria-label="시작 시간">' + timeOpts(M.st) + "</select><span>~</span>" +
        '<select name="et" aria-label="끝 시간">' + timeOpts(M.et) + "</select>") + "</div></div>" +
      '<div class="stp-toggle"><span>하루 종일</span><label class="stp-sw"><input type="checkbox" name="all_day"' + (M.all_day ? " checked" : "") + ' aria-label="하루 종일"><i></i></label></div>' +
      '<div class="stp-field"><span class="stp-flabel">미리 알림</span><select class="stp-fsel" name="remind" aria-label="미리 알림">' +
      rems.map(function (o) { return '<option value="' + o[0] + '"' + (String(M.remind) === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>" +
      K.alarmControls() +
      '<div class="stp-field"><span class="stp-flabel">분류</span><div class="stp-chips">' +
      K.CATS.map(function (c) {
        return '<button type="button" class="stp-chip stp-cchip c-' + c[0] + '" data-cv="cat" data-v="' + c[0] + '" aria-pressed="' + (K.categoryColor(M.cat) === c[0]) + '"><i></i>' + E(c[1]) + "</button>";
      }).join("") + "</div></div>" +
      '<div class="stp-field"><span class="stp-flabel">자세한 내용 <em>(선택)</em></span>' +
      '<textarea class="stp-tarea" name="memo" rows="4" maxlength="4000" placeholder="업무에 필요한 내용을 적어 두세요">' + E(M.memo || "") + "</textarea></div>" +
      '<div class="stp-err" id="cvErr" role="alert"></div>' +
      '<p class="stp-note">보내면 받는 사람 달력에 들어가고 알림이 갑니다. 받는 사람은 안 읽음 → 확인함 → 완료로 상태가 바뀝니다.</p>' +
      "</div>" +
      '<div class="stp-mfoot"><span class="grow"></span><button type="button" class="stp-btn ghost" data-stp="cancel">취소</button>' +
      '<button type="submit" class="stp-btn prim" id="cvSave">' + (M.id ? "저장" : "업무 보내기") + "</button></div>" +
      "</form></div>";
  }

  /* ---------- 그리기 ---------- */
  function shell() {
    return '<div class="stp' + (ST.dark ? " dark" : "") + '" id="stpRoot">' + top() + tools() + kpis() +
      '<div class="stp-body">' + listHtml() + detailHtml() + "</div></div>";
  }
  function measure(main) {
    try {
      window.scrollTo(0, 0);
      var top = main.getBoundingClientRect().top, pad = 0;
      var tb = document.querySelector(".tabbar");
      if (tb) { var cs = getComputedStyle(tb); if (cs.display !== "none" && cs.position === "fixed") pad = tb.offsetHeight; }
      document.documentElement.style.setProperty("--stp-h", Math.max(420, window.innerHeight - top - pad) + "px");
    } catch (e) {}
  }
  function host() {
    var h = document.getElementById("stpHost");
    if (!h) { h = document.createElement("div"); h.id = "stpHost"; document.body.appendChild(h); }
    return h;
  }
  function formSig(M) { return M ? [M.id || "new", M.kind || "", M.all_day ? "d" : "t"].join("|") : ""; }
  function renderModal(force) {
    if (S.page !== "tasks") return;
    var h = host(), M = S.sheet;
    if (!M || !M.mode || M.mode === "view") {
      if (h.innerHTML !== "") h.innerHTML = "";
      ST.formSig = ""; h.classList.toggle("dark", ST.dark); return;
    }
    var s = formSig(M);
    if (!force && ST.formSig === s && h.querySelector("#cvForm")) { h.classList.toggle("dark", ST.dark); return; }
    h.innerHTML = formHtml();
    ST.formSig = s;
    h.classList.toggle("dark", ST.dark);
  }
  function render() {
    if (S.page !== "tasks") { off(); return; }
    if (!K.u) return;
    var main = document.getElementById("main"); if (!main) return;
    var old = document.getElementById("stpList");
    var scroll = old ? old.scrollTop : ST.scroll;
    var qEl = document.activeElement && document.activeElement.id === "stpQ" ? document.activeElement : null;
    var caret = qEl ? qEl.selectionStart : null;
    document.body.classList.add("stp-on");
    document.documentElement.classList.add("stp-on");
    measure(main);
    main.innerHTML = shell();
    var lp = document.getElementById("stpList");
    if (lp) lp.scrollTop = scroll;
    ST.scroll = scroll;
    renderModal();
    if (qEl) {
      var q = document.getElementById("stpQ");
      if (q) { try { q.focus(); q.setSelectionRange(caret, caret); } catch (e) {} }
    }
  }
  function listOnly() {
    if (S.page !== "tasks") return;
    var box = document.getElementById("stpList"); if (!box) { render(); return; }
    var scroll = box.scrollTop;
    box.outerHTML = listHtml();
    var lp = document.getElementById("stpList"); if (lp) lp.scrollTop = scroll;
    var tabs = document.querySelector("#stpRoot .stp-tabs");
    if (tabs) tabs.outerHTML = (function () {
      var tmp = document.createElement("div");
      tmp.innerHTML = tools();
      return tmp.querySelector(".stp-tabs").outerHTML;
    })();
    var kp = document.querySelector("#stpRoot .stp-kpis");
    if (kp) kp.outerHTML = kpis();
  }
  function off() {
    document.body.classList.remove("stp-on");
    document.documentElement.classList.remove("stp-on");
    var h = document.getElementById("stpHost"); if (h) h.innerHTML = "";
    try { document.documentElement.style.removeProperty("--stp-h"); } catch (e) {}
  }

  /* ---------- 누르기 ---------- */
  document.addEventListener("click", function (ev) {
    var t = ev.target; if (!t || !t.closest) return;
    var a = t.closest("[data-stp]"); if (!a) return;
    if (!a.closest("#stpRoot") && !a.closest("#stpHost")) return;
    var k = a.getAttribute("data-stp"), v = a.getAttribute("data-v");
    if (k === "tab") { if (ST.tab === v) return; ST.tab = v; ls(LS.tab, v); ST.person = ""; ST.quick = ""; render(); }
    else if (k === "filt") { ST.filt = v; ls(LS.filt, v); ST.quick = ""; render(); }
    else if (k === "quick") {
      ST.quick = ST.quick === v ? "" : v;
      if (ST.quick === "done") { ST.filt = "done"; } else if (ST.filt === "done") { ST.filt = "open"; ls(LS.filt, "open"); }
      render();
    }
    else if (k === "close") { ST.sel = null; render(); }
    else if (k === "cancel") {
      S.sheet = null;
      try { if (typeof window.closeSheet === "function") window.closeSheet(); } catch (e) {}
      render();
    }
    else if (k === "dark") { ST.dark = !ST.dark; ls(LS.dark, ST.dark ? "1" : "0"); render(); }
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target; if (!t || !t.getAttribute || t.getAttribute("data-stp") !== "person") return;
    ST.person = t.value || ""; render();
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Escape" || S.page !== "tasks") return;
    var mod = document.getElementById("modal");
    if (mod && mod.innerHTML) return;                      /* 확인 창이 떠 있으면 그 창이 먼저 닫힙니다 */
    if (S.sheet) {
      ev.preventDefault(); S.sheet = null;
      try { if (typeof window.closeSheet === "function") window.closeSheet(); } catch (e) {}
      render(); return;
    }
    if (ST.sel) { ev.preventDefault(); ST.sel = null; render(); }
  });

  /* ---------- cal.js·calui.js 화면 함수에 끼워 넣기 ---------- */
  if (K.ui) {
    var t0 = K.ui.tasks, l0 = K.ui.tasksList, f0 = K.ui.sheet, p0 = K.ui.pop, ok0 = K.ui.popOk, pc0 = K.ui.popClose;
    if (typeof t0 === "function" && !t0.__st) {
      var wt = function () { if (S.page === "tasks") { render(); return; } off(); return t0.apply(this, arguments); };
      wt.__st = 1; K.ui.tasks = wt;
    }
    if (typeof l0 === "function" && !l0.__st) {
      var wl = function () { if (S.page === "tasks") { listOnly(); return; } return l0.apply(this, arguments); };
      wl.__st = 1; K.ui.tasksList = wl;
    }
    if (typeof f0 === "function" && !f0.__st) {
      var wf = function () { if (S.page === "tasks") { renderModal(true); return; } return f0.apply(this, arguments); };
      wf.__st = 1; K.ui.sheet = wf;
    }
    if (typeof p0 === "function" && !p0.__st) {
      var wp = function (o) {
        if (S.page === "tasks" && o && o.e) { ST.sel = o.e.id; S.focus = o.e; render(); return; }
        return p0.apply(this, arguments);
      };
      wp.__st = 1; K.ui.pop = wp;
    }
    K.ui.popOk = function () { return S.page === "tasks" ? true : (typeof ok0 === "function" ? ok0() : false); };
    K.ui.popClose = function () { if (S.page === "tasks") { ST.sel = null; return; } return typeof pc0 === "function" ? pc0.apply(this, arguments) : undefined; };
  }
  var lv0 = K.leave;
  if (typeof lv0 === "function" && !lv0.__st) {
    var wlv = function () { off(); return lv0.apply(this, arguments); };
    wlv.__st = 1; K.leave = wlv;
  }
  var rz = 0, lw = window.innerWidth;
  window.addEventListener("resize", function () {
    if (S.page !== "tasks") return;
    clearTimeout(rz);
    rz = setTimeout(function () {
      if (Math.abs(window.innerWidth - lw) < 2) {       /* 키보드처럼 높이만 바뀌면 화면은 그대로 두고 높이만 다시 잽니다 */
        var main = document.getElementById("main"); if (main) measure(main);
        return;
      }
      lw = window.innerWidth; render();
    }, 160);
  });
  window.ERPSamTask = { render: render, off: off, state: ST };
})();
