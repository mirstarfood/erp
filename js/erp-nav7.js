/* =====================================================================
   ERP v7: 왼쪽 사이드바 · 상단 분류 탭 통합 설정 창 (2026-12-24, edit_2col1224)
   - 기존의 좁은 사이드바 인라인 편집 모드와 작은 [탭 편집] 팝오버를 모두 없앴습니다.
   - 톱니바퀴 [메뉴편집] 또는 상단 탭 줄 오른쪽 끝 연필 아이콘을 누르면
     같은 넓은 모달 [메뉴·탭 설정]이 열립니다(각각 `사이드바` · `상단 탭` 탭).
   - 좌우 2단: 왼쪽 `보이는 항목`(드래그 순서 변경 · 더블클릭/연필로 이름 수정 · × 로 숨기기)
              오른쪽 `숨겨진 항목`(검색 · + 로 보이기, 사이드바 탭 아래 `+ 새 분류 직접 추가`).
   - 눈 아이콘·접히는 숨긴 메뉴 아코디언·2중 팝오버는 없습니다.
   - 모달 안에서는 임시 편집만 하고, [저장]을 눌러야
     erp.nav9(메뉴) · erp.cats11(재고분류) · erp.tabs11(상단 탭)에 저장되고 화면에 반영됩니다.
     [취소]·×·Esc 는 아무것도 저장하지 않고 닫습니다.
   - 재고분류 기본값은 전부 숨김(off)이며, 켜진 항목이 없으면 사이드바 [재고분류] 섹션
     (제목·구분선·`전체`)을 통째로 그리지 않습니다(2026-12-24 stock_def1224 규칙 유지).
   - 2026-12-25 (edit_drag1225): 팝업의 제목 줄(또는 탭 줄 빈 곳)을 잡고 끌면 팝업을 옮길 수
     있습니다(버튼·입력칸은 제외, 화면 밖으로 나가지 않게 제한, 창이 줄면 다시 맞춤, 다시 열면 가운데).
     이름 인라인 수정을 닫을 때 모달 전체를 다시 그리지 않고 그 자리만 되돌려, 수정 중 바로 누른
     버튼(×·연필·저장·취소)이 한 번에 먹도록 했습니다. 다른 그룹으로 끌어 옮긴 기본 하위 메뉴가
     새로고침 뒤에도 옮긴 그룹에 남도록 load 의 clean 도 고쳤습니다.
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
    opening: "M9 4h6v3H9zM7 5.5H5v15h14v-15h-2M12 10.5v6M9 13.5h6",
    count: "M9 4h6v3H9zM7 5.5H5v15h14v-15h-2M8.5 14l2.5 2.5 4.5-5",
    cat: "M4 5h7l9 9-7 7-9-9zM7.5 8.5h.01",
    report: "M4 20V10M10 20V4M16 20v-7M21 20H3",
    base: "M4 6c0-2 3.6-3 8-3s8 1 8 3-3.6 3-8 3-8-1-8-3zM4 6v6c0 2 3.6 3 8 3s8-1 8-3V6M4 12v6c0 2 3.6 3 8 3s8-1 8-3v-6",
    items: "M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4zM3.5 7.5L12 11.5l8.5-4M12 11.5v9",
    parts: "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7",
    edit: "M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4",
    pencil: "M4 20h4.2L19.4 8.8a1.5 1.5 0 0 0 0-2.1l-2.1-2.1a1.5 1.5 0 0 0-2.1 0L4 15.8V20zM13.5 6.5l4 4",
    gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
    grip: "M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01",
    x: "M6 6l12 12M18 6L6 18",
    plus: "M12 5v14M5 12h14",
    search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
    all: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
    M: "M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 6l2.5-1.5M9.5 19.5L12 18l2.5 1.5",
    P: "M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4zM3.5 7.5L12 11.5l8.5-4M12 11.5v9",
    S: "M12 3.5s6 6.4 6 10.8a6 6 0 0 1-12 0c0-4.4 6-10.8 6-10.8z",
    K: "M3 10.5L12 4l9 6.5V20H3zM7.5 20v-5.5h9V20M7.5 17.2h9",
    G: "M4 5v14M7.5 5v14M11 5v14M14.5 5v14M18 5v14M20.5 5v14",
    BIG: "M3.5 6.5h5.2l1.8 2h10V19.5h-17z",
    SMALL: "M4 7h16M4 12h16M4 17h10"
  };
  var GN = { M: "원료육", P: "완제품", S: "부재료", K: "부자재" };
  /* v13: 경리나라 바코드 기준 `규격제품` = 완제품 + 부재료 + 부자재(원료육 제외).
     저장은 기존 코드(P·S·K) 그대로 하므로, 고른 카테고리는 지금까지처럼 실제로 걸러집니다. */
  var SPEC = ["P", "S", "K"];
  function isSpec(codes) {
    if (!codes || codes.length !== SPEC.length) return false;
    for (var i = 0; i < SPEC.length; i++) if (codes.indexOf(SPEC[i]) < 0) return false;
    return true;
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
  function catKindLabel(c) {
    return c && c.kind === "big" ? "대분류" : c && c.kind === "small" ? "소분류" : "구분";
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
          { id: "adj", k: "link", label: "재고조정", href: "#adj", r: "adj", ic: "adj", on: true },
          { id: "opening", k: "link", label: "기초재고등록", href: "#opening", r: "opening", ic: "opening", on: true },
          { id: "count", k: "link", label: "실사등록", href: "#count", r: "count", ic: "count", on: true }
        ]
      },
      { id: "g_cat", k: "catgroup", label: "재고분류", ic: "cat", on: true },
      { id: "certificates", k: "link", label: "원료육 시험성적서", href: "#certificates", r: "certificates", ic: "ledger", on: true },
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
  function cloneCatsFrom(list) {
    return (list || []).map(function (c) {
      return { id: c.id, name: c.name, kind: c.kind || "code", codes: (c.codes || []).slice(), bigCat: c.bigCat || "", smallCat: c.smallCat || "", on: c.on !== false };
    });
  }

  /* v14: 기본값에 없는 복제 메뉴도 저장·복원합니다(고유 ID · 연결 화면 그대로). */
  function validDup(x) {
    return !!(x && typeof x === "object" && x.k === "link" && x.id && typeof x.href === "string" &&
      /^#[a-z]+$/.test(x.href) && typeof x.r === "string" && /^[a-z]+$/.test(x.r) && cleanLabel(x.label));
  }
  function dupFromSaved(x) {
    if (!validDup(x)) return null;
    var id = String(x.id).replace(/[^A-Za-z0-9_]/g, "").slice(0, 32) || "dup";
    return { id: id, k: "link", ic: ICON[x.ic] ? x.ic : "stock", label: cleanLabel(x.label), on: x.on !== false, href: x.href, r: x.r };
  }
  function nodeFromDef(d, s, used, placed, kidDef, savedKid) {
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
          if (seen[kd.id] || placed[kd.id]) return;
          seen[kd.id] = 1; placed[kd.id] = 1; used[kd.id] = 1;
          o.kids.push(nodeFromDef(kd, x, used, placed, kidDef, savedKid));
        } else if (kidDef[x.id] && !seen[x.id] && !placed[x.id]) {
          /* 2026-12-25 (edit_drag1225): 다른 그룹으로 끌어 옮긴 기본 하위 메뉴.
             원래 기본 정의(아이콘·링크)로 그 그룹 안에 복원하고, 원래 그룹에는 다시 넣지 않습니다. */
          seen[x.id] = 1; placed[x.id] = 1; used[x.id] = 1;
          o.kids.push(nodeFromDef(kidDef[x.id], x, used, placed, kidDef, savedKid));
        } else if (validDup(x) && !seen[x.id] && !used[x.id]) {
          var nx = dupFromSaved(x);
          if (nx) { seen[nx.id] = 1; used[nx.id] = 1; o.kids.push(nx); }
        }
      });
      d.kids.forEach(function (kd) {
        /* 저장값의 다른 그룹으로 옮겨진 기본 하위 메뉴(savedKid)는 원래 그룹에 되살리지 않습니다. */
        if (seen[kd.id] || placed[kd.id] || savedKid[kd.id]) return;
        seen[kd.id] = 1; placed[kd.id] = 1; used[kd.id] = 1;
        o.kids.push(nodeFromDef(kd, null, used, placed, kidDef, savedKid));
      });
    }
    return o;
  }
  function clean(saved) {
    /* Move previously saved certificates child to a standalone major menu.
       Do not touch other customized menu labels, order, or visibility. */
    if (Array.isArray(saved)) {
      var oldCert = null;
      var topCert = saved.some(function(n){return n && n.id === "certificates";});
      saved = saved.map(function(n) {
        if (!n || !Array.isArray(n.kids)) return n;
        return Object.assign({}, n, {kids:n.kids.filter(function(k) {
          if (k && k.id === "certificates") { if (!oldCert) oldCert=k; return false; }
          return true;
        })});
      });
      if (!topCert) {
        var cert = Object.assign({id:"certificates",k:"link",on:true},oldCert||{});
        var at = saved.findIndex(function(n){return n && n.id === "report";});
        if (at<0) {at=saved.findIndex(function(n){return n && n.id === "g_stock";});at=at<0?saved.length:at+1;}
        saved.splice(at,0,cert);
      }
    }
    var def = defaults(), out = [], seen = {}, used = {}, placed = {}, kidDef = {}, savedKid = {};
    def.forEach(function (z) {
      used[z.id] = 1;
      if (z.kids) z.kids.forEach(function (k) { used[k.id] = 1; kidDef[k.id] = k; });
    });
    /* 저장값의 어느 그룹에든 기본 하위 메뉴가 들어 있으면(savedKid) 그 메뉴는 저장된 자리에만 둡니다. */
    (Array.isArray(saved) ? saved : []).forEach(function (s) {
      if (!s || !Array.isArray(s.kids)) return;
      s.kids.forEach(function (k) { if (k && kidDef[k.id]) savedKid[k.id] = 1; });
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
        out.push(nodeFromDef(d, s, used, placed, kidDef, savedKid));
      } else if (validDup(s) && !used[s.id]) {
        var nd = dupFromSaved(s);
        if (nd) { seen[nd.id] = 1; used[nd.id] = 1; out.push(nd); }
      }
    });
    var hadInv = !!seen["g_cat"];
    def.forEach(function (d) { if (!seen[d.id]) out.push(nodeFromDef(d, null, used, placed, kidDef, savedKid)); });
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
    /* count1228: 예전에 저장해 둔 메뉴에 없던 기초재고등록·실사등록을 재고조정 바로 밑에 나란히 넣습니다. */
    var fresh = ["opening", "count"].filter(function (id) { return !savedKid[id]; }), nodes = [];
    if (fresh.length) {
      out.forEach(function (n) {
        if (!n.kids) return;
        n.kids = n.kids.filter(function (k) { if (fresh.indexOf(k.id) < 0) return true; nodes.push(k); return false; });
      });
      var host = null;
      out.forEach(function (n) { if (n.kids && n.kids.some(function (k) { return k.id === "adj"; })) host = n; });
      if (!host) out.forEach(function (n) { if (n.id === "g_stock") host = n; });
      if (host) {
        var pos = host.kids.length;
        host.kids.forEach(function (k, i) { if (k.id === "adj") pos = i + 1; });
        Array.prototype.splice.apply(host.kids, [pos, 0].concat(nodes));
      }
    }
    return out;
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
    return d;
  }
  /* v22 (invcat1223): 로고 옆 [편집] 버튼은 없앴고, 맨 아래 톱니바퀴(계정 줄)를 누르면
     작은 메뉴 [전체설정] / [메뉴편집]이 뜹니다. */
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
    var nav = document.querySelector(".erp-nav");
    if (!nav) return;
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

  /* ================================================================ 통합 설정 창 [메뉴·탭 설정] */
  var mts = null;            // 모달 루트(.mts-dim)
  var mtsTab = "side";       // "side" | "tabs"
  var mDraft = null;         // 메뉴(erp.nav9) 임시 초안
  var cDraft = null;         // 재고분류(erp.cats11) 임시 초안
  var tDraft = null;         // 상단 탭(erp.tabs11) 임시 초안
  var mSearch = "";
  var mAddOpen = false;
  var mDrag = null, mDrop = null;
  var lastDownBtn = false;
  var lastFocus = null;
  var mtsPos = null;         // 2026-12-25 (edit_drag1225): 헤더를 끌어 옮긴 팝업 위치 {x,y}. null 이면 화면 가운데
  var mtsDrag = null;        // 헤더를 잡고 끄는 중인 포인터 {id,sx,sy,ox,oy}
  var mtsDownSelf = false;   // 포인터 누름이 딤(바탕)에서 시작됐는지 — 드래그 뒤 클릭으로 닫히지 않게

  function findTop(id) { for (var i = 0; i < mDraft.length; i++) if (mDraft[i].id === id) return mDraft[i]; return null; }
  function findKid(parentId, id) {
    var p = findTop(parentId);
    if (!p || !p.kids) return null;
    for (var i = 0; i < p.kids.length; i++) if (p.kids[i].id === id) return p.kids[i];
    return null;
  }
  function findCat(id) { for (var i = 0; i < cDraft.length; i++) if (cDraft[i].id === id) return cDraft[i]; return null; }
  function catGroupNode() { for (var i = 0; i < mDraft.length; i++) if (mDraft[i].k === "catgroup") return mDraft[i]; return null; }

  function gripHtml() { return '<span class="mts-grip" aria-hidden="true" title="끌어서 순서 변경">' + svg(ICON.grip) + "</span>"; }
  function penHtml() { return '<button type="button" class="mts-pen" data-mts="rename" aria-label="이름 수정" title="이름 수정">' + svg(ICON.pencil) + "</button>"; }
  function xHtml() {
    return '<button type="button" class="mts-x" data-mts="hide" aria-label="숨기기" title="숨기기">' + svg(ICON.x) + "</button>";
  }
  function plusHtml() { return '<button type="button" class="mts-plus" data-mts="show" aria-label="보이기" title="보이기">' + svg(ICON.plus) + "</button>"; }

  function fixedRowHtml() {
    return '<div class="mts-row mts-fixed" data-kind="fixed">' +
      '<span class="mts-grip pad" aria-hidden="true"></span>' +
      '<span class="mts-name static">전체</span>' +
      '<span class="mts-lock">고정</span></div>';
  }
  function catMeta(c) {
    var m = catKindLabel(c);
    var v = catAutoName(c);
    if (v && v !== (c.name || "")) m += " · " + v;
    return m;
  }
  function catRowHtml(c) {
    return '<div class="mts-row" draggable="true" data-kind="cat" data-id="' + E(c.id) + '">' +
      gripHtml() +
      '<span class="mts-nmw"><span class="mts-name" data-mts-name title="더블클릭하여 이름 수정">' + E(c.name || catAutoName(c)) + "</span>" +
      '<span class="mts-meta">' + E(catMeta(c)) + "</span></span>" +
      penHtml() + xHtml() + "</div>";
  }
  function kidRowHtml(k, parentId) {
    return '<div class="mts-row" draggable="true" data-kind="kid" data-id="' + E(k.id) + '" data-parent="' + E(parentId) + '">' +
      gripHtml() +
      '<span class="mts-name" data-mts-name title="더블클릭하여 이름 수정">' + E(k.label) + "</span>" +
      penHtml() + xHtml() + "</div>";
  }
  function topRowHtml(n) {
    return '<div class="mts-row" draggable="true" data-kind="top" data-id="' + E(n.id) + '">' +
      gripHtml() +
      '<span class="mts-name" data-mts-name title="더블클릭하여 이름 수정">' + E(n.label) + "</span>" +
      penHtml() + xHtml() + "</div>";
  }
  function sidebarLeftHtml() {
    var h = "";
    mDraft.forEach(function (n) {
      if (n.on === false) return;
      if (n.k === "link") {
        h += '<div class="mts-sec">' + topRowHtml(n) + "</div>";
      } else if (n.k === "group") {
        var vis = (n.kids || []).filter(function (k) { return k.on !== false; });
        h += '<div class="mts-sec"><div class="mts-sub">' + E(n.label) + "</div>" +
          (vis.length ? vis.map(function (k) { return kidRowHtml(k, n.id); }).join("")
            : '<div class="mts-hint">표시하는 항목이 없습니다. 오른쪽에서 + 로 추가하세요.</div>') + "</div>";
      } else if (n.k === "catgroup") {
        var vc = cDraft.filter(function (c) { return c.on !== false; });
        h += '<div class="mts-sec"><div class="mts-sub">' + E(n.label) + "</div>";
        if (!vc.length) h += '<div class="mts-hint">켜진 항목이 없으면 사이드바에서 숨겨집니다</div>';
        else h += fixedRowHtml() + vc.map(catRowHtml).join("");
        h += "</div>";
      }
    });
    if (!h) h = '<div class="mts-empty">보이는 항목이 없습니다.</div>';
    return h + '<div class="mts-dropline" aria-hidden="true"></div>';
  }
  function tabsLeftHtml() {
    var h = fixedRowHtml();
    tDraft.forEach(function (id) {
      var c = findCat(id);
      if (c) h += catRowHtml(c);
    });
    return h + '<div class="mts-dropline" aria-hidden="true"></div>';
  }
  function visibleCount() {
    if (mtsTab === "tabs") return 1 + tDraft.length;
    var n = 0;
    mDraft.forEach(function (top) {
      if (top.on === false) return;
      if (top.k === "link") { n++; return; }
      if (top.k === "group") (top.kids || []).forEach(function (k) { if (k.on !== false) n++; });
      else if (top.k === "catgroup") {
        var vis = cDraft.filter(function (c) { return c.on !== false; });
        if (vis.length) n += 1 + vis.length;
      }
    });
    return n;
  }
  function hiddenEntries() {
    var out = [];
    if (mtsTab === "tabs") {
      cDraft.forEach(function (c) {
        if (tDraft.indexOf(c.id) < 0) out.push({ kind: "cat", id: c.id, name: c.name || catAutoName(c), type: catKindLabel(c) });
      });
      return out;
    }
    mDraft.forEach(function (n) {
      if (n.on === false) {
        out.push({ kind: n.k === "link" ? "top" : "grp", id: n.id, name: n.label, type: n.k === "link" ? "메뉴" : "그룹" });
        return;
      }
      if (n.k === "group") {
        (n.kids || []).forEach(function (k) {
          if (k.on === false) out.push({ kind: "kid", id: k.id, parent: n.id, name: k.label, type: n.label });
        });
      }
    });
    cDraft.forEach(function (c) {
      if (c.on === false) out.push({ kind: "cat", id: c.id, name: c.name || catAutoName(c), type: catKindLabel(c) });
    });
    return out;
  }
  function filteredHidden() {
    var q = mSearch.trim().toLowerCase();
    var list = hiddenEntries();
    if (!q) return list;
    return list.filter(function (x) {
      return (x.name + " " + x.type).toLowerCase().indexOf(q) >= 0;
    });
  }
  function offRowHtml(x) {
    return '<div class="mts-row off" data-kind="' + x.kind + '" data-id="' + E(x.id) + '"' + (x.parent ? ' data-parent="' + E(x.parent) + '"' : "") + ">" +
      '<span class="mts-name">' + E(x.name) + "</span>" +
      '<span class="mts-type">' + E(x.type) + "</span>" +
      plusHtml() + "</div>";
  }
  function offListHtml() {
    var list = filteredHidden();
    if (!list.length) return '<div class="mts-empty">' + (mSearch.trim() ? "검색 결과가 없습니다." : "숨겨진 항목이 없습니다.") + "</div>";
    return list.map(offRowHtml).join("");
  }
  function addValOptions(kind) {
    if (kind === "big" || kind === "small") {
      return catValues(kind).map(function (v) { return '<option value="' + E(v) + '">' + E(v) + "</option>"; }).join("");
    }
    return [["M", "원료육"], ["P", "완제품"], ["S", "부재료"], ["K", "부자재"], ["G", "규격제품"]].map(function (o) {
      return '<option value="' + o[0] + '">' + o[1] + "</option>";
    }).join("");
  }
  function addWrapHtml() {
    if (!mAddOpen) return '<div class="mts-addwrap"><button type="button" class="mts-addlink" data-mts="addcat">+ 새 분류 직접 추가</button></div>';
    return '<div class="mts-addwrap"><form class="mts-addform" data-mts-form="addcat" onsubmit="return false">' +
      '<input type="text" class="mts-addname" maxlength="20" placeholder="새 분류 이름" aria-label="새 분류 이름" autocomplete="off">' +
      '<select class="mts-addkind" aria-label="분류 종류"><option value="code">구분</option><option value="big">대분류</option><option value="small">소분류</option></select>' +
      '<select class="mts-addval" aria-label="연결 기준 값">' + addValOptions("code") + "</select>" +
      '<button type="button" class="mts-btn mts-btn-sm mts-primary" data-mts="addsubmit">추가</button>' +
      '<button type="button" class="mts-btn mts-btn-sm mts-addx" data-mts="addcancel" aria-label="닫기" title="닫기">' + svg(ICON.x) + "</button>" +
      "</form></div>";
  }
  function panelHtml() {
    var count = visibleCount(), hid = hiddenEntries().length;
    return '<div class="mts-panel" role="dialog" aria-modal="true" aria-labelledby="mtsTitle" tabindex="-1">' +
      '<div class="mts-head"><h2 class="mts-title" id="mtsTitle">메뉴·탭 설정</h2>' +
      '<button type="button" class="mts-close" data-mts="close" aria-label="닫기" title="닫기">' + svg(ICON.x) + "</button></div>" +
      '<div class="mts-tabs" role="tablist" aria-label="설정 구분">' +
      '<button type="button" role="tab" class="mts-tab" data-mts-tab="side" aria-selected="' + (mtsTab === "side") + '">사이드바</button>' +
      '<button type="button" role="tab" class="mts-tab" data-mts-tab="tabs" aria-selected="' + (mtsTab === "tabs") + '">상단 탭</button>' +
      "</div>" +
      '<div class="mts-body">' +
      '<section class="mts-col" aria-label="보이는 항목">' +
      '<div class="mts-col-h">보이는 항목 <span class="mts-cnt">(' + count + ")</span></div>" +
      '<div class="mts-list" data-list="on">' + (mtsTab === "side" ? sidebarLeftHtml() : tabsLeftHtml()) + "</div>" +
      "</section>" +
      '<section class="mts-col" aria-label="숨겨진 항목">' +
      '<div class="mts-col-h">숨겨진 항목 <span class="mts-cnt">(' + hid + ")</span></div>" +
      '<div class="mts-search">' + svg(ICON.search) +
      '<input type="search" class="mts-q" placeholder="항목 검색..." aria-label="항목 검색" autocomplete="off" spellcheck="false" value="' + E(mSearch) + '"></div>' +
      '<div class="mts-list mts-offlist" data-list="off">' + offListHtml() + "</div>" +
      (mtsTab === "side" ? addWrapHtml() : "") +
      "</section>" +
      "</div>" +
      '<div class="mts-foot">' +
      '<button type="button" class="mts-reset" data-mts="reset">기본값 복원</button>' +
      '<span class="mts-grow"></span>' +
      '<button type="button" class="mts-btn" data-mts="cancel">취소</button>' +
      '<button type="button" class="mts-btn mts-primary" data-mts="save">저장</button>' +
      "</div></div>";
  }
  function renderModal() {
    if (!mts) return;
    var lon = mts.querySelector('.mts-list[data-list="on"]');
    var loff = mts.querySelector('.mts-list[data-list="off"]');
    var son = lon ? lon.scrollTop : 0, soff = loff ? loff.scrollTop : 0;
    mts.innerHTML = panelHtml();
    if (mtsPos) applyMtsPos();
    var nlon = mts.querySelector('.mts-list[data-list="on"]');
    var nloff = mts.querySelector('.mts-list[data-list="off"]');
    if (nlon) nlon.scrollTop = son;
    if (nloff) nloff.scrollTop = soff;
    if (mAddOpen) {
      var nm = mts.querySelector(".mts-addname");
      if (nm) { try { nm.focus({ preventScroll: true }); } catch (e) {} }
    }
  }
  function switchTab(tab) {
    var t = tab === "tabs" ? "tabs" : "side";
    if (t === mtsTab) return;
    mtsTab = t; mSearch = ""; mAddOpen = false; mDrag = null; mDrop = null;
    renderModal();
  }

  /* ---------------------------------------------------------------- 헤더를 잡고 팝업 옮기기 (edit_drag1225) */
  /* 왼쪽/위는 화면 안으로(위 >= 8px, 너비-120px 만큼은 보이게), 오른쪽 아래는
     최소 120px 가로·60px 세로가 화면에 남도록 묶습니다. 창이 줄어들 때도 이 규칙으로 다시 맞춥니다. */
  function clampMtsPos(x, y) {
    var p = mts && mts.querySelector(".mts-panel");
    var w = p ? (p.offsetWidth || 0) : 0;
    var vw = window.innerWidth || document.documentElement.clientWidth || 0;
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;
    var keepX = Math.min(120, w);
    var minX = keepX - w, maxX = vw - keepX;
    if (minX > maxX) minX = maxX = Math.round((vw - w) / 2);
    var minY = 8, maxY = Math.max(minY, vh - 60);
    return {
      x: Math.round(Math.max(minX, Math.min(maxX, x))),
      y: Math.round(Math.max(minY, Math.min(maxY, y)))
    };
  }
  /* renderModal 로 .mts-panel 이 새로 그려져도 옮긴 위치를 그대로 잡아 줍니다. */
  function applyMtsPos() {
    if (!mts || !mtsPos) return;
    var p = mts.querySelector(".mts-panel");
    if (!p) return;
    mtsPos = clampMtsPos(mtsPos.x, mtsPos.y);
    p.style.position = "fixed";
    p.style.left = mtsPos.x + "px";
    p.style.top = mtsPos.y + "px";
    p.style.margin = "0";
  }
  function mtsDragHandle(t) {
    if (!t || !t.closest) return false;
    if (t.closest("button,input,select,textarea,a,label")) return false;
    return !!(t.closest(".mts-head") || t.closest(".mts-tabs"));
  }
  function mtsPointerDown(ev) {
    mtsDownSelf = (ev.target === mts);
    if (!mts || ev.button !== 0 || ev.isPrimary === false) return;
    if (!mtsDragHandle(ev.target)) return;
    var p = mts.querySelector(".mts-panel");
    if (!p) return;
    var r = p.getBoundingClientRect();
    /* 누른 것만으로는 아직 옮기지 않습니다(제목을 그냥 눌러도 위치가 그대로).
       포인터가 3px 넘게 움직이면 그때 고정 위치로 바꿔 따라갑니다. */
    mtsDrag = { id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, ox: Math.round(r.left), oy: Math.round(r.top), moved: false };
    try { mts.setPointerCapture(ev.pointerId); } catch (e) {}
  }
  function mtsPointerMove(ev) {
    if (!mtsDrag || !mts || ev.pointerId !== mtsDrag.id) return;
    var dx = ev.clientX - mtsDrag.sx, dy = ev.clientY - mtsDrag.sy;
    if (!mtsDrag.moved) {
      if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
      mtsDrag.moved = true;
      var p = mts.querySelector(".mts-panel");
      if (p) p.classList.add("mts-dragging");
    }
    mtsPos = clampMtsPos(mtsDrag.ox + dx, mtsDrag.oy + dy);
    applyMtsPos();
    ev.preventDefault();
  }
  function mtsPointerUp(ev) {
    if (!mtsDrag) return;
    var id = mtsDrag.id;
    mtsDrag = null;
    if (mts && mts.querySelector) {
      var p = mts.querySelector(".mts-panel");
      if (p) p.classList.remove("mts-dragging");
      try { if (mts.hasPointerCapture && mts.hasPointerCapture(id)) mts.releasePointerCapture(id); } catch (e) {}
    }
  }

  /* ---------------------------------------------------------------- 열기 · 닫기 */
  function modalKeydown(ev) {
    if (!mts) return;
    if (ev.key !== "Escape") return;
    var t = ev.target;
    if (t && t.classList && t.classList.contains("mts-inp")) return; /* 이름 입력칸이 직접 취소 */
    if (t && t.closest && t.closest(".mts-addform")) {
      ev.preventDefault(); ev.stopPropagation();
      mAddOpen = false; renderModal();
      return;
    }
    ev.preventDefault(); ev.stopPropagation();
    closeModal();
  }
  function closeModal(keepFocus) {
    if (!mts) return;
    if (mts.parentNode) mts.parentNode.removeChild(mts);
    mts = null; mDrag = null; mDrop = null; lastDownBtn = false;
    mtsPos = null; mtsDrag = null; mtsDownSelf = false;
    document.body.classList.remove("mts-open");
    document.removeEventListener("keydown", modalKeydown, true);
    var lf = lastFocus; lastFocus = null;
    if (!keepFocus && lf && lf.isConnected && lf.focus) { try { lf.focus({ preventScroll: true }); } catch (e) {} }
  }
  function openEditor(tab) {
    if (mts) { if (tab) switchTab(tab); return; }
    try { if (typeof moreMenu === "function") moreMenu(false); } catch (e) {}
    closeAcctPop();
    lastFocus = document.activeElement;
    mDraft = cloneModel(model);
    cDraft = cloneCats();
    tDraft = (window.ERPCats && ERPCats.tabs) ? ERPCats.tabs() : [];
    mtsTab = tab === "tabs" ? "tabs" : "side";
    mSearch = ""; mAddOpen = false; mDrag = null; mDrop = null; lastDownBtn = false;
    mtsPos = null; mtsDrag = null; mtsDownSelf = false;
    mts = document.createElement("div");
    mts.id = "erpMts";
    mts.className = "mts-dim";
    bindModal(mts);
    document.body.appendChild(mts);
    renderModal();
    document.body.classList.add("mts-open");
    document.addEventListener("keydown", modalKeydown, true);
    var panel = mts.querySelector(".mts-panel");
    if (panel) { try { panel.focus({ preventScroll: true }); } catch (e) {} }
  }

  /* ---------------------------------------------------------------- 보이기 · 숨기기 */
  function rowInfo(row) {
    return { kind: row.dataset.kind, id: row.dataset.id, parent: row.dataset.parent || null };
  }
  function hideRow(row) {
    var l = rowInfo(row);
    if (l.kind === "kid") {
      var k = findKid(l.parent, l.id); if (!k) return;
      k.on = false;
    } else if (l.kind === "cat") {
      if (mtsTab === "tabs") {
        var i = tDraft.indexOf(l.id); if (i < 0) return;
        tDraft.splice(i, 1);
      } else {
        var c = findCat(l.id); if (!c) return;
        c.on = false;
      }
    } else if (l.kind === "top") {
      var n = findTop(l.id); if (!n) return;
      n.on = false;
    } else return;
    renderModal();
  }
  function showRow(row) {
    var l = rowInfo(row);
    if (l.kind === "cat") {
      if (mtsTab === "tabs") {
        if (tDraft.indexOf(l.id) < 0) tDraft.push(l.id);
      } else {
        var c = findCat(l.id); if (!c) return;
        c.on = true;
        var cg = catGroupNode(); if (cg && cg.on === false) cg.on = true;
      }
    } else if (l.kind === "kid") {
      var k = findKid(l.parent, l.id); if (!k) return;
      k.on = true;
      var p = findTop(l.parent); if (p && p.on === false) p.on = true;
    } else if (l.kind === "top" || l.kind === "grp") {
      var n = findTop(l.id); if (!n) return;
      n.on = true;
    } else return;
    renderModal();
  }

  /* ---------------------------------------------------------------- 이름 인라인 수정 */
  function getLabel(l) {
    if (l.kind === "cat") { var c = findCat(l.id); return c ? (c.name || catAutoName(c)) : ""; }
    if (l.kind === "kid") { var k = findKid(l.parent, l.id); return k ? k.label : ""; }
    var n = findTop(l.id); return n ? n.label : "";
  }
  function setLabel(l, v) {
    if (l.kind === "cat") { var c = findCat(l.id); if (c) c.name = v; return; }
    if (l.kind === "kid") { var k = findKid(l.parent, l.id); if (k) k.label = v; return; }
    var n = findTop(l.id); if (n) n.label = v;
  }
  function startRename(row) {
    if (!row || !mts) return;
    var l = rowInfo(row);
    if (!l.id || l.kind === "fixed") return;
    var span = row.querySelector(".mts-name");
    if (!span || span.classList.contains("static")) return;
    var inp = document.createElement("input");
    inp.type = "text";
    inp.className = "mts-inp";
    inp.maxLength = 20;
    inp.value = getLabel(l);
    inp.setAttribute("aria-label", l.kind === "cat" ? "분류 이름" : "메뉴 이름");
    var done = false;
    function finish(commit) {
      if (done) return;
      done = true;
      if (commit) {
        var v = cleanLabel(inp.value);
        if (!v) { if (typeof toast === "function") toast("이름을 입력하세요."); }
        else setLabel(l, v);
      }
      /* 2026-12-25 (edit_drag1225): 이름칸을 닫을 때 모달 전체를 다시 그리지 않고
         그 자리만 글자로 되돌립니다. 그래야 이름 수정 중에 바로 누른 ×·연필·저장·취소
         버튼이 한 번에 먹습니다(예전에는 blur 가 먼저 모달을 다시 그려 첫 클릭이 사라졌습니다). */
      var sp = document.createElement("span");
      sp.className = "mts-name";
      sp.setAttribute("data-mts-name", "");
      sp.title = "더블클릭하여 이름 수정";
      sp.textContent = getLabel(l);
      if (inp.parentNode) inp.parentNode.replaceChild(sp, inp);
      if (l.kind === "cat") {
        var metaEl = row.querySelector(".mts-meta");
        var c = findCat(l.id);
        if (metaEl && c) metaEl.textContent = catMeta(c);
      }
    }
    inp.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); finish(true); }
      else if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); finish(false); }
    });
    inp.addEventListener("blur", function () { finish(true); });
    span.parentNode.replaceChild(inp, span);
    try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); }
    try { inp.select(); } catch (e) {}
  }

  /* ---------------------------------------------------------------- 새 분류 직접 추가 */
  function addCustomCat() {
    if (!mts) return;
    var form = mts.querySelector(".mts-addform");
    if (!form) return;
    var nameEl = form.querySelector(".mts-addname");
    var kindEl = form.querySelector(".mts-addkind");
    var valEl = form.querySelector(".mts-addval");
    var kind = kindEl ? kindEl.value : "code";
    var val = valEl ? valEl.value : "";
    var name = cleanLabel(nameEl ? nameEl.value : "");
    if (!name) { if (typeof toast === "function") toast("분류 이름을 입력하세요."); if (nameEl) nameEl.focus(); return; }
    if (!val) { if (typeof toast === "function") toast("연결 기준 값을 고르세요."); return; }
    var used = {};
    cDraft.forEach(function (c) { used[c.id] = 1; });
    var id;
    do { id = "c" + Math.random().toString(36).slice(2, 7); } while (used[id]);
    var cat = { id: id, name: name, kind: kind, codes: [], bigCat: "", smallCat: "", on: true };
    if (kind === "code") cat.codes = val === "G" ? SPEC.slice() : [val];
    else if (kind === "big") cat.bigCat = val;
    else cat.smallCat = val;
    cDraft.push(cat);
    var cg = catGroupNode();
    if (cg) cg.on = true;
    mAddOpen = false;
    renderModal();
  }

  /* ---------------------------------------------------------------- 저장 · 되돌리기 */
  function resetDrafts() {
    mDraft = cloneModel(defaults());
    cDraft = cloneCatsFrom(catDefaults());
    tDraft = (window.ERPCats && ERPCats.defaultTabs) ? ERPCats.defaultTabs().slice() : ["M", "P", "S", "K"];
    mSearch = ""; mAddOpen = false; mDrag = null; mDrop = null;
    renderModal();
    if (typeof toast === "function") toast("기본값을 불러왔습니다. [저장]을 누르면 적용됩니다.");
  }
  function applyModal() {
    if (!mts) return;
    for (var i = 0; i < mDraft.length; i++) {
      var n = mDraft[i];
      if (!cleanLabel(n.label)) { if (typeof toast === "function") toast("메뉴 이름을 입력하세요."); return; }
      if (n.kids) for (var j = 0; j < n.kids.length; j++) {
        if (!cleanLabel(n.kids[j].label)) { if (typeof toast === "function") toast('"' + cleanLabel(n.label) + '"의 메뉴 이름을 입력하세요.'); return; }
      }
    }
    for (var k = 0; k < cDraft.length; k++) {
      var cc = cDraft[k];
      if (!cleanLabel(cc.name)) { if (typeof toast === "function") toast("분류 이름을 입력하세요."); return; }
      var ok = cc.kind === "big" ? !!String(cc.bigCat || "").trim()
        : cc.kind === "small" ? !!String(cc.smallCat || "").trim()
        : !!(cc.codes && cc.codes.length);
      if (!ok) { if (typeof toast === "function") toast('"' + cc.name + '"의 연결 기준을 확인하세요.'); return; }
    }
    var next = cloneModel(mDraft).map(function (n) {
      n.label = cleanLabel(n.label);
      if (n.kids) {
        n.kids.forEach(function (kd) { kd.label = cleanLabel(kd.label); });
        /* 하위 메뉴가 하나도 안 보이는 그룹은 제목만 남기지 않도록 그룹 자체도 숨깁니다. */
        if (n.k === "group" && n.on !== false && !n.kids.some(function (kd) { return kd.on !== false; })) n.on = false;
      }
      return n;
    });
    var cleanedCats = cDraft.map(function (c) {
      return {
        id: c.id, name: cleanLabel(c.name), kind: c.kind || "code",
        codes: (c.codes || []).slice(),
        bigCat: c.kind === "big" ? String(c.bigCat || "").trim() : "",
        smallCat: c.kind === "small" ? String(c.smallCat || "").trim() : "",
        on: c.on !== false
      };
    });
    var cleanedTabs = tDraft.slice();
    closeModal(true);
    model = next;
    save(model);
    if (window.ERPCats && ERPCats.setAll) ERPCats.setAll(cleanedCats, cleanedTabs);
    else if (window.ERPCats && ERPCats.set) ERPCats.set(cleanedCats);
    else if (window.ERPCats && ERPCats.setTabs) ERPCats.setTabs(cleanedTabs);
    renderNav();
    if (typeof renderPage === "function") { try { renderPage(); } catch (e) {} }
    if (typeof toast === "function") toast("메뉴·탭 설정을 저장했습니다.");
  }
  /* 외부에서 부르는 즉시 기본값 복원(기존 API 유지) */
  function restoreDefaults() {
    model = defaults();
    try { localStorage.removeItem(KEY); } catch (e) {}
    if (window.ERPCats && ERPCats.reset) ERPCats.reset();
    renderNav();
    if (typeof renderPage === "function") { try { renderPage(); } catch (e) {} }
    if (typeof toast === "function") toast("사이드바를 기본값으로 되돌렸습니다.");
  }

  /* ---------------------------------------------------------------- 드래그 순서 변경 */
  function listOn() { return mts ? mts.querySelector('.mts-list[data-list="on"]') : null; }
  function showDropLine(y) {
    var list = listOn(); if (!list) return;
    var line = list.querySelector(".mts-dropline");
    if (!line) { line = document.createElement("div"); line.className = "mts-dropline"; line.setAttribute("aria-hidden", "true"); list.appendChild(line); }
    var lr = list.getBoundingClientRect();
    line.style.top = Math.round(y - lr.top + list.scrollTop) + "px";
    line.style.display = "block";
  }
  function hideDropLine() {
    if (!mts) return;
    var l = mts.querySelector(".mts-dropline");
    if (l) l.style.display = "none";
  }
  function clearDrag() {
    mDrag = null; mDrop = null;
    if (mts) {
      var r = mts.querySelector(".mts-row.dragging");
      if (r) r.classList.remove("dragging");
    }
    hideDropLine();
  }
  function applyDrop() {
    var d = mDrag, t = mDrop;
    clearDrag();
    if (!d || !t) return;
    if (d.kind === "cat") {
      if (mtsTab === "tabs") {
        var from = tDraft.indexOf(d.id); if (from < 0) return;
        var item = tDraft.splice(from, 1)[0];
        var ti = tDraft.indexOf(t.id);
        if (ti < 0) tDraft.splice(from, 0, item);
        else tDraft.splice(t.after ? ti + 1 : ti, 0, item);
      } else {
        var cf = -1, ci, i;
        for (i = 0; i < cDraft.length; i++) if (cDraft[i].id === d.id) { cf = i; break; }
        if (cf < 0) return;
        var cat = cDraft.splice(cf, 1)[0];
        ci = -1;
        for (i = 0; i < cDraft.length; i++) if (cDraft[i].id === t.id) { ci = i; break; }
        if (ci < 0) cDraft.splice(cf, 0, cat);
        else cDraft.splice(t.after ? ci + 1 : ci, 0, cat);
      }
    } else if (d.kind === "kid") {
      var src = findTop(d.parent); if (!src || !src.kids) return;
      var si = -1, j;
      for (j = 0; j < src.kids.length; j++) if (src.kids[j].id === d.id) { si = j; break; }
      if (si < 0) return;
      var kn = src.kids[si];
      var dest = findTop(t.parent); if (!dest || dest.k !== "group" || !dest.kids) return;
      src.kids.splice(si, 1);
      var kti = -1;
      for (j = 0; j < dest.kids.length; j++) if (dest.kids[j].id === t.id) { kti = j; break; }
      if (kti < 0) dest.kids.push(kn);
      else dest.kids.splice(t.after ? kti + 1 : kti, 0, kn);
      if (dest.on === false) dest.on = true;
    } else if (d.kind === "top") {
      var fi = -1, q;
      for (q = 0; q < mDraft.length; q++) if (mDraft[q].id === d.id) { fi = q; break; }
      if (fi < 0) return;
      var node = mDraft.splice(fi, 1)[0];
      var tq = -1;
      for (q = 0; q < mDraft.length; q++) if (mDraft[q].id === t.id) { tq = q; break; }
      if (tq < 0) { mDraft.splice(fi, 0, node); return; }
      mDraft.splice(t.after ? tq + 1 : tq, 0, node);
    } else return;
    renderModal();
  }
  function onDragOver(ev) {
    if (!mDrag) return;
    var list = listOn();
    if (!list || !ev.target.closest || !list.contains(ev.target)) { mDrop = null; hideDropLine(); return; }
    var row = ev.target.closest(".mts-row");
    if (!row || !list.contains(row)) { mDrop = null; hideDropLine(); return; }
    var k = row.dataset.kind;
    if (mDrag.kind !== k) { mDrop = null; hideDropLine(); return; }
    if (k === "kid" && row.dataset.id === mDrag.id && (row.dataset.parent || null) === mDrag.parent) { mDrop = null; hideDropLine(); return; }
    if (k !== "kid" && row.dataset.id === mDrag.id) { mDrop = null; hideDropLine(); return; }
    ev.preventDefault();
    try { ev.dataTransfer.dropEffect = "move"; } catch (e) {}
    var r = row.getBoundingClientRect();
    var after = ev.clientY > r.top + r.height / 2;
    mDrop = { kind: k, id: row.dataset.id, parent: row.dataset.parent || null, after: after };
    showDropLine(after ? r.bottom - 1 : r.top - 1);
  }

  /* ---------------------------------------------------------------- 이벤트 연결 */
  function bindModal(el) {
    el.addEventListener("mousedown", function (ev) {
      lastDownBtn = !!(ev.target.closest && ev.target.closest("button,input,select,textarea"));
    }, true);
    /* 헤더(제목 줄·탭 줄 빈 곳)를 잡고 끌어 팝업을 옮깁니다. 버튼·입력칸은 드래그 시작에서 제외. */
    el.addEventListener("pointerdown", mtsPointerDown);
    el.addEventListener("pointermove", mtsPointerMove);
    el.addEventListener("pointerup", mtsPointerUp);
    el.addEventListener("pointercancel", mtsPointerUp);

    el.addEventListener("click", function (ev) {
      var t = ev.target;
      if (t === el) { if (mtsDownSelf) closeModal(); return; }
      var tabBtn = t.closest ? t.closest("[data-mts-tab]") : null;
      if (tabBtn) { ev.preventDefault(); switchTab(tabBtn.getAttribute("data-mts-tab")); return; }
      var btn = t.closest ? t.closest("[data-mts]") : null;
      if (btn) {
        var act = btn.getAttribute("data-mts");
        var row = btn.closest(".mts-row");
        if (act === "close" || act === "cancel") { ev.preventDefault(); closeModal(); return; }
        if (act === "save") { ev.preventDefault(); applyModal(); return; }
        if (act === "reset") { ev.preventDefault(); resetDrafts(); return; }
        if (act === "hide") { ev.preventDefault(); ev.stopPropagation(); if (row) hideRow(row); return; }
        if (act === "show") { ev.preventDefault(); ev.stopPropagation(); if (row) showRow(row); return; }
        if (act === "rename") { ev.preventDefault(); ev.stopPropagation(); if (row) startRename(row); return; }
        if (act === "addcat") { ev.preventDefault(); mAddOpen = true; renderModal(); return; }
        if (act === "addcancel") { ev.preventDefault(); mAddOpen = false; renderModal(); return; }
        if (act === "addsubmit") { ev.preventDefault(); addCustomCat(); return; }
        return;
      }
      var orow = t.closest ? t.closest(".mts-row.off") : null;
      if (orow) { ev.preventDefault(); showRow(orow); return; }
    });

    el.addEventListener("dblclick", function (ev) {
      var t = ev.target;
      var nm = t.closest ? t.closest(".mts-name") : null;
      if (!nm) return;
      var row = nm.closest(".mts-row");
      if (!row) return;
      ev.preventDefault();
      startRename(row);
    });

    el.addEventListener("input", function (ev) {
      var t = ev.target;
      if (!t || !t.classList || !t.classList.contains("mts-q")) return;
      mSearch = t.value;
      var off = el.querySelector('.mts-list[data-list="off"]');
      if (off) off.innerHTML = offListHtml();
    });

    el.addEventListener("change", function (ev) {
      var t = ev.target;
      if (!t || !t.classList || !t.classList.contains("mts-addkind")) return;
      var val = el.querySelector(".mts-addval");
      if (val) val.innerHTML = addValOptions(t.value);
    });

    el.addEventListener("keydown", function (ev) {
      var t = ev.target;
      if (!t || !t.classList) return;
      if (t.classList.contains("mts-addname") && ev.key === "Enter") {
        ev.preventDefault(); ev.stopPropagation(); addCustomCat();
      }
    });

    el.addEventListener("dragstart", function (ev) {
      if (lastDownBtn) { ev.preventDefault(); return; }
      var list = listOn();
      var row = ev.target && ev.target.closest ? ev.target.closest(".mts-row") : null;
      if (!row || !list || !list.contains(row) || row.getAttribute("draggable") !== "true") { ev.preventDefault(); return; }
      mDrag = { kind: row.dataset.kind, id: row.dataset.id, parent: row.dataset.parent || null };
      mDrop = null;
      row.classList.add("dragging");
      try {
        ev.dataTransfer.effectAllowed = "move";
        ev.dataTransfer.setData("text/plain", mDrag.kind + ":" + mDrag.id);
      } catch (e) {}
    });
    el.addEventListener("dragover", onDragOver);
    el.addEventListener("drop", function (ev) {
      if (!mDrag) return;
      ev.preventDefault(); ev.stopPropagation();
      applyDrop();
    });
    el.addEventListener("dragend", function () { clearDrag(); });
  }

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
  window.addEventListener("resize", function () {
    if (acctPop) placeAcctPop();
    if (mts && mtsPos) applyMtsPos();
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Escape") return;
    if (mts) return;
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
      if (mts) return;
      if (acctPop) closeAcctPop(); else openAcctPop();
      return;
    }
    if (act === "acctsettings") { closeAcctPop(); return; }
    if (act === "open") {
      ev.preventDefault();
      closeAcctPop();
      openEditor("side");
    }
  });

  /* ---------------------------------------------------------------- 시작 */
  function boot() {
    if (!document.querySelector(".erp-nav")) return;
    renderNav();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.erpNavEdit = function () { openEditor("side"); };
  window.ERPEdit = {
    open: function (tab) { openEditor(tab); },
    close: function () { closeModal(); },
    isOpen: function () { return !!mts; },
    tab: function () { return mtsTab; }
  };
  window.ERPNav7 = {
    model: function () { return JSON.parse(JSON.stringify(model)); },
    reset: restoreDefaults,
    render: renderNav,
    defaults: defaults,
    open: openEditor,
    isEditing: function () { return false; },
    isOpen: function () { return !!mts; }
  };
})();
