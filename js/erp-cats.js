/* =====================================================================
   ERP v6: 왼쪽 사이드바 [품목구분] 카테고리 편집
   - 기본값(원료육 · 완제품 · 부재료 · 부자재)은 그대로 쓰고,
     사이드바 [편집] 창에서 이름 · 연결 품목군 · 표시 ON/OFF · 순서 · 삭제를 바꿔 저장한다.
   - 저장한 카테고리를 고르면 그 연결 품목군으로 재고 · 품목 · 입출고내역이 실제로 걸러진다.
   - 미리보기 브라우저 저장소(localStorage)에만 쓴다. 원격 저장소·운영 Supabase는 건드리지 않는다.
   ===================================================================== */
(function () {
  "use strict";

  var KEY = "erp.cats7";
  var SELKEY = "erp.cat";
  var GROUP = [["M", "원료육"], ["P", "완제품"], ["S", "부재료"], ["K", "부자재"]];
  var GN = { M: "원료육", P: "완제품", S: "부재료", K: "부자재" };
  /* v13: 경리나라 바코드 기준 `규격제품` = 완제품 + 부재료 + 부자재(원료육 제외).
     저장은 기존 코드(P·S·K) 그대로 하므로, 고른 카테고리는 지금까지처럼 실제로 걸러집니다. */
  var SPEC = ["P", "S", "K"];
  var CHIPS = GROUP.concat([["G", "규격제품"]]);
  function isSpec(codes) {
    if (!codes || codes.length !== SPEC.length) return false;
    for (var i = 0; i < SPEC.length; i++) if (codes.indexOf(SPEC[i]) < 0) return false;
    return true;
  }
  function chipOn(g, codes) {
    codes = codes || [];
    if (g === "G") return isSpec(codes);
    return codes.indexOf(g) >= 0;
  }
  function toggleChip(codes, g) {
    if (g === "G") return isSpec(codes) ? [] : SPEC.slice();
    var set = {};
    (codes || []).forEach(function (k) { set[k] = 1; });
    if (set[g]) delete set[g]; else set[g] = 1;
    return GROUP.map(function (x) { return x[0]; }).filter(function (k) { return set[k]; });
  }
  var ICON = {
    M: "M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 6l2.5-1.5M9.5 19.5L12 18l2.5 1.5",
    P: "M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4zM3.5 7.5L12 11.5l8.5-4M12 11.5v9",
    S: "M12 3.5s6 6.4 6 10.8a6 6 0 0 1-12 0c0-4.4 6-10.8 6-10.8z",
    K: "M3 10.5L12 4l9 6.5V20H3zM7.5 20v-5.5h9V20M7.5 17.2h9"
  };
  /* v13: 규격제품(완제품+부재료+부자재)은 바코드 모양 아이콘을 씁니다. */
  ICON.G = "M4 5v14M7.5 5v14M11 5v14M14.5 5v14M18 5v14M20.5 5v14";
  var ICON_DEF = ICON.P;
  var IDCH = /[^A-Za-z0-9_]/g;

  /* ---------------------------------------------------------------- 저장·불러오기 */
  function defaults() {
    /* v14: 왼쪽 [품목구분]은 상단 분류 탭과 겹치지 않게 기본값을 꺼짐(OFF)으로 둡니다.
       메뉴 편집에서 스위치를 켜면 왼쪽 사이드바에 나타납니다.
       규격제품(경리나라 바코드 기준 = 완제품 + 부재료 + 부자재)도 미리 만들어 둡니다. */
    return [
      { id: "M", name: "원료육", codes: ["M"], on: false },
      { id: "P", name: "완제품", codes: ["P"], on: false },
      { id: "S", name: "부재료", codes: ["S"], on: false },
      { id: "K", name: "부자재", codes: ["K"], on: false },
      { id: "G", name: "규격제품", codes: ["P", "S", "K"], on: false }
    ];
  }
  function isGroup(k) {
    for (var i = 0; i < GROUP.length; i++) if (GROUP[i][0] === k) return true;
    return false;
  }
  function autoName(codes) {
    if (isSpec(codes)) return "규격제품";
    return codes && codes.length ? codes.map(function (k) { return GN[k] || k; }).join("+") : "연결 없음";
  }
  function catIcon(c) {
    return c && isSpec(c.codes) ? "G" : (c && c.codes && c.codes[0]) || "";
  }
  function cleanName(v) {
    return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, 20);
  }
  function clean(list) {
    var out = [], used = {};
    (list || []).forEach(function (c) {
      if (!c || typeof c !== "object") return;
      var codes = [];
      (Array.isArray(c.codes) ? c.codes : []).forEach(function (k) {
        if (isGroup(k) && codes.indexOf(k) < 0) codes.push(k);
      });
      codes.sort(function (a, b) { return groupIndex(a) - groupIndex(b); });
      var id = String(c.id == null ? "" : c.id).replace(IDCH, "").slice(0, 24);
      if (!id || used[id]) id = genId(used);
      used[id] = 1;
      var name = cleanName(c.name) || autoName(codes);
      out.push({ id: id, name: name, codes: codes, on: c.on !== false });
    });
    return out.length ? out : defaults();
  }
  function groupIndex(k) {
    for (var i = 0; i < GROUP.length; i++) if (GROUP[i][0] === k) return i;
    return 9;
  }
  function genId(used) {
    var id;
    do { id = "c" + Math.random().toString(36).slice(2, 7); } while (used && used[id]);
    return id;
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var a = JSON.parse(raw);
        if (Array.isArray(a) && a.length) return clean(a);
      }
    } catch (e) {}
    return defaults();
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(cats)); } catch (e) {}
  }

  var cats = load();

  /* ---------------------------------------------------------------- 조회 */
  function byId(id) {
    for (var i = 0; i < cats.length; i++) if (cats[i].id === id) return cats[i];
    return null;
  }
  function known(id) { return id === "all" || !!byId(id); }
  function catName(id) {
    var c = byId(id);
    if (c) return c.name || autoName(c.codes);
    if (id === "all") return "전체재고";
    return GN[id] || "";
  }
  function codesOf(id) {
    var c = byId(id);
    if (c) return c.codes.slice();
    if (GN[id]) return [id];
    return null;
  }
  function inCodes(L, id) {
    if (id === "all") return true;
    var g = codesOf(id);
    if (!g) return false;
    return g.indexOf(catOf(L)) >= 0;
  }
  function visible() {
    return cats.filter(function (c) { return c.on; }).map(function (c) { return [c.id, c.name || autoName(c.codes)]; });
  }
  /* v14: 사이드바 [품목구분] 표시(on)는 왼쪽 메뉴에만 쓰고, 화면 안 분류 탭
     (전체·원료육·완제품·부재료·부자재)은 기본 품목군 4개를 늘 보여 줍니다(휴대폰도 그대로).
     규격제품·새 카테고리는 왼쪽에서 켠 경우에만 탭에도 더해집니다. */
  function isBuiltinCat(c) { return !!c && (c.id === "M" || c.id === "P" || c.id === "S" || c.id === "K"); }
  function tabCats() {
    return cats.filter(function (c) { return isBuiltinCat(c) || c.on; })
      .map(function (c) { return [c.id, c.name || autoName(c.codes)]; });
  }

  /* ---------------------------------------------------------------- 사이드바 */
  function listHtml() {
    var on = cats.filter(function (c) { return c.on; });
    if (!on.length) return '<div class="erp-cat-empty">표시하는 카테고리가 없습니다. 위 [편집]에서 켜세요.</div>';
    return on.map(function (c) {
      var name = c.name || autoName(c.codes);
      return '<a class="erp-mid" href="#stock" data-r="cat" data-act="catStock" data-v="' + esc(c.id) + '" title="' + esc(name) + '">' +
        '<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (ICON[catIcon(c)] || ICON_DEF) + '"/></svg>' +
        "<span>" + esc(name) + "</span></a>";
    }).join("");
  }
  function renderSidebar() {
    var box = document.getElementById("erpCatList");
    if (box) box.innerHTML = listHtml();
  }

  /* ---------------------------------------------------------------- 편집 창 */
  var draft = null, errMsg = "";

  function openEditor() {
    draft = cats.map(function (c) { return { id: c.id, name: c.name, codes: c.codes.slice(), on: c.on }; });
    errMsg = "";
    renderModal();
  }
  function closeEditor() {
    draft = null; errMsg = "";
    var m = document.getElementById("modal");
    if (m) m.innerHTML = "";
    var b = document.getElementById("erpCatEdit");
    if (b && b.focus) b.focus({ preventScroll: true });
  }
  function isOpen() {
    var m = document.getElementById("modal");
    return !!(m && m.querySelector(".v6"));
  }
  function rowHtml(c, i) {
    var sum = autoName(c.codes);
    return '<div class="v6-row" data-i="' + i + '">' +
      '<div class="v6-top">' +
        '<input type="text" class="v6-name" data-v6="name" maxlength="20" value="' + esc(c.name) + '" aria-label="카테고리 이름" placeholder="이름">' +
        '<label class="v6-on" title="왼쪽 목록에 보이기"><input type="checkbox" data-v6="on"' + (c.on ? " checked" : "") + '><span class="v6-sw" aria-hidden="true"></span><em>표시</em></label>' +
        '<div class="v6-ord">' +
          '<button type="button" data-v6="up" aria-label="위로 이동" title="위로"' + (i === 0 ? " disabled" : "") + '><svg viewBox="0 0 10 6" aria-hidden="true"><path d="M5 0l5 6H0z" fill="currentColor"/></svg></button>' +
          '<button type="button" data-v6="down" aria-label="아래로 이동" title="아래"' + (i === draft.length - 1 ? " disabled" : "") + '><svg viewBox="0 0 10 6" aria-hidden="true"><path d="M5 6L0 0h10z" fill="currentColor"/></svg></button>' +
        "</div>" +
        '<button type="button" class="v6-del" data-v6="del" aria-label="삭제" title="삭제">✕</button>' +
      "</div>" +
      '<div class="v6-bot">' +
        '<span class="v6-lb">연결</span>' +
        '<div class="v6-grp" role="group" aria-label="연결할 품목군">' +
          CHIPS.map(function (g) {
            return '<button type="button" data-v6="grp" data-g="' + g[0] + '" aria-pressed="' + chipOn(g[0], c.codes) + '">' + g[1] + "</button>";
          }).join("") +
        "</div>" +
        '<span class="v6-sum" title="연결된 품목군">' + esc(sum) + "</span>" +
      "</div>" +
    "</div>";
  }
  function renderModal() {
    var m = document.getElementById("modal");
    if (!m || !draft) return;
    m.innerHTML = '<div class="sheet modal v6"><div class="bd" data-v6="close"></div>' +
      '<div class="panel" role="dialog" aria-modal="true" aria-labelledby="v6Title" tabindex="-1">' +
        '<div class="sh-h"><h2 id="v6Title">품목구분 편집<small>왼쪽 목록에 보일 이름과, 각 항목이 보여줄 품목군을 정합니다.</small></h2>' +
          '<button type="button" class="x" data-v6="close" aria-label="닫기">✕</button></div>' +
        '<div class="v6-rows">' + draft.map(rowHtml).join("") + "</div>" +
        '<button type="button" class="v6-add" data-v6="add">+ 카테고리 추가</button>' +
        (errMsg ? '<p class="v6-err" role="alert">' + esc(errMsg) + "</p>" : "") +
        '<div class="v6-foot"><button type="button" class="b1" data-v6="reset">기본값 복원</button><span class="v6-grow"></span>' +
          '<button type="button" class="b1" data-v6="cancel">취소</button>' +
          '<button type="button" class="b1 p" data-v6="apply">적용</button></div>' +
        '<p class="v6-note">기본값 복원은 누르는 즉시 왼쪽 목록에 적용됩니다.</p>' +
      "</div></div>";
    var pnl = m.querySelector(".panel");
    if (pnl) pnl.focus({ preventScroll: true });
  }
  function setErr(msg) {
    errMsg = msg || "";
    var m = document.getElementById("modal");
    var p = m && m.querySelector(".v6");
    if (!p) return;
    var old = p.querySelector(".v6-err");
    if (old) old.remove();
    if (!errMsg) return;
    var el = document.createElement("p");
    el.className = "v6-err";
    el.setAttribute("role", "alert");
    el.textContent = errMsg;
    var add = p.querySelector(".v6-add");
    if (add && add.parentNode) add.parentNode.insertBefore(el, add.nextSibling);
  }
  function rowOf(el) {
    var r = el.closest(".v6-row");
    if (!r || !r.parentNode) return null;
    var i = Number(r.getAttribute("data-i"));
    return isNaN(i) || !draft || !draft[i] ? null : { i: i, el: r };
  }
  function syncRow(row, i) {
    var c = draft[i];
    row.querySelectorAll(".v6-grp button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(chipOn(b.getAttribute("data-g"), c.codes)));
    });
    var sum = row.querySelector(".v6-sum");
    if (sum) sum.textContent = autoName(c.codes);
  }
  function focusRow(i, what) {
    var row = document.querySelector('#modal .v6-row[data-i="' + i + '"]');
    if (!row) return;
    var el = what === "name" ? row.querySelector(".v6-name") : row.querySelector('[data-v6="' + (what || "name") + '"]');
    if (!el) return;
    el.focus({ preventScroll: true });
    if (what === "name" && el.select) el.select();
  }

  /* ---------------------------------------------------------------- 적용 */
  function applyDraft() {
    if (!draft.length) { setErr("카테고리를 하나 이상 남겨 두세요. 모두 숨기려면 [표시]를 끄세요."); return; }
    var next = [], used = {}, map = {};
    for (var i = 0; i < draft.length; i++) {
      var c = draft[i];
      var name = cleanName(c.name);
      if (!name) { setErr((i + 1) + "번째 카테고리의 이름을 입력하세요."); return; }
      if (!c.codes.length) { setErr('"' + name + '"의 연결 데이터를 하나 이상 고르세요.'); return; }
      var id = String(c.id || "").replace(IDCH, "");
      /* 품목군 코드 하나만 보여주는 항목은 코드를 그대로 id로 씁니다(기존 화면 규칙 유지). */
      if (GN[id] && (c.codes.length !== 1 || c.codes[0] !== id)) id = genId(used);
      if (!id || used[id]) id = genId(used);
      used[id] = 1;
      if (c.id !== id) map[c.id] = id;
      next.push({ id: id, name: name, codes: c.codes.slice(), on: c.on !== false });
    }
    cats = next.length ? next : defaults();
    persist();

    var target = map[st.ui.cat] || st.ui.cat;
    if (!known(target)) target = "all";
    st.ui.cat = target;
    saveCat(target);

    draft = null; errMsg = "";
    var m = document.getElementById("modal");
    if (m) m.innerHTML = "";
    renderSidebar();
    renderPage();
    toast(target === "all" ? "품목구분을 저장했습니다." : "품목구분을 저장했습니다 · " + catName(target));
  }

  function restoreDefaults() {
    cats = defaults();
    persist();
    if (!known(st.ui.cat) || !byId(st.ui.cat)) { st.ui.cat = "all"; }
    saveCat(st.ui.cat);
    if (draft) {
      draft = cats.map(function (c) { return { id: c.id, name: c.name, codes: c.codes.slice(), on: c.on }; });
      errMsg = "";
      renderModal();
    }
    renderSidebar();
    renderPage();
    toast("품목구분을 기본값으로 되돌렸습니다.");
  }

  /* ---------------------------------------------------------------- 새 카테고리 */
  function addRow() {
    var used = {};
    draft.forEach(function (c) { used[c.id] = 1; });
    draft.push({ id: genId(used), name: "새 카테고리", codes: [], on: true });
    errMsg = "";
    renderModal();
    focusRow(draft.length - 1, "name");
  }

  /* ---------------------------------------------------------------- 이벤트 */
  document.addEventListener("click", function (ev) {
    var el = ev.target.closest("[data-v6]");
    if (!el) return;
    var act = el.getAttribute("data-v6");
    if (act === "open") {
      ev.preventDefault();
      try { if (typeof moreMenu === "function") moreMenu(false); } catch (e) {}
      /* v7: 사이드바 전체 편집 창이 있으면 그 창을 엽니다(품목구분 카테고리는 그 안에서 편집). */
      (window.erpNavEdit || openEditor)();
      return;
    }
    if (!draft) return;
    if (act === "close" || act === "cancel") { ev.preventDefault(); closeEditor(); return; }
    if (act === "apply") { ev.preventDefault(); applyDraft(); return; }
    if (act === "reset") { ev.preventDefault(); restoreDefaults(); return; }
    if (act === "add") { ev.preventDefault(); addRow(); return; }
    var r = rowOf(el);
    if (!r) return;
    var i = r.i, c = draft[i];
    if (act === "grp") {
      var g = el.getAttribute("data-g");
      c.codes = toggleChip(c.codes, g);
      syncRow(r.el, i);
      if (errMsg) setErr("");
      return;
    }
    if (act === "up") {
      if (i <= 0) return;
      ev.preventDefault();
      var up = draft[i - 1]; draft[i - 1] = draft[i]; draft[i] = up;
      renderModal(); focusRow(i - 1, "up");
      return;
    }
    if (act === "down") {
      if (i >= draft.length - 1) return;
      ev.preventDefault();
      var dn = draft[i + 1]; draft[i + 1] = draft[i]; draft[i] = dn;
      renderModal(); focusRow(i + 1, "down");
      return;
    }
    if (act === "del") {
      ev.preventDefault();
      draft.splice(i, 1);
      errMsg = "";
      renderModal();
      focusRow(Math.min(i, draft.length - 1), "del");
      return;
    }
  });

  document.addEventListener("input", function (ev) {
    var el = ev.target.closest('#modal [data-v6="name"]');
    if (!el || !draft) return;
    var r = rowOf(el);
    if (!r) return;
    draft[r.i].name = el.value;
  });

  document.addEventListener("change", function (ev) {
    var el = ev.target.closest('#modal [data-v6="on"]');
    if (!el || !draft) return;
    var r = rowOf(el);
    if (!r) return;
    draft[r.i].on = !!el.checked;
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Escape" || !isOpen()) return;
    ev.preventDefault();
    ev.stopPropagation();
    closeEditor();
  }, true);

  /* ---------------------------------------------------------------- 기존 화면 연결 */
  var baseInCat = inCat, baseCatBar = catBar, baseStockTabs = erpStockTabs, baseLedgerTabs = erpLedgerTabs,
    baseSaveCat = saveCat, baseLoadCat = loadCat, baseRenderMaster = renderMaster;

  inCat = function (L) {
    if (st.ui.cat === "all") return true;
    var g = codesOf(st.ui.cat);
    if (g) return g.indexOf(catOf(L)) >= 0;
    return baseInCat(L);
  };
  saveCat = function (v) {
    if (!known(v)) return;
    try { localStorage.setItem(SELKEY, v); } catch (e) {}
  };
  loadCat = function () {
    try {
      var v = localStorage.getItem(SELKEY);
      if (v && known(v)) return v;
    } catch (e) {}
    return "all";
  };
  erpStockTitle = function () {
    return "재고현황 · " + (st.ui.cat === "all" ? "전체재고" : catName(st.ui.cat) || "전체재고");
  };
  erpStockTabs = function () {
    var list = [["all", "전체"]].concat(tabCats());
    return '<nav class="stock-category-tabs"' + (list.length === 5 ? '' : ' style="grid-template-columns:repeat(' + list.length + ',minmax(0,1fr))"') + ' aria-label="재고 품목 분류">' +
      list.map(function (o) {
        return '<button type="button" data-act="catStock" data-v="' + esc(o[0]) + '" aria-pressed="' + (st.ui.cat === o[0]) + '">' + esc(o[1]) + "</button>";
      }).join("") + "</nav>";
  };
  erpLedgerTabs = function () {
    var list = [["all", "전체"]].concat(tabCats());
    return '<nav class="stock-category-tabs ledger-cat-tabs"' + (list.length === 5 ? '' : ' style="grid-template-columns:repeat(' + list.length + ',minmax(0,1fr))"') + ' aria-label="입출고내역 품목 구분">' +
      list.map(function (o) {
        return '<button type="button" data-act="cat" data-v="' + esc(o[0]) + '" aria-pressed="' + (st.ui.cat === o[0]) + '">' + esc(o[1]) + "</button>";
      }).join("") + "</nav>";
  };
  catBar = function (given) {
    var cnt = given;
    if (!cnt) {
      cnt = { all: 0 };
      cats.forEach(function (c) { cnt[c.id] = 0; });
      st.lots.forEach(function (L) {
        if (L._missing || totOf(L.id) <= 0.004) return;
        cnt.all++;
        cats.forEach(function (c) { if (c.codes.indexOf(catOf(L)) >= 0) cnt[c.id]++; });
      });
    }
    var list = [["all", "전체"]].concat(tabCats());
    return '<nav class="ctabs" aria-label="구분">' +
      list.map(function (o) {
        return '<button type="button" data-act="cat" data-v="' + esc(o[0]) + '" aria-pressed="' + (st.ui.cat === o[0]) + '">' + esc(o[1]) + "<span>" + (cnt[o[0]] || 0) + "</span></button>";
      }).join("") + "</nav>";
  };
  /* 입출고내역: erp-v2 가 자체 탭을 그리므로, 그린 뒤 같은 규칙으로 갈아 끼웁니다. */
  if (typeof renderLedger === "function") {
    var baseRenderLedger = renderLedger;
    var wrappedLedger = function () {
      baseRenderLedger.apply(this, arguments);
      /* v18: 실제 휴대폰(≤759px) 화면은 erp-cats 가 손대지 않습니다. */
      if (!window.matchMedia("(min-width:760px)").matches) return;
      try {
        var nav = document.querySelector('#main > nav.stock-category-tabs');
        if (nav) nav.outerHTML = erpLedgerTabs();
      } catch (e) {}
    };
    if (typeof baseRenderLedger.w !== "undefined") wrappedLedger.w = baseRenderLedger.w;
    renderLedger = wrappedLedger;
    try { window.renderLedger = wrappedLedger; } catch (e) {}
  }
  /* 휴대폰은 왼쪽 사이드바가 숨으므로, 더보기 메뉴에도 [품목구분 편집]을 넣습니다. */
  if (typeof moreMenu === "function") {
    var baseMoreMenu = moreMenu;
    var wrappedMenu = function (open) {
      baseMoreMenu.apply(this, arguments);
      try {
        if (!open) return;
        /* v18: 실제 휴대폰(≤759px)의 더보기 메뉴는 예전 그대로 둡니다. */
        if (!window.matchMedia("(min-width:760px)").matches) return;
        var panel = document.querySelector('#moreMenu .mm-panel');
        if (!panel || panel.querySelector('[data-v6="open"]')) return;
        var acct = null;
        panel.querySelectorAll('.mm-sec').forEach(function (d) { if (!acct && d.textContent.trim() === '계정') acct = d; });
        var sec = document.createElement('div');
        sec.className = 'mm-sec';
        sec.textContent = '화면';
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-v6', 'open');
        btn.innerHTML = '<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h7l9 9-7 7-9-9zM7.5 8.5h.01"/></svg><span>품목구분 편집</span>';
        panel.insertBefore(btn, acct || null);
        panel.insertBefore(sec, btn);
      } catch (e) {}
    };
    moreMenu = wrappedMenu;
    try { window.moreMenu = wrappedMenu; } catch (e) {}
  }
  /* 이름을 쓰는 다른 화면(엑셀 파일명·입고 품목 고르기)이 새 이름을 그대로 쓰도록 */
  window.erpTabCats = tabCats;
  window.erpCatLabel = function (id) {
    if (id === "all" || id == null || id === "") return "전체";
    return catName(id) || "";
  };
  window.erpCatCodes = codesOf;

  /* ---------------------------------------------------------------- 시작 */
  function boot() {
    /* v14: 왼쪽 [품목구분]이 기본 꺼짐이라 #erpCatList 가 없어도 저장해 둔 분류(규격제품 등)를 복원합니다. */
    var want = loadCat();
    if (known(want)) st.ui.cat = want;
    if (st.ui.cat !== "all" && !byId(st.ui.cat)) st.ui.cat = "all";
    renderSidebar();
    try { renderPage(); } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  /* 확인용(검사 스크립트가 읽는 값) */
  window.ERPCats = {
    list: function () { return cats.map(function (c) { return { id: c.id, name: c.name, codes: c.codes.slice(), on: c.on }; }); },
    name: function (id) { return catName(id); },
    defaults: defaults,
    reset: function () { cats = defaults(); persist(); st.ui.cat = "all"; saveCat("all"); renderSidebar(); renderPage(); },
    inCodes: inCodes,
    /* v7 사이드바 편집 창이 카테고리 묶음을 통째로 저장할 때 씁니다. */
    render: function () { renderSidebar(); },
    set: function (list) {
      var next = clean(list);
      cats = next.length ? next : defaults();
      persist();
      var target = st.ui.cat;
      if (!known(target)) target = "all";
      st.ui.cat = target;
      saveCat(target);
      renderSidebar();
      try { renderPage(); } catch (e) {}
      return window.ERPCats.list();
    }
  };
})();
