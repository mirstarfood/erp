/* =====================================================================
   ERP v7: 왼쪽 사이드바 전체 편집
   - 캘린더, 재고관리(하위 6개), 품목구분(카테고리), 분석·마감, 기초정보(하위 2개)
     이름 · 표시 ON/OFF · 순서(▲▼)를 모두 바꿀 수 있습니다.
   - 품목구분 카테고리는 이름 · 연결 품목군(원료육/완제품/부재료/부자재) · 추가/삭제까지.
   - [기본값 복원]은 누르는 즉시 원래 사이드바 전체로 돌아갑니다.
   - 저장은 미리보기 브라우저 저장소(localStorage)에만 합니다.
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
    dup: "M8.5 8.5h10.5a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1H8.5a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1zM5 15.5H4.5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1H15a1 1 0 0 1 1 1v.5"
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
  function cleanLabel(v) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, 20); }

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
    return out;
  }
  /* 복제할 때 겹치지 않는 고유 ID: 원래 id + _2, _3 ... */
  function nextDupId(base) {
    var used = {};
    function mark(n) { used[n.id] = 1; if (n.kids) n.kids.forEach(mark); }
    draft.forEach(mark);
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

  /* ---------------------------------------------------------------- 사이드바 그리기 */
  function linkEl(n, cls) {
    var a = document.createElement("a");
    a.className = cls;
    a.href = n.href;
    if (n.r) a.setAttribute("data-r", n.r);
    a.innerHTML = svg(ICON[n.ic] || ICON.stock) + "<span>" + E(n.label) + "</span>" +
      (n.r === "cal" ? '<span class="cl-badge" data-cl-badge hidden></span>' : "");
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
  function acctBtn() { return document.querySelector(".erp-nav .acct"); }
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

  function renderNav() {
    var nav = document.querySelector(".erp-nav");
    if (!nav) return;
    var brand = nav.querySelector("a.brand"), acct = nav.querySelector(".acct");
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

  /* ---------------------------------------------------------------- 편집 창 */
  var draft = null, cats = null, err = "";

  function cloneCats() {
    return (window.ERPCats ? ERPCats.list() : []).map(function (c) {
      return { id: c.id, name: c.name, codes: c.codes.slice(), on: c.on };
    });
  }
  function openEditor() {
    draft = model.map(function (n) {
      var o = { id: n.id, k: n.k, ic: n.ic, label: n.label, on: n.on, href: n.href, r: n.r };
      if (n.kids) o.kids = n.kids.map(function (k) { return { id: k.id, k: k.k, ic: k.ic, label: k.label, on: k.on, href: k.href, r: k.r }; });
      return o;
    });
    cats = cloneCats();
    err = "";
    try { if (typeof moreMenu === "function") moreMenu(false); } catch (e) {}
    renderModal();
  }
  function closeEditor() {
    draft = null; cats = null; err = "";
    var m = document.getElementById("modal");
    if (m) m.innerHTML = "";
    var b = document.getElementById("erpNavEditBtn") || document.getElementById("erpCatEdit") || acctBtn();
    if (b && b.focus) b.focus({ preventScroll: true });
  }
  function isOpen() {
    var m = document.getElementById("modal");
    return !!(m && m.querySelector(".v7nav"));
  }
  function orderBtns(i, n, upOn, dnOn) {
    return '<div class="v6-ord">' +
      '<button type="button" data-nav="up" aria-label="위로 이동" title="위로"' + (upOn ? "" : " disabled") + '><svg viewBox="0 0 10 6" aria-hidden="true"><path d="M5 0l5 6H0z" fill="currentColor"/></svg></button>' +
      '<button type="button" data-nav="down" aria-label="아래로 이동" title="아래"' + (dnOn ? "" : " disabled") + '><svg viewBox="0 0 10 6" aria-hidden="true"><path d="M5 6L0 0h10z" fill="currentColor"/></svg></button></div>';
  }
  function onSwitch(on) {
    return '<label class="v6-on" title="왼쪽 메뉴에 보이기"><input type="checkbox" data-nav="on"' + (on ? " checked" : "") +
      '><span class="v6-sw" aria-hidden="true"></span><em>표시</em></label>';
  }
  function groupMoveHtml(t, i, p) {
    var cur = t === "kid" ? String(p) : "";
    var opts = [["", "최상위"]];
    draft.forEach(function (n, idx) { if (n.k === "group") opts.push([String(idx), n.label]); });
    return '<div class="v6-bot v6-dupbot"><span class="v6-lb">그룹 이동</span>' +
      '<select class="v6-movegrp" data-nav="movegrp" aria-label="그룹 이동">' +
      opts.map(function (o) {
        return '<option value="' + o[0] + '"' + (o[0] === cur ? " selected" : "") + ">" + E(o[1]) + "</option>";
      }).join("") + "</select></div>";
  }
  function navRow(t, i, n, p, sib) {
    var dup = !isBuiltinId(n.id);
    var dim = n.on === false || (t === "kid" && p != null && draft[p].on === false);
    var cls = "v6-row v7navrow" + (t === "kid" ? " kid" : "") + (n.k === "group" || n.k === "catgroup" ? " group" : "") +
      (dim ? " off" : "") + (dup ? " dup" : "");
    var tools = n.k === "link"
      ? '<button type="button" class="v6-dup" data-nav="dup" aria-label="이 메뉴 복제" title="이 메뉴 복제">' + svg(ICON.dup) + "</button>"
      : "";
    var tail = dup
      ? '<button type="button" class="v6-del v6-dupdel" data-nav="del" aria-label="복제한 메뉴 삭제" title="삭제">✕</button>'
      : n.k === "group" || n.k === "catgroup"
      ? '<span class="v7grpn">그룹</span>'
      : '<span class="v7pad"></span>';
    return '<div class="' + cls + '" data-t="' + t + '" data-i="' + i + '"' + (p == null ? "" : ' data-p="' + p + '"') + ">" +
      '<div class="v6-top"><span class="v7ic">' + svg(ICON[n.ic] || ICON.stock) + "</span>" +
      '<input type="text" class="v6-name" data-nav="name" maxlength="20" value="' + E(n.label) + '" aria-label="메뉴 이름">' +
      onSwitch(n.on) + orderBtns(i, n, i > 0, i < sib - 1) + tools + tail + "</div>" +
      (dup ? groupMoveHtml(t, i, p) : "") + "</div>";
  }
  function catRow(i, c, p) {
    return '<div class="v6-row v7navrow cat kid' + (draft[p].on && c.on !== false ? "" : " off") + '" data-t="cat" data-i="' + i + '" data-p="' + p + '">' +
      '<div class="v6-top"><span class="v7ic">' + svg(ICON.cat) + "</span>" +
      '<input type="text" class="v6-name" data-nav="name" maxlength="20" value="' + E(c.name) + '" aria-label="카테고리 이름" placeholder="이름">' +
      onSwitch(c.on) + orderBtns(i, c, i > 0, i < cats.length - 1) +
      '<button type="button" class="v6-del" data-nav="del" aria-label="카테고리 삭제" title="삭제">✕</button></div>' +
      '<div class="v6-bot"><span class="v6-lb">연결</span><div class="v6-grp" role="group" aria-label="연결할 품목군">' +
      CHIPS.map(function (g) {
        return '<button type="button" data-nav="grp" data-g="' + g[0] + '" aria-pressed="' + chipOn(g[0], c.codes) + '">' + g[1] + "</button>";
      }).join("") +
      '</div><span class="v6-sum" title="연결된 품목군">' + E(codesName(c.codes)) + "</span></div></div>";
  }
  function codesName(codes) {
    if (isSpec(codes)) return "규격제품";
    return codes && codes.length ? codes.map(function (k) { return GN[k] || k; }).join("+") : "연결 없음";
  }
  function rowsHtml() {
    var h = "";
    draft.forEach(function (n, i) {
      h += navRow("top", i, n, null, draft.length);
      if (n.k === "group") n.kids.forEach(function (k, j) { h += navRow("kid", j, k, i, n.kids.length); });
      if (n.k === "catgroup") cats.forEach(function (c, j) { h += catRow(j, c, i); });
    });
    return h;
  }
  function renderModal() {
    var m = document.getElementById("modal");
    if (!m || !draft) return;
    m.innerHTML = '<div class="sheet modal v6 v7nav"><div class="bd" data-nav="close"></div>' +
      '<div class="panel" role="dialog" aria-modal="true" aria-labelledby="v7navT" tabindex="-1">' +
      '<div class="sh-h"><h2 id="v7navT">사이드바 메뉴 편집<small>왼쪽 메뉴 전체의 이름·순서·표시를 바꿉니다. 재고분류 항목은 연결할 품목군도 고릅니다.</small></h2>' +
      '<button type="button" class="x" data-nav="close" aria-label="닫기">✕</button></div>' +
      '<div class="v7rows">' + rowsHtml() + "</div>" +
      '<button type="button" class="v6-add" data-nav="addcat">+ 재고분류 항목 추가</button>' +
      (err ? '<p class="v6-err" role="alert">' + E(err) + "</p>" : "") +
      '<div class="v6-foot"><button type="button" class="b1" data-nav="reset">기본값 복원</button><span class="v6-grow"></span>' +
      '<button type="button" class="b1" data-nav="cancel">취소</button>' +
      '<button type="button" class="b1 p" data-nav="apply">적용</button></div>' +
      '<p class="v6-note">그룹을 끄면 그 하위 항목도 함께 숨깁니다. 재고분류 항목을 왼쪽 목록에 보이려면 [재고분류] 그룹의 표시를 켜야 합니다. ‘전체’는 항상 맨 위에 고정 표시됩니다. [기본값 복원]은 누르는 즉시 왼쪽 메뉴에 적용됩니다.</p>' +
      "</div></div>";
    var pnl = m.querySelector(".panel");
    if (pnl) pnl.focus({ preventScroll: true });
  }
  function setErr(msg) {
    err = msg || "";
    var m = document.getElementById("modal"), p = m && m.querySelector(".v7nav");
    if (!p) return;
    var old = p.querySelector(".v6-err");
    if (old) old.remove();
    if (!err) return;
    var el = document.createElement("p");
    el.className = "v6-err";
    el.setAttribute("role", "alert");
    el.textContent = err;
    var add = p.querySelector(".v6-add");
    if (add && add.parentNode) add.parentNode.insertBefore(el, add.nextSibling);
  }
  function loc(el) {
    var r = el.closest("[data-t]");
    if (!r) return null;
    var t = r.getAttribute("data-t"), i = Number(r.getAttribute("data-i")), p = r.getAttribute("data-p");
    return { t: t, i: i, p: p == null ? null : Number(p), el: r };
  }
  function listOf(t, p) { return t === "top" ? draft : t === "kid" ? draft[p].kids : cats; }
  function focusRow(t, i, p, what) {
    var sel = '[data-t="' + t + '"][data-i="' + i + '"]' + (p == null ? "" : '[data-p="' + p + '"]');
    var row = document.querySelector("#modal " + sel);
    if (!row) return;
    var el = what === "name" ? row.querySelector(".v6-name") : row.querySelector('[data-nav="' + (what || "name") + '"]');
    if (!el) return;
    el.focus({ preventScroll: true });
    if (what === "name" && el.select) el.select();
  }

  /* ---------------------------------------------------------------- 적용·복원 */
  function applyAll() {
    for (var i = 0; i < draft.length; i++) {
      var n = draft[i];
      if (!cleanLabel(n.label)) return setErr(i + 1 + "번째 메뉴의 이름을 입력하세요.");
      if (n.kids) for (var j = 0; j < n.kids.length; j++) {
        if (!cleanLabel(n.kids[j].label)) return setErr('"' + cleanLabel(n.label) + '"의 ' + (j + 1) + "번째 하위 메뉴 이름을 입력하세요.");
      }
    }
    for (var k = 0; k < cats.length; k++) {
      if (!String(cats[k].name || "").trim()) return setErr("재고분류 " + (k + 1) + "번째 항목의 이름을 입력하세요.");
      if (!cats[k].codes || !cats[k].codes.length) return setErr('"' + cats[k].name + '"의 연결 품목군을 하나 이상 고르세요.');
    }
    /* v19: 왼쪽 목록에 보이려면 재고분류 그룹이 켜져 있어야 합니다(그룹 OFF + 항목 ON 이라는 보이지 않는 상태 방지). */
    if (!cats.length) return setErr("재고분류 항목을 하나 이상 남겨 두세요.");
    var catGrpOn = false, anyCatOn = false;
    draft.forEach(function (n) { if (n.k === "catgroup" && n.on !== false) catGrpOn = true; });
    cats.forEach(function (c) { if (c.on !== false) anyCatOn = true; });
    if (anyCatOn && !catGrpOn) return setErr("왼쪽 목록에 표시할 항목이 켜져 있습니다. '재고분류' 그룹의 표시를 켜거나, 항목 표시를 끄세요.");
    var next = draft.map(function (n) {
      var o = { id: n.id, k: n.k, ic: n.ic, label: cleanLabel(n.label), on: n.on !== false };
      if (n.href) o.href = n.href;
      if (n.r) o.r = n.r;
      if (n.kids) o.kids = n.kids.map(function (x) { return { id: x.id, k: x.k, ic: x.ic, label: cleanLabel(x.label), on: x.on !== false, href: x.href, r: x.r }; });
      return o;
    });
    model = next;
    save(model);
    if (window.ERPCats && ERPCats.set) {
      ERPCats.set(cats.map(function (c) { return { id: c.id, name: c.name, codes: c.codes.slice(), on: c.on }; }));
    }
    draft = null; cats = null; err = "";
    var m = document.getElementById("modal");
    if (m) m.innerHTML = "";
    renderNav();
    if (typeof renderPage === "function") renderPage();
    if (typeof toast === "function") toast("사이드바 메뉴를 저장했습니다.");
  }

  function restoreDefaults() {
    model = defaults();
    try { localStorage.removeItem(KEY); } catch (e) {}
    if (window.ERPCats && ERPCats.reset) ERPCats.reset();
    if (draft) {
      draft = model.map(function (n) {
        var o = { id: n.id, k: n.k, ic: n.ic, label: n.label, on: n.on, href: n.href, r: n.r };
        if (n.kids) o.kids = n.kids.map(function (k) { return { id: k.id, k: k.k, ic: k.ic, label: k.label, on: k.on, href: k.href, r: k.r }; });
        return o;
      });
      cats = cloneCats();
      err = "";
      renderModal();
    }
    renderNav();
    if (typeof renderPage === "function") renderPage();
    if (typeof toast === "function") toast("사이드바를 기본값으로 되돌렸습니다.");
  }

  function addCat() {
    var used = {};
    cats.forEach(function (c) { used[c.id] = 1; });
    var id;
    do { id = "c" + Math.random().toString(36).slice(2, 7); } while (used[id]);
    cats.push({ id: id, name: "새 분류", codes: [], on: true });
    err = "";
    renderModal();
    var p = 0;
    draft.forEach(function (n, i) { if (n.k === "catgroup") p = i; });
    focusRow("cat", cats.length - 1, p, "name");
  }

  /* ---------------------------------------------------------------- 이벤트 */
  document.addEventListener("click", function (ev) {
    var el = ev.target.closest("[data-nav]");
    if (!el) return;
    var act = el.getAttribute("data-nav");
    if (act === "acctmenu") {
      ev.preventDefault();
      if (acctPop) closeAcctPop(); else openAcctPop();
      return;
    }
    if (act === "acctsettings") { closeAcctPop(); return; }
    if (act === "open") {
      ev.preventDefault();
      closeAcctPop();
      try { if (typeof moreMenu === "function") moreMenu(false); } catch (e) {}
      openEditor();
      return;
    }
    if (!draft) return;
    if (act === "close" || act === "cancel") { ev.preventDefault(); closeEditor(); return; }
    if (act === "apply") { ev.preventDefault(); applyAll(); return; }
    if (act === "reset") { ev.preventDefault(); restoreDefaults(); return; }
    if (act === "addcat") { ev.preventDefault(); addCat(); return; }
    var l = loc(el);
    if (!l) return;
    if (act === "dup") {
      ev.preventDefault();
      var srcArr = listOf(l.t, l.p), src = srcArr[l.i];
      if (!src || src.k !== "link") return;
      var cp = { id: nextDupId(src.id), k: "link", ic: src.ic, label: src.label, on: src.on !== false, href: src.href, r: src.r };
      srcArr.splice(l.i + 1, 0, cp);
      err = "";
      renderModal();
      focusRow(l.t, l.i + 1, l.t === "kid" ? l.p : null, "name");
      return;
    }
    if (act === "grp") {
      var c = cats[l.i], g = el.getAttribute("data-g");
      c.codes = toggleChip(c.codes, g);
      l.el.querySelectorAll(".v6-grp button").forEach(function (b) {
        b.setAttribute("aria-pressed", String(chipOn(b.getAttribute("data-g"), c.codes)));
      });
      var sum = l.el.querySelector(".v6-sum");
      if (sum) sum.textContent = codesName(c.codes);
      if (err) setErr("");
      return;
    }
    if (act === "up" || act === "down") {
      ev.preventDefault();
      var arr = listOf(l.t, l.p), i = l.i, j = act === "up" ? i - 1 : i + 1;
      if (j < 0 || j >= arr.length) return;
      var tmp = arr[j]; arr[j] = arr[i]; arr[i] = tmp;
      renderModal();
      focusRow(l.t, j, l.p, act);
      return;
    }
    if (act === "del") {
      ev.preventDefault();
      if (l.t === "cat") {
        cats.splice(l.i, 1);
        err = "";
        renderModal();
        focusRow("cat", Math.min(l.i, cats.length - 1), l.p, "del");
        return;
      }
      var delArr = listOf(l.t, l.p), gone = delArr[l.i];
      if (!gone || isBuiltinId(gone.id)) return;
      delArr.splice(l.i, 1);
      err = "";
      renderModal();
      focusRow(l.t, Math.min(l.i, delArr.length - 1), l.t === "kid" ? l.p : null, "del");
    }
  });

  document.addEventListener("input", function (ev) {
    var el = ev.target.closest('#modal [data-nav="name"]');
    if (!el || !draft) return;
    var l = loc(el);
    if (!l) return;
    var v = el.value;
    if (l.t === "cat") cats[l.i].name = v;
    else if (l.t === "top") draft[l.i].label = v;
    else draft[l.p].kids[l.i].label = v;
  });

  document.addEventListener("change", function (ev) {
    var mv = ev.target.closest('#modal [data-nav="movegrp"]');
    if (mv && draft) {
      var ml = loc(mv);
      if (!ml) return;
      var movArr = listOf(ml.t, ml.p), movNode = movArr[ml.i];
      if (!movNode || isBuiltinId(movNode.id)) return;
      var mto = mv.value === "" ? null : draft[Number(mv.value)];
      if (mto && mto.k !== "group") return;
      if (mto && ml.t === "kid" && draft[ml.p] === mto) return;
      movArr.splice(ml.i, 1);
      err = "";
      if (mto) {
        if (!mto.kids) mto.kids = [];
        mto.kids.push(movNode);
        renderModal();
        focusRow("kid", mto.kids.length - 1, draft.indexOf(mto), "name");
      } else {
        draft.push(movNode);
        renderModal();
        focusRow("top", draft.length - 1, null, "name");
      }
      return;
    }
    var el = ev.target.closest('#modal [data-nav="on"]');
    if (!el || !draft) return;
    var l = loc(el);
    if (!l) return;
    var on = !!el.checked;
    if (l.t === "cat") cats[l.i].on = on;
    else if (l.t === "top") draft[l.i].on = on;
    else draft[l.p].kids[l.i].on = on;
    renderModal();
    focusRow(l.t, l.i, l.t === "top" ? null : l.p, "on");
  });

  /* 하단 톱니바퀴 팝오버: 바깥 클릭·Escape 로 닫기.
     재고현황·입출고내역 표 행 클릭은 erp-v7.js 가 캡처 단계에서 전파를 멈추므로,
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
    if (acctPop && !isOpen()) {
      ev.preventDefault();
      ev.stopPropagation();
      var b = acctBtn();
      closeAcctPop();
      if (b && b.focus) b.focus({ preventScroll: true });
      return;
    }
    if (!isOpen()) return;
    ev.preventDefault();
    ev.stopPropagation();
    closeEditor();
  }, true);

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
    defaults: defaults
  };
})();
