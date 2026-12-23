/* =====================================================================
   ERP v6: 왼쪽 사이드바 [품목구분] 카테고리 편집
   - 기본값(원료육 · 완제품 · 부재료 · 부자재)은 그대로 쓰고,
     사이드바 [편집] 창에서 이름 · 연결 품목군 · 표시 ON/OFF · 순서 · 삭제를 바꿔 저장한다.
   - 저장한 카테고리를 고르면 그 연결 품목군으로 재고 · 품목 · 입출고내역이 실제로 걸러진다.
   - 미리보기 브라우저 저장소(localStorage)에만 쓴다. 원격 저장소·운영 Supabase는 건드리지 않는다.
   ===================================================================== */
(function () {
  "use strict";

  /* v24 (2026-12-23, invcat3_1223): 왼쪽 [재고분류] 기본 표시를 원료육·완제품·부재료·부자재
     네 개로 확정하면서 저장 키를 erp.cats10 으로 올립니다. invcat2_1223 에서 이미 열어 보아
     브라우저에 erp.cats9(원료육·부재료·부자재 켬)가 저장돼 있어도 새 기본값 4개가 바로 적용됩니다. */
  var KEY = "erp.cats10";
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
    /* v24 (2026-12-23, invcat3_1223): 왼쪽 [재고분류] 기본 표시 = 원료육 · 완제품 · 부재료 · 부자재
       네 개(이 순서 그대로). 규격제품은 꺼 둔 상태로 두고, 메뉴편집에서 켜면 왼쪽에 나타납니다.
       규격제품은 저장할 때도 기존 코드(P·S·K) 그대로라 4대 분류 규칙은 바뀌지 않습니다. */
    return [
      { id: "M", name: "원료육", codes: ["M"], on: true },
      { id: "P", name: "완제품", codes: ["P"], on: true },
      { id: "S", name: "부재료", codes: ["S"], on: true },
      { id: "K", name: "부자재", codes: ["K"], on: true },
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
  /* v22: 화면 안 상단 분류 탭(전체·원료육·완제품·부재료·부자재)은 늘 4대 품목군 그대로 둡니다.
     왼쪽 [재고분류]에 켠 항목(규격제품·완제품 등)은 사이드바 필터로만 쓰이고,
     상단 탭 구성은 바꾸지 않습니다(휴대폰·PC 탭 모양 그대로). */
  function isBuiltinCat(c) { return !!c && (c.id === "M" || c.id === "P" || c.id === "S" || c.id === "K"); }
  function tabCats() {
    return cats.filter(isBuiltinCat)
      .map(function (c) { return [c.id, c.name || autoName(c.codes)]; });
  }

  /* ---------------------------------------------------------------- 사이드바 */
  /* v25 (2026-12-23, invcat_all1223): 왼쪽 [재고분류] 맨 위에 `전체`를 고정으로 둡니다.
     저장값(erp.cats10)과 무관하게 늘 보이므로 기존 사용자에게도 바로 나타나고,
     메뉴편집에서 켜고 끄거나 지우는 목록에는 넣지 않습니다. 클릭하면 cat='all'로 전체를 보여 줍니다. */
  var ICON_ALL = "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z";
  function listHtml() {
    var all = '<a class="erp-mid" href="#stock" data-r="cat" data-act="catStock" data-v="all" title="전체">' +
      '<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICON_ALL + '"/></svg>' +
      "<span>전체</span></a>";
    var on = cats.filter(function (c) { return c.on; });
    if (!on.length) return all + '<div class="erp-cat-empty">표시하는 항목이 없습니다. 위 톱니바퀴의 [메뉴편집]에서 켜세요.</div>';
    return all + on.map(function (c) {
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

  /* v19: 품목구분 편집은 사이드바 전체 편집(js/erp-nav7.js) 하나로 통일했습니다.
     예전 v6 편집 창(도달 불가)은 지웠습니다. */
  document.addEventListener("click", function (ev) {
    var el = ev.target.closest("[data-v6]");
    if (!el) return;
    if (el.getAttribute("data-v6") === "open") {
      ev.preventDefault();
      try { if (typeof moreMenu === "function") moreMenu(false); } catch (e) {}
      if (typeof window.erpNavEdit === "function") window.erpNavEdit();
    }
  });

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
  /* v20 (2026-12-22, stickytab1222): 휴대폰(≤759px) 재고현황·입출고내역 —
     분류 탭 한 줄만 화면 위에 붙고(position:sticky), 오른쪽 끝 작은 돋보기로 검색창을 펼칩니다.
     PC(≥760px)에서는 예전과 똑같은 마크업을 그대로 만들어 1px도 바꾸지 않습니다. */
  var mtabOpen = { stock: false, ledger: false };
  var mtabStuck = { stock: false, ledger: false };
  function mtabPhone() {
    try { return window.matchMedia("(max-width:759px)").matches; } catch (e) { return false; }
  }
  /* v21 (2026-12-22, tabbarlock1222): 돋보기(.mtab-sbtn)는 분류 탭 바가 화면 맨 위에
     고정(sticky)됐을 때만 보입니다. 고정 전에는 검색창이 화면에 보이므로 돋보기를 숨깁니다.
     판정: 휴대폰(≤759px) + scrollY > 0 + 분류 탭 상단이 sticky 기준선(top)에 닿음.
     검색창을 펼친 동안(.ms-open)에는 CSS 가 돋보기를 그대로 유지합니다. */
  var mtabStuckRaf = 0;
  function mtabStuckSync() {
    mtabStuckRaf = 0;
    var navs = document.querySelectorAll('#main > nav.stock-category-tabs.mtabs');
    var phone = mtabPhone();
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    for (var i = 0; i < navs.length; i++) {
      var nav = navs[i];
      var topCss = parseFloat(window.getComputedStyle(nav).top) || 0;
      var r = nav.getBoundingClientRect();
      var stuck = phone && y > 0 && r.top <= topCss + 1.5;
      var sc = nav.getAttribute("data-mtab") || "";
      if (sc in mtabStuck) mtabStuck[sc] = stuck;
      if (nav.classList.contains("is-stuck") !== stuck) nav.classList.toggle("is-stuck", stuck);
    }
  }
  function mtabScheduleStuck() {
    if (mtabStuckRaf) return;
    mtabStuckRaf = window.requestAnimationFrame ? window.requestAnimationFrame(mtabStuckSync) : setTimeout(mtabStuckSync, 16);
  }
  window.addEventListener("scroll", mtabScheduleStuck, { passive: true });
  window.addEventListener("resize", mtabScheduleStuck, { passive: true });
  var MTAB_LOOK = '<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4"/></svg>';
  var MTAB_X = '<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function mtabQ(scope) {
    var u = scope === "stock" ? st.ui.stock : st.ui.ledger;
    return (u && u.q) || "";
  }
  /* 돋보기 버튼 + (접힌) 검색창 한 줄. 검색창 입력칸은 기존 검색과 같은 data-f 를 써서
     상태(st.ui.stock.q · st.ui.ledger.q)와 필터링은 원래 코드가 그대로 처리합니다. */
  function mtabExtra(scope) {
    var q = mtabQ(scope), open = !!mtabOpen[scope];
    var ph = scope === "stock" ? "품목명, 업체, 원산지, 브랜드 검색" : "품목명, 업체, 출고처, 용도, 비고 검색";
    return '<button type="button" class="mtab-sbtn" data-act="mtabSearch" data-v="' + scope + '" aria-label="검색 ' + (open ? "닫기" : "열기") + '" aria-expanded="' + open + '" data-hasq="' + (String(q).trim() ? "1" : "0") + '">' + MTAB_LOOK + '</button>' +
      '<div class="mtab-sp" data-mtab-sp="' + scope + '"><label class="srch">' + MTAB_LOOK + '<input type="search" data-f="' + scope + '.q" placeholder="' + ph + '" value="' + esc(q) + '" aria-label="검색" autocomplete="off" enterkeyhint="search"></label><button type="button" class="mtab-x" data-act="mtabSearchClose" data-v="' + scope + '" aria-label="검색 닫기">' + MTAB_X + '</button></div>';
  }
  function mtabNav(scope) {
    try { return document.querySelector('#main > nav.stock-category-tabs.mtabs[data-mtab="' + scope + '"]'); } catch (e) { return null; }
  }
  function mtabSync(scope) {
    var nav = mtabNav(scope), b = nav && nav.querySelector(".mtab-sbtn");
    if (b) b.setAttribute("data-hasq", String(mtabQ(scope)).trim() ? "1" : "0");
  }
  function mtabSetOpen(scope, open) {
    var nav = mtabNav(scope);
    if (!nav) return;
    mtabOpen[scope] = !!open;
    nav.classList.toggle("ms-open", !!open);
    var b = nav.querySelector(".mtab-sbtn"), inp = nav.querySelector('.mtab-sp input[data-f]');
    if (b) {
      b.setAttribute("aria-expanded", open ? "true" : "false");
      b.setAttribute("aria-label", "검색 " + (open ? "닫기" : "열기"));
    }
    if (inp) {
      var v = mtabQ(scope);
      if (inp.value !== v) inp.value = v;
      if (open) { try { inp.focus({ preventScroll: true }); } catch (e) { try { inp.focus(); } catch (e2) {} } }
      else { try { inp.blur(); } catch (e) {} }
    }
    mtabSync(scope);
    mtabScheduleStuck();
  }
  /* 돋보기: 누르면 펼침/접힘. X: 접힘. 분류 탭 상태(st.ui.cat)는 건드리지 않습니다. */
  document.addEventListener("click", function (ev) {
    var t = ev.target && ev.target.closest ? ev.target.closest('[data-act="mtabSearch"],[data-act="mtabSearchClose"]') : null;
    if (!t) return;
    var scope = t.getAttribute("data-v");
    if (scope !== "stock" && scope !== "ledger") return;
    if (!mtabPhone()) return;
    var nav = t.closest(".stock-category-tabs.mtabs");
    if (!nav) return;
    var open = t.getAttribute("data-act") === "mtabSearch" ? !nav.classList.contains("ms-open") : false;
    mtabSetOpen(scope, open);
    if (open) ev.preventDefault();
  });
  /* v20b (2026-12-22, stickytab2_1222): 펼친 검색줄은 분류 탭 바로 아래에 덮어 띄우고
     (문서 흐름 밖 → 높이 변화·스크롤 튐 0), 사용자가 목록을 실제로 스크롤(터치 이동/휠)할
     때만 자동으로 접어 분류 탭 한 줄(44px)만 남깁니다. 검색어·필터 결과·파란 점은 그대로
     두고, 다시 돋보기를 누르면 바로 다시 펼쳐집니다. 입력칸 안 터치·조합(IME)·입력 직후는
     접지 않습니다. */
  var mtabTouch = null, mtabComp = false, mtabTypedAt = 0;
  function mtabOpenScope() {
    for (var i = 0; i < 2; i++) {
      var sc = i ? "ledger" : "stock";
      if (!mtabOpen[sc]) continue;
      var nav = mtabNav(sc);
      if (nav && nav.classList.contains("ms-open")) return sc;
    }
    return "";
  }
  function mtabCollapseByScroll() {
    if (mtabComp) return;
    var sc = mtabOpenScope();
    if (!sc) return;
    mtabSetOpen(sc, false);
  }
  function mtabInPanel(ev) {
    var t = ev.target;
    return !!(t && t.closest && t.closest(".mtab-sp, input, textarea, select, [contenteditable]"));
  }
  document.addEventListener("touchstart", function (ev) {
    if (!mtabPhone() || !mtabOpenScope()) return;
    if (mtabInPanel(ev)) { mtabTouch = null; return; }
    var t = ev.touches && ev.touches[0];
    if (!t) return;
    mtabTouch = { y: t.clientY };
  }, { passive: true });
  document.addEventListener("touchmove", function (ev) {
    if (!mtabTouch) return;
    var t = ev.touches && ev.touches[0];
    if (!t) return;
    if (mtabComp || mtabTypedAt && Date.now() - mtabTypedAt < 120) return;
    if (Math.abs(t.clientY - mtabTouch.y) >= 10) { mtabTouch = null; mtabCollapseByScroll(); }
  }, { passive: true });
  function mtabTouchEnd() { mtabTouch = null; }
  document.addEventListener("touchend", mtabTouchEnd, { passive: true });
  document.addEventListener("touchcancel", mtabTouchEnd, { passive: true });
  window.addEventListener("wheel", function (ev) {
    if (!mtabPhone() || !mtabOpenScope()) return;
    if (mtabInPanel(ev)) return;
    if (mtabComp || mtabTypedAt && Date.now() - mtabTypedAt < 120) return;
    mtabCollapseByScroll();
  }, { passive: true });
  document.addEventListener("compositionstart", function (ev) {
    var t = ev.target;
    if (t && t.closest && t.closest(".mtab-sp")) mtabComp = true;
  }, true);
  document.addEventListener("compositionend", function (ev) {
    var t = ev.target;
    if (t && t.closest && t.closest(".mtab-sp")) { mtabComp = false; mtabTypedAt = Date.now(); }
  }, true);
  /* 입력 중에는 돋보기 표시(파란 점)와 나머지 검색칸 값을 실시간으로 맞춥니다.
     (실제 상태 반영·목록 필터링은 index.html 의 data-f 처리기가 먼저 끝냅니다.) */
  document.addEventListener("input", function (ev) {
    var el = ev.target;
    if (!el || !el.dataset || !el.dataset.f) return;
    var f = el.dataset.f;
    if (f !== "stock.q" && f !== "ledger.q") return;
    var scope = f === "stock.q" ? "stock" : "ledger";
    var nav = mtabNav(scope);
    if (!nav) return;
    if (el.closest && el.closest(".mtab-sp")) mtabTypedAt = Date.now();
    var main = document.getElementById("main");
    if (main) main.querySelectorAll('[data-f="' + f + '"]').forEach(function (o) { if (o !== el && o.value !== el.value) o.value = el.value; });
    mtabSync(scope);
  });
  function mtabNavHtml(base, scope, inner) {
    var phone = mtabPhone();
    if (!phone) return '<nav class="' + base + '"' + inner.attr + ">" + inner.btns + "</nav>";
    return '<nav class="' + base + ' mtabs' + (mtabStuck[scope] ? " is-stuck" : "") + (mtabOpen[scope] ? " ms-open" : "") + '" data-mtab="' + scope + '"' + inner.attr + ">" + inner.btns + mtabExtra(scope) + "</nav>";
  }
  erpStockTabs = function () {
    var list = [["all", "전체"]].concat(tabCats());
    var attr = (list.length === 5 ? "" : ' style="grid-template-columns:repeat(' + list.length + ',minmax(0,1fr))"') + ' aria-label="재고 품목 분류"';
    var btns = list.map(function (o) {
      return '<button type="button" data-act="catStock" data-v="' + esc(o[0]) + '" aria-pressed="' + (st.ui.cat === o[0]) + '">' + esc(o[1]) + "</button>";
    }).join("");
    return mtabNavHtml("stock-category-tabs", "stock", { attr: attr, btns: btns });
  };
  erpLedgerTabs = function () {
    var list = [["all", "전체"]].concat(tabCats());
    var attr = (list.length === 5 ? "" : ' style="grid-template-columns:repeat(' + list.length + ',minmax(0,1fr))"') + ' aria-label="입출고내역 품목 구분"';
    var btns = list.map(function (o) {
      return '<button type="button" data-act="cat" data-v="' + esc(o[0]) + '" aria-pressed="' + (st.ui.cat === o[0]) + '">' + esc(o[1]) + "</button>";
    }).join("");
    return mtabNavHtml("stock-category-tabs ledger-cat-tabs", "ledger", { attr: attr, btns: btns });
  };
  catBar = function (given) {
    var cnt = given;
    if (!cnt) {
      cnt = { all: 0 };
      cats.forEach(function (c) { cnt[c.id] = 0; });
      st.lots.forEach(function (L) {
        if (L._missing || totOf(L.id) <= 1e-9) return;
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
  /* 화면이 다시 그려질 때(renderPage) 새로 만들어진 분류 탭에도 is-stuck 상태를 바로 맞춥니다. */
  if (typeof renderPage === "function") {
    var baseRenderPageMtab = renderPage;
    var wrappedRenderPageMtab = function () {
      baseRenderPageMtab.apply(this, arguments);
      mtabScheduleStuck();
    };
    if (typeof baseRenderPageMtab.w !== "undefined") wrappedRenderPageMtab.w = baseRenderPageMtab.w;
    renderPage = wrappedRenderPageMtab;
    try { window.renderPage = wrappedRenderPageMtab; } catch (e) {}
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
    /* v23: 저장해 둔 선택이 사라졌거나 왼쪽에서 꺼 둔 항목(예: 기본 숨김된 규격제품)이면 전체로 돌립니다. */
    if (st.ui.cat !== "all") {
      var wc = byId(st.ui.cat);
      if (!wc || wc.on === false) { st.ui.cat = "all"; saveCat("all"); }
    }
    renderSidebar();
    try { renderPage(); } catch (e) {}
    mtabScheduleStuck();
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
      /* v22: 왼쪽에서 숨긴 항목이 계속 필터로 남지 않도록, 고른 항목이 꺼졌으면 전체로 돌립니다. */
      if (target !== "all") {
        var tc = byId(target);
        if (!tc || tc.on === false) target = "all";
      }
      st.ui.cat = target;
      saveCat(target);
      renderSidebar();
      try { renderPage(); } catch (e) {}
      return window.ERPCats.list();
    }
  };
})();
