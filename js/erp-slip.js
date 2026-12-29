/* 여러 줄 입력 (2026-12-29, slip1229): 입고·출고·이동·조정 화면
   - PC(760px 이상): 왼쪽 목록 + 오른쪽 한 줄 한 품목 표. 검색 → Enter → 수량 → Enter로 이어서 적습니다.
   - 휴대폰: 목록에서 고르고 수량만 담은 뒤, 확인 화면에서 한 번에 등록합니다.
   - 줄은 등록 화면 상태(st.ui.entry)의 rows에 있고, 새로고침해도 남도록 이 브라우저에 그날만 보관합니다.
   - 저장은 기존 commitInventory 한 번으로 합니다. 한 줄이라도 틀리면 아무것도 저장하지 않습니다.
   - 같이 등록한 전표는 slipId가 같고, 오늘 등록내역에서 한 번에 취소합니다. */
(function () {
  "use strict";
  var S = function (v) { return String(v == null ? "" : v).trim(); };
  var TITLE = { in: "입고", out: "출고", thaw: "이동", refreeze: "이동", adj: "조정" };
  var ACT = { in: "입고", out: "출고", thaw: "해동", refreeze: "재냉동", adj: "조정" };
  var SUB = { in: "들어온 품목을 이어서 적고 한 번에 등록합니다", out: "왼쪽에서 누르거나 품목명을 적어 이어서 입력합니다", thaw: "원료육을 냉동고와 냉장고 사이에서 옮깁니다", refreeze: "원료육을 냉동고와 냉장고 사이에서 옮깁니다", adj: "실제 수량을 적으면 장부와의 차이만 바로잡습니다" };
  var DAY = { in: "입고일", out: "출고일", thaw: "이동일", refreeze: "이동일", adj: "실사일" };
  var MAX = 80;
  var sug = { list: [], i: 0 };

  function E() {
    var e = st.ui.entry;
    if (!e.rows) { e.rows = []; e.step = 1; e.tried = false; e.restored = false; e.fcat = ""; }
    if (!e.restored) { e.restored = true; restore(e); }
    return e;
  }
  function moving(e) { return e.mode === "thaw" || e.mode === "refreeze"; }
  function qf(e) { return e.mode === "adj" ? "a" : "q"; }
  function first(e) { return e.mode === "in" ? "e" : qf(e); }

  /* ---------- 이 브라우저에 적던 줄 보관 (그날만) ---------- */
  function key(mode) { return "erp.slip.v1." + ((st.db && st.db.inventoryUserId && st.db.inventoryUserId()) || st.me || "local") + "." + mode; }
  function keep(e) {
    try {
      if (e.rows.length) localStorage.setItem(key(e.mode), JSON.stringify({ day: todayStr(), rows: e.rows, date: e.date, to: e.to, pr: e.pr, nt: e.nt }));
      else localStorage.removeItem(key(e.mode));
    } catch (x) { /* 보관하지 못해도 입력은 계속됩니다. */ }
  }
  function restore(e) {
    if (e.rows.length) return;
    try {
      var x = JSON.parse(localStorage.getItem(key(e.mode)) || "null");
      if (!x || x.day !== todayStr() || !Array.isArray(x.rows) || !x.rows.length) return;
      e.rows = x.rows; e.date = x.date || e.date; e.to = x.to || ""; e.pr = x.pr || ""; e.nt = x.nt || "";
    } catch (err) { /* 읽지 못하면 빈 화면에서 시작합니다. */ }
  }
  function clear(mode) { try { localStorage.removeItem(key(mode)); } catch (x) { /* 무시 */ } }

  /* ---------- 고를 수 있는 것: 입고는 품목, 나머지는 로트와 창고 ---------- */
  function lotOf(r) { return st.lots.get(r.l); }
  function live(L, w) { return qtyDelta3(catOf(L) === "M" ? stockOf(L.id)[w] : totOf(L.id)); }
  function hay(L) { var it = st.items.get(L.it); return [L.n, L.v, L.b, L.o, it && it.code, (L.o || "") + L.n, (L.b || "") + L.n, (L.v || "") + L.n]; }
  function pos(e, q, cat) {
    var out = [], g = cat ? (window.erpCatCodes && erpCatCodes(cat)) || [cat] : null, zero = e.mode === "adj" && !!S(q);
    st.lots.forEach(function (L) {
      var c = catOf(L);
      if (L._missing || (g && g.indexOf(c) < 0) || (moving(e) && c !== "M") || !qMatch(hay(L), q)) return;
      (c !== "M" ? [storeOf(L)] : e.mode === "thaw" ? ["F"] : e.mode === "refreeze" ? ["R"] : ["F", "R"]).forEach(function (w) {
        var n = live(L, w);
        if (n > 1e-9 || zero || (e.mode === "adj" && n < -1e-9)) out.push({ k: L.id + "|" + w, L: L, w: w, q: n, x: e.mode === "out" && expOutBlocked(L, e.date) });
      });
    });
    return out.sort(function (a, b) {
      if (a.x !== b.x) return a.x ? 1 : -1;
      var p = a.L.e || "9999", r = b.L.e || "9999";
      return p < r ? -1 : p > r ? 1 : a.L.n === b.L.n ? (a.w < b.w ? -1 : 1) : a.L.n < b.L.n ? -1 : 1;
    });
  }
  function find(e, q, cat) {
    if (e.mode !== "in") { var a = pos(e, q, cat); return { list: a.slice(0, MAX), total: a.length }; }
    var r = itemSearch(q, MAX, cat ? (window.erpCatCodes && erpCatCodes(cat)) || [cat] : null);
    return { list: r.list.map(function (it) { return { k: it.id, it: it }; }), total: r.total, recent: r.recent };
  }
  function kin(L) { return L.it || [catOf(L), L.n, L.o, L.v, L.b].join("|"); }
  function rowKey(e, r) { return e.mode === "in" ? r.i : r.l + "|" + r.w; }
  function others(e, r) {
    var L = lotOf(r); if (!L) return [];
    return pos(e, "", "").filter(function (p) { return !p.x && kin(p.L) === kin(L); });
  }
  function next(e, r) {
    var used = e.rows.map(function (y) { return rowKey(e, y); });
    var a = others(e, r).filter(function (p) { return used.indexOf(p.k) < 0; });
    return a.find(function (p) { return p.w === r.w; }) || a[0]; /* 같은 창고의 로트를 먼저 씁니다 */
  }

  /* ---------- 값과 검사 ---------- */
  function info(e, r) {
    if (e.mode === "in") { var it = st.items.get(r.i); return { it: it, x: it, c: it ? it.c : "", u: it ? itemUnit(it) : "", cur: 0, spec: it ? packSpec(it, itemUnit(it)) : { box: 0, kg: 0 } }; }
    var L = lotOf(r); if (!L || L._missing) return { x: null, u: "", cur: 0, spec: { box: 0, kg: 0 } };
    return { L: L, x: L, c: catOf(L), u: unitOf(L), cur: e.mode === "adj" ? qtyDelta3(stockOnDate(L, e.date || inventoryToday(), r.w)) : live(L, r.w), spec: packSpec(L, unitOf(L)) };
  }
  /* 팩 품목은 '3박스+2'처럼 적을 수 있습니다. */
  function num(raw, spec) {
    var s = S(raw); if (!s) return null;
    if (spec && spec.box) s = s.replace(/(\d+)\s*박스\s*(?=\d)/g, "$1박스+").replace(/(\d+)\s*박스/g, function (_, n) { return "(" + n + "*" + spec.box + ")"; });
    var v = exactInput(s, 3);
    return v == null || !Number.isFinite(v) ? NaN : v;
  }
  function qty(e, r, z) { return num(r[qf(e)], z.spec); }
  function pdate(raw, from) {
    var s = S(raw), r = parseDateTxt(s);
    if (r.empty) return ""; if (r.err) return null;
    var hasYear = /^\d{5,}$/.test(s) || s.split(/[^\d]+/).filter(Boolean).length > 2;
    if (from && !hasYear && r.iso < from) { r = parseDateTxt((Number(r.iso.slice(0, 4)) + 1) + r.iso.slice(4)); if (r.err) return null; }
    return r.iso;
  }
  function issue(e, r, plan) {
    var z = info(e, r), v = qty(e, r, z), f = qf(e);
    if (!z.x) return [f, "품목이나 로트를 찾을 수 없습니다. 이 줄을 지우고 다시 고르세요."];
    if (e.mode === "in") {
      if (z.c === "U" || z.it.off) return ["q", "입고할 수 없는 품목입니다. 품목관리에서 구분과 사용 여부를 확인하세요."];
      var m = pdate(r.m), x = pdate(r.e, e.date);
      if (x === null) return ["e", "소비기한을 확인하세요. 예: 11/20, 1120, 271120"];
      if (m === null) return ["m", "제조일을 확인하세요. 예: 11/20, 1120, 261120"];
      var bad = lotDateIssue(z.c, e.date, m, x);
      if (bad) return [bad[0] === "m" ? "m" : "e", bad[1]];
    } else if (z.L.i && e.date < z.L.i) return [f, "날짜가 로트 입고일(" + z.L.i + ")보다 빠릅니다."];
    if (v === null) return [f, e.mode === "adj" ? "실제 수량을 적어 주세요." : "수량을 적어 주세요."];
    if (!(e.mode === "adj" ? v >= 0 : v > 0)) return [f, "수량을 확인하세요. 27.2*4처럼 계산식도 됩니다."];
    var pk = packCountError(v, z.u); if (pk) return [f, pk];
    if (e.mode === "in") {
      var p = S(r.p) ? exactInput(r.p, 6) : null;
      return p != null && !(p >= 0) || Number.isNaN(p) ? ["p", "단가를 숫자로 적어 주세요."] : null;
    }
    if (e.mode === "adj") {
      var d = qtyDelta3(v - z.cur);
      if (!d) return ["a", "장부와 같아 조정할 것이 없습니다. 이 줄을 지우세요."];
      if (packCountError(d, z.u)) return ["a", "장부에 소수점 팩 수량이 있습니다. 기존 내역을 확인하세요."];
      if (!S(r.y)) return ["y", "조정 사유를 적어 주세요."];
      var w = d < 0 ? withdrawalIssue(z.L, r.w, e.date, -d) : "";
      return w ? ["a", w] : null;
    }
    if (e.mode === "out" && expOutBlocked(z.L, e.date)) return ["q", expOutReason(z.L)];
    if (v > z.cur + 1e-9) return ["q", z.cur > 1e-9 ? "재고가 모자랍니다. " + (z.c === "M" ? ROOM[r.w] + "에 " : "") + fq(z.cur, z.u) + " 있습니다." : whEmptyReason(r.w), qtyDelta3(v - z.cur)];
    var h = withdrawalIssue(z.L, r.w, e.date, v, plan, !!plan);
    return h ? ["q", h] : null;
  }
  function issues(e) { var plan = new Map(), m = new Map(); e.rows.forEach(function (r) { var x = issue(e, r, plan); if (x) m.set(r.id, x); }); return m; }
  function dayIssue(e) {
    if (!/^\d{4}-\d\d-\d\d$/.test(e.date || "")) return DAY[e.mode] + "을 적어 주세요.";
    return futureInventoryDate(e.date) || (locked(e.date) ? ymLabel(ymOf(e.date)) + "은 마감된 달입니다." : "");
  }

  /* ---------- 줄 추가·삭제 ---------- */
  function blank(e, p) { return { id: uid("s"), i: p.it ? p.it.id : "", l: p.L ? p.L.id : "", w: p.it ? itemWh(p.it) : p.w, q: "", box: "", e: "", m: "", p: "", a: "", y: "" }; }
  function frozen(e) { return e.busy || st.entrySaving || e.saveUncertain; }
  function pick(k) {
    var e = E(); if (frozen(e)) return toast(e.saveUncertain ? "저장 결과를 먼저 확인해 주세요." : "등록 처리 중입니다.");
    var p;
    if (e.mode === "in") { var it = st.items.get(k); if (!it || it.c === "U") return; p = { it: it }; }
    else {
      var a = k.split("|"), L = st.lots.get(a[0]); if (!L || L._missing) return;
      p = { L: L, w: catOf(L) === "M" ? a[1] : storeOf(L) };
      if (e.mode === "out" && expOutBlocked(L, e.date)) { toast(expOutReason(L)); return openDisposal(L.id, { date: e.date, wh: p.w }); }
      var old = e.rows.find(function (r) { return r.l === p.L.id && r.w === p.w; });
      if (old) { if (PC_W()) { render(); focus(old.id, qf(e)); toast("이미 적은 로트입니다. 수량을 고치세요."); } else openSheet(Object.assign({}, old)); return; }
      if (e.mode !== "adj" && !(live(L, p.w) > 1e-9)) return toast(whEmptyReason(p.w));
    }
    var r = blank(e, p);
    if (!PC_W()) return openSheet(r);
    e.rows.push(r); e.err = ""; e.sq = ""; keep(e); render(); focus(r.id, first(e));
  }
  function focus(id, f) {
    var x = document.getElementById(id + "-" + f); if (!x) return;
    try { x.focus({ preventScroll: true }); if (x.select) x.select(); x.scrollIntoView({ block: "nearest" }); } catch (err) { /* 무시 */ }
  }

  /* ---------- 등록 ---------- */
  function sig(e) { return JSON.stringify([e.mode, e.date, S(e.to), S(e.pr), S(e.nt), e.rows.map(function (r) { return [r.i, r.l, r.w, S(r.q), S(r.e), S(r.m), S(r.p), S(r.a), S(r.y)]; })]); }
  function build(e) {
    var by = st.me || "", at = new Date().toISOString(), id = uid("slip"), recs = [], lots = new Map(), made = new Map(), nt = S(e.nt);
    var put = function (doc, lid, rec) { if (!lots.has(doc)) lots.set(doc, {}); var m = lots.get(doc); m[lid] = Object.assign(m[lid] || {}, rec); };
    e.rows.forEach(function (r) {
      var z = info(e, r), v = qty(e, r, z), base = { d: e.date, to: "", pr: "", nt: nt, by: by, at: at, slipId: id };
      if (e.mode === "in") {
        var it = z.it, c = it.c, w = c === "M" ? (r.w === "R" ? "R" : "F") : itemWh(it), p = S(r.p) ? exactInput(r.p, 6) : null;
        var k = { it: it.id, p: p, c: c, t: c === "M" ? it.t || "" : "", n: S(it.n), o: S(it.o), v: S(it.v), b: S(it.b), i: e.date, e: pdate(r.e, e.date) || "", m: pdate(r.m) || "", u: z.u };
        var L = findLot(k), same = JSON.stringify(k), lid = L ? L.id : p == null ? null : made.get(same);
        if (L) { var up = {}; if (c !== "M" && w !== "N" && storeOf(L) !== w) up.s = w; if (!L.it) up.it = it.id; if (Object.keys(up).length) put(L._doc, L.id, up); }
        else if (!lid) {
          lid = uid("L");
          var rec = { c: c, t: k.t, n: k.n, o: k.o, v: k.v, b: k.b, i: k.i, e: k.e, u: k.u, p: p, it: it.id, src: "등록", by: by, at: at };
          if (k.m) rec.m = k.m; if (c !== "M") rec.s = w; if (z.spec.box) rec.packBox = z.spec.box; if (z.spec.kg) rec.packKg = z.spec.kg;
          put(ymOf(todayStr()), lid, rec); if (p != null) made.set(same, lid);
        }
        recs.push(Object.assign(base, { _id: uid("t"), l: lid, w: w, q: v, k: "입고", unitPrice: p }));
      } else if (e.mode === "out") recs.push(Object.assign(base, { _id: uid("t"), l: r.l, w: r.w, q: -v, k: "출고", to: S(e.to), pr: S(e.pr) }));
      else if (e.mode === "adj") recs.push(Object.assign(base, { _id: uid("t"), l: r.l, w: r.w, q: qtyDelta3(v - z.cur), k: "조정", adjFrom: z.cur, adjBasis: "day-end", nt: S(r.y) + (nt ? " · " + nt : "") }));
      else {
        var from = e.mode === "thaw" ? "F" : "R", to = from === "F" ? "R" : "F", dir = from + to, a = uid("t"), b = uid("t");
        recs.push(Object.assign({}, base, { _id: a, lk: b, dir: dir, l: r.l, w: from, q: -v, k: "이동출고", to: ROOM[to] }));
        recs.push(Object.assign({}, base, { _id: b, lk: a, dir: dir, l: r.l, w: to, q: v, k: "이동입고", to: ROOM[from] }));
      }
    });
    return inventoryPatches(recs, lots);
  }
  async function save() {
    var e = E(); if (e.busy || st.entrySaving || !e.rows.length) return;
    if (!st.db || !st.seen.lots || !st.seen.led || st.conn === "none") return stop(e, "최신 재고가 연결되지 않았습니다. 다시 확인한 뒤 등록하세요.");
    var scope = "slip:" + e.mode, s = sig(e), again = pendingInventory(scope, s), patches = null, n = e.rows.length, msg = n + "건을 " + ACT[e.mode] + " 등록했습니다";
    if (!again) {
      e.tried = true;
      var d = dayIssue(e); if (d) return stop(e, d, "slDate");
      if (e.mode === "out" && !S(e.to)) return stop(e, "출고처를 적어 주세요.", "slTo");
      var bad = issues(e);
      if (bad.size) { var r = e.rows.find(function (x) { return bad.has(x.id); }); stop(e, "고칠 줄이 " + bad.size + "개 있어 아무것도 등록하지 않았습니다."); if (PC_W()) focus(r.id, bad.get(r.id)[0]); return; }
      patches = build(e);
    }
    e.busy = st.entrySaving = true; e.err = ""; render();
    try {
      toast(await commitInventory(scope, s, patches, msg));
      e.rows = []; e.nt = ""; e.tried = false; e.saveUncertain = false; e.step = 1; e.sq = "";
      e.savedDefaults = { date: e.date, to: S(e.to), pr: S(e.pr) };
    } catch (x) { e.saveUncertain = !!(x && x.code === "entry_retry_pending"); e.err = errMsg(x); toast(e.err); }
    e.busy = st.entrySaving = false; keep(e);
    if (st.ui.route === "entry") { render(); if (!e.rows.length) { if (PC_W()) { var add = $("#slAdd"); if (add) add.focus(); } else window.scrollTo(0, 0); } } else refresh();
  }
  function stop(e, msg, id) { e.err = msg; render(); toast(msg); var x = id && document.getElementById(id); if (x) x.focus(); }

  /* ---------- 같이 등록한 것 한 번에 취소 ---------- */
  function slips() {
    var m = new Map();
    todayRows().forEach(function (t) { if (t.slipId) { if (!m.has(t.slipId)) m.set(t.slipId, []); m.get(t.slipId).push(t); } });
    st.txs.forEach(function (t) { if (!t.vd && t.k === "이동출고" && m.has(t.slipId)) m.get(t.slipId).push(t); });
    return m;
  }
  function slipsHtml() {
    var h = ""; slips().forEach(function (a, id) {
      var n = a.filter(function (t) { return t.k !== "이동출고"; }); if (n.length < 2) return;
      var t = n[0], names = n.map(function (x) { return (st.lots.get(x.l) || {}).n || ""; });
      h += '<div class="sl-batch"><div><b>' + esc(kindOf(t)) + " " + n.length + "건" + (t.k === "출고" && t.to ? " · " + esc(t.to) : "") + "</b><small>" + esc(new Date(t.at).toTimeString().slice(0, 5)) + " · " + esc(names.slice(0, 3).join(", ") + (names.length > 3 ? " 외 " + (names.length - 3) : "")) + '</small></div><button type="button" class="b1 needs-write" data-sl="undo" data-v="' + esc(id) + '">전체 취소</button></div>';
    });
    return h ? '<h2 class="sec">같이 등록한 것</h2>' + h + '<h2 class="sec">전체 기록</h2>' : "";
  }
  async function undo(id) {
    if (st.canWrite === false) return;
    var check = function () {
      var a = slips().get(id) || [], bad = a.map(function (t) { return cancellationPlan(t.id).error; }).find(Boolean);
      return { a: a, bad: a.length ? bad : "이미 취소한 기록입니다." };
    }, c = check();
    if (c.bad) return toast(c.bad);
    var n = c.a.filter(function (t) { return t.k !== "이동출고"; }).length;
    var why = await ask("같이 등록한 것을 모두 취소할까요?", n + "건을 모두 취소합니다.<br>취소한 기록은 재고에서 빠지고 내역에는 남습니다.", "취소 사유 (선택)", "전체 취소");
    if (why == null) return;
    c = check(); if (c.bad) return toast(c.bad);
    var vd = { by: st.me || "", at: new Date().toISOString(), why: S(why) }, docs = new Map();
    c.a.forEach(function (t) { if (!docs.has(t._doc)) docs.set(t._doc, {}); docs.get(t._doc)[t.id] = { vd: t.lk ? Object.assign({ pairedId: t.lk }, vd) : vd }; });
    var patches = Array.from(docs).map(function (x) { return { coll: "ledger", id: x[0], patch: { tx: x[1] } }; });
    try {
      var msg = await commitInventory("cancel", "slip:" + id, patches, n + "건을 취소했습니다");
      patches.forEach(function (p) {
        var doc = st.ledDocs.get(p.id); if (!doc) return; var tx = Object.assign({}, doc.tx);
        Object.keys(p.patch.tx).forEach(function (k) { if (tx[k]) tx[k] = Object.assign({}, tx[k], p.patch.tx[k]); });
        st.ledDocs.set(p.id, Object.assign({}, doc, { tx: tx }));
      });
      toast(msg); recompute(); refresh();
    } catch (x) { toast(errMsg(x)); }
  }

  /* ---------- 화면 조각 ---------- */
  function place(x, w, c) { return '<span class="whp ' + esc(w) + '">' + esc(whName(w, c)) + "</span>"; }
  function desc(x) { return [x.o, x.v, x.b].map(S).filter(Boolean).join(" · "); }
  function opt(e, p, on, done) {
    var x = p.it || p.L, c = p.it ? x.c : catOf(x), u = p.it ? itemUnit(x) : unitOf(x), w = p.it ? itemWh(x) : p.w;
    var small = p.it ? itemDesc(x) || CATN[c] : [desc(x), x.e ? "소비 " + fd(x.e) : "", p.x ? "기한 지남, 누르면 폐기 처리" : ""].filter(Boolean).join(" · ");
    return '<button type="button" class="sl-li' + (on ? " on" : "") + (p.x ? " ex" : "") + '" data-sl="pick" data-v="' + esc(p.k) + '">' + chipOf(x) + "<span><b>" + esc(x.n) + "</b><small>" + esc(small) + "</small></span><strong>" +
      (done ? '<em class="pos">' + esc(done) + "</em>" : p.it ? esc(u) : esc(fq(p.q, u))) + place(x, w, c) + "</strong></button>";
  }
  function listHtml(e) {
    var f = find(e, e.sq, e.fcat), m = new Map(); e.rows.forEach(function (r) { m.set(rowKey(e, r), r); });
    var h = f.list.map(function (p) {
      var r = m.get(p.k), z = r && !PC_W() ? info(e, r) : null;
      return opt(e, p, !!r, z ? fq(qty(e, r, z) || 0, z.u) + " 담음" : "");
    }).join("") || '<p class="dempty pad">' + (S(e.sq) ? "찾는 " + (e.mode === "in" ? "품목이" : "재고가") + " 없습니다." : (e.mode === "in" ? "품목이" : "재고가") + " 없습니다.") + "</p>";
    if (f.total > f.list.length) h += '<p class="sl-more">' + (f.total - f.list.length) + "개 더 있습니다. 검색해서 찾아 주세요.</p>";
    if (e.mode === "in") h += '<button type="button" class="sl-new needs-write" data-sl="new">+ 새 품목 등록</button>';
    return h;
  }
  function catsHtml(e) {
    if (moving(e)) return "";
    var a = [["", "전체"]].concat((window.erpTabCats ? erpTabCats() : CATS.map(function (c) { return [c.k, c.label]; })).filter(function (o) { return o[0] !== "all"; }));
    return '<div class="sl-cats" role="group" aria-label="구분">' + a.map(function (o) { return '<button type="button" data-sl="cat" data-v="' + esc(o[0]) + '" aria-pressed="' + ((e.fcat || "") === o[0]) + '">' + esc(o[1]) + "</button>"; }).join("") + "</div>";
  }
  function dirHtml(e) {
    return moving(e) ? '<div class="sl-dir" role="group" aria-label="이동 방향">' + [["thaw", "해동", "냉동고 → 냉장고"], ["refreeze", "재냉동", "냉장고 → 냉동고"]].map(function (o) {
      return '<button type="button" data-sl="dir" data-v="' + o[0] + '" aria-pressed="' + (e.mode === o[0]) + '"><b>' + o[1] + "</b> " + o[2] + "</button>"; }).join("") + "</div>" : "";
  }
  function inp(e, r, f, ph, label, bad) {
    return '<input id="' + r.id + "-" + f + '" data-slr="' + r.id + '" data-slf="' + f + '" type="text" inputmode="' + (f === "y" || (PC_W() && f !== "e" && f !== "m") ? "text" : "decimal") + '" autocomplete="off" value="' + esc(r[f]) + '" placeholder="' + esc(ph) + '" aria-label="' + esc(label) + '"' + (f === "y" ? ' list="slWhy"' : "") + (bad && bad[0] === f ? ' class="bad" aria-invalid="true"' : "") + (frozen(e) ? " disabled" : "") + ">";
  }
  function whSel(e, r) { return '<select data-slr="' + r.id + '" data-slf="w" aria-label="창고"' + (frozen(e) ? " disabled" : "") + ">" + ["F", "R"].map(function (w) { return '<option value="' + w + '"' + (r.w === w ? " selected" : "") + ">" + ROOM[w] + "</option>"; }).join("") + "</select>"; }
  function lotSel(e, r) {
    var a = others(e, r), k = rowKey(e, r), L = lotOf(r);
    if (!a.some(function (p) { return p.k === k; })) a.unshift({ k: k, L: L, w: r.w, q: live(L, r.w) });
    return '<select data-slr="' + r.id + '" data-slf="lot" aria-label="로트"' + (frozen(e) ? " disabled" : "") + ">" + a.map(function (p) {
      return '<option value="' + esc(p.k) + '"' + (p.k === k ? " selected" : "") + ">" + esc((p.L.e ? fd(p.L.e) : "기한 없음") + (catOf(p.L) === "M" ? " " + ROOM[p.w] : "") + " (" + kg(p.q) + ")") + "</option>"; }).join("") + "</select>";
  }
  function result(e, r) {
    var z = info(e, r), v = qty(e, r, z); if (!z.x || v === null || Number.isNaN(v)) return "";
    if (e.mode === "in") { var p = S(r.p) ? exactInput(r.p, 6) : null; return p >= 0 && p != null ? esc(wonT(v * p)) : ""; }
    if (e.mode === "adj") { var d = qtyDelta3(v - z.cur); return d ? '<b class="' + (d < 0 ? "neg" : "pos") + '">' + (d > 0 ? "+" : "−") + esc(fq(Math.abs(d), z.u)) + "</b>" : "같음"; }
    return v > z.cur + 1e-9 ? '<b class="neg">부족</b>' : esc(fq(qtyDelta3(z.cur - v), z.u));
  }
  var COLS = {
    in: [["품목"], ["창고", 94], ["소비기한", 98], ["제조일", 90], ["수량", 104, 1], ["단가", 78, 1], ["금액", 90, 1]],
    out: [["품목"], ["로트 (소비기한)", 190], ["현재고", 90, 1], ["수량", 118, 1], ["남는 재고", 96, 1]],
    adj: [["품목"], ["로트 (소비기한)", 186], ["장부", 86, 1], ["실제", 104, 1], ["차이", 88, 1], ["사유", 128]]
  };
  function cols(e) { return moving(e) ? COLS.out.map(function (c) { return c[0] === "수량" ? ["옮길 수량", c[1], 1] : c; }) : COLS[e.mode]; }
  function rowHtml(e, r, n, bad) {
    var z = info(e, r), del = '<td class="dl"><button type="button" class="sl-x" data-sl="del" data-v="' + r.id + '" aria-label="줄 지우기">✕</button></td>', span = cols(e).length + 2;
    if (!z.x) return '<tr class="er"><td class="n">' + (n + 1) + '</td><td colspan="' + (span - 2) + '">품목이나 로트를 찾을 수 없습니다. 이 줄을 지워 주세요.</td>' + del + "</tr>";
    var hint = z.spec.box ? "예: 3박스+2" : "수량", name = '<td class="nm" title="' + esc(z.x.n + " " + desc(z.x)) + '">' + "<div>" + chipOf(z.x) + "<span><b>" + esc(z.x.n) + "</b>" + (desc(z.x) ? "<small>" + esc(desc(z.x)) + "</small>" : "") + "</span></div></td>";
    var c = name, res = '<td class="r" id="' + r.id + '-res">' + result(e, r) + "</td>";
    if (e.mode === "in") c += "<td>" + (z.c === "M" ? whSel(e, r) : place(z.x, itemWh(z.it), z.c)) + "</td><td>" + inp(e, r, "e", EXP_REQ[z.c] ? "예: 1120" : "선택", "소비기한", bad) + "</td><td>" + inp(e, r, "m", "선택", "제조일", bad) + '</td><td class="r uq"><span>' + inp(e, r, "q", hint, "수량", bad) + "<i>" + esc(z.u) + '</i></span></td><td class="r">' + inp(e, r, "p", "선택", "단가", bad) + "</td>" + res;
    else {
      c += "<td>" + lotSel(e, r) + '</td><td class="r" id="' + r.id + '-cur">' + esc(fq(z.cur, z.u)) + '</td><td class="r">' + inp(e, r, qf(e), e.mode === "adj" ? "실제" : hint, e.mode === "adj" ? "실제 수량" : "수량", bad) + "</td>" + res;
      if (e.mode === "adj") c += "<td>" + inp(e, r, "y", "예: 실사 차이", "조정 사유", bad) + "</td>";
    }
    var nx = bad && bad[2] && e.mode !== "adj" ? next(e, r) : null;
    return '<tr class="' + (bad ? "er" : "") + '"><td class="n">' + (n + 1) + "</td>" + c + del + "</tr>" + (bad ? '<tr class="ms"><td></td><td colspan="' + (span - 1) + '">' + esc(bad[1]) + (nx ? ' <button type="button" class="b1 sm" data-sl="split" data-v="' + r.id + '">모자란 ' + esc(fq(bad[2], z.u)) + ", 다음 로트에서 빼기</button>" : "") + "</td></tr>" : "");
  }
  /* 등록을 눌러 보기 전에는 재고 부족만 바로 알려 줍니다. */
  function shown(e) { var a = issues(e); if (!e.tried) a.forEach(function (v, k) { if (!v[2]) a.delete(k); }); return a; }
  function common(e) {
    var dis = frozen(e) ? " disabled" : "";
    var f = function (id, k, l, ph, list) { return "<label>" + l + '<input id="' + id + '" data-slc="' + k + '" type="text" autocomplete="off" value="' + esc(e[k]) + '" placeholder="' + ph + '"' + (list ? ' list="' + list + '"' : "") + dis + "></label>"; };
    var h = "<label>" + DAY[e.mode] + '<input id="slDate" data-slc="date" type="date" max="' + inventoryToday() + '" value="' + esc(e.date) + '"' + dis + "></label>";
    if (e.mode === "out") {
      h += f("slTo", "to", "출고처", "예: 가공실", "dl-to");
      if (!PC_W()) h += '<div class="sl-chips">' + uniq(partNames(["출고처", "내부"]).concat(st.lists.to || [])).slice(0, 5).map(function (v) { return '<button type="button" data-sl="to" data-v="' + esc(v) + '" aria-pressed="' + (e.to === v) + '">' + esc(v) + "</button>"; }).join("") + "</div>";
      h += f("slPr", "pr", "생산품목·용도", "선택", "dl-pr");
    }
    return h + f("slNt", "nt", "비고", "선택");
  }
  function lists(e) { return (e.mode === "out" ? datalists("") : "") + '<datalist id="slWhy"><option value="실사 차이"><option value="해동 감량"><option value="파손"><option value="입력 실수"></datalist>'; }
  function sums(e) {
    var m = new Map(); e.rows.forEach(function (r) { var z = info(e, r), v = qty(e, r, z); if (z.x && v > 0) m.set(z.u, qtyDelta3((m.get(z.u) || 0) + v)); });
    return e.mode === "adj" ? "" : Array.from(m).map(function (x) { return fq(x[1], x[0]); }).join(" · ");
  }
  function saveText(e) { return e.busy ? "등록하는 중" : e.saveUncertain ? "저장 결과 확인" : (e.rows.length ? e.rows.length + "건 " : "") + ACT[e.mode] + " 등록"; }
  function pcHtml(e) {
    var bad = shown(e), c = cols(e), dis = frozen(e) ? " disabled" : "";
    return dirHtml(e) + '<div class="sl-common m-' + (moving(e) ? "move" : e.mode) + '">' + common(e) + '</div><div class="sl-body m-' + e.mode + '"><section class="sl-box" aria-label="고르기">' + catsHtml(e) +
      '<div class="sl-find"><input id="slFind" type="search" value="' + esc(e.sq || "") + '" placeholder="목록에서 찾기 (초성도 됩니다)" aria-label="목록에서 찾기"></div><div class="sl-list" id="slList">' + listHtml(e) + "</div></section>" +
      '<section class="sl-box" aria-label="' + ACT[e.mode] + ' 줄"><div class="sl-tw" id="slTw"><table class="sl-t"><thead><tr><th style="width:34px"></th>' + c.map(function (x) { return "<th" + (x[1] ? ' style="width:' + x[1] + 'px"' : "") + (x[2] ? ' class="r"' : "") + ">" + x[0] + "</th>"; }).join("") + '<th style="width:40px"></th></tr></thead><tbody>' +
      e.rows.map(function (r, i) { return rowHtml(e, r, i, bad.get(r.id)); }).join("") + '</tbody></table><div class="sl-add"><input id="slAdd" type="text" autocomplete="off" placeholder="품목명, 품목코드, 초성을 적고 Enter" aria-label="품목 추가"' + dis + '><div id="slSug"></div></div></div>' +
      '<div class="sl-key"><kbd>Enter</kbd> 다음 칸, 줄 끝에서는 다음 품목 · <kbd>↑</kbd> <kbd>↓</kbd> 후보 고르기 · 수량은 27.2*4처럼 계산식도 됩니다</div>' +
      '<div class="sl-err" role="alert" id="slErr">' + esc(e.err || "") + '</div><div class="sl-foot"><span><b>' + e.rows.length + '줄</b> <em id="slSum">' + esc(sums(e)) + "</em></span>" +
      (e.mode === "out" ? '<button type="button" class="b1" data-sl="dispose">폐기 처리</button>' : "") + '<button type="button" class="b1" data-sl="clear">모두 지우기</button><button type="button" class="b1 p needs-write" id="submitBtn" data-sl="save"' + (e.rows.length && !e.busy ? "" : " disabled") + ">" + saveText(e) + "</button></div></section></div>" + lists(e);
  }
  function phList(e) {
    return dirHtml(e) + '<div class="sl-find"><input id="slFind" type="search" value="' + esc(e.sq || "") + '" placeholder="품목명, 업체, 브랜드, 초성 검색" aria-label="품목 검색" enterkeyhint="search"></div>' + catsHtml(e) + '<div class="sl-list" id="slList">' + listHtml(e) + "</div>" +
      (e.rows.length ? '<div class="sl-bar"><button type="button" class="b1 p" data-sl="review">' + e.rows.length + "건 담음 · 확인하고 등록</button></div>" : "");
  }
  function phReview(e) {
    var bad = issues(e);
    return '<div class="sl-common">' + common(e) + "</div>" + '<div class="sl-list">' + e.rows.map(function (r) {
      var z = info(e, r), x = z.x, b = bad.get(r.id), d = e.mode === "in" ? pdate(r.e, e.date) : x && x.e;
      return '<div class="sl-li">' + (x ? chipOf(x) : "") + "<span><b>" + esc(x ? x.n : "없는 로트") + "</b><small>" + esc([d ? "소비 " + fd(d) : "", x ? whName(e.mode === "in" && z.c !== "M" ? itemWh(z.it) : r.w, z.c) : "", S(r.p) ? "단가 " + S(r.p) : "", S(r.y)].filter(Boolean).join(" · ")) + "</small>" + (b ? '<small class="neg">' + esc(b[1]) + "</small>" : "") + "</span><strong>" + esc(fq(qty(e, r, z) || 0, z.u)) + '</strong><button type="button" class="sl-x" data-sl="edit" data-v="' + r.id + '">수정</button><button type="button" class="sl-x" data-sl="del" data-v="' + r.id + '" aria-label="빼기">✕</button></div>';
    }).join("") + '</div><div class="sl-err" role="alert">' + esc(e.err || "") + '</div><div class="sl-bar"><button type="button" class="b1" data-sl="back">더 담기</button><button type="button" class="b1 p needs-write" id="submitBtn" data-sl="save"' + (e.rows.length && !e.busy ? "" : " disabled") + ">" + saveText(e) + "</button></div>" + lists(e);
  }
  function render() {
    var e = E(), m = $("#main"), pc = PC_W();
    var want = e.lot; if (want) { e.lot = ""; e.search = ""; } /* 재고현황에서 고른 로트 */
    if (typeof syncHash === "function") syncHash();
    var two = !pc && e.step === 2 && e.rows.length, today = '<button type="button" class="b1 todaybtn" data-act="todaySheet" aria-label="오늘 등록내역 보기">오늘 등록내역 <b class="todayCnt">' + todayRows().length + "건</b></button>";
    var acts = (pc && (e.mode === "in" || e.mode === "out") ? '<button type="button" class="b1 needs-write" data-act="impIo" data-v="' + e.mode + '">' + IC2.up + "엑셀 일괄등록</button>" : "") + today;
    var h = ph(two ? ACT[e.mode] + " 확인" : TITLE[e.mode], SUB[e.mode], acts) + (pc ? "" : erpModeTabsHtml(moving(e) ? "thaw" : e.mode, "entry")), nd = noData();
    if (nd) { if (want) e.lot = want; m.innerHTML = h + nd; return; }
    if (st.canWrite === false) { m.innerHTML = h + '<section class="dc"><p class="dempty">보기 전용 권한이라 등록할 수 없습니다.</p></section>'; return; }
    var a = $("#slList") ? $("#slList").scrollTop : 0, b = $("#slTw") ? $("#slTw").scrollTop : 0;
    m.innerHTML = h + '<div class="sl ' + (pc ? "pc" : "mo") + '" id="slip">' + (pc ? pcHtml(e) : two ? phReview(e) : phList(e)) + "</div>";
    if (pc) { fit(); $("#slList").scrollTop = a; $("#slTw").scrollTop = b; }
    if (window.ERPParcel && ERPParcel.updateBadges) ERPParcel.updateBadges();
    if (want) { var L = st.lots.get(want); if (L) pick(L.id + "|" + (catOf(L) === "M" ? (moving(e) ? (e.mode === "thaw" ? "F" : "R") : e.wh === "R" ? "R" : "F") : storeOf(L))); }
  }
  function fit() { var x = $("#slip.pc"); if (x) x.style.height = Math.max(430, innerHeight - x.getBoundingClientRect().top - window.scrollY - 14) + "px"; }
  /* 다른 사람이 등록해 재고가 바뀌면 적던 칸은 그대로 두고 숫자만 고칩니다. */
  function update() {
    if (!$("#slip")) return render();
    var e = E(), a = document.activeElement; if (e.busy) return;
    updateToday(); paintSheet();
    if (!a || !$("#slip").contains(a) || !/^(INPUT|SELECT)$/.test(a.tagName)) return render();
    if ($("#slFind")) $("#slList").innerHTML = listHtml(e);
    e.rows.forEach(function (r) { live1(e, r); });
  }
  function live1(e, r) {
    var z = info(e, r), c = document.getElementById(r.id + "-cur"), o = document.getElementById(r.id + "-res"), s = $("#slSum");
    if (c && z.x) c.textContent = fq(z.cur, z.u); if (o) o.innerHTML = result(e, r); if (s) s.textContent = sums(e);
  }

  /* ---------- 품목 후보 (PC) ---------- */
  function suggest(q) {
    var e = E(), box = $("#slSug"); if (!box) return;
    sug.list = S(q) ? find(e, q, "").list.filter(function (p) { return !p.x; }).slice(0, 8) : [];
    sug.i = Math.min(sug.i, Math.max(0, sug.list.length - 1));
    box.innerHTML = sug.list.length ? '<div class="sl-sug">' + sug.list.map(function (p, i) { return opt(e, p, i === sug.i); }).join("") + "</div>" : S(q) ? '<div class="sl-sug"><p class="dempty pad">찾는 ' + (e.mode === "in" ? "품목이" : "재고가") + " 없습니다.</p></div>" : "";
    if (box.firstChild) box.firstChild.scrollIntoView({ block: "nearest" });
  }

  /* ---------- 수량 담기 창 (휴대폰) ---------- */
  var cur = null, curErr = "";
  function openSheet(r) {
    cur = r; curErr = ""; var e = E(), z = info(e, r); if (!z.x) return;
    var el = $("#slSheet"); if (!el) { el = document.createElement("div"); el.id = "slSheet"; document.body.appendChild(el); }
    var f = qf(e), adj = e.mode === "adj";
    el.innerHTML = '<div class="sl-dim" data-sl="shut"><form class="sl-sheet" role="dialog" aria-modal="true" aria-label="' + esc(z.x.n) + ' 수량"><div class="sl-sh">' + chipOf(z.x) + "<h2>" + esc(z.x.n) + "</h2><small>" + esc([desc(z.x), z.L && z.L.e ? "소비 " + fd(z.L.e) : ""].filter(Boolean).join(" · ")) + "</small>" +
      (z.L ? '<p id="slCur">' + esc((adj ? "장부 " : "") + (z.c === "M" ? ROOM[r.w] + " " : "재고 ") + fq(z.cur, z.u)) + "</p>" : "") + "</div>" +
      (e.mode === "in" ? '<div class="g2"><label>소비기한' + (EXP_REQ[z.c] ? "" : " (선택)") + inp(e, r, "e", "예: 1120", "소비기한") + "</label><label>단가 (선택)" + inp(e, r, "p", "원/" + z.u, "단가") + "</label></div>" + (z.c === "M" ? "<label>창고" + whSel(e, r) + "</label>" : "") + "<details" + (S(r.m) ? " open" : "") + "><summary>제조일 적기</summary>" + inp(e, r, "m", "예: 1120", "제조일") + "</details>" : "") +
      (z.spec.box ? "<label>박스 수 (1박스 " + z.spec.box + "팩)" + inp(e, r, "box", "선택", "박스 수") + "</label>" : "") +
      "<label>" + (adj ? "실제 수량" : z.spec.box ? "낱개 수량" : "수량") + " (" + esc(z.u) + ')<span class="q">' + inp(e, r, f, z.spec.box ? "낱팩" : "예: 340.5", "수량") + (z.L && !adj ? '<button type="button" class="b1" data-sl="all">전량</button>' : "") + "</span></label>" + (adj ? "<label>조정 사유" + inp(e, r, "y", "예: 실사 차이", "조정 사유") + "</label>" : "") +
      '<div class="sl-hint" id="slHint" aria-live="polite"></div><div class="g2"><button type="button" class="b1" data-sl="shut2">취소</button><button type="submit" class="b1 p">' + (e.rows.some(function (x) { return x.id === r.id; }) ? "고치기" : "담기") + "</button></div></form></div>";
    document.documentElement.classList.add("sl-open"); paintSheet(); focus(r.id, first(e)); lift();
  }
  function total(e, r, z) { if (!S(r.box) || !z.spec.box) return qty(e, r, z); var b = exactInput(r.box, 3), q = S(r[qf(e)]) ? qty(e, r, z) : 0; return qtyDelta3(b * z.spec.box + q); }
  function paintSheet() {
    var h = $("#slHint"); if (!cur || !h) return; var e = E(), z = info(e, cur), v = total(e, cur, z), t = "";
    if (!z.x) return shut();
    if (curErr) { h.innerHTML = '<span class="neg">' + esc(curErr) + "</span>"; return; }
    if (v !== null && !Number.isNaN(v)) {
      if (e.mode === "in") { var p = S(cur.p) ? exactInput(cur.p, 6) : null; t = esc(fq(v, z.u) + (p != null && p >= 0 ? " · 약 " + wonT(v * p) : "")); }
      else if (e.mode === "adj") { var d = qtyDelta3(v - z.cur); t = "장부와 차이 " + esc((d > 0 ? "+" : "") + fq(d, z.u)); }
      else t = v > z.cur + 1e-9 ? '<span class="neg">재고가 모자랍니다. ' + esc(fq(z.cur, z.u)) + " 있습니다.</span>" : esc(fq(v, z.u) + " 빼면 " + fq(qtyDelta3(z.cur - v), z.u) + " 남습니다");
    }
    var x = e.mode === "in" && S(cur.e) ? pdate(cur.e, e.date) : ""; if (x) t = "소비 " + esc(dLong(x)) + (t ? " · " + t : "");
    h.innerHTML = t;
  }
  function shut() { cur = null; var x = $("#slSheet"); if (x) x.innerHTML = ""; document.documentElement.classList.remove("sl-open"); }
  function putRow() {
    var e = E(), r = Object.assign({}, cur), z = info(e, r);
    if (S(r.box)) { var v = total(e, r, z); r[qf(e)] = Number.isNaN(v) ? "?" : String(v); r.box = ""; }
    var b = issue(e, r); if (b) { curErr = b[1]; paintSheet(); focus(cur.id, b[0]); return; }
    var i = e.rows.findIndex(function (x) { return x.id === r.id; }); if (i < 0) e.rows.push(r); else e.rows[i] = r;
    e.err = ""; keep(e); shut(); var y = window.scrollY; render(); window.scrollTo(0, y); toast(z.x.n + (i < 0 ? " 담았습니다" : " 고쳤습니다"));
  }
  function lift() { var v = window.visualViewport, x = $("#slSheet .sl-dim"); if (v && x) { x.style.top = v.offsetTop + "px"; x.style.height = v.height + "px"; } }
  if (window.visualViewport) { visualViewport.addEventListener("resize", lift); visualViewport.addEventListener("scroll", lift); }

  /* ---------- 동작 ---------- */
  function rowOf(id) { return cur && cur.id === id ? cur : E().rows.find(function (r) { return r.id === id; }); }
  document.addEventListener("click", async function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-sl]"); if (!b) return;
    var a = b.dataset.sl, v = b.dataset.v, e = E();
    if (a === "undo") return undo(v);
    if (a === "shut") { if (ev.target === b) shut(); return; }
    if (a === "shut2") return shut();
    if (a === "all") { var z = info(e, cur); cur.q = String(z.cur); cur.box = ""; curErr = ""; ["q", "box"].forEach(function (f) { var x = document.getElementById(cur.id + "-" + f); if (x) x.value = cur[f]; }); return paintSheet(); }
    if (a === "cat") { e.fcat = v; return render(); }
    if (a === "new") { e.ipq = S(e.sq); return openItem(null, { c: e.fcat || "M", n: S(e.sq), u: DEF_UNIT[e.fcat || "M"] }, true); }
    if (a === "save") return save();
    if (a === "clear") {
      if (!e.rows.length || e.busy) return;
      if (e.saveUncertain) toast("입출고내역에서 등록 여부를 먼저 확인해 주세요."); else if (e.rows.length > 1 && await ask("적은 줄을 모두 지울까요?", e.rows.length + "줄을 지웁니다.", "", "모두 지우기") == null) return;
      e.rows = []; e.tried = false; e.saveUncertain = false; e.err = ""; keep(e); return render();
    }
    if (frozen(e)) return toast(e.saveUncertain ? "저장 결과를 먼저 확인해 주세요." : "등록 처리 중입니다.");
    if (a === "pick") pick(v);
    else if (a === "del") { e.rows = e.rows.filter(function (r) { return r.id !== v; }); e.err = ""; if (!e.rows.length) { e.step = 1; e.tried = false; } keep(e); render(); }
    else if (a === "dir") { if (v !== e.mode) { switchDraft(v); render(); } }
    else if (a === "to") { e.to = v; keep(e); render(); }
    else if (a === "review") { e.step = 2; e.err = ""; render(); window.scrollTo(0, 0); }
    else if (a === "back") { e.step = 1; e.err = ""; render(); window.scrollTo(0, 0); }
    else if (a === "edit") { var r = rowOf(v); if (r) openSheet(Object.assign({}, r)); }
    else if (a === "split") {
      var s = rowOf(v), q = issue(e, s), n = next(e, s); if (!q || !q[2] || !n) return;
      var have = info(e, s).cur, left = q[2], at = e.rows.indexOf(s) + 1, o; s.q = String(have);
      while (left > 1e-9 && n) { o = blank(e, n); var take = Math.min(left, n.q); o.q = String(qtyDelta3(take)); left = qtyDelta3(left - take); e.rows.splice(at++, 0, o); n = next(e, s); }
      if (left > 1e-9) o.q = String(qtyDelta3(num(o.q) + left)); /* 모든 로트를 합쳐도 모자라면 마지막 줄에 부족으로 남깁니다 */
      if (!(have > 0)) e.rows.splice(e.rows.indexOf(s), 1);
      keep(e); render();
    } else if (a === "dispose") { var t = rowOf(e.last) || e.rows[e.rows.length - 1]; if (t) openDisposal(t.l, { date: e.date, wh: t.w, q: t.q }); else toast("폐기할 로트를 먼저 한 줄 추가해 주세요."); }
  });
  document.addEventListener("submit", function (ev) { if (ev.target.classList.contains("sl-sheet")) { ev.preventDefault(); putRow(); } });
  document.addEventListener("focusin", function (ev) { if (ev.target.dataset && ev.target.dataset.slr) E().last = ev.target.dataset.slr; });
  document.addEventListener("input", function (ev) {
    var t = ev.target, e; if (!t.dataset) return;
    if (t.id === "slAdd") { sug.i = 0; return suggest(t.value); }
    if (t.id === "slFind") { e = E(); e.sq = t.value; $("#slList").innerHTML = listHtml(e); return; }
    if (t.dataset.slc) { e = E(); e[t.dataset.slc] = t.value; keep(e); return; }
    if (t.dataset.slr && t.tagName === "INPUT") {
      e = E(); var r = rowOf(t.dataset.slr); if (!r) return; r[t.dataset.slf] = t.value; t.classList.remove("bad");
      if (r === cur) { curErr = ""; paintSheet(); } else {
        live1(e, r); keep(e);
        var tr = t.closest("tr"), ms = tr && tr.nextElementSibling; if (tr && tr.classList.contains("er")) { tr.classList.remove("er"); if (ms && ms.classList.contains("ms")) ms.remove(); }
      }
    }
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target, e; if (!t.dataset) return;
    if (t.dataset.slc === "date") { e = E(); keep(e); if (PC_W()) render(); return; }
    if (!t.dataset.slr) return;
    e = E(); var r = rowOf(t.dataset.slr), f = t.dataset.slf; if (!r) return;
    if (f === "e" || f === "m") { var d = pdate(t.value, f === "e" ? e.date : ""); if (d) t.value = r[f] = dShort(d); }
    else if (f === "w") r.w = t.value;
    else if (f === "lot") {
      var k = t.value.split("|"); if (e.rows.some(function (y) { return y !== r && rowKey(e, y) === t.value; })) { toast("이미 적은 로트입니다."); return render(); }
      r.l = k[0]; r.w = k[1]; keep(e); render(); return focus(r.id, qf(e));
    }
    if (r !== cur) keep(e);
  });
  document.addEventListener("keydown", function (ev) {
    var t = ev.target; if (ev.isComposing || ev.keyCode === 229 || !t.dataset) return;
    if (ev.key === "Escape") { if (cur) { ev.stopPropagation(); shut(); } else if (t.id === "slAdd") { t.value = ""; suggest(""); } return; }
    if (t.id === "slAdd") {
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); var n = sug.list.length; if (n) { sug.i = (sug.i + (ev.key === "ArrowDown" ? 1 : -1) + n) % n; suggest(t.value); var on = $("#slSug .on"); if (on) on.scrollIntoView({ block: "nearest" }); } }
      else if (ev.key === "Enter") { ev.preventDefault(); if (S(t.value)) suggest(t.value); var p = sug.list[sug.i]; if (p && S(t.value)) { sug.list = []; sug.i = 0; pick(p.k); } }
      return;
    }
    if (ev.key !== "Enter" || !t.dataset.slr || cur || t.tagName !== "INPUT") return;
    ev.preventDefault(); t.dispatchEvent(new Event("change", { bubbles: true }));
    var e = E(), r = rowOf(t.dataset.slr); if (!r) return;
    var order = e.mode === "in" ? ["e", "q", "p"] : e.mode === "adj" ? ["a", "y"] : ["q"], f = t.dataset.slf, i = order.indexOf(f);
    if (f === "m") return focus(r.id, "q");
    if (i < order.length - 1) return focus(r.id, order[i + 1]);
    var b = issue(e, r); render(); if (b && b[2]) return focus(r.id, "q");
    var add = $("#slAdd"); if (add) { add.focus(); add.scrollIntoView({ block: "nearest" }); }
  }, true);
  var wide = PC_W();
  window.addEventListener("resize", function () { if (st.ui.route !== "entry" || !$("#slip")) return; if (PC_W() !== wide) { wide = PC_W(); shut(); render(); } else fit(); });
  window.ERPSlip = { render: render, update: update, pick: pick, clear: clear, slipsHtml: slipsHtml, close: shut };
})();
