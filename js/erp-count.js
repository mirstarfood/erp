/* 기초재고등록 · 실사등록 화면 (2026-12-28, count1228)
   - 기초재고등록(#opening): 입고 화면의 엑셀 일괄등록 [기초재고]와 같은 기능(js/erp-v2.js)을 전용 화면에 그립니다.
   - 실사등록(#count): 현재 재고 엑셀을 내려받아 '실제수량'을 적어 올리면 장부와의 차이만 [조정] 전표로 등록합니다.
     빈칸은 세지 않은 것(그대로), 0은 재고 없음입니다. 내려받은 뒤 장부가 바뀐 줄은 등록하지 않습니다. */
(function () {
  "use strict";
  var S = function (v) { return String(v == null ? "" : v).trim(); };
  var HEAD = ["구분", "품목코드", "품목명", "원산지", "업체", "브랜드", "창고", "입고일", "소비기한", "단위", "장부수량", "실제수량", "비고", "로트ID (수정 금지)"];
  var C = { cat: "all", file: "", rows: null, recs: [], err: "", busy: false };

  function tabs(on) {
    return '<nav class="cnt-tabs" aria-label="기초재고·실사 전환">' + [["opening", "기초재고등록"], ["count", "실사등록"]].map(function (o) {
      return '<a href="#' + o[0] + '"' + (on === o[0] ? ' aria-current="page"' : "") + ">" + o[1] + "</a>";
    }).join("") + "</nav>";
  }
  function main() { return document.querySelector("#main"); }
  function render(r) {
    if (r === "opening") {
      main().innerHTML = ph("기초재고등록", "처음 시작할 때 한 번 · 지금 있는 재고를 엑셀로 올립니다. 입고량에는 더하지 않습니다") + tabs(r) + '<section id="ioPage" class="card cnt-card sheet io"></section>';
      ERPV2.openingPage();
    } else {
      main().innerHTML = ph("실사등록", "운영 중 실물과 맞출 때 · 실제로 센 수량을 올리면 장부와의 차이만 조정합니다") + tabs(r) + '<section id="cntPage" class="card cnt-card sheet io"></section>';
      paint();
    }
  }
  function refresh(r) {
    var a = document.activeElement, host = document.querySelector(r === "opening" ? "#ioPage" : "#cntPage");
    if (!host) return render(r);
    if (r === "opening" && a && host.contains(a) && /^(INPUT|SELECT)$/.test(a.tagName)) return;
    if (r === "opening") ERPV2.openingPage(); else paint();
  }

  /* ---------- 실사 ---------- */
  function ready() { return !!(st.db && st.fresh.lots && st.fresh.led); }
  function lines() {
    var out = [], today = todayStr();
    st.lots.forEach(function (L) {
      if (L._missing || (C.cat !== "all" && catOf(L) !== C.cat)) return;
      (catOf(L) === "M" ? ["F", "R"] : [storeOf(L)]).forEach(function (w) {
        var q = qtyDelta3(stockOnDate(L, today, w));
        if (q > 0) out.push({ L: L, w: w, q: q });
      });
    });
    var k = function (x) { return [catOf(x.L), x.L.t || "", x.L.n, x.L.e || "", x.w].join("|"); };
    return out.sort(function (a, b) { return k(a).localeCompare(k(b), "ko"); });
  }
  function download() {
    if (!ready()) return toast("최신 재고를 불러온 뒤 다시 눌러 주세요.");
    var a = lines();
    if (!a.length) return toast("내려받을 재고가 없습니다.");
    var rows = [HEAD].concat(a.map(function (x) {
      var L = x.L, it = st.items.get(L.it) || {};
      return [CATN[catOf(L)] || "", it.code || "", L.n, L.o || "", L.v || "", L.b || "", whName(x.w, catOf(L)), L.i || "", L.e || "", unitOf(L), x.q, "", "", L.id];
    }));
    ERPV2.saveXlsx("실사등록_" + (C.cat === "all" ? "전체" : CATN[C.cat]) + "_" + todayStr() + ".xlsx", [
      { name: "실사", rows: rows },
      { name: "안내", rows: [["항목", "설명"], ["실제수량", "실제로 센 수량을 적습니다. 비우면 세지 않은 것으로 보고 그대로 둡니다. 0을 적으면 재고를 0으로 맞춥니다"],
        ["비고", "선택. 차이가 난 이유를 적으면 조정 내역에 남습니다"], ["장부수량·로트ID", "고치지 마세요. 로트를 찾고, 내려받은 뒤 재고가 바뀌었는지 확인하는 데 씁니다"],
        ["입출고", "내려받은 뒤 입출고가 있었던 줄은 등록되지 않습니다. 새 엑셀을 받아 다시 세어 주세요"], ["목록에 없는 물건", "재고가 0이거나 등록되지 않은 물건입니다. 재고조정이나 입고입력으로 등록하세요"]] }
    ]);
  }
  function num(v) {
    var t = S(v).replace(/,/g, "");
    return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
  }
  function parse(rows) {
    var hi = rows.findIndex(function (r) { return Array.isArray(r) && r.some(function (c) { return S(c) === "실제수량"; }); });
    if (hi < 0) { C.err = "'실제수량' 제목 줄을 찾지 못했습니다. 이 화면에서 내려받은 엑셀을 사용해 주세요."; return []; }
    var h = rows[hi].map(S), at = function (n) { return h.findIndex(function (x) { return x.indexOf(n) === 0; }); };
    var col = { id: at("로트ID"), w: at("창고"), n: at("품목명"), book: at("장부수량"), a: at("실제수량"), nt: at("비고") };
    if (col.id < 0 || col.w < 0 || col.book < 0) { C.err = "창고, 장부수량, 로트ID 칸이 필요합니다. 내려받은 엑셀의 제목 줄을 그대로 두세요."; return []; }
    return rows.slice(hi + 1).map(function (r, i) {
      return { row: hi + i + 2, id: S(r[col.id]), w: S(r[col.w]), n: S(r[col.n]), book: r[col.book], a: S(r[col.a]), nt: S(r[col.nt]) };
    }).filter(function (r) { return r.id || r.a; });
  }
  function plan() {
    var p = { diff: [], same: 0, blank: 0, bad: [], changed: [] }, seen = {}, today = todayStr();
    C.recs.forEach(function (r) {
      if (r.a === "") { p.blank++; return; }
      var bad = function (m) { p.bad.push({ row: r.row, m: (r.n ? r.n + ": " : "") + m }); };
      var L = st.lots.get(r.id), a = num(r.a), book = num(r.book);
      if (!L || L._missing) return bad("로트를 찾을 수 없습니다");
      if (!(a >= 0) || Math.abs(a * 1000 - Math.round(a * 1000)) > 1e-6) return bad("실제수량은 0 이상의 숫자로, 소수 셋째 자리까지 적어 주세요");
      var packError = packCountError(a, unitOf(L));
      if (packError) return bad(packError);
      var w = catOf(L) === "M" ? (r.w === ROOM.F || r.w === WHN.F ? "F" : r.w === ROOM.R || r.w === WHN.R ? "R" : "") : storeOf(L);
      if (!w) return bad("창고를 냉동고 또는 냉장고로 적어 주세요");
      var k = L.id + "|" + w;
      if (seen[k]) return bad(seen[k] + "행과 같은 로트입니다");
      seen[k] = r.row;
      var cur = qtyDelta3(stockOnDate(L, today, w)), d = qtyDelta3(a - cur);
      if (!d) { p.same++; return; }
      if (packCountError(d, unitOf(L))) return bad("장부에 소수점 팩 수량이 있습니다. 기존 내역을 확인하세요.");
      if (isNaN(book)) return bad("장부수량이 지워졌습니다. 새로 내려받아 주세요");
      if (qtyDelta3(book - cur)) { p.changed.push({ row: r.row, m: L.n + ": 장부 " + fq(book, unitOf(L)) + " → " + fq(cur, unitOf(L)) }); return; }
      var issue = d < 0 ? withdrawalIssue(L, w, today, -d) : "";
      if (issue) return bad(issue);
      p.diff.push({ row: r.row, L: L, w: w, cur: cur, a: a, d: d, nt: r.nt });
    });
    return p;
  }
  function sig() { return JSON.stringify([C.file, C.rows]); }
  function batches() {
    var m = new Map();
    st.txs.forEach(function (t) {
      if (t.vd || t.k !== "조정" || !t.countId) return;
      if (!m.has(t.countId)) m.set(t.countId, { id: t.countId, at: t.at || "", rows: [] });
      m.get(t.countId).rows.push(t);
    });
    return Array.from(m.values()).sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 5);
  }
  function list(a, title) {
    return a.length ? '<div class="cnt-sub">' + title + '</div><ul class="imp-err">' + a.slice(0, 30).map(function (x) { return "<li><b>" + x.row + "행</b> " + esc(x.m) + "</li>"; }).join("") +
      (a.length > 30 ? "<li>외 " + (a.length - 30) + "건</li>" : "") + "</ul>" : "";
  }
  function paint() {
    var host = document.querySelector("#cntPage");
    if (!host) return;
    var ok = ready(), p = ok ? plan() : { diff: [], same: 0, blank: 0, bad: [], changed: [] };
    var resume = !!(C.rows && pendingInventory("count", sig())), un = function (x) { return unitOf(x.L); };
    var past = C.rows ? [] : batches();
    host.innerHTML =
      '<div class="row io-tools"><label class="cnt-cat">구분 <select data-cnt-cat>' + [["all", "전체"]].concat(["M", "P", "S", "K"].map(function (c) { return [c, CATN[c]]; })).map(function (o) {
        return '<option value="' + o[0] + '"' + (C.cat === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label>" +
      '<button type="button" class="btn" data-cnt="down"' + (ok ? "" : " disabled") + ">" + IC2.dl + "실사용 엑셀 내려받기</button><span class=\"grow\"></span>" +
      '<button type="button" class="btn primary" data-cnt="pick"' + (ok && !C.busy ? "" : " disabled") + ">" + IC2.up + "엑셀 파일 올리기</button></div>" +
      '<p class="io-note">‘실제수량’에 센 수량을 적어 올리세요. <b>비워 두면 그대로</b> 두고, <b>0을 적으면 재고를 0</b>으로 맞춥니다.</p>' +
      (ok ? "" : '<p class="io-note">재고를 불러오는 중입니다.</p>') +
      (C.err ? '<p class="io-err" role="alert">' + esc(C.err) + "</p>" : "") +
      (C.rows && !C.err ? '<div class="imp-sum"><div><b class="pos">' + p.diff.length + '</b><span>조정할 줄</span></div><div><b>' + p.same + '</b><span>장부와 같음</span></div><div><b>' + p.blank +
        '</b><span>빈칸, 그대로 둠</span></div><div><b' + (p.bad.length + p.changed.length ? ' class="neg"' : "") + ">" + (p.bad.length + p.changed.length) + "</b><span>등록 안 됨</span></div></div>" : "") +
      list(p.changed, "내려받은 뒤 입출고가 있어 등록하지 않습니다. 새 엑셀을 받아 다시 세어 주세요.") + list(p.bad, "고쳐야 할 줄") +
      (p.diff.length ? '<div class="tbl-wrap cnt-tbl"><table class="tbl"><thead><tr><th>품목</th><th>원산지·업체</th><th>창고</th><th>소비기한</th><th>장부</th><th>실제</th><th>차이</th></tr></thead><tbody>' +
        p.diff.map(function (x) {
          return "<tr><td>" + esc(x.L.n) + "</td><td>" + esc([x.L.o, x.L.v, x.L.b].filter(Boolean).join(" · ")) + '</td><td><span class="wh wh-' + x.w + '">' + whName(x.w, catOf(x.L)) + "</span></td><td>" + esc(x.L.e ? fd(x.L.e) : "") +
            "</td><td>" + esc(fq(x.cur, un(x))) + "</td><td>" + esc(fq(x.a, un(x))) + '</td><td><b class="' + (x.d < 0 ? "neg" : "pos") + '">' + (x.d > 0 ? "+" : "") + esc(fq(x.d, un(x))) + "</b></td></tr>";
        }).join("") + "</tbody></table></div>" : C.rows && !C.err ? '<div class="empty">조정할 차이가 없습니다.</div>' : "") +
      (past.length ? '<div class="io-past"><b>최근 실사</b>' + past.map(function (b) {
        return "<div><span>" + esc(b.at ? new Date(b.at).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" }) : "-") + " · 조정 " + b.rows.length + '건</span><button type="button" class="btn needs-write" data-cnt="undo" data-v="' + esc(b.id) + '"' + (C.busy ? " disabled" : "") + ">전체 취소</button></div>"; }).join("") + "</div>" : "") +
      (C.rows ? '<div class="row cnt-foot"><button type="button" class="btn" data-cnt="clear"' + (C.busy ? " disabled" : "") + '>파일 비우기</button><span class="grow"></span><button type="button" class="btn primary needs-write" data-cnt="run"' +
        ((p.diff.length || resume) && !C.busy ? "" : " disabled") + ">" + (C.busy ? "등록하는 중" : resume ? "이전 저장 확인" : p.diff.length + "줄 조정 등록하기") + "</button></div>" : "");
  }
  function clear() { C.file = ""; C.rows = null; C.recs = []; C.err = ""; }
  async function read(file) {
    clear();
    try {
      C.rows = await ERPV2.readRows(file, "실사", ["장부수량", "실제수량"]);
      C.file = file.name || "";
      C.recs = parse(C.rows);
      if (!C.err && !C.recs.length) C.err = "등록할 줄을 찾지 못했습니다.";
    } catch (e) { clear(); C.err = "엑셀 파일을 읽지 못했습니다. 이 화면에서 내려받은 엑셀을 사용해 주세요."; }
    paint();
  }
  async function commit(fn) {
    C.busy = true; C.err = ""; paint();
    try { toast(await fn()); C.busy = false; clear(); recompute(); refresh_(); }
    catch (e) { C.busy = false; C.err = errMsg(e); paint(); }
  }
  function refresh_() { if (st.ui.route === "count") paint(); }
  async function run() {
    if (C.busy || !C.rows || !ready()) return;
    if (st.canWrite === false) return toast("보기 전용 권한이라 등록할 수 없습니다.");
    var key = sig();
    if (pendingInventory("count", key)) return commit(function () { return commitInventory("count", key); });
    var n = plan().diff.length;
    if (!n) return;
    var yes = await ask("실사 조정 등록", n + "줄의 장부 재고를 실제 수량으로 맞춥니다.<br>차이는 재고조정 내역으로 남습니다.", "", "조정 등록", false);
    if (yes == null || yes === false || C.busy || !C.rows || key !== sig()) return;
    var d = plan().diff, by = st.me || "", at = new Date().toISOString(), id = uid("count");
    if (d.length !== n) { C.err = "그 사이 재고가 바뀌었습니다. 내용을 다시 확인해 주세요."; return paint(); }
    var recs = d.map(function (x) {
      return { _id: uid("t"), d: todayStr(), to: "", pr: "", nt: "엑셀 실사" + (x.nt ? " · " + x.nt : ""), by: by, at: at, l: x.L.id, w: x.w, q: x.d, k: "조정", adjFrom: x.cur, adjBasis: "day-end", countId: id };
    });
    commit(function () { return commitInventory("count", key, inventoryPatches(recs, []), n + "줄을 실제 수량으로 맞췄습니다"); });
  }
  async function undo(id) {
    if (C.busy || !ready() || st.canWrite === false) return;
    var find = function () { return batches().find(function (b) { return b.id === id; }); }, b = find();
    if (!b) return;
    var closed = b.rows.find(function (t) { return locked(t.d); });
    if (closed) return toast(ymLabel(ymOf(closed.d)) + "은 마감된 달이라 취소할 수 없습니다.");
    var why = await ask("실사 전체 취소", "이 실사로 조정한 " + b.rows.length + "건을 모두 취소하고 조정 전 재고로 되돌립니다.", "취소 사유 (선택)", "전체 취소");
    if (why == null || why === false || !(b = find())) return;
    var vd = { by: st.me || "", at: new Date().toISOString(), why: S(why === true ? "" : why) }, docs = new Map();
    b.rows.forEach(function (t) { if (!docs.has(t._doc)) docs.set(t._doc, {}); docs.get(t._doc)[t.id] = { vd: vd }; });
    var patches = Array.from(docs).map(function (x) { return { coll: "ledger", id: x[0], patch: { tx: x[1] } }; });
    commit(async function () {
      var msg = await commitInventory("cancel", "batch:" + id, patches, b.rows.length + "건을 취소했습니다");
      patches.forEach(function (p) {
        var doc = st.ledDocs.get(p.id); if (!doc) return;
        var tx = Object.assign({}, doc.tx);
        Object.keys(p.patch.tx).forEach(function (k) { if (tx[k]) tx[k] = Object.assign({}, tx[k], p.patch.tx[k]); });
        st.ledDocs.set(p.id, Object.assign({}, doc, { tx: tx }));
      });
      return msg;
    });
  }
  var input = document.createElement("input");
  input.type = "file"; input.id = "cntFile"; input.accept = ".xlsx,.xls,.csv"; input.hidden = true;
  input.addEventListener("change", function () { var f = input.files && input.files[0]; if (f) read(f); input.value = ""; });
  document.body.appendChild(input);
  document.addEventListener("click", function (ev) {
    var el = ev.target.closest && ev.target.closest("[data-cnt]");
    if (!el) return;
    var a = el.dataset.cnt;
    if (a === "down") download();
    else if (a === "pick") { if (window.XLSX) input.click(); else toast("엑셀 기능을 준비하는 중입니다. 잠시 후 다시 눌러 주세요"); }
    else if (a === "run") run();
    else if (a === "clear") { if (!C.busy) { clear(); paint(); } }
    else if (a === "undo") undo(el.dataset.v);
  });
  document.addEventListener("change", function (ev) { if (ev.target.matches && ev.target.matches("[data-cnt-cat]")) C.cat = ev.target.value; });
  window.ERPCount = { render: render, refresh: refresh };
})();
