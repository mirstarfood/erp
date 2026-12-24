/* =====================================================================
   ERP v7: 왼쪽 사이드바 전체 편집 — 인라인 편집 모드 (2026-12-23, catcol_navedit1223)
   - 톱니바퀴 [메뉴편집]을 누르면 팝업(.v7nav)을 띄우지 않고 실제 왼쪽 사이드바
     자체가 편집 모드로 바뀝니다.
   - 드래그 앤 드롭: 최상위 항목·그룹 순서, 하위 링크 같은 그룹 안/다른 그룹 이동,
     재고분류 항목 순서(전체는 맨 위 고정 · 드래그/삭제/숨김 대상 제외).
   - 이름 클릭 → 그 자리에서 인라인 수정(Enter/blur 확정, Esc 취소).
   - 눈 아이콘(aria-label="표시/숨김")으로 즉시 표시/숨김, 숨긴 항목은 맨 아래
     접이식 [숨긴 메뉴 (N)] 에 모아 두고 다시 표시할 수 있습니다.
   - 재고분류 항목의 태그 아이콘을 누를 때만 연결 품목군 칩이 그 행 아래에 펼쳐집니다.
   - 하단 고정 바: + 분류 추가 · 기본값 복원 · 취소 · 완료.
   - 저장 키: 메뉴 erp.nav9 (기존 그대로), 재고분류 erp.cats11 (ERPCats 가 저장).
   - v28 (2026-12-24, stock_def1224): 재고분류 기본 숨김 — 켜진 재고분류 항목이 하나도 없으면
     [재고분류] 제목·구분선·`전체` 목록까지 통째로 그리지 않습니다. 메뉴편집에서 켜면 다시 나타납니다.
   ===================================================================== */
(function () {
  "use strict";

  var KEY = "erp.nav9";
  var E = function (v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var ICON = {
    cal: "M3.5 5h17v15h-17zM3.5 10h17M8 3v4M16 3v4",
    stock: "M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5",
    in: "M12 3v11M7.5 9.5L12 14l4.5-4.5M4 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5",
    out: "M12 14V3M7.5 7.5L12 3l4.5 4.5M4 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5",
    parcel: "M3 7h11v8H3zM14 10h4l3 3v2h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
    move: "M4 8h15M15.5 4.5L19 8l-3.5 3.5M20 16H5M8.5 12.5L5 16l3.5 3.5",
    ledger: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
    adj: "M5 4v6M5 14v6M12 4v3M12 11v9M19 4v9M19 17v3M3 10h4M10 7h4M17 13h4",
    cat: "M4 5h7l9 9-7 7-9-9zM7.5 8.5h.01",
    report: "M4 20V10M10 20V4M16 20v-7M21 20H3",
    base: "M4 6c0-2 3.6-3 8-3s8 1 8 3-3.6 3-8 3-8-1-8-3zM4 6v6c0 2 3.6 3 8 3s8-1 8-3V6M4 12v6c0 2 3.6 3 8 3s8-1 8-3v-6",
    items: "M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4zM3.5 7.5L12 11.5l8.5-4M12 11.5v9",
    parts: "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7",
    edit: "M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4",
    gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
    dup: "M8.5 8.5h10.5a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1H8.5a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1zM5 15.5H4.5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1H15a1 1 0 0 1 1 1v.5",
    eye: "M2.5 12s3.6-6.2 9.5-6.2S21.5 12 21.5 12s-3.6 6.2-9.5 6.2S2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    eyeOff: "M3 3l18 18M10.5 6.1A9.9 9.9 0 0 1 12 6c5.9 0 9.5 6 9.5 6a16.5 16.5 0 0 1-3.3 3.8M6.4 7.5A16.3 16.3 0 0 0 2.5 12s3.6 6 9.5 6c1.5 0 2.9-.4 4.1-1M9.9 9.9a3 3 0 0 0 4.2 4.2",
    grip: "M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01",
    tag: "M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2.8 12.8V2.8h10l7.8 7.8a2 2 0 0 1 0 2.8zM7.5 7.5h.01",
    x: "M6 6l12 12M18 6L6 18",
    chev: "M6 9l6 6 6-6",
    plus: "M12 5v14M5 12h14",
    reset: "M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3.5 4.5v5h5",
    all: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
    M: "M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 6l2.5-1.5M9.5 19.5L12 18l2.5 1.5",
    P: "M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4zM3.5 7.5L12 11.5l8.5-4M12 11.5v9",
    S: "M12 3.5s6 6.4 6 10.8a6 6 0 0 1-12 0c0-4.4 6-10.8 6-10.8z",
    K: "M3 10.5L12 4l9 6.5V20H3zM7.5 20v-5.5h9V20M7.5 17.2h9",
    G: "M4 5v14M7.5 5v14M11 5v14M14.5 5v14M18 5v14M20.5 5v14",
    BIG: "M3.5 6.5h5.2l1.8 2h10V19.5h-17z",
    SMALL: "M4 7h16M4 12h16M4 17h10"
  };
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
  function codesName(codes) {
    if (isSpec(codes)) return "규격제품";
    return codes && codes.length ? codes.map(function (k) { return GN[k] || k; }).join("+") : "연결 없음";
  }
  function catIconOf(c) {
    if (!c) return "";
    if (c.kind === "big") return "BIG";
    if (c.kind === "small") return "SMALL";
    return isSpec(c.codes) ? "G" : (c.codes && c.codes[0]) || "";
  }
  /* v26 (tabedit_navpro1223): 대분류·소분류 분류도 사이드바 항목이 됩니다. */
  function catBadge(c) {
    if (!c) return "";
    if (c.kind === "big") return "대분류:" + (c.bigCat || "");
    if (c.kind === "small") return "소분류:" + (c.smallCat || "");
    return codesName(c.codes || []);
  }
  function catKindLabel(c) {
    return c && c.kind === "big" ? "대분류" : c && c.kind === "small" ? "소분류" : "기본";
  }
  function catAutoName(c) {
    if (c.kind === "big") return c.bigCat || "";
    if (c.kind === "small") return c.smallCat || "";
    return isSpec(c.codes) ? "규격제품" : (c.codes && c.codes.length ? codesName(c.codes) : "");
  }
  function catValues(kind) {
    if (window.ERPCats && ERPCats.values) return ERPCats.values(kind);
    return kind === "big" ? ["수리·유지보수", "비품·설비", "소모품", "물류비", "용역·기타비용", "임가공", "기타"]
      : ["돈육", "우육", "계육", "양육", "향신료", "소스", "포장필름·봉투", "라벨", "보냉재"];
  }
  function svg(d) {
    return '<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
  }

  /* ---------------------------------------------------------------- 기본값 */
  function defaults() {
    return [
      { id: "cal", k: "link", label: "캘린더", href: "#cal", r: "cal", ic: "cal", on: true },
      {
        id: "g_stock", k: "group", label: "재고관리", ic: "stock", on: true, kids: [
          { id: "stock", k: "link", label: "재고현황", href: "#stock", r: "stock", ic: "stock", on: true },
          { id: "ledger", k: "link", label: "입출고내역", href: "#ledger", r: "ledger", ic: "ledger", on: true },
          { id: "in", k: "link", label: "입고입력", href: "#in", r: "in", ic: "in", on: true },
          { id: "out", k: "link", label: "출고입력", href: "#out", r: "out", ic: "out", on: true },
          { id: "parcel", k: "link", label: "택배출고", href: "#parcel", r: "parcel", ic: "parcel", on: true },
          { id: "move", k: "link", label: "이동입력", href: "#move", r: "move", ic: "move", on: true },
          { id: "adj", k: "link", label: "재고조정", href: "#adj", r: "adj", ic: "adj", on: true }
        ]
      },
      { id: "g_cat", k: "catgroup", label: "재고분류", ic: "cat", on: true },
      { id: "report", k: "link", label: "분석·마감", href: "#report", r: "report", ic: "report", on: true },
      {
        id: "g_base", k: "group", label: "기초정보", ic: "base", on: true, kids: [
          { id: "items", k: "link", label: "품목관리", href: "#items", r: "items", ic: "items", on: true },
          { id: "parts", k: "link", label: "거래처관리", href: "#parts", r: "parts", ic: "parts", on: true }
        ]
      }
    ];
  }
  function catDefaults() {
    if (window.ERPCats && ERPCats.defaults) return ERPCats.defaults();
    return [];
  }
  function cleanLabel(v) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, 20); }
  function cloneModel(list) {
    return list.map(function (n) {
      var o = { id: n.id, k: n.k, ic: n.ic, label: n.label, on: n.on !== false };
      if (n.href) o.href = n.href;
      if (n.r) o.r = n.r;
      if (n.kids) o.kids = n.kids.map(function (k) {
        return { id: k.id, k: k.k, ic: k.ic, label: k.label, on: k.on !== false, href: k.href, r: k.r };
      });
      return o;
    });
  }
  function cloneCats() {
    return (window.ERPCats ? ERPCats.list() : []).map(function (c) {
      return { id: c.id, name: c.name, kind: c.kind || "code", codes: (c.codes || []).slice(), bigCat: c.bigCat || "", smallCat: c.smallCat || "", on: c.on !== false };
    });
  }

  /* v14: 기본값에 없는 복제 메뉴도 저장·복원합니다(고유 ID · 연결 화면 그대로). */
  function isBuiltinId(id) {
    var hit = false;
    defaults().forEach(function (n) {
      if (n.id === id) hit = true;
      if (n.kids) n.kids.forEach(function (k) { if (k.id === id) hit = true; });
    });
    return hit;
  }
  function validDup(x) {
    return !!(x && typeof x === "object" && x.k === "link" && x.id && typeof x.href === "string" &&
      /^#[a-z]+$/.test(x.href) && typeof x.r === "string" && /^[a-z]+$/.test(x.r) && cleanLabel(x.label));
  }
  function dupFromSaved(x) {
    if (!validDup(x)) return null;
    var id = String(x.id).replace(/[^A-Za-z0-9_]/g, "").slice(0, 32) || "dup";
    return { id: id, k: "link", ic: ICON[x.ic] ? x.ic : "stock", label: cleanLabel(x.label), on: x.on !== false, href: x.href, r: x.r };
  }
  function nodeFromDef(d, s, used) {
    var o = { id: d.id, k: d.k, ic: d.ic, label: cleanLabel(s && s.label) || d.label, on: !(s && s.on === false) };
    if (d.href) o.href = d.href;
    if (d.r) o.r = d.r;
    if (d.kids) {
      var seen = {};
      o.kids = [];
      ((s && s.kids) || []).forEach(function (x) {
        if (!x || typeof x !== "object") return;
        var kd = null;
        d.kids.forEach(function (z) { if (z.id === x.id) kd = z; });
        if (kd) {
          if (seen[kd.id]) return;
          seen[kd.id] = 1; used[kd.id] = 1;
          o.kids.push(nodeFromDef(kd, x, used));
        } else if (validDup(x) && !seen[x.id] && !used[x.id]) {
          var nx = dupFromSaved(x);
          if (nx) { seen[nx.id] = 1; used[nx.id] = 1; o.kids.push(nx); }
        }
      });
      d.kids.forEach(function (kd) {
        if (seen[kd.id]) return;
        seen[kd.id] = 1; used[kd.id] = 1;
        o.kids.push(nodeFromDef(kd, null, used));
      });
    }
    return o;
  }
  function clean(saved) {
    var def = defaults(), out = [], seen = {}, used = {};
    def.forEach(function (z) {
      used[z.id] = 1;
      if (z.kids) z.kids.forEach(function (k) { used[k.id] = 1; });
    });
    (Array.isArray(saved) ? saved : []).forEach(function (s) {
      if (!s || typeof s !== "object") return;
      /* v22 (invcat1223): 예전에 꺼져 있던 [품목구분] 그룹은 저장값을 버리고
         새 [재고분류] 기본값(표시 켬, 재고관리 바로 아래)으로 바꿔 넣습니다. */
      if (s.id === "g_cat" && s.label === "품목구분") return;
      var d = null;
      def.forEach(function (z) { if (z.id === s.id) d = z; });
      if (d) {
        if (seen[d.id]) return;
        seen[d.id] = 1;
        out.push(nodeFromDef(d, s, used));
      } else if (validDup(s) && !used[s.id]) {
        var nd = dupFromSaved(s);
        if (nd) { seen[nd.id] = 1; used[nd.id] = 1; out.push(nd); }
      }
    });
    var hadInv = !!seen["g_cat"];
    def.forEach(function (d) { if (!seen[d.id]) out.push(nodeFromDef(d, null, used)); });
    /* v22 (invcat1223): 예전에 저장해 둔 메뉴에는 없던 [재고분류]를 재고관리 바로 아래에 끼워 넣습니다.
       (저장된 다른 메뉴 순서·표시는 그대로 지킵니다.) */
    if (!hadInv) {
      var inv = null;
      out = out.filter(function (n) { if (n.id === "g_cat") { inv = n; return false; } return true; });
      if (inv) {
        var at = -1;
        out.forEach(function (n, i) { if (n.id === "g_stock") at = i; });
        if (at >= 0) out.splice(at + 1, 0, inv); else out.unshift(inv);
      }
    }
    /* v27 (parcel_out1224): 예전에 저장해 둔 메뉴(erp.nav9)에는 없던 택배출고를 출고입력 바로 밑에 자동으로 끼워 넣습니다.
       저장된 다른 메뉴 순서·이름·표시는 그대로 두고, 이미 저장값에 택배출고가 있으면(위치·숨김 포함) 건드리지 않습니다. */
    var savedHadParcel = false;
    (Array.isArray(saved) ? saved : []).forEach(function (s) {
      if (!s || !Array.isArray(s.kids)) return;
      s.kids.forEach(function (k) { if (k && k.id === "parcel") savedHadParcel = true; });
    });
    if (!savedHadParcel) {
      var parcelDef = null, stockDef = null;
      def.forEach(function (z) {
        if (z.id === "g_stock") {
          stockDef = z;
          z.kids.forEach(function (k) { if (k.id === "parcel") parcelDef = k; });
        }
      });
      if (parcelDef) {
        out.forEach(function (n) {
          if (n.id !== "g_stock" || n.k !== "group" || !n.kids) return;
          n.kids = n.kids.filter(function (k) { return k.id !== "parcel"; });
          var at = -1;
          n.kids.forEach(function (k, i) { if (k.id === "out") at = i; });
          var node = nodeFromDef(parcelDef, null, used);
          if (at >= 0) n.kids.splice(at + 1, 0, node); else n.kids.push(node);
        });
      }
    }
    return out;
  }
  /* 복제할 때 겹치지 않는 고유 ID: 원래 id + _2, _3 ... */
  function nextDupId(base) {
    var used = {};
    function mark(n) { used[n.id] = 1; if (n.kids) n.kids.forEach(mark); }
    (draft || []).forEach(mark);
    var n = 2, id;
    base = String(base || "menu").replace(/[^A-Za-z0-9_]/g, "") || "menu";
    do { id = base + "_" + n++; } while (used[id] || isBuiltinId(id));
    return id;
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) return clean(JSON.parse(raw));
    } catch (e) {}
    return defaults();
  }
  function save(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list.map(function (n) {
        var o = { id: n.id, k: n.k, ic: n.ic, label: n.label, on: n.on };
        if (n.href) o.href = n.href;
        if (n.r) o.r = n.r;
        if (n.kids) o.kids = n.kids.map(function (k) {
          return { id: k.id, k: k.k, ic: k.ic, label: k.label, on: k.on, href: k.href, r: k.r };
        });
        return o;
      })));
    } catch (e) {}
  }

  var model = load();

  /* ---------------------------------------------------------------- 일반 사이드바 그리기 */
  function linkEl(n, cls) {
    var a = document.createElement("a");
    a.className = cls;
    a.href = n.href;
    if (n.r) a.setAttribute("data-r", n.r);
    a.innerHTML = svg(ICON[n.ic] || ICON.stock) + "<span>" + E(n.label) + "</span>" +
      (n.r === "cal" ? '<span class="cl-badge" data-cl-badge hidden></span>' : "") +
      (n.r === "parcel" ? '<span class="pc-nav-badge" hidden></span>' : "");
    return a;
  }
  function groupEl(n) {
    var d = document.createElement("div");
    d.className = "erp-major erp-major-group" + (n.k === "catgroup" ? " v6-group" : "");
    d.innerHTML = svg(ICON[n.ic] || ICON.stock) + "<span>" + E(n.label) + "</span>";
    /* v10: 품목구분 옆 작은 [편집]은 없앱니다(맨 위 [메뉴 편집] 하나로 통일). */
    return d;
  }
  /* v22 (invcat1223): 로고 옆 [편집] 버튼은 없앴고, 맨 아래 톱니바퀴(계정 줄)를 누르면
     작은 메뉴 [전체설정] / [메뉴편집] 이 뜨도록 옮겼습니다. */
  var acctPop = null;
  var accountEl = null;
  function acctBtn() { return document.querySelector(".erp-nav .acct") || accountEl; }
  function closeAcctPop() {
    if (acctPop && acctPop.parentNode) acctPop.parentNode.removeChild(acctPop);
    acctPop = null;
    var b = acctBtn();
    if (b) b.setAttribute("aria-expanded", "false");
  }
  function placeAcctPop() {
    if (!acctPop) return;
    var b = acctBtn();
    if (!b) { closeAcctPop(); return; }
    var r = b.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) { closeAcctPop(); return; }
    acctPop.style.left = Math.round(r.left) + "px";
    acctPop.style.width = Math.round(r.width) + "px";
    acctPop.style.bottom = Math.round(window.innerHeight - r.top + 6) + "px";
  }
  function openAcctPop() {
    closeAcctPop();
    var b = acctBtn();
    if (!b) return;
    var pop = document.createElement("div");
    pop.id = "erpAcctPop";
    pop.className = "erp-acct-pop";
    pop.setAttribute("role", "menu");
    pop.setAttribute("aria-label", "설정 메뉴");
    pop.innerHTML =
      '<button type="button" role="menuitem" data-acct data-nav="acctsettings">' + svg(ICON.gear) + "<span>전체설정</span></button>" +
      '<button type="button" role="menuitem" data-nav="open" id="erpNavEditBtn">' + svg(ICON.edit) + "<span>메뉴편집</span></button>";
    document.body.appendChild(pop);
    acctPop = pop;
    placeAcctPop();
    b.setAttribute("aria-expanded", "true");
    var first = pop.querySelector("button");
    if (first) first.focus({ preventScroll: true });
  }

  /* 재고분류 항목이 하나라도 켜져 있는지. 하나도 없으면 사이드바 [재고분류] 섹션(제목·구분선·전체)을 통째로 숨깁니다. */
  function anyCatOn() {
    try { if (window.ERPCats && typeof ERPCats.anyOn === "function") return ERPCats.anyOn(); } catch (e) {}
    return true;
  }

  function renderNav() {
    if (editing) { renderEdit(); return; }
    var nav = document.querySelector(".erp-nav");
    if (!nav) return;
    nav.classList.remove("erp-editing");
    document.body.classList.remove("erp-nav-editing");
    var brand = nav.querySelector("a.brand"), acct = nav.querySelector(".acct") || accountEl;
    if (acct) accountEl = acct;
    var catBox = document.getElementById("erpCatList");
    if (!catBox) {
      catBox = document.createElement("div");
      catBox.className = "erp-cat-list";
      catBox.id = "erpCatList";
    }
    var frag = document.createDocumentFragment();
    /* v22: 로고 줄에는 로고와 이름만 둡니다(예전의 [✎ 편집] 버튼은 하단 톱니바퀴 메뉴로 이동). */
    var head = document.createElement("div");
    head.className = "erp-brandrow";
    if (brand) head.appendChild(brand);
    frag.appendChild(head);
    model.forEach(function (n) {
      if (!n.on) return;
      if (n.k === "link") { frag.appendChild(linkEl(n, "erp-major")); return; }
      /* v28: 켜진 재고분류 항목이 없으면 [재고분류] 제목 줄·구분선·전체 목록까지 통째로 숨깁니다. */
      if (n.k === "catgroup" && !anyCatOn()) return;
      frag.appendChild(groupEl(n));
      if (n.k === "group") {
        n.kids.forEach(function (k) { if (k.on) frag.appendChild(linkEl(k, "erp-mid")); });
      } else {
        frag.appendChild(catBox);
      }
    });
    if (acct) {
      /* 하단 계정 줄 클릭은 바로 계정 창을 열지 않고 전체설정/메뉴편집 팝오버를 엽니다. */
      acct.removeAttribute("data-acct");
      acct.setAttribute("data-nav", "acctmenu");
      acct.setAttribute("aria-haspopup", "menu");
      acct.setAttribute("aria-expanded", acctPop ? "true" : "false");
      acct.setAttribute("aria-label", "계정·설정 메뉴");
      acct.title = "전체설정 · 메뉴편집";
      frag.appendChild(acct);
    }
    nav.replaceChildren(frag);
    if (window.ERPCats && ERPCats.render) ERPCats.render();
    if (typeof hiNav === "function") hiNav();
  }

  /* ================================================================ 인라인 편집 모드 */
  var editing = false, draft = null, catsDraft = null;
  var catPanel = {}, hiddenOpen = false;
  var dstate = null, dropTarget = null;
  var lastDownBtn = false;

  function cloneCatsFrom(list) {
    return (list || []).map(function (c) {
      return { id: c.id, name: c.name, kind: c.kind || "code", codes: (c.codes || []).slice(), bigCat: c.bigCat || "", smallCat: c.smallCat || "", on: c.on !== false };
    });
  }
  function findTop(id) { for (var i = 0; i < draft.length; i++) if (draft[i].id === id) return draft[i]; return null; }
  function findKid(parentId, id) {
    var p = findTop(parentId);
    if (!p || !p.kids) return null;
    for (var i = 0; i < p.kids.length; i++) if (p.kids[i].id === id) return p.kids[i];
    return null;
  }
  function findCat(id) { for (var i = 0; i < catsDraft.length; i++) if (catsDraft[i].id === id) return catsDraft[i]; return null; }

  function openEditor() {
    if (editing) return;
    try { if (typeof moreMenu === "function") moreMenu(false); } catch (e) {}
    closeAcctPop();
    accountEl = document.querySelector(".erp-nav .acct") || accountEl;
    draft = cloneModel(model);
    catsDraft = cloneCats();
    catPanel = {};
    hiddenOpen = false;
    dstate = null; dropTarget = null;
    editing = true;
    var nav = document.querySelector(".erp-nav");
    if (nav) nav.classList.add("erp-editing");
    document.body.classList.add("erp-nav-editing");
    renderEdit();
  }
  function teardown() {
    editing = false; draft = null; catsDraft = null;
    catPanel = {}; hiddenOpen = false;
    dstate = null; dropTarget = null; lastDownBtn = false;
    hideDropLine();
    var nav = document.querySelector(".erp-nav");
    if (nav) nav.classList.remove("erp-editing");
    document.body.classList.remove("erp-nav-editing");
  }
  function cancelEditor(quiet) {
    if (!editing) return;
    teardown();
    renderNav();
    if (!quiet && typeof toast === "function") toast("메뉴 편집을 취소했습니다.");
  }
  function isEditing() { return editing; }

  /* ---------------------------------------------------------------- 편집 모드 그리기 */
  function eyeBtn(on, level, id, parent) {
    return '<button type="button" class="erpE-eye' + (on ? "" : " off") + '" data-edit="eye" data-level="' + E(level) +
      '" data-id="' + E(id) + '"' + (parent ? ' data-parent="' + E(parent) + '"' : "") +
      ' aria-label="표시/숨김" aria-pressed="' + (on ? "true" : "false") + '" title="' + (on ? "숨기기" : "다시 표시") + '">' +
      svg(on ? ICON.eye : ICON.eyeOff) + "</button>";
  }
  function handleHtml() { return '<span class="erpE-handle" aria-hidden="true" title="끌어서 순서 변경">' + svg(ICON.grip) + "</span>"; }
  function nameHtml(label) {
    return '<span class="erpE-name" role="button" tabindex="0" data-edit="name" title="눌러서 이름 수정">' + E(label) + "</span>";
  }

  function topRowHtml(n) {
    var isGrp = n.k === "group", isCat = n.k === "catgroup";
    var cls = "erpE-item top" + (isGrp || isCat ? " grp" : "");
    var acts = "";
    if (n.k === "link") {
      acts += '<button type="button" class="erpE-act" data-edit="dup" data-id="' + E(n.id) + '" aria-label="메뉴 복제" title="메뉴 복제">' + svg(ICON.dup) + "</button>";
      if (!isBuiltinId(n.id)) acts += '<button type="button" class="erpE-act erpE-x" data-edit="del" data-id="' + E(n.id) + '" aria-label="메뉴 삭제" title="삭제">' + svg(ICON.x) + "</button>";
    }
    var row = '<div class="erpE-row top" draggable="true" data-row-level="top" data-id="' + E(n.id) + '">' +
      handleHtml() +
      '<span class="erpE-ic">' + svg(ICON[n.ic] || ICON.stock) + "</span>" +
      nameHtml(n.label) + acts + eyeBtn(true, "top", n.id, null) + "</div>";
    var inner = "";
    if (isGrp) {
      var vis = n.kids.filter(function (k) { return k.on !== false; });
      inner = '<div class="erpE-children" data-parent="' + E(n.id) + '">' +
        (vis.length ? vis.map(function (k) { return kidRowHtml(k, n.id); }).join("") : '<div class="erpE-empty">하위 메뉴가 없습니다</div>') +
        "</div>";
    } else if (isCat) {
      inner = catGroupHtml(n);
    }
    return '<div class="' + cls + '" data-item-id="' + E(n.id) + '">' + row + inner + "</div>";
  }
  function kidRowHtml(k, parentId) {
    var custom = !isBuiltinId(k.id);
    var acts = '<button type="button" class="erpE-act" data-edit="dup" data-id="' + E(k.id) + '" data-parent="' + E(parentId) + '" aria-label="메뉴 복제" title="이 메뉴 복제">' + svg(ICON.dup) + "</button>" +
      (custom ? '<button type="button" class="erpE-act erpE-x" data-edit="del" data-id="' + E(k.id) + '" data-parent="' + E(parentId) + '" aria-label="메뉴 삭제" title="삭제">' + svg(ICON.x) + "</button>" : "");
    return '<div class="erpE-item kid" data-item-id="' + E(k.id) + '">' +
      '<div class="erpE-row kid" draggable="true" data-row-level="kid" data-id="' + E(k.id) + '" data-parent="' + E(parentId) + '">' +
      handleHtml() +
      '<span class="erpE-ic">' + svg(ICON[k.ic] || ICON.stock) + "</span>" +
      nameHtml(k.label) + acts + eyeBtn(true, "kid", k.id, parentId) + "</div></div>";
  }
  function catGroupHtml(n) {
    var vis = catsDraft.filter(function (c) { return c.on !== false; });
    var fixed = '<div class="erpE-item cat fixed"><div class="erpE-row cat fixed" data-row-level="fixed">' +
      '<span class="erpE-handle pad" aria-hidden="true"></span>' +
      '<span class="erpE-ic">' + svg(ICON.all) + "</span>" +
      '<span class="erpE-name static">전체</span><span class="erpE-fixedtag">고정</span></div></div>';
    return '<div class="erpE-children erpE-catlist" data-parent="' + E(n.id) + '">' + fixed +
      vis.map(catRowHtml).join("") +
      (vis.length ? "" : '<div class="erpE-empty">표시하는 재고분류가 없습니다</div>') + "</div>";
  }
  function chipsHtml(c, tab) {
    var tabs = [["code", "구분"], ["big", "대분류"], ["small", "소분류"]];
    var body;
    if (tab === "code") {
      body = CHIPS.map(function (g) {
        var on = c.kind === "code" && chipOn(g[0], c.codes);
        return '<button type="button" class="erpE-chip" data-edit="chip" data-tab="code" data-g="' + g[0] + '" aria-pressed="' + on + '">' + g[1] + "</button>";
      }).join("");
    } else {
      var field = tab === "big" ? "bigCat" : "smallCat";
      var cur = c.kind === tab ? (c[field] || "") : "";
      body = catValues(tab).map(function (v) {
        return '<button type="button" class="erpE-chip" data-edit="chip" data-tab="' + tab + '" data-v="' + E(v) + '" aria-pressed="' + (cur === v) + '">' + E(v) + "</button>";
      }).join("");
    }
    return '<div class="erpE-chips" data-cat="' + E(c.id) + '">' +
      '<div class="erpE-ctabs" role="tablist" aria-label="분류 방식">' +
      tabs.map(function (t) {
        return '<button type="button" class="erpE-ctab" role="tab" data-edit="ctab" data-id="' + E(c.id) + '" data-tab="' + t[0] + '" aria-selected="' + (tab === t[0]) + '">' + t[1] + "</button>";
      }).join("") + "</div>" +
      '<div class="erpE-chiprow" role="group">' + body + "</div>" +
      '<div class="erpE-chipfoot"><span class="erpE-chipsum">' + E(catBadge(c)) + "</span>" +
      '<button type="button" class="erpE-chipdel" data-edit="delcat" data-id="' + E(c.id) + '" aria-label="분류 삭제" title="이 재고분류 항목 삭제">' + svg(ICON.x) + "<span>삭제</span></button></div></div>";
  }
  function catRowHtml(c) {
    var openTab = catPanel[c.id] || "";
    var open = !!openTab;
    return '<div class="erpE-item cat' + (open ? " open" : "") + '" data-item-id="' + E(c.id) + '">' +
      '<div class="erpE-row cat" draggable="true" data-row-level="cat" data-id="' + E(c.id) + '" data-parent="g_cat">' +
      handleHtml() +
      '<span class="erpE-ic">' + svg(ICON[catIconOf(c)] || ICON.cat) + "</span>" +
      '<span class="erpE-catmain">' + nameHtml(c.name) +
      '<button type="button" class="erpE-badge' + (open ? " on" : "") + '" data-edit="chips" data-id="' + E(c.id) + '" aria-expanded="' + open + '" title="' + E(catBadge(c)) + ' · 연결 분류 편집">' + E(catBadge(c)) + "</button></span>" +
      eyeBtn(true, "cat", c.id, null) + "</div>" +
      (open ? chipsHtml(c, openTab) : "") + "</div>";
  }
  function hiddenItems() {
    var out = [];
    draft.forEach(function (n) {
      if (n.on === false) {
        out.push({ level: "top", id: n.id, parent: null, label: n.label, ic: n.ic, type: n.k === "group" || n.k === "catgroup" ? "그룹" : "메뉴" });
        return;
      }
      if (n.k === "group") {
        n.kids.forEach(function (k) {
          if (k.on === false) out.push({ level: "kid", id: k.id, parent: n.id, label: k.label, ic: k.ic, type: cleanLabel(n.label) });
        });
      } else if (n.k === "catgroup") {
        catsDraft.forEach(function (c) {
          if (c.on === false) out.push({ level: "cat", id: c.id, parent: null, label: c.name, ic: catIconOf(c) || "cat", type: catKindLabel(c) });
        });
      }
    });
    return out;
  }
  function hiddenHtml() {
    var hid = hiddenItems();
    var h = '<div class="erpE-hidden"><button type="button" class="erpE-hiddenhead" data-edit="hidden" aria-expanded="' + hiddenOpen + '">' +
      '<span>숨긴 메뉴</span><span class="erpE-hcount">' + hid.length + '</span><span class="erpE-chevs">' + svg(ICON.chev) + "</span></button>";
    if (hiddenOpen) {
      h += '<div class="erpE-hiddenlist">' +
        (hid.length ? hid.map(function (x) {
          return '<div class="erpE-hrow" data-item-id="' + E(x.id) + '">' +
            '<span class="erpE-ic">' + svg(ICON[x.ic] || ICON.stock) + "</span>" +
            '<span class="erpE-hname" title="' + E(x.label) + '">' + E(x.label) + "</span>" +
            (x.type ? '<span class="erpE-htype">' + E(x.type) + "</span>" : "") +
            eyeBtn(false, x.level, x.id, x.parent) + "</div>";
        }).join("") : '<div class="erpE-empty">숨긴 메뉴가 없습니다</div>') + "</div>";
    }
    return h + "</div>";
  }
  function renderEdit() {
    var nav = document.querySelector(".erp-nav");
    if (!nav || !draft) return;
    var st0 = nav.scrollTop;
    var brand = nav.querySelector("a.brand");
    var frag = document.createDocumentFragment();
    var head = document.createElement("div");
    head.className = "erp-brandrow";
    if (brand) head.appendChild(brand);
    frag.appendChild(head);
    var banner = document.createElement("div");
    banner.className = "erpE-banner";
    banner.innerHTML = '<span class="erpE-btop"><span class="erpE-livedot"></span><span>메뉴 편집 중</span></span><small>끌어서 순서·그룹 이동</small>';
    frag.appendChild(banner);
    var top = document.createElement("div");
    top.className = "erpE-toplist";
    top.innerHTML = draft.filter(function (n) { return n.on !== false; }).map(topRowHtml).join("");
    frag.appendChild(top);
    var hid = document.createElement("div");
    hid.innerHTML = hiddenHtml();
    while (hid.firstChild) frag.appendChild(hid.firstChild);
    var bar = document.createElement("div");
    bar.className = "erpE-bar";
    bar.innerHTML =
      '<button type="button" class="erpE-add" data-edit="addcat">' + svg(ICON.plus) + "<span>분류 추가</span></button>" +
      '<div class="erpE-bar2">' +
      '<button type="button" class="erpE-btn erpE-reset" data-edit="reset" title="기본값 복원">' + svg(ICON.reset) + "<span>기본값 복원</span></button>" +
      '<span class="erpE-grow"></span>' +
      '<button type="button" class="erpE-btn" data-edit="cancel">취소</button>' +
      '<button type="button" class="erpE-btn primary" data-edit="done">완료</button>' +
      "</div>";
    frag.appendChild(bar);
    nav.replaceChildren(frag);
    nav.scrollTop = st0;
    /* 편집 중 스크롤 위치·포커스 유지: 분류 이름 입력칸이 비어 있으면 다시 포커스 */
  }

  /* ---------------------------------------------------------------- 이름 인라인 수정 */
  function rowLocOf(el) {
    var row = el && el.closest ? el.closest(".erpE-row") : null;
    if (!row) return null;
    var lvl = row.dataset.rowLevel;
    if (!lvl || lvl === "fixed") return null;
    return { level: lvl, id: row.dataset.id, parent: row.dataset.parent || null };
  }
  function getNameValue(l) {
    if (l.level === "cat") { var c = findCat(l.id); return c ? c.name : ""; }
    if (l.level === "kid") { var k = findKid(l.parent, l.id); return k ? k.label : ""; }
    var n = findTop(l.id); return n ? n.label : "";
  }
  function setNameValue(l, v) {
    if (l.level === "cat") { var c = findCat(l.id); if (c) c.name = v; return; }
    if (l.level === "kid") { var k = findKid(l.parent, l.id); if (k) k.label = v; return; }
    var n = findTop(l.id); if (n) n.label = v;
  }
  function startNameEdit(el) {
    if (!editing || !el || el.tagName === "INPUT") return;
    var l = rowLocOf(el);
    if (!l) return;
    var inp = document.createElement("input");
    inp.type = "text";
    inp.className = "erpE-nameinp";
    inp.maxLength = 20;
    inp.value = getNameValue(l);
    inp.setAttribute("aria-label", l.level === "cat" ? "분류 이름" : "메뉴 이름");
    var done = false, cancelled = false;
    function finish(commit) {
      if (done) return;
      done = true;
      if (commit && !cancelled) {
        var v = cleanLabel(inp.value);
        if (!v) {
          if (typeof toast === "function") toast("이름을 입력하세요.");
        } else setNameValue(l, v);
      }
      var sp = document.createElement("span");
      sp.className = "erpE-name";
      sp.setAttribute("role", "button");
      sp.tabIndex = 0;
      sp.setAttribute("data-edit", "name");
      sp.title = "눌러서 이름 수정";
      sp.textContent = getNameValue(l);
      if (inp.parentNode) inp.parentNode.replaceChild(sp, inp);
    }
    inp.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); finish(true); }
      else if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); cancelled = true; finish(false); }
    });
    inp.addEventListener("blur", function () { finish(true); });
    el.parentNode.replaceChild(inp, el);
    try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); }
    try { inp.select(); } catch (e) {}
  }

  /* ---------------------------------------------------------------- 저장·기본값 */
  function findNameEl(level, id, parent) {
    var rows = document.querySelectorAll(".erp-nav .erpE-row");
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.dataset.rowLevel === level && r.dataset.id === id && (level !== "kid" || r.dataset.parent === parent)) {
        return r.querySelector(".erpE-name");
      }
    }
    return null;
  }
  function validateDraft() {
    for (var i = 0; i < draft.length; i++) {
      var n = draft[i];
      if (!cleanLabel(n.label)) return (i + 1) + "번째 메뉴의 이름을 입력하세요.";
      if (n.kids) for (var j = 0; j < n.kids.length; j++) {
        if (!cleanLabel(n.kids[j].label)) return '"' + cleanLabel(n.label) + '"의 ' + (j + 1) + "번째 하위 메뉴 이름을 입력하세요.";
      }
    }
    if (!catsDraft.length) return "재고분류 항목을 하나 이상 남겨 두세요.";
    for (var k = 0; k < catsDraft.length; k++) {
      var cc = catsDraft[k];
      if (!String(cc.name || "").trim()) return "재고분류 " + (k + 1) + "번째 항목의 이름을 입력하세요.";
      var ok = cc.kind === "big" ? !!String(cc.bigCat || "").trim()
        : cc.kind === "small" ? !!String(cc.smallCat || "").trim()
        : !!(cc.codes && cc.codes.length);
      if (!ok) return '"' + cc.name + '"의 ' + (cc.kind === "big" ? "대분류" : cc.kind === "small" ? "소분류" : "연결 품목군") + "을(를) 하나 이상 고르세요.";
    }
    var catGrpOn = false, anyCatOn = false;
    draft.forEach(function (n) { if (n.k === "catgroup" && n.on !== false) catGrpOn = true; });
    catsDraft.forEach(function (c) { if (c.on !== false) anyCatOn = true; });
    if (anyCatOn && !catGrpOn) return "왼쪽 목록에 표시할 항목이 켜져 있습니다. '재고분류' 그룹의 표시를 켜거나, 항목 표시를 끄세요.";
    return "";
  }
  function applyEdit() {
    if (!editing) return;
    var msg = validateDraft();
    if (msg) { if (typeof toast === "function") toast(msg); return; }
    var next = cloneModel(draft).map(function (n) {
      n.label = cleanLabel(n.label);
      if (n.kids) n.kids.forEach(function (k) { k.label = cleanLabel(k.label); });
      return n;
    });
    model = next;
    save(model);
    var cleanedCats = catsDraft.map(function (c) {
      return {
        id: c.id, name: cleanLabel(c.name), kind: c.kind || "code",
        codes: (c.codes || []).slice(),
        bigCat: c.kind === "big" ? String(c.bigCat || "").trim() : "",
        smallCat: c.kind === "small" ? String(c.smallCat || "").trim() : "",
        on: c.on !== false
      };
    });
    teardown();
    if (window.ERPCats && ERPCats.set) ERPCats.set(cleanedCats);
    renderNav();
    if (typeof renderPage === "function") renderPage();
    if (typeof toast === "function") toast("사이드바 메뉴를 저장했습니다.");
  }
  function resetDraft() {
    draft = cloneModel(defaults());
    catsDraft = cloneCatsFrom(catDefaults());
    catPanel = {};
    hiddenOpen = false;
    renderEdit();
    if (typeof toast === "function") toast("기본값을 불러왔습니다. [완료]를 누르면 저장됩니다.");
  }
  /* 외부에서 부르는 즉시 기본값 복원(기존 API 유지) */
  function restoreDefaults() {
    model = defaults();
    try { localStorage.removeItem(KEY); } catch (e) {}
    if (window.ERPCats && ERPCats.reset) ERPCats.reset();
    if (editing) {
      draft = cloneModel(model);
      catsDraft = cloneCats();
      catPanel = {}; hiddenOpen = false;
      renderEdit();
    } else {
      renderNav();
      if (typeof renderPage === "function") renderPage();
    }
    if (typeof toast === "function") toast("사이드바를 기본값으로 되돌렸습니다.");
  }
  function addCat() {
    if (!editing) return;
    var used = {};
    catsDraft.forEach(function (c) { used[c.id] = 1; });
    var id;
    do { id = "c" + Math.random().toString(36).slice(2, 7); } while (used[id]);
    catsDraft.push({ id: id, name: "새 분류", kind: "code", codes: [], bigCat: "", smallCat: "", on: true });
    var g = findTop("g_cat");
    if (g) g.on = true;
    catPanel = {};
    catPanel[id] = "code";
    renderEdit();
    var el = findNameEl("cat", id, null);
    if (el) { try { el.scrollIntoView({ block: "nearest" }); } catch (e) {} startNameEdit(el); }
  }

  /* ---------------------------------------------------------------- 드래그 앤 드롭 */
  function showDropLine(y) {
    var nav = document.querySelector(".erp-nav");
    if (!nav) return;
    var line = nav.querySelector(".erpE-dropline");
    if (!line) { line = document.createElement("div"); line.className = "erpE-dropline"; line.setAttribute("aria-hidden", "true"); nav.appendChild(line); }
    var nr = nav.getBoundingClientRect();
    line.style.top = Math.round(y - nr.top + nav.scrollTop) + "px";
    line.style.display = "block";
  }
  function hideDropLine() {
    var l = document.querySelector(".erp-nav .erpE-dropline");
    if (l) l.style.display = "none";
  }
  function computeDrop(ev) {
    if (!dstate) return null;
    var t = ev.target;
    if (!t || !t.closest) return null;
    var nav = document.querySelector(".erp-nav");
    if (!nav || !nav.contains(t)) return null;
    var row = t.closest(".erpE-row");
    var lvl = dstate.level;
    if (lvl === "top") {
      if (!row || row.dataset.rowLevel !== "top") return null;
      if (row.dataset.id === dstate.id) return null;
      var r = row.getBoundingClientRect();
      var after = ev.clientY > r.top + r.height / 2;
      return { level: "top", id: row.dataset.id, after: after, y: after ? r.bottom - 1 : r.top - 1 };
    }
    if (lvl === "kid") {
      if (row) {
        var rl = row.dataset.rowLevel;
        if (rl === "kid") {
          if (row.dataset.id === dstate.id && row.dataset.parent === dstate.parent) return null;
          var rk = row.getBoundingClientRect();
          var af = ev.clientY > rk.top + rk.height / 2;
          return { level: "kid", targetId: row.dataset.id, targetParent: row.dataset.parent, after: af, y: af ? rk.bottom - 1 : rk.top - 1 };
        }
        if (rl === "top") {
          var nd = findTop(row.dataset.id);
          if (nd && nd.k === "group") {
            var card = row.parentElement ? row.parentElement.querySelector(":scope > .erpE-children") : null;
            var lastVis = card ? [].slice.call(card.querySelectorAll(":scope > .erpE-item > .erpE-row.kid")).pop() : null;
            var y2 = lastVis ? lastVis.getBoundingClientRect().bottom - 1 : row.getBoundingClientRect().bottom - 1;
            return { level: "kid", appendTo: row.dataset.id, y: y2 };
          }
        }
        return null;
      }
      var box = t.closest(".erpE-children");
      if (box && box.dataset.parent) {
        var pn = findTop(box.dataset.parent);
        if (pn && pn.k === "group") {
          var last = [].slice.call(box.querySelectorAll(":scope > .erpE-item > .erpE-row.kid")).pop();
          if (last) return { level: "kid", appendTo: box.dataset.parent, y: last.getBoundingClientRect().bottom - 1 };
        }
      }
      return null;
    }
    if (lvl === "cat") {
      if (!row || (row.dataset.rowLevel !== "cat" && row.dataset.rowLevel !== "fixed")) return null;
      if (row.dataset.rowLevel === "fixed") {
        var rr = row.getBoundingClientRect();
        return { level: "cat", beforeFirst: true, y: rr.bottom - 1 };
      }
      if (row.dataset.id === dstate.id) return null;
      var rc = row.getBoundingClientRect();
      var ac = ev.clientY > rc.top + rc.height / 2;
      return { level: "cat", targetId: row.dataset.id, after: ac, y: ac ? rc.bottom - 1 : rc.top - 1 };
    }
    return null;
  }
  function clearDrag() {
    dstate = null; dropTarget = null;
    var rows = document.querySelectorAll(".erp-nav .erpE-row.dragging");
    for (var i = 0; i < rows.length; i++) rows[i].classList.remove("dragging");
    hideDropLine();
  }
  function applyDrop(d, t) {
    if (!d || !t || !draft) return;
    if (d.level === "top") {
      var from = -1;
      for (var i = 0; i < draft.length; i++) if (draft[i].id === d.id) from = i;
      if (from < 0 || t.id === d.id) return;
      var node = draft.splice(from, 1)[0];
      var ti = -1;
      for (var j = 0; j < draft.length; j++) if (draft[j].id === t.id) ti = j;
      if (ti < 0) { draft.splice(from, 0, node); return; }
      draft.splice(t.after ? ti + 1 : ti, 0, node);
    } else if (d.level === "kid") {
      var src = findTop(d.parent);
      if (!src || !src.kids) return;
      var si = -1;
      for (var a = 0; a < src.kids.length; a++) if (src.kids[a].id === d.id) si = a;
      if (si < 0) return;
      var kn = src.kids[si];
      if (t.appendTo) {
        var destA = findTop(t.appendTo);
        if (!destA || destA.k !== "group" || !destA.kids) return;
        src.kids.splice(si, 1);
        destA.kids.push(kn);
      } else {
        var dest = findTop(t.targetParent);
        if (!dest || dest.k !== "group" || !dest.kids) return;
        src.kids.splice(si, 1);
        var kti = -1;
        for (var b = 0; b < dest.kids.length; b++) if (dest.kids[b].id === t.targetId) kti = b;
        if (kti < 0) { dest.kids.push(kn); } else dest.kids.splice(t.after ? kti + 1 : kti, 0, kn);
      }
    } else if (d.level === "cat") {
      var ci = -1;
      for (var c = 0; c < catsDraft.length; c++) if (catsDraft[c].id === d.id) ci = c;
      if (ci < 0) return;
      var cn = catsDraft[ci];
      if (t.beforeFirst) { catsDraft.splice(ci, 1); catsDraft.unshift(cn); renderEdit(); return; }
      if (t.targetId === d.id) return;
      catsDraft.splice(ci, 1);
      var cti = -1;
      for (var e = 0; e < catsDraft.length; e++) if (catsDraft[e].id === t.targetId) cti = e;
      if (cti < 0) { catsDraft.splice(ci, 0, cn); return; }
      catsDraft.splice(t.after ? cti + 1 : cti, 0, cn);
    } else return;
    renderEdit();
  }

  /* ---------------------------------------------------------------- 이벤트 */
  document.addEventListener("mousedown", function (ev) {
    if (!editing) return;
    var nav = document.querySelector(".erp-nav");
    if (!nav || !nav.contains(ev.target)) return;
    lastDownBtn = !!(ev.target.closest && ev.target.closest("button,input,textarea,select"));
  }, true);
  document.addEventListener("mouseup", function () { lastDownBtn = false; }, true);

  document.addEventListener("click", function (ev) {
    if (!editing) return;
    var nav = document.querySelector(".erp-nav");
    if (!nav || !nav.contains(ev.target)) return;
    /* 편집 중에는 사이드바 안 링크로 페이지 이동을 막습니다. */
    var a = ev.target.closest ? ev.target.closest("a") : null;
    if (a) { ev.preventDefault(); return; }
    var el = ev.target.closest ? ev.target.closest("[data-edit]") : null;
    if (!el) return;
    var act = el.getAttribute("data-edit");
    if (act === "name") { ev.preventDefault(); ev.stopPropagation(); startNameEdit(el); return; }
    if (act === "eye") {
      ev.preventDefault(); ev.stopPropagation();
      var lvl = el.getAttribute("data-level"), id = el.getAttribute("data-id"), par = el.getAttribute("data-parent");
      if (lvl === "top") { var tn = findTop(id); if (tn) tn.on = tn.on === false; }
      else if (lvl === "kid") { var tk = findKid(par, id); if (tk) tk.on = tk.on === false; }
      else if (lvl === "cat") { var tc = findCat(id); if (tc) { tc.on = tc.on === false; delete catPanel[id]; } }
      renderEdit();
      return;
    }
    if (act === "hidden") { ev.preventDefault(); hiddenOpen = !hiddenOpen; renderEdit(); return; }
    if (act === "chips") {
      ev.preventDefault(); ev.stopPropagation();
      var cid = el.getAttribute("data-id");
      if (catPanel[cid]) { delete catPanel[cid]; }
      else {
        var cc0 = findCat(cid);
        catPanel = {};
        catPanel[cid] = cc0 && cc0.kind === "big" ? "big" : cc0 && cc0.kind === "small" ? "small" : "code";
      }
      renderEdit();
      return;
    }
    if (act === "ctab") {
      ev.preventDefault(); ev.stopPropagation();
      var tid = el.getAttribute("data-id");
      if (findCat(tid)) { catPanel[tid] = el.getAttribute("data-tab") || "code"; renderEdit(); }
      return;
    }
    if (act === "chip") {
      ev.preventDefault(); ev.stopPropagation();
      var box = el.closest(".erpE-chips");
      var cat = box ? findCat(box.getAttribute("data-cat")) : null;
      var itab = el.getAttribute("data-tab") || "code";
      if (!cat) return;
      if (itab === "code") {
        var codes = cat.kind === "code" ? (cat.codes || []) : [];
        var nextCodes = toggleChip(codes, el.getAttribute("data-g"));
        cat.kind = "code"; cat.codes = nextCodes; cat.bigCat = ""; cat.smallCat = "";
        if (!cat.name || cat.name === "새 분류") cat.name = catAutoName(cat) || cat.name;
      } else {
        var val = el.getAttribute("data-v") || "";
        if (cat.kind === itab && (itab === "big" ? cat.bigCat : cat.smallCat) === val) { renderEdit(); return; }
        cat.kind = itab; cat.codes = [];
        if (itab === "big") { cat.bigCat = val; cat.smallCat = ""; }
        else { cat.smallCat = val; cat.bigCat = ""; }
        if (!cat.name || cat.name === "새 분류") cat.name = val || cat.name;
      }
      renderEdit();
      return;
    }
    if (act === "delcat") {
      ev.preventDefault(); ev.stopPropagation();
      var did = el.getAttribute("data-id");
      for (var i = 0; i < catsDraft.length; i++) if (catsDraft[i].id === did) { catsDraft.splice(i, 1); break; }
      delete catPanel[did];
      renderEdit();
      return;
    }
    if (act === "addcat") { ev.preventDefault(); addCat(); return; }
    if (act === "reset") { ev.preventDefault(); resetDraft(); return; }
    if (act === "cancel") { ev.preventDefault(); cancelEditor(); return; }
    if (act === "done") { ev.preventDefault(); applyEdit(); return; }
    if (act === "dup") {
      ev.preventDefault(); ev.stopPropagation();
      var dl = rowLocOf(el);
      if (!dl) return;
      var arr = dl.level === "top" ? draft : (findTop(dl.parent) || {}).kids;
      if (!arr) return;
      var idx = -1;
      for (var q = 0; q < arr.length; q++) if (arr[q].id === dl.id) idx = q;
      if (idx < 0) return;
      var srcN = arr[idx];
      if (!srcN || srcN.k !== "link") return;
      var cp = { id: nextDupId(srcN.id), k: "link", ic: srcN.ic, label: srcN.label, on: true, href: srcN.href, r: srcN.r };
      arr.splice(idx + 1, 0, cp);
      renderEdit();
      var ne = findNameEl(dl.level, cp.id, dl.level === "kid" ? dl.parent : null);
      if (ne) { try { ne.scrollIntoView({ block: "nearest" }); } catch (e) {} startNameEdit(ne); }
      return;
    }
    if (act === "del") {
      ev.preventDefault(); ev.stopPropagation();
      var ddl = rowLocOf(el);
      if (!ddl) return;
      var darr = ddl.level === "top" ? draft : (findTop(ddl.parent) || {}).kids;
      if (!darr) return;
      for (var d = 0; d < darr.length; d++) if (darr[d].id === ddl.id && !isBuiltinId(ddl.id)) { darr.splice(d, 1); break; }
      renderEdit();
      return;
    }
  }, true);

  document.addEventListener("keydown", function (ev) {
    if (!editing) return;
    if (ev.key === "Escape") {
      if (ev.target && ev.target.closest && ev.target.closest(".erpE-nameinp")) return; /* 입력칸이 직접 취소 처리 */
      ev.preventDefault(); ev.stopPropagation();
      if (window.confirm("메뉴 편집을 취소할까요? 저장하지 않은 변경은 사라집니다.")) cancelEditor();
      return;
    }
    if ((ev.key === "Enter" || ev.key === " ") && ev.target && ev.target.classList && ev.target.classList.contains("erpE-name")) {
      ev.preventDefault();
      startNameEdit(ev.target);
    }
  }, true);

  document.addEventListener("dragstart", function (ev) {
    if (!editing) return;
    var nav = document.querySelector(".erp-nav");
    if (!nav || !nav.contains(ev.target)) return;
    if (lastDownBtn) { ev.preventDefault(); return; }
    var row = ev.target.closest ? ev.target.closest(".erpE-row") : null;
    if (!row || !row.getAttribute("draggable") || row.dataset.rowLevel === "fixed") { ev.preventDefault(); return; }
    dstate = { level: row.dataset.rowLevel, id: row.dataset.id, parent: row.dataset.parent || null };
    row.classList.add("dragging");
    try {
      ev.dataTransfer.effectAllowed = "move";
      ev.dataTransfer.setData("text/plain", dstate.level + ":" + dstate.id);
    } catch (e) {}
  });

  document.addEventListener("dragover", function (ev) {
    if (!editing || !dstate) return;
    var t = ev.target;
    var nav = document.querySelector(".erp-nav");
    if (!nav || !t || !t.closest || !nav.contains(t)) { dropTarget = null; hideDropLine(); return; }
    var cand = computeDrop(ev);
    if (!cand) { dropTarget = null; hideDropLine(); return; }
    ev.preventDefault();
    try { ev.dataTransfer.dropEffect = "move"; } catch (e) {}
    dropTarget = cand;
    showDropLine(cand.y);
  });

  document.addEventListener("drop", function (ev) {
    if (!editing || !dstate) return;
    if (!dropTarget) { clearDrag(); return; }
    ev.preventDefault();
    ev.stopPropagation();
    var d = dstate, t = dropTarget;
    clearDrag();
    applyDrop(d, t);
  });

  document.addEventListener("dragend", function () {
    if (!editing) return;
    clearDrag();
  });

  /* 하단 톱니바퀴 팝오버: 바깥 클릭·Escape 로 닫기.
     재고현황·입출내역 표 행 클릭은 erp-v7.js 가 캡처 단계에서 전파를 멈추므로,
     이 닫기 처리도 캡처 단계로 먼저 받습니다(erp-nav7 이 erp-v7 보다 먼저 등록됨). */
  document.addEventListener("click", function (ev) {
    if (!acctPop) return;
    var t = ev.target;
    if (t && acctPop.contains(t)) return;
    if (t && t.closest && t.closest(".erp-nav .acct")) return;
    closeAcctPop();
  }, true);
  document.addEventListener("scroll", function (ev) {
    if (!acctPop) return;
    var t = ev.target;
    if (t === document || (t && t.closest && t.closest(".erp-nav"))) placeAcctPop();
  }, true);
  window.addEventListener("resize", function () { if (acctPop) placeAcctPop(); });

  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Escape") return;
    if (editing) return;
    if (acctPop) {
      ev.preventDefault();
      ev.stopPropagation();
      var b = acctBtn();
      closeAcctPop();
      if (b && b.focus) b.focus({ preventScroll: true });
    }
  }, true);

  document.addEventListener("click", function (ev) {
    var el = ev.target.closest ? ev.target.closest("[data-nav]") : null;
    if (!el) return;
    var act = el.getAttribute("data-nav");
    if (act === "acctmenu") {
      ev.preventDefault();
      if (editing) return;
      if (acctPop) closeAcctPop(); else openAcctPop();
      return;
    }
    if (act === "acctsettings") { closeAcctPop(); return; }
    if (act === "open") {
      ev.preventDefault();
      closeAcctPop();
      openEditor();
    }
  });

  /* ---------------------------------------------------------------- 시작 */
  function boot() {
    if (!document.querySelector(".erp-nav")) return;
    renderNav();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.erpNavEdit = openEditor;
  window.ERPNav7 = {
    model: function () { return JSON.parse(JSON.stringify(model)); },
    reset: restoreDefaults,
    render: renderNav,
    defaults: defaults,
    open: openEditor,
    isEditing: isEditing
  };
})();
