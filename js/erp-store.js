/* 보관방법 '확인요망' 일괄 지정 + 자료 등록 잠금 안내 (2026-12-28, opening1228)
   - 로트 필드 s가 'N'인 완제품·부재료·부자재를 품목별로 묶어 한 번에 냉동·냉장·실온으로 지정합니다.
     고른 값은 그 로트와 품목(기본 보관방법)에 함께 저장합니다.
   - 잠금은 DB(public.erp_write_lock)가 실제로 막고, 여기서는 안내 띠만 보여 줍니다. */
(function () {
  "use strict";
  var S = null, lockOn = false;

  function groups() {
    var m = new Map();
    st.lots.forEach(function (L) {
      if (L._missing || catOf(L) === "M" || storeOf(L) !== "N" || totOf(L.id) <= 1e-9) return;
      var k = L.it || "n:" + catOf(L) + "|" + L.n;
      if (!m.has(k)) m.set(k, { k: k, it: st.items.get(L.it) || null, n: L.n, c: catOf(L), v: L.v || "", lots: [] });
      m.get(k).lots.push(L);
    });
    return Array.from(m.values()).sort(function (a, b) { return a.c === b.c ? a.n.localeCompare(b.n, "ko") : a.c < b.c ? -1 : 1; });
  }
  function shown() {
    return groups().filter(function (g) { return (!S.c || g.c === S.c) && qMatch([g.n, g.v, g.it && g.it.code], S.q); });
  }
  function button() {
    var n = groups().length;
    return n ? '<button type="button" class="btn store-btn needs-write" data-store="open">보관방법 확인요망 ' + n + "개 지정</button>" : "";
  }
  function sync() {
    document.querySelectorAll("[data-store-slot]").forEach(function (el) { var h = button(); if (el.innerHTML !== h) el.innerHTML = h; });
  }
  function listHtml() {
    var a = shown();
    return a.length ? a.map(function (g) {
      return '<label class="store-row"><input type="checkbox" data-store-k="' + esc(g.k) + '"' + (S.sel.has(g.k) ? " checked" : "") + "><span><b>" + esc(g.n) + "</b><small>" +
        esc([CATN[g.c], g.it && g.it.code, g.v, "로트 " + g.lots.length + "개"].filter(Boolean).join(" · ")) + "</small></span></label>";
    }).join("") : '<div class="empty">지정할 품목이 없습니다.</div>';
  }
  function paint() {
    var a = shown(), n = a.filter(function (g) { return S.sel.has(g.k); }).length;
    document.querySelector("#storeList").innerHTML = listHtml();
    document.querySelector("#storeCount").textContent = n + "개 선택";
    document.querySelector("#storeAll").checked = !!a.length && n === a.length;
    document.querySelectorAll("[data-store-w]").forEach(function (b) { b.disabled = !n || S.busy; });
    document.querySelectorAll("[data-store-c]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.storeC === S.c)); });
  }
  function open() {
    if (st.canWrite === false) return toast("보기 전용 권한이라 수정할 수 없습니다.");
    S = { q: "", c: "", sel: new Set(), busy: false };
    document.querySelector("#pop").innerHTML =
      '<div class="sheet modal fp store"><div class="bd" data-store="close"></div><div class="panel" role="dialog" aria-modal="true" aria-label="보관방법 지정">' +
      '<div class="sh-h"><h2>보관방법 지정<small>고른 품목과 그 재고에 함께 저장합니다</small></h2><button type="button" class="x" data-store="close" aria-label="닫기">✕</button></div>' +
      '<div class="store-tools"><input type="search" id="storeQ" placeholder="품목명, 코드, 업체 검색" aria-label="품목 검색"><div class="seg2 io-seg" role="group" aria-label="구분">' +
      [["", "전체"], ["P", "완제품"], ["S", "부재료"], ["K", "부자재"]].map(function (o) { return '<button type="button" data-store-c="' + o[0] + '">' + o[1] + "</button>"; }).join("") + "</div></div>" +
      '<label class="store-row all"><input type="checkbox" id="storeAll"><span><b>보이는 품목 모두 선택</b></span></label><div id="storeList" class="store-list"></div>' +
      '<p id="storeErr" class="io-err" role="alert" hidden></p>' +
      '<div class="row io-foot"><span id="storeCount" class="grow" aria-live="polite"></span>' +
      ["F", "R", "A"].map(function (w) { return '<button type="button" class="btn" data-store-w="' + w + '">' + WHN[w] + "</button>"; }).join("") + "</div></div></div>";
    paint();
  }
  function close() { S = null; document.querySelector("#pop").innerHTML = ""; }
  async function save(w) {
    if (!S || S.busy) return;
    var pick = shown().filter(function (g) { return S.sel.has(g.k); });
    if (!pick.length) return;
    var lots = new Map(), items = new Map(), mine = S;
    function put(m, d, id, v) { if (!m.has(d)) m.set(d, {}); m.get(d)[id] = v; }
    pick.forEach(function (g) {
      g.lots.forEach(function (L) { put(lots, L._doc, L.id, { s: w }); });
      if (g.it && !g.it.w) put(items, g.it._doc, g.it.id, { w: w });
    });
    S.busy = true; paint();
    var err = document.querySelector("#storeErr"); err.hidden = true;
    try {
      for (var x of items) { await st.db.doc("items/" + x[0]).update({ items: x[1] }); merge(st.itemDocs, x[0], "items", x[1]); }
      for (var y of lots) { await st.db.doc("lots/" + y[0]).update({ lots: y[1] }); merge(st.lotDocs, y[0], "lots", y[1]); }
      toast(pick.length + "개 품목을 " + WHN[w] + "으로 지정했습니다");
      mine.sel.clear();
    } catch (e) { err.textContent = errMsg(e); err.hidden = false; }
    mine.busy = false;
    recompute(); refresh();
    if (S === mine) { if (groups().length) paint(); else close(); }
  }
  function merge(docs, id, field, patch) {
    var d = docs.get(id) || {}, m = Object.assign({}, d[field]);
    for (var k in patch) m[k] = Object.assign({}, m[k], patch[k]);
    docs.set(id, Object.assign({}, d, { [field]: m }));
  }

  document.addEventListener("click", function (ev) {
    var el = ev.target.closest && ev.target.closest("[data-store],[data-store-w],[data-store-c]");
    if (!el) return;
    if (el.dataset.store === "open") return open();
    if (!S) return;
    if (el.dataset.store === "close") return close();
    if (el.dataset.storeW) return void save(el.dataset.storeW);
    if (el.dataset.storeC !== undefined) { S.c = el.dataset.storeC; paint(); }
  });
  document.addEventListener("input", function (ev) { if (S && ev.target.id === "storeQ") { S.q = ev.target.value; paint(); } });
  document.addEventListener("change", function (ev) {
    if (!S || !ev.target.matches) return;
    if (ev.target.id === "storeAll") { var on = ev.target.checked; shown().forEach(function (g) { if (on) S.sel.add(g.k); else S.sel.delete(g.k); }); paint(); }
    else if (ev.target.matches("[data-store-k]")) { var k = ev.target.dataset.storeK; if (ev.target.checked) S.sel.add(k); else S.sel.delete(k); paint(); }
  });

  /* ---------- 잠금 안내 ---------- */
  async function checkLock() {
    if (!st.db || !st.db.writeLock) return;
    var r = await st.db.writeLock();
    if (!r) return;
    lockOn = !!r.locked;
    var b = document.querySelector("#erpLock");
    if (!lockOn) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("div"); b.id = "erpLock"; b.setAttribute("role", "status"); document.body.appendChild(b); }
    b.textContent = "자료 등록 잠김 · 잠금을 풀기 전에는 저장되지 않습니다";
  }
  setInterval(checkLock, 60000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) checkLock(); });

  window.ERPStore = { button: button, sync: sync, open: open, checkLock: checkLock, locked: function () { return lockOn; } };
})();
