/* =====================================================================
   ERP v6: 왼쪽 사이드바 [재고분류] 카테고리 · 상단 분류 탭
   - 재고분류는 4대 품목군(코드)뿐 아니라 대분류(bigCat) · 소분류(smallCat)
     기준 분류도 가질 수 있습니다(kind: code | big | small).
   - 기본 표시(사이드바): 2026-12-24부터 [재고분류] 섹션은 전부 꺼진 상태가 기본입니다.
     원료육 · 완제품 · 부재료 · 부자재 · 규격제품 · 대분류 · 소분류 모두 기본 숨김이며,
     메뉴편집에서 켜면 사이드바에 나타납니다.
     (항목이 하나도 켜져 있지 않으면 섹션 제목·구분선·`전체`까지 통째로 숨깁니다 — js/erp-nav7.js renderNav)
   - 상단 분류 탭(재고현황·입출고내역)은 별도 순서/표시 설정(erp.tabs11)을 쓰며
     기본은 전체 · 원료육 · 완제품 · 부재료 · 부자재(5개) 그대로입니다.
   - 오른쪽 끝 [탭 편집] 아이콘을 누르면 모든 분류를 켜고/끄고/순서 변경할 수 있습니다.
   - 저장은 이 브라우저의 localStorage에만 씁니다. 원격 저장소·운영 Supabase는 건드리지 않습니다.
   ===================================================================== */
(function () {
  "use strict";

  /* v27 (2026-12-24, stock_def1224): 재고분류 기본 숨김 — 새 저장 키 erp.cats11 로 전환합니다.
     예전 erp.cats10(원료육~부자재 on=true)이 남아 있어도 새 기본값(전부 off)에서 시작합니다.
     상단 탭 설정은 erp.tabs11 그대로입니다. */
  var KEY = "erp.cats11";
  var TKEY = "erp.tabs11";
  var SELKEY = "erp.cat";
  var GROUP = [["M", "원료육"], ["P", "완제품"], ["S", "부재료"], ["K", "부자재"]];
  var GN = { M: "원료육", P: "완제품", S: "부재료", K: "부자재" };
  /* v13: 경리나라 바코드 기준 `규격제품` = 완제품 + 부재료 + 부자재(원료육 제외). */
  var SPEC = ["P", "S", "K"];
  var CHIPS = GROUP.concat([["G", "규격제품"]]);
  /* 2026-12-23 오늘 품목정보에 채운 대분류·소분류 중 자주 쓰는 값(기본 숨김 목록). */
  var BIGS = ["수리·유지보수", "비품·설비", "소모품", "물류비", "용역·기타비용", "임가공", "기타"];
  var SMALLS = ["돈육", "우육", "계육", "양육", "향신료", "소스", "포장필름·봉투", "라벨", "보냉재"];
  var BIG_IDS = ["bg1", "bg2", "bg3", "bg4", "bg5", "bg6", "bg7"];
  var SMALL_IDS = ["sm1", "sm2", "sm3", "sm4", "sm5", "sm6", "sm7", "sm8", "sm9"];
  var MEAT_BY_LABEL = { "돈육": "돈", "우육": "우", "계육": "계", "양육": "양" };
  var DEFAULT_TABS = ["M", "P", "S", "K"];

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
  function codesName(codes) {
    if (isSpec(codes)) return "규격제품";
    return codes && codes.length ? codes.map(function (k) { return GN[k] || k; }).join("+") : "연결 없음";
  }
  var ICON = {
    M: "M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 6l2.5-1.5M9.5 19.5L12 18l2.5 1.5",
    P: "M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4zM3.5 7.5L12 11.5l8.5-4M12 11.5v9",
    S: "M12 3.5s6 6.4 6 10.8a6 6 0 0 1-12 0c0-4.4 6-10.8 6-10.8z",
    K: "M3 10.5L12 4l9 6.5V20H3zM7.5 20v-5.5h9V20M7.5 17.2h9",
    G: "M4 5v14M7.5 5v14M11 5v14M14.5 5v14M18 5v14M20.5 5v14",
    BIG: "M3.5 6.5h5.2l1.8 2h10V19.5h-17z",
    SMALL: "M4 7h16M4 12h16M4 17h10",
    eye: "M2.5 12s3.6-6.2 9.5-6.2S21.5 12 21.5 12s-3.6 6.2-9.5 6.2S2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    eyeOff: "M3 3l18 18M10.5 6.1A9.9 9.9 0 0 1 12 6c5.9 0 9.5 6 9.5 6a16.5 16.5 0 0 1-3.3 3.8M6.4 7.5A16.3 16.3 0 0 0 2.5 12s3.6 6 9.5 6c1.5 0 2.9-.4 4.1-1M9.9 9.9a3 3 0 0 0 4.2 4.2",
    grip: "M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01",
    chev: "M6 9l6 6 6-6",
    x: "M6 6l12 12M18 6L6 18",
    reset: "M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3.5 4.5v5h5"
  };
  var ICON_DEF = ICON.P;
  var IDCH = /[^A-Za-z0-9_]/g;
  function svg(d) {
    return '<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
  }
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------------------------------------------------------------- 기본값·정규화 */
  function defaults() {
    /* v27 (2026-12-24): 기본 표시(사이드바) = 전부 숨김. 켜진 항목이 없으면 [재고분류] 섹션 자체를 숨깁니다. */
    var out = [
      { id: "M", name: "원료육", kind: "code", codes: ["M"], bigCat: "", smallCat: "", on: false },
      { id: "P", name: "완제품", kind: "code", codes: ["P"], bigCat: "", smallCat: "", on: false },
      { id: "S", name: "부재료", kind: "code", codes: ["S"], bigCat: "", smallCat: "", on: false },
      { id: "K", name: "부자재", kind: "code", codes: ["K"], bigCat: "", smallCat: "", on: false },
      { id: "G", name: "규격제품", kind: "code", codes: ["P", "S", "K"], bigCat: "", smallCat: "", on: false }
    ];
    BIGS.forEach(function (v, i) {
      out.push({ id: BIG_IDS[i], name: v, kind: "big", codes: [], bigCat: v, smallCat: "", on: false });
    });
    SMALLS.forEach(function (v, i) {
      out.push({ id: SMALL_IDS[i], name: v, kind: "small", codes: [], bigCat: "", smallCat: v, on: false });
    });
    return out;
  }
  function isGroup(k) { return k === "M" || k === "P" || k === "S" || k === "K"; }
  function groupIndex(k) {
    for (var i = 0; i < GROUP.length; i++) if (GROUP[i][0] === k) return i;
    return 9;
  }
  function cleanName(v) {
    return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, 20);
  }
  function autoName(c) {
    if (!c) return "연결 없음";
    if (c.kind === "big") return c.bigCat || "대분류";
    if (c.kind === "small") return c.smallCat || "소분류";
    return codesName(c.codes || []);
  }
  function badgeName(c) {
    if (!c) return "";
    if (c.kind === "big") return "대분류:" + (c.bigCat || "");
    if (c.kind === "small") return "소분류:" + (c.smallCat || "");
    return codesName(c.codes || []);
  }
  function genId(used) {
    var id;
    do { id = "c" + Math.random().toString(36).slice(2, 7); } while (used && used[id]);
    return id;
  }
  function clean(list) {
    var out = [], used = {};
    var defs = defaults();
    (Array.isArray(list) ? list : []).forEach(function (c) {
      if (!c || typeof c !== "object") return;
      var kind = c.kind === "big" || c.kind === "small" ? c.kind : (c.bigCat ? "big" : (c.smallCat ? "small" : "code"));
      var codes = [];
      (Array.isArray(c.codes) ? c.codes : []).forEach(function (k) {
        if (isGroup(k) && codes.indexOf(k) < 0) codes.push(k);
      });
      codes.sort(function (a, b) { return groupIndex(a) - groupIndex(b); });
      var bigCat = kind === "big" ? String(c.bigCat == null ? (c.name || "") : c.bigCat).trim() : "";
      var smallCat = kind === "small" ? String(c.smallCat == null ? (c.name || "") : c.smallCat).trim() : "";
      if (kind === "big" && !bigCat) kind = "code";
      if (kind === "small" && !smallCat) kind = "code";
      if (kind !== "code") { codes = []; bigCat = kind === "big" ? bigCat : ""; smallCat = kind === "small" ? smallCat : ""; }
      else { bigCat = ""; smallCat = ""; }
      var id = String(c.id == null ? "" : c.id).replace(IDCH, "").slice(0, 24);
      if (!id || used[id]) id = genId(used);
      used[id] = 1;
      var name = cleanName(c.name) || autoName({ kind: kind, codes: codes, bigCat: bigCat, smallCat: smallCat });
      out.push({ id: id, name: name, kind: kind, codes: codes, bigCat: bigCat, smallCat: smallCat, on: c.on !== false });
    });
    /* 기존 저장값(erp.cats10)에 없던 새 기본 분류(대분류·소분류)는 숨김 상태로 채웁니다. */
    defs.forEach(function (d) {
      if (used[d.id]) return;
      used[d.id] = 1;
      out.push({ id: d.id, name: d.name, kind: d.kind, codes: d.codes.slice(), bigCat: d.bigCat, smallCat: d.smallCat, on: d.on });
    });
    return out.length ? out : defaults();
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
    if (c) return c.name || autoName(c);
    if (id === "all") return "전체재고";
    return GN[id] || "";
  }
  function codesOf(id) {
    var c = byId(id);
    if (c) {
      if (c.kind === "big" || c.kind === "small") {
        if (typeof st === "undefined" || !st.items) return null;
        var out = [], seen = {};
        st.items.forEach(function (it) {
          if (matchItem(c, it) && isGroup(it.c) && !seen[it.c]) { seen[it.c] = 1; out.push(it.c); }
        });
        out.sort(function (a, b) { return groupIndex(a) - groupIndex(b); });
        return out;
      }
      return c.codes.slice();
    }
    if (GN[id]) return [id];
    return null;
  }

  /* ---------------------------------------------------------------- lot <-> 품목 연결·필터 */
  var _iMapRef = null, _iMap = null;
  function itemMapKeyed() {
    if (_iMapRef === st.items && _iMap) return _iMap;
    var m = {};
    if (st.items && st.items.forEach) {
      st.items.forEach(function (it) {
        if (typeof itemKey !== "function") return;
        var k = itemKey(it);
        if (!(k in m)) m[k] = it;
      });
    }
    _iMapRef = st.items; _iMap = m; return m;
  }
  function itemOfLotCat(L) {
    if (!L) return null;
    if (L.it && st.items && st.items.has(L.it)) return st.items.get(L.it);
    if (typeof catOf !== "function" || typeof itemKey !== "function") return null;
    var S = function (x) { return String(x == null ? "" : x).trim(); };
    var c = catOf(L);
    var k = itemKey({ c: c, t: c === "M" ? (L.t || "") : "", n: S(L.n), o: S(L.o), v: S(L.v), b: S(L.b) });
    return itemMapKeyed()[k] || null;
  }
  function matchItem(c, it) {
    if (!c || !it) return false;
    if (c.kind === "big") return String(it.bigCat == null ? "" : it.bigCat).trim() === c.bigCat;
    if (c.kind === "small") {
      if (String(it.smallCat == null ? "" : it.smallCat).trim() === c.smallCat) return true;
      if (it.c === "M" && MEAT_BY_LABEL[c.smallCat] === it.t) return true;
      return false;
    }
    return (c.codes || []).indexOf(it.c) >= 0;
  }
  function matchLot(c, L) {
    if (!c || !L) return false;
    if (c.kind === "big" || c.kind === "small") {
      var it = itemOfLotCat(L);
      if (it && matchItem(c, it)) return true;
      if (c.kind === "small" && typeof catOf === "function" && catOf(L) === "M" && MEAT_BY_LABEL[c.smallCat] === L.t) return true;
      return false;
    }
    return (c.codes || []).indexOf(typeof catOf === "function" ? catOf(L) : L.c) >= 0;
  }
  function matchItemById(id, it) {
    if (id === "all" || id == null || id === "") return true;
    var c = byId(id);
    if (c) return matchItem(c, it);
    return !!it && (it.c === id);
  }
  function matchLotById(id, L) {
    if (id === "all" || id == null || id === "") return true;
    var c = byId(id);
    if (c) return matchLot(c, L);
    if (GN[id] && typeof catOf === "function") return catOf(L) === id;
    return false;
  }
  function values(kind) {
    var pref = kind === "big" ? BIGS : SMALLS;
    var field = kind === "big" ? "bigCat" : "smallCat";
    var seen = {}, extra = [];
    if (typeof st !== "undefined" && st.items && st.items.forEach) {
      st.items.forEach(function (it) {
        var v = String(it[field] == null ? "" : it[field]).trim();
        if (v && pref.indexOf(v) < 0 && !seen[v]) { seen[v] = 1; extra.push(v); }
      });
    }
    extra.sort(function (a, b) { return a.localeCompare(b, "ko"); });
    return pref.concat(extra);
  }
  function inCodes(L, id) {
    if (id === "all") return true;
    return matchLotById(id, L);
  }
  function visible() {
    return cats.filter(function (c) { return c.on; }).map(function (c) { return [c.id, c.name || autoName(c)]; });
  }
  /* v22: 다른 화면(입고·출고·이동·조정·품목관리·분석)은 4대 품목군 탭 그대로 둡니다. */
  function isBuiltinCat(c) { return !!c && (c.id === "M" || c.id === "P" || c.id === "S" || c.id === "K"); }
  function tabCats() {
    return cats.filter(isBuiltinCat)
      .map(function (c) { return [c.id, c.name || autoName(c)]; });
  }

  /* ---------------------------------------------------------------- 상단 분류 탭 설정 (erp.tabs11) */
  function defaultTabs() {
    return DEFAULT_TABS.filter(function (id) { return !!byId(id); });
  }
  function cleanTabs(list) {
    var out = [], seen = {};
    (Array.isArray(list) ? list : []).forEach(function (id) {
      id = String(id == null ? "" : id).trim();
      if (!id || seen[id] || !byId(id)) return;
      seen[id] = 1; out.push(id);
    });
    return out;
  }
  function loadTabs() {
    try {
      var raw = localStorage.getItem(TKEY);
      if (raw != null) {
        var a = JSON.parse(raw);
        if (Array.isArray(a)) return cleanTabs(a);
      }
    } catch (e) {}
    return defaultTabs();
  }
  function persistTabs() {
    try { localStorage.setItem(TKEY, JSON.stringify(tabs)); } catch (e) {}
  }
  var tabs = loadTabs();
  function stockTabCats() {
    var out = [];
    tabs.forEach(function (id) {
      var c = byId(id);
      if (c) out.push([c.id, c.name || autoName(c)]);
    });
    return out;
  }

  /* ---------------------------------------------------------------- 사이드바 */
  /* v25: 왼쪽 [재고분류] 맨 위에 `전체`를 고정으로 둡니다. */
  var ICON_ALL = "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z";
  function catIcon(c) {
    if (!c) return "";
    if (c.kind === "big") return "BIG";
    if (c.kind === "small") return "SMALL";
    return isSpec(c.codes) ? "G" : (c.codes && c.codes[0]) || "";
  }
  function listHtml() {
    var all = '<a class="erp-mid" href="#stock" data-r="cat" data-act="catStock" data-v="all" title="전체">' +
      '<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICON_ALL + '"/></svg>' +
      "<span>전체</span></a>";
    var on = cats.filter(function (c) { return c.on; });
    if (!on.length) return all + '<div class="erp-cat-empty">표시하는 항목이 없습니다. 위 톱니바퀴의 [메뉴편집]에서 켜세요.</div>';
    return all + on.map(function (c) {
      var name = c.name || autoName(c);
      return '<a class="erp-mid" href="#stock" data-r="cat" data-act="catStock" data-v="' + esc(c.id) + '" title="' + esc(name) + '">' +
        '<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (ICON[catIcon(c)] || ICON_DEF) + '"/></svg>' +
        "<span>" + esc(name) + "</span></a>";
    }).join("");
  }
  function renderSidebar() {
    var box = document.getElementById("erpCatList");
    if (box) box.innerHTML = listHtml();
  }

  /* v19: 품목구분 편집은 사이드바 전체 편집(js/erp-nav7.js) 하나로 통일했습니다. */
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
    var c = byId(st.ui.cat);
    if (c) return matchLot(c, L);
    if (GN[st.ui.cat]) return catOf(L) === st.ui.cat;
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

  /* v20 (2026-12-22, stickytab1222): 휴대폰(≤759px) 재고현황·입출고내역 분류 탭 sticky + 돋보기.
     PC(≥760px)에서는 예전과 같은 마크업에 PC 탭 편집 버튼만 덧붙입니다. */
  var mtabOpen = { stock: false, ledger: false };
  var mtabStuck = { stock: false, ledger: false };
  function mtabPhone() {
    try { return window.matchMedia("(max-width:759px)").matches; } catch (e) { return false; }
  }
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

  /* ---------------------------------------------------------------- 상단 분류 탭 + 탭 편집 팝오버 */
  var TAB_EDIT_SVG = '<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4.2L19.4 8.8a1.5 1.5 0 0 0 0-2.1l-2.1-2.1a1.5 1.5 0 0 0-2.1 0L4 15.8V20zM13.5 6.5l4 4"/></svg>';
  var tabPop = null, tabDrag = null, tabDrop = null;
  function tabEditBtnHtml(expanded) {
    return '<button type="button" class="sct-edit" data-act="tabEdit" aria-label="탭 편집" title="탭 편집" aria-haspopup="dialog" aria-expanded="' + (expanded ? "true" : "false") + '">' + TAB_EDIT_SVG + '</button>';
  }
  function tabBtnsHtml(act, list) {
    return list.map(function (o) {
      return '<button type="button" data-act="' + act + '" data-v="' + esc(o[0]) + '" aria-pressed="' + (st.ui.cat === o[0]) + '">' + esc(o[1]) + '</button>';
    }).join("");
  }
  erpStockTabs = function () {
    var list = [["all", "전체"]].concat(stockTabCats());
    var attr = (list.length === 5 ? "" : ' style="grid-template-columns:repeat(' + list.length + ',minmax(0,1fr))"') + ' aria-label="재고 품목 분류"';
    var btns = tabBtnsHtml("catStock", list);
    if (mtabPhone()) return mtabNavHtml("stock-category-tabs", "stock", { attr: attr, btns: btns });
    return '<nav class="stock-category-tabs tab-editable' + (list.length > 5 ? " many" : "") + '" aria-label="재고 품목 분류">' + btns + tabEditBtnHtml(!!tabPop) + '</nav>';
  };
  erpLedgerTabs = function () {
    var list = [["all", "전체"]].concat(stockTabCats());
    var attr = (list.length === 5 ? "" : ' style="grid-template-columns:repeat(' + list.length + ',minmax(0,1fr))"') + ' aria-label="입출고내역 품목 구분"';
    var btns = tabBtnsHtml("cat", list);
    if (mtabPhone()) return mtabNavHtml("stock-category-tabs ledger-cat-tabs", "ledger", { attr: attr, btns: btns });
    return '<nav class="stock-category-tabs ledger-cat-tabs tab-editable' + (list.length > 5 ? " many" : "") + '" aria-label="입출고내역 품목 구분">' + btns + tabEditBtnHtml(!!tabPop) + '</nav>';
  };
  catBar = function (given) {
    var cnt = given;
    if (!cnt) {
      cnt = { all: 0 };
      cats.forEach(function (c) { cnt[c.id] = 0; });
      st.lots.forEach(function (L) {
        if (L._missing || totOf(L.id) <= 1e-9) return;
        cnt.all++;
        cats.forEach(function (c) { if (matchLot(c, L)) cnt[c.id]++; });
      });
    }
    var list = [["all", "전체"]].concat(tabCats());
    return '<nav class="ctabs" aria-label="구분">' +
      list.map(function (o) {
        return '<button type="button" data-act="cat" data-v="' + esc(o[0]) + '" aria-pressed="' + (st.ui.cat === o[0]) + '">' + esc(o[1]) + "<span>" + (cnt[o[0]] || 0) + "</span></button>";
      }).join("") + "</nav>";
  };
  if (typeof renderLedger === "function") {
    var baseRenderLedger = renderLedger;
    var wrappedLedger = function () {
      baseRenderLedger.apply(this, arguments);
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
  window.erpTabCats = tabCats;
  window.erpStockTabCats = stockTabCats;
  window.erpCatLabel = function (id) {
    if (id === "all" || id == null || id === "") return "전체";
    return catName(id) || "";
  };
  window.erpCatCodes = codesOf;
  window.erpCatMatchItem = matchItemById;
  window.erpCatMatchLot = matchLotById;

  /* ---------------------------------------------------------------- 탭 편집 팝오버 그리기 */
  function catIconFor(c) {
    if (c.kind === "big") return "BIG";
    if (c.kind === "small") return "SMALL";
    return catIcon(c);
  }
  function tabKindLabel(c) { return c.kind === "big" ? "대분류" : c.kind === "small" ? "소분류" : "기본"; }
  function tabRowBadge(c) { return c.kind === "big" ? "대분류" : c.kind === "small" ? "소분류" : codesName(c.codes || []); }
  function tabPopHtml() {
    var onRows = tabs.map(function (id) {
      var c = byId(id);
      if (!c) return "";
      return '<div class="etp-row" draggable="true" data-tab-id="' + esc(c.id) + '">' +
        '<span class="etp-grip" aria-hidden="true">' + svg(ICON.grip) + '</span>' +
        '<span class="etp-nm" title="' + esc(c.name || autoName(c)) + '">' + esc(c.name || autoName(c)) + '</span>' +
        '<span class="etp-tag">' + esc(tabRowBadge(c)) + '</span>' +
        '<button type="button" class="etp-eye" data-tabact="toggle" data-tab-id="' + esc(c.id) + '" aria-label="탭 표시/숨김" aria-pressed="true" title="숨기기">' + svg(ICON.eye) + '</button>' +
        '</div>';
    }).join("");
    var hidden = cats.filter(function (c) { return tabs.indexOf(c.id) < 0; });
    var hidRows = hidden.map(function (c) {
      return '<div class="etp-hrow" data-tab-id="' + esc(c.id) + '">' +
        '<span class="etp-ic">' + svg(ICON[catIconFor(c)] || ICON.P) + '</span>' +
        '<span class="etp-nm" title="' + esc(c.name || autoName(c)) + '">' + esc(c.name || autoName(c)) + '</span>' +
        '<span class="etp-tag">' + esc(tabKindLabel(c)) + '</span>' +
        '<button type="button" class="etp-eye off" data-tabact="toggle" data-tab-id="' + esc(c.id) + '" aria-label="탭 표시/숨김" aria-pressed="false" title="탭에 표시">' + svg(ICON.eyeOff) + '</button>' +
        '</div>';
    }).join("");
    return '<div class="etp-head"><div class="etp-ttl"><b>탭 편집</b><span>재고현황·입출고내역 위쪽 분류 탭</span></div>' +
      '<button type="button" class="etp-x" data-tabact="close" aria-label="닫기">' + svg(ICON.x) + '</button></div>' +
      '<div class="etp-body">' +
      '<div class="etp-fixed"><span class="etp-grip pad" aria-hidden="true"></span><span class="etp-nm">전체</span><span class="etp-pin">고정</span></div>' +
      '<div class="etp-list">' + (onRows || '<div class="etp-empty">표시하는 탭이 없습니다. 아래에서 켜세요.</div>') + '</div>' +
      (hidden.length ? '<div class="etp-sechead">숨긴 분류<span class="etp-cnt">' + hidden.length + '</span></div><div class="etp-hid">' + hidRows + '</div>' : '') +
      '<div class="etp-line" aria-hidden="true"></div>' +
      '</div>' +
      '<div class="etp-foot"><button type="button" class="etp-reset" data-tabact="reset">' + svg(ICON.reset) + '<span>기본값</span></button>' +
      '<span class="etp-grow"></span><button type="button" class="etp-done" data-tabact="close">완료</button></div>';
  }
  function placeTabPop() {
    if (!tabPop) return;
    var btn = document.querySelector("#main .stock-category-tabs .sct-edit");
    if (!btn) { closeTabPop(); return; }
    var r = btn.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) { closeTabPop(); return; }
    var w = tabPop.offsetWidth || 330;
    var left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w));
    var top = Math.round(r.bottom + 8);
    if (top + 120 > window.innerHeight) top = Math.max(8, Math.round(r.top - (tabPop.offsetHeight || 360) - 8));
    tabPop.style.left = Math.round(left) + "px";
    tabPop.style.top = top + "px";
  }
  function renderTabPop(keepScroll) {
    if (!tabPop) return;
    var body = tabPop.querySelector(".etp-body"), st0 = body ? body.scrollTop : 0;
    tabPop.innerHTML = tabPopHtml();
    if (keepScroll) {
      var nb = tabPop.querySelector(".etp-body");
      if (nb) nb.scrollTop = st0;
    }
    placeTabPop();
  }
  function openTabPop() {
    if (tabPop) return;
    tabPop = document.createElement("div");
    tabPop.id = "erpTabPop";
    tabPop.className = "etp";
    tabPop.setAttribute("role", "dialog");
    tabPop.setAttribute("aria-label", "탭 편집");
    document.body.appendChild(tabPop);
    renderTabPop();
    var btn = document.querySelector("#main .stock-category-tabs .sct-edit");
    if (btn) btn.setAttribute("aria-expanded", "true");
  }
  function closeTabPop() {
    if (!tabPop) return;
    tabPop.parentNode && tabPop.parentNode.removeChild(tabPop);
    tabPop = null; tabDrag = null; tabDrop = null;
    var btn = document.querySelector("#main .stock-category-tabs .sct-edit");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }
  function setTabsState(next) {
    tabs = cleanTabs(next);
    persistTabs();
    if (st && st.ui && (st.ui.route === "stock" || st.ui.route === "ledger")) {
      try { renderPage(); } catch (e) {}
    }
  }
  function hideTabLine() {
    if (!tabPop) return;
    var l = tabPop.querySelector(".etp-line");
    if (l) l.style.display = "none";
  }
  function showTabLine(y, br, body) {
    if (!tabPop) return;
    var line = tabPop.querySelector(".etp-line");
    if (!line) return;
    line.style.top = Math.round(y - br.top + body.scrollTop) + "px";
    line.style.display = "block";
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target;
    var editBtn = t && t.closest ? t.closest("#main .stock-category-tabs .sct-edit") : null;
    if (editBtn) {
      ev.preventDefault(); ev.stopPropagation();
      if (tabPop) closeTabPop(); else openTabPop();
      return;
    }
    if (!tabPop) return;
    if (tabPop.contains(t)) {
      var el = t.closest ? t.closest("[data-tabact]") : null;
      if (!el) return;
      var act = el.getAttribute("data-tabact");
      if (act === "close") { ev.preventDefault(); ev.stopPropagation(); closeTabPop(); return; }
      if (act === "reset") { ev.preventDefault(); ev.stopPropagation(); setTabsState(defaultTabs()); renderTabPop(true); return; }
      if (act === "toggle") {
        ev.preventDefault(); ev.stopPropagation();
        var id = el.getAttribute("data-tab-id");
        var arr = tabs.slice(), i = arr.indexOf(id);
        if (i >= 0) {
          arr.splice(i, 1);
          /* 지금 보고 있는 분류 탭을 끄면 전체로 돌립니다(선택 없는 빈 상태 방지). */
          if (st.ui.cat === id) { st.ui.cat = "all"; saveCat("all"); }
        } else arr.push(id);
        setTabsState(arr);
        renderTabPop(true);
        return;
      }
      return;
    }
    closeTabPop();
  }, true);

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && tabPop) {
      ev.preventDefault(); ev.stopPropagation();
      closeTabPop();
    }
  }, true);

  window.addEventListener("resize", function () { if (tabPop) placeTabPop(); });
  document.addEventListener("scroll", function (ev) {
    if (!tabPop) return;
    var t = ev.target;
    if (t && tabPop.contains(t)) return;
    placeTabPop();
  }, true);

  document.addEventListener("dragstart", function (ev) {
    if (!tabPop) return;
    var t = ev.target;
    if (!t || !t.closest) return;
    if (t.closest("button")) return;
    var row = t.closest(".etp-row[data-tab-id]");
    if (!row || !tabPop.contains(row)) return;
    tabDrag = row.getAttribute("data-tab-id");
    tabDrop = null;
    row.classList.add("dragging");
    try {
      ev.dataTransfer.effectAllowed = "move";
      ev.dataTransfer.setData("text/plain", "tab:" + tabDrag);
    } catch (e) {}
  });
  document.addEventListener("dragover", function (ev) {
    if (!tabPop || !tabDrag) return;
    var row = ev.target && ev.target.closest ? ev.target.closest(".etp-row[data-tab-id]") : null;
    var body = tabPop.querySelector(".etp-body");
    if (!row || !tabPop.contains(row) || !body) { tabDrop = null; hideTabLine(); return; }
    var id = row.getAttribute("data-tab-id");
    if (id === tabDrag) { tabDrop = null; hideTabLine(); return; }
    ev.preventDefault();
    try { ev.dataTransfer.dropEffect = "move"; } catch (e) {}
    var r = row.getBoundingClientRect(), after = ev.clientY > r.top + r.height / 2;
    tabDrop = { id: id, after: after };
    showTabLine(after ? r.bottom - 1 : r.top - 1, body.getBoundingClientRect(), body);
  });
  document.addEventListener("drop", function (ev) {
    if (!tabPop || !tabDrag) return;
    if (!tabDrop) { tabDrag = null; hideTabLine(); return; }
    ev.preventDefault(); ev.stopPropagation();
    var d = tabDrag, tr = tabDrop;
    tabDrag = null; tabDrop = null; hideTabLine();
    var arr = tabs.slice(), from = arr.indexOf(d);
    if (from < 0) return;
    arr.splice(from, 1);
    var ti = arr.indexOf(tr.id);
    if (ti < 0) ti = arr.length;
    arr.splice(tr.after ? ti + 1 : ti, 0, d);
    setTabsState(arr);
    renderTabPop(true);
  });
  document.addEventListener("dragend", function () {
    if (tabPop) {
      var row = tabPop.querySelector(".etp-row.dragging");
      if (row) row.classList.remove("dragging");
    }
    tabDrag = null; tabDrop = null; hideTabLine();
  });

  /* ---------------------------------------------------------------- 시작 */
  function boot() {
    var want = loadCat();
    if (known(want)) st.ui.cat = want;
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
    list: function () {
      return cats.map(function (c) {
        return { id: c.id, name: c.name, kind: c.kind, codes: c.codes.slice(), bigCat: c.bigCat, smallCat: c.smallCat, on: c.on };
      });
    },
    name: function (id) { return catName(id); },
    badge: function (c) { return badgeName(c); },
    anyOn: function () { return cats.some(function (c) { return c.on !== false; }); },
    defaults: defaults,
    reset: function () {
      cats = defaults(); persist();
      tabs = defaultTabs(); persistTabs();
      st.ui.cat = "all"; saveCat("all");
      renderSidebar(); renderPage();
    },
    inCodes: inCodes,
    matchItem: matchItemById,
    matchLot: matchLotById,
    values: values,
    tabs: function () { return tabs.slice(); },
    tabCats: stockTabCats,
    defaultTabs: defaultTabs,
    setTabs: function (list) {
      setTabsState(list);
      if (tabPop) renderTabPop(true);
      return tabs.slice();
    },
    /* v7 사이드바 편집 창이 카테고리 묶음을 통째로 저장할 때 씁니다. */
    render: function () { renderSidebar(); },
    set: function (list) {
      var next = clean(list);
      cats = next.length ? next : defaults();
      persist();
      tabs = cleanTabs(tabs);
      persistTabs();
      var target = st.ui.cat;
      if (!known(target)) target = "all";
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
