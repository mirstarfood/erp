/* =====================================================================
   ERP v7: 상단 [데스크탑 | 모바일] 화면 전환 + 데스크탑 1단 엑셀형 표
   - 데스크탑: 2단 분할 없이 분류별 열 제목을 가진 한 장의 표
   - 모바일  : 기존 v5/v6의 2단 목록+상세 화면 그대로
   - 760px 미만(실제 휴대폰)은 손대지 않습니다: 전환 버튼을 숨기고 늘 기존 화면.
   원격 저장소·운영 Supabase는 건드리지 않고, 미리보기의 인메모리 DB만 씁니다.
   ===================================================================== */
(function () {
  "use strict";

  var VKEY = "erp.view7";
  var S = function (x) { return String(x == null ? "" : x).trim(); };

  function wide() { return window.matchMedia("(min-width:760px)").matches; }
  /* v14: 재고현황·입출고내역이 함께 쓰는 화면 보기 상태 하나(기억 + localStorage).
     한 화면에서 [데스크탑]/[모바일]을 고르면 다른 화면으로 옮겨도 그대로 유지됩니다. PC 기본은 데스크탑. */
  var modeMem = null;
  function mode() {
    if (modeMem === "mob" || modeMem === "desk") return modeMem;
    try { modeMem = localStorage.getItem(VKEY) === "mob" ? "mob" : "desk"; } catch (e) { modeMem = "desk"; }
    return modeMem;
  }
  function setMode(m) {
    modeMem = m === "mob" ? "mob" : "desk";
    try { localStorage.setItem(VKEY, modeMem); } catch (e) {}
  }
  function isDesk() { return wide() && mode() === "desk"; }

  function viewSeg() {
    var m = mode();
    return '<div class="v7seg" role="group" aria-label="화면 보기 전환">' +
      '<button type="button" data-v7view="desk" aria-pressed="' + (m === "desk") + '" title="엑셀처럼 한 장의 표로 봅니다">데스크탑</button>' +
      '<button type="button" data-v7view="mob" aria-pressed="' + (m === "mob") + '" title="목록과 상세를 나눠 봅니다">모바일</button></div>';
  }

  /* ---------------------------------------------------------------- 공통 */
  function cell(cls, html, title) {
    return '<td' + (cls ? ' class="' + cls + '"' : "") + (title ? ' title="' + esc(title) + '"' : "") + ">" + html + "</td>";
  }
  function v7m() { return '<span class="v7m">—</span>'; }
  function txt(v) { return v ? esc(v) : v7m(); }
  function num(v, unit, force) {
    return kg(v) + (unit && (force || unit !== "kg") ? '<span class="v7unit">' + esc(unit) + "</span>" : "");
  }
  function money(v) { return v ? won.format(Math.round(v)) : v7m(); }
  /* v20: 소비기한(날짜)과 D-day(배지)를 각각의 열로 나눠 그립니다. */
  function expDate(L, none) {
    return L && L.e ? '<span class="v7e">' + fd(L.e) + "</span>" : '<span class="v7m">' + none + "</span>";
  }
  function expDday(L) {
    return L && L.e ? dd2(L.e) : "";
  }
  function kindOfCat() {
    var c = st.ui.cat;
    if (c === "all") return "ALL";
    var g = (window.erpCatCodes && erpCatCodes(c)) || [c];
    return g.length > 1 ? "ALL" : g[0] === "M" ? "M" : "X";
  }
  function noteM(L, w) {
    var c = st.chill.get(L.id);
    if (c && w === "R") {
      var n = dayNum(todayStr()) - dayNum(c.d);
      return (c.th ? "해동" : "냉장 입고") + (n > 0 ? " 후 " + n + "일" : " 오늘");
    }
    return S(L.memo || L.nt || "");
  }
  function itemOfLot(L) {
    if (L && L.it && st.items.has(L.it)) return st.items.get(L.it);
    return null;
  }
  function itemByName(L) {
    if (!L) return null;
    var n = S(L.n), c = catOf(L), hit = null;
    st.items.forEach(function (it) {
      if (hit || it.off || it.c !== c || S(it.n) !== n) return;
      hit = it;
    });
    return hit;
  }
  function itemOfProduct(p) {
    for (var i = 0; i < p.lots.length; i++) {
      var it = itemOfLot(p.lots[i]);
      if (it) return it;
    }
    return itemByName(p.L);
  }
  function specText(r, u) {
    if (!r) return "";
    var b = [];
    var box = Number(r.packBox), weight = Number(r.packKg);
    if (Number.isSafeInteger(box) && box > 0) b.push(box + "팩/박스");
    if (Number.isFinite(weight) && weight > 0) b.push(weight + "kg/팩");
    return b.join(" · ");
  }
  function storagesOf(p) {
    var set = [];
    p.lots.forEach(function (L) {
      var w = catOf(L) === "M" ? "" : WHN[storeOf(L)] || "";
      if (w && set.indexOf(w) < 0) set.push(w);
    });
    return set;
  }
  function memoText(L) {
    var it = itemOfLot(L) || itemByName(L);
    var m = S(it ? it.memo : "");
    return m && m !== CATN[catOf(L)] ? m : "";
  }
  function productLot(p) {
    var on = p.lots.filter(function (L) { return totOf(L.id) > 1e-9; });
    var arr = (on.length ? on : p.lots).slice().sort(function (a, b) {
      return (a.e || "9999") < (b.e || "9999") ? -1 : (a.e || "9999") > (b.e || "9999") ? 1 : 0;
    });
    return arr[0] || null;
  }

  /* ---------------------------------------------------------------- 재고현황: 원료육 */
  var HEAD_M = ['<col style="width:5.2%"><col style="width:12.5%"><col style="width:6%"><col style="width:10.3%">' +
    '<col style="width:9.3%"><col style="width:7%"><col style="width:6.2%"><col style="width:6.5%"><col style="width:5.5%">' +
    '<col style="width:7.5%"><col style="width:6.5%"><col style="width:8.3%"><col style="width:9.2%">',
    '<thead><tr><th>육류</th><th>제품명</th><th>원산지</th><th>업체명</th><th>브랜드</th><th>입고일</th>' +
    '<th>소비기한</th><th class="c">D-day</th><th class="c">창고</th><th class="r">재고중량 (kg)</th><th class="r">단가 (kg)</th>' +
    '<th class="r">재고금액</th><th>비고</th></tr></thead>'];

  function tableRaw(arr, ws) {
    var u = st.ui.stock, rows = [], sumW = 0, sumA = 0, nPrice = 0, nRow = 0, wPrice = 0;
    arr.forEach(function (L) {
      var s = lotStock(L), un = unitOf(L), p = actualPrice(L.p);
      var list = ws.filter(function (w) { return Math.abs(s[w]) > 1e-9; });
      if (!list.length) list = [storeOf(L) === "R" ? "R" : "F"];
      list.forEach(function (w) {
        var v = qtyDelta3(s[w] || 0), amt = stockAmount(v, p);
        nRow++; sumW += v;
        if (p != null) { nPrice++; wPrice += Math.abs(v); sumA += amt; }
        var note = noteM(L, w);
        rows.push('<tr data-lot="' + esc(L.id) + '" tabindex="0">' +
          cell("", mchip(L.t)) +
          cell("", '<span class="v7name">' + esc(L.n) + "</span>", L.n) +
          cell("", txt(L.o), L.o) +
          cell("", txt(L.v), L.v) +
          cell("", txt(L.b), L.b) +
          cell("c", L.i ? fd(L.i) : v7m()) +
          cell("c", expDate(L, "없음")) +
          cell("c", expDday(L)) +
          cell("c", '<span class="wh wh-' + w + '">' + WHN[w] + "</span>") +
          cell("r", num(v, un)) +
          cell("r", p != null ? stockMoney.format(p) : v7m()) +
          cell("r", p != null ? '<b>' + stockMoney.format(amt) + "</b>" : v7m()) +
          cell("", note ? esc(note) : "", note) +
          "</tr>");
      });
    });
    if (!rows.length)
      rows.push('<tr class="v7none"><td colspan="13">' + (u.q.trim() || u.flag || fCount("stock") ? "조건에 맞는 재고가 없습니다." : "이 창고에 재고가 없습니다.") + "</td></tr>");
    var foot = '<tfoot><tr><td colspan="9">합계 · ' + nRow + "행</td>" +
      cell("r", "<b>" + kg(sumW) + "</b> kg") +
      cell("r", nPrice ? nPrice + "행" : "") +
      cell("r", nPrice ? "<b>" + stockMoney.format(sumA) + "</b>원" : '<span class="v7m">단가 미등록</span>') +
      cell("", "") + "</tr></tfoot>";
    return '<div class="v7wrap hstock"><table class="v7t raw">' + HEAD_M[0] + HEAD_M[1] + "<tbody>" + rows.join("") + "</tbody>" + foot + "</table></div>";
  }

  /* ---------------------------------------------------------------- 재고현황: 완제품·부재료·부자재 */
  /* v11: 완제품·부재료·부자재 표에 '제조일' '소비기한(D-day)' 열을 넣습니다(원료육 표와 같은 날짜 표기). */
  var HEAD_X = ['<col style="width:8%"><col style="width:19.8%"><col style="width:6.5%"><col style="width:4.5%">' +
    '<col style="width:7.5%"><col style="width:4.5%"><col style="width:8%"><col style="width:6.2%"><col style="width:6.5%">' +
    '<col style="width:6.5%"><col style="width:6%"><col style="width:7.5%"><col style="width:8.5%">',
    '<thead><tr><th>품목코드</th><th>품목명</th><th>규격</th><th class="c">단위</th><th class="r">현재재고</th>' +
    '<th class="r">적정재고</th><th class="c">제조일</th><th class="c">소비기한</th><th class="c">D-day</th><th class="r">구매가</th>' +
    '<th class="r">판매가</th><th class="c">보관/상태</th><th>비고</th></tr></thead>'];

  /* v11: 완제품 표의 제조일·소비기한 칸 — 값이 없으면 — 로 둡니다. v19: 앱 본체 표준 필드 `m`을 읽습니다. */
  function mgfCell(L) {
    const m = L && (L.m || L.mg);
    return m ? fd(m) : '<span class="v7m">—</span>';
  }

  function tableItem(arr, val, ws) {
    var u = st.ui.stock;
    var prods = groupProds(arr, val, ws);
    var rows = [], byUnit = new Map(), nRow = 0, have = {};
    prods.forEach(function (p) {
      var it = itemOfProduct(p), lot = productLot(p);
      if (it) have[it.id] = 1;
      var code = it ? S(it.code) : "", spec = specText(lot || it, p.u);
      var prices = new Set(p.lots.filter(L => val(L) > 0).map(L => actualPrice(L.p)));
      var purchase = prices.size > 1 ? "로트별" : prices.values().next().value;
      nRow++;
      byUnit.set(p.u, qtyDelta3((byUnit.get(p.u) || 0) + p.q));
      var stor = storagesOf(p).join(" · ");
      var stt = [stor, it && it.off ? "사용 안 함" : "사용"].filter(Boolean).join(" · ");
      rows.push('<tr ' + (lot ? 'data-lot="' + esc(lot.id) + '"' : 'data-item="' + esc(it ? it.id : "") + '"') + ' tabindex="0">' +
        cell("", code ? esc(code) : v7m(), code) +
        cell("", '<span class="v7name">' + esc(p.L.n) + "</span>", p.L.n) +
        cell("", spec ? esc(spec) : v7m()) +
        cell("c", esc(p.u)) +
        cell("r", "<b>" + num(p.q, p.u) + "</b>") +
        cell("r", v7m()) +
        cell("c", mgfCell(lot)) +
        cell("c", expDate(lot, "—")) +
        cell("c", expDday(lot)) +
        cell("r", purchase === "로트별" ? purchase : purchase != null ? stockMoney.format(purchase) + '<span class="v7unit">원</span>' : v7m()) +
        cell("r", v7m()) +
        cell("c", stt ? esc(stt) : v7m()) +
        cell("", it && it.memo && it.memo !== CATN[p.c] ? esc(it.memo) : "", it ? it.memo : "") +
        "</tr>");
    });
    /* [재고 0 포함]이면 재고 기록이 없는 등록 품목도 경리나라 품목 목록처럼 0으로 보여 줍니다. */
    if (u.zero) {
      var codes = (window.erpCatCodes && erpCatCodes(st.ui.cat)) || null;
      var catMatch = window.erpCatMatchItem || null;
      var q = u.q.trim();
      var list = [...st.items.values()].filter(function (it) {
        if (it.off || have[it.id]) return false;
        /* v26 (tabedit_navpro1223): 대분류·소분류 분류에서도 [재고 0 포함]이 품목을 맞게 거릅니다. */
        if (catMatch) { if (!catMatch(st.ui.cat, it)) return false; }
        else if (codes && codes.indexOf(it.c) < 0) return false;
        return qMatch([it.n, it.code, it.o, it.v, it.b, it.memo], q);
      }).sort(function (a, b) {
        return String(a.code || a.n).localeCompare(String(b.code || b.n), "ko", { numeric: true });
      });
      list.forEach(function (it) {
        var un = itemUnit(it), spec = specText(it, un);
        nRow++;
        byUnit.set(un, qtyDelta3(byUnit.get(un) || 0));
        rows.push('<tr data-item="' + esc(it.id) + '" tabindex="0">' +
          cell("", it.code ? esc(it.code) : v7m()) +
          cell("", '<span class="v7name">' + esc(it.n) + "</span>", it.n) +
          cell("", spec ? esc(spec) : v7m()) +
          cell("c", esc(un)) +
          cell("r", '<span class="v7m">0</span>') +
          cell("r", v7m()) +
          cell("c", v7m()) +
          cell("c", v7m()) +
          cell("c", v7m()) +
          cell("r", it.p ? won.format(Math.round(it.p)) + '<span class="v7unit">원</span>' : v7m()) +
          cell("r", v7m()) +
          cell("c", esc([WHN[itemWh(it)] || "", it.off ? "사용 안 함" : "사용"].filter(Boolean).join(" · "))) +
          cell("", it.memo && it.memo !== CATN[it.c] ? esc(it.memo) : "") +
          "</tr>");
      });
    }
    if (!rows.length)
      rows.push('<tr class="v7none"><td colspan="13">' +
        (u.q.trim() || u.flag || fCount("stock") ? "조건에 맞는 재고가 없습니다."
          : "이 구분에는 재고 기록이 없습니다. [재고 0 포함]을 켜면 등록된 품목을 0으로 보여 줍니다.") + "</td></tr>");
    var sum = [...byUnit].map(function (x) { return kg(x[1]) + " " + esc(x[0]); }).join(" · ");
    var foot = '<tfoot><tr><td colspan="4">합계 · ' + nRow + "종</td>" + cell("r", "<b>" + (sum || "0") + "</b>") +
      cell("r", "") + cell("r", "") + cell("r", "") + cell("r", "") + cell("r", "") + cell("r", "") + cell("c", "") + cell("", "") + "</tr></tfoot>";
    return '<div class="v7wrap hstock"><table class="v7t item">' + HEAD_X[0] + HEAD_X[1] + "<tbody>" + rows.join("") + "</tbody>" + foot + "</table></div>";
  }

  /* ---------------------------------------------------------------- 재고현황: 전체 */
  var HEAD_A = ['<col><col style="width:60px"><col style="width:52px"><col style="width:144px">' +
    '<col style="width:132px"><col style="width:11%">',
    '<thead><tr><th>품목</th><th>분류</th><th>보관</th><th>소비기한</th><th class="r">재고</th><th>비고</th></tr></thead>'];

  function dueCell(L) {
    if (!L.e) return '<span class="v7m">없음</span>';
    var n = dayNum(L.e) - dayNum(todayStr());
    var cls = n < 0 ? " over" : "";
    return '<span class="rf-due' + cls + '"><span>' + fd(L.e) + "</span><b>" +
      (n < 0 ? -n + "일 지남" : n === 0 ? "오늘까지" : n + "일") + "</b></span>";
  }

  function tableAll(arr, val, ws) {
    var u = st.ui.stock, rows = [], byUnit = new Map();
    arr.forEach(function (L) {
      var c = catOf(L), un = unitOf(L), q = val(L), s = lotStock(L);
      var spec = specText(L, un);
      var who = [S(L.v), S(L.o)].filter(Boolean).join(" · ");
      var whHtml = c === "M"
        ? '<span class="v7rooms">' + ws.filter(function (w) { return Math.abs(s[w]) > 1e-9; })
            .map(function (w) { return '<span class="wh wh-' + w + '">' + WHN[w] + "</span>"; }).join("") + "</span>"
        : '<span class="wh wh-' + storeOf(L) + '">' + WHN[storeOf(L)] + "</span>";
      byUnit.set(un, qtyDelta3((byUnit.get(un) || 0) + q));
      rows.push('<tr data-lot="' + esc(L.id) + '" tabindex="0">' +
        cell("", '<span class="v7name">' + esc(L.n) + "</span>" + (spec ? ' <span class="v7sub">(' + esc(spec) + ")</span>" : "") +
          '<span class="rf-who">' + (who ? esc(who) : "—") + "</span>", [L.n, who].filter(Boolean).join(" · ")) +
        cell("", (c === "M" && L.t ? mchip(L.t) : cchip(c))) +
        cell("", whHtml || v7m()) +
        cell("", dueCell(L)) +
        cell("r", "<b>" + num(q, un, true) + "</b>") +
        cell("", c === "M" ? esc(noteM(L, "R")) : esc(memoText(L))) +
        "</tr>");
    });
    if (!rows.length)
      rows.push('<tr class="v7none"><td colspan="6">' + (u.q.trim() || u.flag || fCount("stock") ? "조건에 맞는 재고가 없습니다." : "재고가 없습니다.") + "</td></tr>");
    var sum = [...byUnit].map(function (x) { return kg(x[1]) + " " + esc(x[0]); }).join(" · ");
    var foot = '<tfoot><tr><td colspan="4">합계 · ' + arr.length + "로트</td>" + cell("r", "<b>" + (sum || "0") + "</b>") + cell("", "") + "</tr></tfoot>";
    return '<div class="v7wrap hstock"><table class="v7t all">' + HEAD_A[0] + HEAD_A[1] + "<tbody>" + rows.join("") + "</tbody>" + foot + "</table></div>";
  }

  /* ---------------------------------------------------------------- 입출고내역 */
  var HEAD_LM = ['<col style="width:6.6%"><col style="width:6.2%"><col style="width:5.2%"><col style="width:11.2%">' +
    '<col style="width:6%"><col style="width:8.5%"><col style="width:8%"><col style="width:6.2%"><col style="width:6.5%"><col style="width:9%">' +
    '<col style="width:7.5%"><col style="width:10.5%"><col style="width:8.6%">',
    '<thead><tr><th>날짜</th><th>입출구분</th><th>육류</th><th>제품명</th><th>원산지</th><th>업체명</th><th>브랜드</th>' +
    '<th>소비기한</th><th class="c">D-day</th><th class="c">창고</th><th class="r">입출고 (kg)</th><th>생산품목/출고처</th><th>비고</th></tr></thead>'];

  var HEAD_LX = ['<col style="width:6.6%"><col style="width:6.4%"><col style="width:9.5%"><col style="width:21.5%">' +
    '<col style="width:11%"><col style="width:5.5%"><col style="width:9%"><col style="width:14.5%"><col style="width:16%">',
    '<thead><tr><th>날짜</th><th>입출구분</th><th>품목코드</th><th>품목명</th><th>규격</th><th class="c">단위</th>' +
    '<th class="r">수량</th><th>출고처/용도</th><th>비고</th></tr></thead>'];

  var HEAD_LA = ['<col style="width:76px"><col style="width:56px"><col><col style="width:60px"><col style="width:52px">' +
    '<col style="width:104px"><col style="width:17%">',
    '<thead><tr><th>날짜</th><th>구분</th><th>품목</th><th>분류</th><th>창고</th><th class="r">수량</th><th>출고처/비고</th></tr></thead>'];

  function kcell(k) {
    return '<span class="kk ' + kcls(k) + '">' + esc(k) + "</span>";
  }
  function inOut(k, q, unit) {
    return '<span class="' + (q > 0 ? "pos" : "neg") + '">' + sgn(q) + "</span>" + (unit && unit !== "kg" ? '<span class="v7unit">' + esc(unit) + "</span>" : "");
  }
  function destOf(t) {
    return [t.k === "출고" ? S(t.to) : "", S(t.pr)].filter(Boolean).join(" · ");
  }
  function noteOfTx(t) {
    return [t.dr ? "폐기 사유: " + S(t.dr) : "", S(t.nt), t.vd ? "취소" : ""].filter(Boolean).join(" · ");
  }

  function tableLedM(rows) {
    var out = [], last = "";
    rows.forEach(function (t) {
      var L = st.lots.get(t.l) || {}, k = kindOf(t), w = whOfTx(t, L), un = unitOf(L);
      var sep = t.d !== last; last = t.d;
      out.push('<tr class="' + (sep && out.length ? "daysep " : "") + (t.vd ? "v7void" : "") + '" data-tx="' + esc(t.id) + '" tabindex="0">' +
        cell("c", fd(t.d)) +
        cell("", kcell(k)) +
        cell("", catOf(L) === "M" && L.t ? mchip(L.t) : v7m()) +
        cell("", '<span class="v7name">' + esc(L.n || "?") + "</span>", L.n) +
        cell("", txt(L.o), L.o) +
        cell("", txt(L.v), L.v) +
        cell("", txt(L.b), L.b) +
        cell("", expDate(L, "없음")) +
        cell("c", expDday(L)) +
        cell("c", '<span class="wh wh-' + esc(w) + '">' + (mvDir(k) || WHN[w] || "") + "</span>") +
        cell("r", inOut(k, t.q, un)) +
        cell("", esc(destOf(t)), destOf(t)) +
        cell("", esc(noteOfTx(t)), noteOfTx(t)) +
        "</tr>");
    });
    return out.join("");
  }

  function tableLedX(rows) {
    var out = [], last = "";
    rows.forEach(function (t) {
      var L = st.lots.get(t.l) || {}, it = itemOfLot(L) || itemByName(L), un = unitOf(L);
      var sep = t.d !== last; last = t.d;
      out.push('<tr class="' + (sep && out.length ? "daysep " : "") + (t.vd ? "v7void" : "") + '" data-tx="' + esc(t.id) + '" tabindex="0">' +
        cell("c", fd(t.d)) +
        cell("", kcell(kindOf(t))) +
        cell("", it && it.code ? esc(it.code) : v7m()) +
        cell("", '<span class="v7name">' + esc(L.n || "?") + "</span>", L.n) +
        cell("", specText(L, un) ? esc(specText(L, un)) : v7m()) +
        cell("c", esc(un)) +
        cell("r", inOut(kindOf(t), t.q, "")) +
        cell("", esc(destOf(t)), destOf(t)) +
        cell("", esc(noteOfTx(t)), noteOfTx(t)) +
        "</tr>");
    });
    return out.join("");
  }

  function tableLedAll(rows) {
    var out = [], last = "";
    rows.forEach(function (t) {
      var L = st.lots.get(t.l) || {}, c = catOf(L), un = unitOf(L), spec = specText(L, un);
      var sep = t.d !== last; last = t.d;
      var who = [S(L.v), S(L.o)].filter(Boolean).join(" · ");
      var w = whOfTx(t, L);
      out.push('<tr class="' + (sep && out.length ? "daysep " : "") + (t.vd ? "v7void" : "") + '" data-tx="' + esc(t.id) + '" tabindex="0">' +
        cell("c", fd(t.d)) +
        cell("", kcell(kindOf(t))) +
        cell("", '<span class="v7name">' + esc(L.n || "?") + "</span>" + (spec ? ' <span class="v7sub">(' + esc(spec) + ")</span>" : "") +
          '<span class="rf-who">' + (who ? esc(who) : "—") + "</span>", [L.n, who].filter(Boolean).join(" · ")) +
        cell("", c === "M" && L.t ? mchip(L.t) : cchip(c)) +
        cell("", '<span class="wh wh-' + esc(w) + '">' + (mvDir(kindOf(t)) || WHN[w] || "") + "</span>") +
        cell("r", inOut(kindOf(t), t.q, un)) +
        cell("", esc([destOf(t), noteOfTx(t)].filter(Boolean).join(" · "))) +
        "</tr>");
    });
    return out.join("");
  }

  /* ---------------------------------------------------------------- 화면 그리기 */
  function stockActs() {
    return '<button type="button" class="b1 needs-dl" data-act="xStock">' + IC2.dl + "엑셀 다운로드</button>";
  }
  /* v9: 입출고내역에는 [엑셀 다운로드]만 둡니다(일괄등록은 입고 등록 화면 몫). */
  function ledgerActs() {
    return '<button type="button" class="b1 needs-dl" data-act="xLedger">' + IC2.dl + "엑셀 다운로드</button>";
  }
  /* v22: 입출고내역과 같은 자리 순서 — [검색] -> [필터] -> [소비기한 정렬] -> [전체·냉동·냉장] -> [재고 0 포함].
     필터·정렬이 두 화면에서 같은 x 좌표에 오도록 세그먼트를 뒤로 옮겼습니다.
     오른쪽 끝은 고른 행으로 바로 입출고하는 [입고] [출고]만 씁니다(1920px 양끝 벌림 없음). */
  function stockTools() {
    var u = st.ui.stock;
    return '<div class="v7tools">' +
      '<div class="v7tl"><label class="srch">' + IC2.search + '<input type="search" data-f="stock.q" placeholder="품목명, 업체, 원산지, 브랜드 검색" value="' + esc(u.q) + '" aria-label="검색"></label>' +
      filterBtn("stock") + erpSortControl() + erpRoomButtons() +
      '<label class="chk2"><input type="checkbox" data-f="stock.zero"' + (u.zero ? " checked" : "") + ">재고 0 포함</label></div>" +
      '<div class="v7tr" id="v7StockActs">' + stockActsHtml() + "</div>" +
      "</div>";
  }
  function kindSeg7() {
    var f = (st.ui.ledger.f || {}).k || [];
    var cur = f.length === 0 ? "" : f.length === 1 ? f[0] : f.length === 2 && f.indexOf("해동") >= 0 && f.indexOf("재냉동") >= 0 ? "이동" : "";
    return '<div class="seg2 led-kseg" role="group" aria-label="기록 종류">' +
      [["", "전체"], ["입고", "입고"], ["출고", "출고"], ["이동", "이동"], ["조정", "조정"], ["폐기", "폐기"]].map(function (o) {
        return '<button type="button" data-v7kind="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + o[1] + "</button>";
      }).join("") + "</div>";
  }
  /* v22: 재고현황 툴바와 같은 자리 순서 — [검색] -> [필터] -> [📅 | 기간설정 ▾] -> [전체·입고·출고·이동·조정·폐기].
     재고현황의 [필터]·[소비기한 정렬]과 같은 x 좌표에 오도록 세그먼트를 뒤로 옮겼습니다.
     `< 2026.12.01 - 12.31 >` 화살표 상자는 없애고, 재고현황 [↑↓ | 소비기한 ▾] 과
     똑같은 34px 흰 상자로 기간을 고릅니다.
     오른쪽 끝은 재고현황과 같은 [입고] [출고], 그 왼쪽에 고른 기록의 [로트 보기] [이 기록 취소]입니다. */
  function ledgerTools() {
    var u = st.ui.ledger;
    return '<div class="v7tools">' +
      '<div class="v7tl"><label class="srch">' + IC2.search + '<input type="search" data-f="ledger.q" placeholder="품목명, 업체, 출고처, 용도, 비고 검색" value="' + esc(u.q) + '" aria-label="검색"></label>' +
      filterBtn("ledger") + ledPeriodBox() + kindSeg7() + "</div>" +
      '<div class="v7tr" id="v7LedActs">' + ledgerActsHtml() + "</div>" +
      "</div>";
  }

  /* v15: 기간 프리셋 -- 화면(erp-v2.js)의 기간 칸과 같은 값(today·week·month·prev·quarter·all)을 씁니다.
     칸에는 늘 `기간설정` 만 보이고, 적용된 실제 날짜 범위는 title 툴팁으로 안내합니다. */
  function perRanges7() {
    var t = todayStr(), now = new Date(), ym = ymOf(t), pym = addMonths(ym, -1);
    function add(n) { var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n); return isoD(d); }
    var dow = (now.getDay() + 6) % 7;
    return [
      { k: "today", l: "오늘", f: t, t: t },
      { k: "week", l: "이번 주", f: add(-dow), t: add(6 - dow) },
      { k: "month", l: "이번 달", f: ym + "-01", t: lastDay(ym) },
      { k: "prev", l: "지난 달", f: pym + "-01", t: lastDay(pym) },
      { k: "quarter", l: "최근 3개월", f: addMonths(ym, -2) + "-01", t: lastDay(ym) },
      { k: "all", l: "전체 기간", f: "", t: "" }
    ];
  }
  function ledPeriodBox() {
    var u = st.ui.ledger, sig = (u.from || "") + "|" + (u.to || ""), range = periodText(u.from, u.to);
    return '<div class="erp-sort per-set" role="group" aria-label="기간 설정">' +
      '<button type="button" data-act="openPeriod" aria-label="기간 설정" title="달력에서 기간을 직접 고릅니다">' + IC2.cal + "</button>" +
      '<select data-led-period data-sig="' + esc(sig) + '" aria-label="기간 설정, ' + esc(range) + '" title="' + esc(range) + '">' +
      '<option value="cur" selected>기간설정</option>' +
      perRanges7().map(function (p) { return '<option value="' + p.k + '">' + p.l + "</option>"; }).join("") +
      '<option value="pick">직접 입력…</option></select></div>';
  }

  /* v15: 프리셋을 고르면 화면(erp-v2.js)의 기간 처리기가 먼저 u.from·u.to 를 바꿉니다.
     그다음 이 처리기가 표를 다시 그리고, 기간설정 칸의 title 에 실제 날짜 범위를 남깁니다. */
  document.addEventListener("change", function (ev) {
    if (!ev.target.closest) return;
    var ps = ev.target.closest("#main .v7tools [data-led-period]");
    if (!ps) return;
    /* `기간설정`(지금 값)과 `직접 입력…`(달력 창)은 erp-v2.js 가 처리합니다. */
    if (ps.value === "cur" || ps.value === "pick") return;
    updateLedgerDesk();
  });

  /* v15: 표만 다시 그려지는 경우에도 기간설정 칸이 `기간설정` 으로 돌아와 있고
     title·aria-label 에 지금 적용된 실제 날짜 범위가 남도록 맞춥니다. */
  function syncLedPeriod() {
    var s = document.querySelector("#main .v7tools [data-led-period]");
    if (!s) return;
    var u = st.ui.ledger, sig = (u.from || "") + "|" + (u.to || ""), range = periodText(u.from, u.to);
    if (s.getAttribute("data-sig") !== sig) s.setAttribute("data-sig", sig);
    if (s.value !== "cur") s.value = "cur";
    s.title = range;
    s.setAttribute("aria-label", "기간 설정, " + range);
  }

  function renderStockDesk() {
    resetStockSelection();
    if (typeof erpNavSync === "function") erpNavSync();
    var head = ph(erpStockTitle(), "엑셀처럼 한 장의 표로 봅니다 · 행을 고르고 [출고], [입고]는 품목을 검색해 등록합니다(두 번 누르면 로트 상세)", stockActs());
    var nd = noData();
    if (nd) { $("#main").innerHTML = head + erpStockTabs() + nd; return; }
    $("#main").innerHTML = head + erpStockTabs() + stockTools() +
      '<div class="chips v7chips" id="stockChips"></div><div id="v7Body"></div>';
    $("#main > .ph").insertAdjacentHTML("afterend", '<div class="rf-sum" id="rfSum"></div>');
    updateStockDesk();
  }

  function updateStockDesk() {
    var box = $("#v7Body");
    if (!box) return false;
    var ch = $("#stockChips");
    if (ch) ch.innerHTML = chipsHtml("stock");
    var nd = noData();
    if (nd) { box.innerHTML = nd; selStock = { lot: "", item: "", name: "", wh: "" }; paintStockActs(); return true; }
    var r = stockRows(), arr = r.arr, val = r.val, ws = r.ws;
    var seen = {}, kinds = [];
    arr.forEach(function (L) { var c = catOf(L); if (!seen[c]) { seen[c] = 1; kinds.push(c); } });
    var kind = kinds.length === 0 ? kindOfCat() : kinds.length === 1 ? kinds[0] : seen.M ? "ALL" : "X";
    paintSummary(arr, val);
    box.innerHTML = (kind === "M" ? tableRaw(arr, ws) : kind === "ALL" ? tableAll(arr, val, ws) : tableItem(arr, val, ws)) +
      (kind === "ALL" ? '<aside class="rf-panel" id="rfPanel" aria-label="선택한 로트 상세"></aside>' : "");
    applyStockSel();
    return true;
  }

  /* 표에 보이는 로트를 기준으로 한 요약(검색·필터·분류를 그대로 따릅니다). */
  function paintSummary(arr, val) {
    var box = $("#rfSum");
    if (!box) return;
    var meat = 0, lots = 0, soon = 0, over = 0, today = dayNum(todayStr());
    arr.forEach(function (L) {
      var q = val(L);
      if (!(q > 1e-9)) return;
      lots++;
      if (catOf(L) === "M") meat = qtyDelta3(meat + q);
      if (!L.e) return;
      var n = dayNum(L.e) - today;
      if (n < 0) over++; else if (n <= 30) soon++;
    });
    function item(label, v, unit, cls) {
      return '<div class="' + (cls || "") + '"><small>' + label + "</small><strong>" + v + "<em>" + unit + "</em></strong></div>";
    }
    box.innerHTML = item("원료육 재고", kg(meat), "kg") + item("보관 중인 로트", lots, "개") +
      item("소비기한 30일 이내", soon, "건") + item("소비기한 지남", over, "건", over ? "over" : "");
  }

  /* 고른 로트의 상세. 표에서 행을 고를 때마다 다시 그립니다(자동 선택은 하지 않습니다). */
  function paintPanel() {
    var box = $("#rfPanel");
    if (!box) return;
    var L = selStock.lot ? st.lots.get(selStock.lot) : null;
    if (!L) { box.innerHTML = '<p class="rf-empty">표에서 로트를 고르면<br>상세가 여기에 표시됩니다.</p>'; return; }
    var un = unitOf(L), q = totOf(L.id), p = actualPrice(L.p);
    function row(k, v) { return "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>"; }
    var log = st.txs.filter(function (t) { return t.l === L.id && !t.vd; }).slice(-4).reverse().map(function (t) {
      return "<div><span>" + fd(t.d) + " " + esc(kindOf(t)) + (t.to ? " · " + esc(t.to) : "") + "</span><b>" + sgn(t.q) + "</b></div>";
    }).join("");
    var s = lotStock(L), where = WHS.filter(function (w) { return Math.abs(s[w]) > 1e-9; })
      .map(function (w) { return WHN[w] + " " + kg(s[w]); }).join(" · ");
    box.innerHTML = "<h2>" + esc(L.n) + "</h2>" +
      '<p class="rf-who">' + esc([S(L.v), S(L.o), S(L.b)].filter(Boolean).join(" · ") || "—") + "</p>" +
      '<p class="rf-big">' + kg(q) + "<em>" + esc(un) + "</em></p>" +
      '<p class="rf-who">' + esc(where || "재고 없음") + "</p>" +
      "<dl>" + row("소비기한", L.e ? fd(L.e) : "없음") + row("입고일", L.i ? fd(L.i) : "—") +
      row("단가", p != null ? stockMoney.format(p) + "원" : "미등록") +
      row("재고 금액", p != null ? stockMoney.format(stockAmount(q, p)) + "원" : "—") + "</dl>" +
      '<h3>최근 기록</h3><div class="rf-log">' + (log || '<p class="rf-who">기록이 없습니다.</p>') + "</div>" +
      '<div class="rf-acts"><button type="button" class="b1" data-rf-open="' + esc(L.id) + '">상세 보기</button>' +
      '<button type="button" class="b1 rf-pri needs-write" data-v7act="out">이 로트 출고</button></div>';
  }
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-rf-open]");
    if (b) openLot(b.getAttribute("data-rf-open"), selStock.wh);
  });

  function renderLedgerDesk() {
    resetLedgerSelection();
    if (typeof erpNavSync === "function") erpNavSync();
    var head = ph("입출고내역", "기간과 조건으로 기록을 찾습니다", ledgerActs());
    var nd = noData();
    if (nd) { $("#main").innerHTML = head + erpLedgerTabs() + nd; return; }
    $("#main").innerHTML = head + erpLedgerTabs() + ledgerTools() +
      '<div class="chips v7chips" id="ledChips"></div><div id="v7LBody"></div>';
    updateLedgerDesk();
  }

  function updateLedgerDesk() {
    var box = $("#v7LBody");
    if (!box) return false;
    syncLedPeriod();
    var ch = $("#ledChips");
    if (ch) ch.innerHTML = chipsHtml("ledger");
    var nd = noData();
    if (nd) { box.innerHTML = nd; selTx = ""; paintLedgerActs(); return true; }
    var u = st.ui.ledger, rows = ledgerRows(), shown = rows.slice(0, u.limit);
    var seen = {}, kinds = [];
    rows.forEach(function (t) { var c = catOf(st.lots.get(t.l) || {}); if (!seen[c]) { seen[c] = 1; kinds.push(c); } });
    var kind = kinds.length === 0 ? kindOfCat() : kinds.length === 1 ? kinds[0] : seen.M ? "ALL" : "X";
    var body;
    if (!shown.length) {
      var cols = kind === "M" ? 13 : kind === "ALL" ? 7 : 9;
      body = '<div class="v7wrap wl"><table class="v7t led"><tbody><tr class="v7none"><td colspan="' + cols + '">' +
        (u.q.trim() || fCount("ledger") ? "조건에 맞는 기록이 없습니다." : "이 기간의 기록이 없습니다. 기간을 넓혀 보세요.") + "</td></tr></tbody></table></div>";
    } else if (kind === "M") {
      body = '<div class="v7wrap wl"><table class="v7t led raw">' + HEAD_LM[0] + HEAD_LM[1] + "<tbody>" + tableLedM(shown) + "</tbody></table></div>";
    } else if (kind === "ALL") {
      body = '<div class="v7wrap wl"><table class="v7t led all">' + HEAD_LA[0] + HEAD_LA[1] + "<tbody>" + tableLedAll(shown) + "</tbody></table></div>";
    } else {
      body = '<div class="v7wrap wl"><table class="v7t led item">' + HEAD_LX[0] + HEAD_LX[1] + "<tbody>" + tableLedX(shown) + "</tbody></table></div>";
    }
    var foot = '<div class="v7foot"><span class="v7cnt">' + rows.length + "건 중 " + shown.length + "건 표시" +
      (rows.length ? " · " + fd(rows[rows.length - 1].d) + " ~ " + fd(rows[0].d) : "") + "</span>" +
      (rows.length > shown.length ? '<button type="button" class="more1" data-act="more" data-k="ledger">' + (rows.length - shown.length) + "건 더 보기</button>" : "") +
      "</div>";
    box.innerHTML = body + foot + (kind === "ALL" ? '<aside class="rf-panel" id="rfLedPanel" aria-label="선택한 기록 상세"></aside>' : "");
    applyLedgerSel();
    return true;
  }

  /* ---------------------------------------------------------------- 기존 화면 갈아 끼우기 */
  var baseStock = window.renderStock, baseUpdateStock = window.updateStock;
  var baseLedger = window.renderLedger, baseUpdateLedger = window.updateLedger;

  /* 데스크탑 모드일 때만 #main 에 v7desk 표시를 달아, 페이지 셸(좌우 여백·머리글 높이)을
     모바일 모드(.pcstock·#ledBody)와 같은 규격으로 맞춘다(erp-v7.css 5번 항목). */
  function markDesk(on) {
    var m = $("#main");
    if (m) m.classList.toggle("v7desk", !!on);
  }

  window.renderStock = function () {
    markDesk(isDesk());
    if (!isDesk()) return baseStock.apply(this, arguments);
    return renderStockDesk();
  };
  window.updateStock = function () {
    if (isDesk() && $("#v7Body")) return updateStockDesk();
    return baseUpdateStock.apply(this, arguments);
  };
  window.renderLedger = function () {
    markDesk(isDesk());
    if (!isDesk()) return baseLedger.apply(this, arguments);
    return renderLedgerDesk();
  };
  window.updateLedger = function () {
    if (isDesk() && $("#v7LBody")) return updateLedgerDesk();
    return baseUpdateLedger.apply(this, arguments);
  };

  /* 다른 화면(대시보드·입출고등록 등)으로 갈 때는 v7desk 표시를 지워
     그 화면들의 기존 여백을 그대로 둔다. */
  var basePage = window.renderPage;
  window.renderPage = function () {
    var r = st.ui.route;
    markDesk((r === "stock" || r === "ledger") && isDesk());
    return basePage.apply(this, arguments);
  };

  /* 제목 옆에 [데스크탑 | 모바일] */
  var basePh = window.ph;
  window.ph = function (title, sub, acts) {
    var r = st.ui.route;
    if ((r === "stock" || r === "ledger") && wide()) acts = viewSeg() + (acts || "");
    return basePh(title, sub, acts);
  };

  /* ---------------------------------------------------------------- 이벤트 */
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-v7view]");
    if (b) {
      ev.preventDefault();
      var want = b.getAttribute("data-v7view");
      if (want === mode()) return;
      setMode(want);
      st.ui.stock.limit = 150;
      st.ui.ledger.limit = 150;
      renderPage();
      return;
    }
    var k = ev.target.closest("[data-v7kind]");
    if (k) {
      ev.preventDefault();
      var v = k.getAttribute("data-v7kind"), u = st.ui.ledger;
      u.f = u.f || {};
      if (!v) delete u.f.k;
      else if (v === "이동") u.f.k = ["해동", "재냉동"];
      else u.f.k = [v];
      u.limit = 150;
      renderLedgerDesk();
    }
  }, true);

  /* 창 폭이 760px을 넘나들면 보기 방식을 다시 그립니다. v19: 입고·출고 입력 화면과 열린 창도 함께 맞춥니다. */
  var mq = window.matchMedia("(min-width:760px)"), wasWide = mq.matches, tW = 0;
  function onWide() {
    clearTimeout(tW);
    tW = setTimeout(function () {
      var now = mq.matches;
      if (now === wasWide) return;
      wasWide = now;
      var r = st.ui.route;
      if (r === "stock" || r === "ledger" || r === "entry") renderPage();
      if (st.sheet && typeof renderSheet === "function") { try { renderSheet(); } catch (e) {} }
      if ((st.qe || st.io) && window.ERPV2 && ERPV2.renderQuick) { try { ERPV2.renderQuick(); } catch (e) {} }
    }, 120);
  }
  if (mq.addEventListener) mq.addEventListener("change", onWide);
  else if (mq.addListener) mq.addListener(onWide);


  /* =================================================================
     v10: 데스크탑 표 행 선택 + 오른쪽 작업 버튼
     - 한 번 누르면 그 행을 고르고(연한 파란 하이라이트), 두 번 누르면 예전처럼 상세 창이 열립니다.
     - 고른 행은 검색·필터·정렬·등록으로 표를 다시 그려도 그대로 남습니다.
     - 실제 휴대폰(≤759px)·모바일 모드(.pcstock) 화면은 이 코드의 영향을 받지 않습니다.
     ================================================================= */
  var selStock = { lot: "", item: "", name: "", wh: "" };
  var selTx = "";
  function resetStockSelection() { selStock = { lot: "", item: "", name: "", wh: "" }; }
  function resetLedgerSelection() { selTx = ""; }

  function paintStockActs() {
    var b = $("#v7StockActs");
    if (b) b.innerHTML = stockActsHtml();
    paintPanel();
  }
  function paintLedgerActs() {
    var b = $("#v7LedActs");
    if (b) b.innerHTML = ledgerActsHtml();
    paintLedgerPanel();
  }

  /* 고른 기록의 상세. 버튼은 툴바의 [로트 보기] [이 기록 취소]와 같은 동작·같은 조건입니다. */
  function paintLedgerPanel() {
    var box = $("#rfLedPanel");
    if (!box) return;
    var t = txOf(selTx);
    if (!t) { box.innerHTML = '<p class="rf-empty">표에서 기록을 고르면<br>상세가 여기에 표시됩니다.</p>'; return; }
    var L = st.lots.get(t.l) || {}, un = unitOf(L), w = whOfTx(t, L), p = txPrice(t);
    var canVoid = !!(!t.vd && t.k !== "기초" && !locked(t.d) && st.canWrite !== false);
    function row(k, v) { return "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>"; }
    box.innerHTML = "<h2>" + esc(L.n || "?") + "</h2>" +
      '<p class="rf-who">' + esc([S(L.v), S(L.o), S(L.b)].filter(Boolean).join(" · ") || "—") + "</p>" +
      '<p class="rf-big">' + sgn(t.q) + "<em>" + esc(un) + "</em></p>" +
      '<p class="rf-who">' + esc(kindOf(t)) + (t.vd ? " · 취소됨" : "") + "</p>" +
      "<dl>" + row("날짜", fd(t.d)) + row("창고", esc(WHN[w] || "—")) +
      row("출고처/용도", esc(destOf(t) || "—")) + row("비고", esc(noteOfTx(t) || "—")) +
      row("단가", p != null ? stockMoney.format(p) + "원" : "미등록") +
      row("금액", p != null ? stockMoney.format(stockAmount(Math.abs(t.q), p)) + "원" : "—") + "</dl>" +
      '<div class="rf-acts"><button type="button" class="b1" data-v7act="txlot">로트 보기</button>' +
      '<button type="button" class="b1 needs-write" data-v7act="txvoid"' + (canVoid ? "" : " disabled") + ">이 기록 취소</button></div>";
  }

  /* 재고현황 오른쪽 끝: [선택: 품목명] [입고] [출고]
     v12: 아무 행도 고르지 않았을 때도 [입고]는 열려 있고, 누르면 빈 입고 창에서 품목을 검색합니다.
     v18: [출고]도 언제나 열려 있습니다. 고른 로트에 재고가 있으면 그 로트로 바로 열리고,
          아무 행도 고르지 않았거나 재고가 0인 행이면 빈 출고 창에서 품목·로트를 검색합니다. */
  function stockActsHtml() {
    var s = selStock, has = !!(s.lot || s.item);
    var nm = has ? (s.name || "이름 없는 품목") : "선택 안 함";
    var outOk = !!(s.lot && totOf(s.lot) > 1e-9);
    var outWhy = outOk ? nm + " 출고 등록" : "품목을 검색해 출고합니다(표에서 행을 고르면 그 로트로 바로 열립니다)";
    /* v13: [입고]는 표에서 무엇을 골랐든 항상 빈 창(품목 선택 전)으로 엽니다. */
    var inWhy = "품목을 검색해 입고합니다(표에서 고른 행은 쓰지 않습니다)";
    return '<span class="v7pick' + (has ? "" : " none") + '" title="' +
        esc(has ? "고른 행: " + nm : "고른 행이 없습니다. [입고]를 누르면 품목을 검색해 고릅니다") + '">' +
        '<span class="v7pick-l">선택</span><b>' + esc(nm) + "</b></span>" +
      '<button type="button" class="b1 v7act needs-write" data-v7act="in" title="' + esc(inWhy) + '">' + IC2.in + "입고</button>" +
      '<button type="button" class="b1 v7act needs-write" data-v7act="out"' +
        ' title="' + esc(outWhy) + '">' + IC2.out + "출고</button>";
  }

  /* v22: 입출고내역 오른쪽 끝 — 재고현황과 같은 맨 오른쪽 자리에 [입고] [출고],
     그 왼쪽에 고른 기록의 [로트 보기] [이 기록 취소]와 [선택: 날짜·종류·품목]을 둡니다. */
  function txOf(id) {
    if (!id) return null;
    for (var i = 0; i < st.txs.length; i++) if (st.txs[i].id === id) return st.txs[i];
    return null;
  }
  function ledgerActsHtml() {
    var t = txOf(selTx), L = t ? st.lots.get(t.l) : null;
    var nm = t ? [fd(t.d), kindOf(t), L ? S(L.n) : ""].filter(Boolean).join(" · ") : "행을 먼저 고르세요";
    var canVoid = !!(t && !t.vd && t.k !== "기초" && !locked(t.d) && st.canWrite !== false);
    var why = !t ? "기록을 먼저 고르세요"
      : t.vd ? "이미 취소된 기록입니다"
      : t.k === "기초" ? "기초 재고 기록은 취소할 수 없습니다"
      : locked(t.d) ? "마감된 달의 기록은 취소할 수 없습니다"
      : "이 기록을 취소합니다 (사유 입력)";
    return '<span class="v7pick' + (t ? "" : " none") + '" title="' +
        esc(t ? "고른 기록: " + nm : "표에서 기록을 누르면 그 기록으로 작업합니다") + '">' +
        '<span class="v7pick-l">선택</span><b>' + esc(nm) + "</b></span>" +
      '<span class="v7sep" aria-hidden="true"></span>' +
      '<button type="button" class="b1 v7act" data-v7act="txlot"' + (t ? "" : " disabled") +
        ' title="' + esc(t ? "이 기록의 로트 정보를 엽니다" : "기록을 먼저 고르세요") + '">로트 보기</button>' +
      '<button type="button" class="b1 v7act needs-write" data-v7act="txvoid"' + (canVoid ? "" : " disabled") +
        ' title="' + esc(why) + '">이 기록 취소</button>' +
      '<span class="v7sep" aria-hidden="true"></span>' +
      '<button type="button" class="b1 v7act needs-write" data-v7act="in"' +
        ' title="품목을 검색해 입고합니다(표에서 고른 기록은 쓰지 않습니다)">' + IC2.in + "입고</button>" +
      '<button type="button" class="b1 v7act needs-write" data-v7act="out"' +
        ' title="품목을 검색해 출고합니다(표에서 고른 기록은 쓰지 않습니다)">' + IC2.out + "출고</button>";
  }

  function readStockRow(tr) {
    var s = { lot: "", item: "", name: "", wh: "" };
    if (!tr) return s;
    var lot = tr.getAttribute("data-lot") || "", item = tr.getAttribute("data-item") || "";
    if (lot) {
      var L = st.lots.get(lot);
      s.lot = lot;
      s.name = L ? S(L.n) : "";
      var w = tr.querySelector(".wh.wh-R, .wh.wh-F");
      if (w) s.wh = w.classList.contains("wh-R") ? "R" : "F";
    } else if (item) {
      var it = st.items.get(item);
      s.item = item;
      s.name = it ? S(it.n) : "";
    }
    return s;
  }
  function markRows(rows, hit) {
    for (var i = 0; i < rows.length; i++) {
      var on = rows[i] === hit;
      if (on) { rows[i].classList.add("v7sel"); rows[i].setAttribute("aria-selected", "true"); }
      else { rows[i].classList.remove("v7sel"); rows[i].removeAttribute("aria-selected"); }
    }
  }
  function stockRowEls() {
    var box = $("#v7Body");
    return box ? box.querySelectorAll("tbody tr[data-lot], tbody tr[data-item]") : null;
  }

  /* v12: 표를 새로 그린 뒤에는 이미 고른 행이 남아 있을 때만 그대로 유지합니다.
     처음 들어왔을 때나 고른 행이 사라졌을 때는 아무 행도 고르지 않은 상태로 둡니다. */
  function applyStockSel() {
    var rows = stockRowEls();
    if (!rows || !rows.length) { selStock = { lot: "", item: "", name: "", wh: "" }; paintStockActs(); return; }
    var hit = null, i;
    /* v20: 고른 행을 기억할 때 로트 번호뿐 아니라 창고(F/R)까지 함께 맞춥니다.
       냉장고 행을 골랐으면 표를 다시 그려도 냉장고 행이 그대로 남고, 그 창고 재고가 없어져 행이 사라지면
       냉동고 행으로 튀지 않고 선택을 풉니다. */
    for (i = 0; i < rows.length; i++) {
      if (selStock.lot && rows[i].getAttribute("data-lot") === selStock.lot) {
        if (!selStock.wh || readStockRow(rows[i]).wh === selStock.wh) { hit = rows[i]; break; }
      } else if (selStock.item && !selStock.lot && rows[i].getAttribute("data-item") === selStock.item) { hit = rows[i]; break; }
    }
    if (hit) { markRows(rows, hit); selStock = readStockRow(hit); }
    else { markRows(rows, null); selStock = { lot: "", item: "", name: "", wh: "" }; }
    paintStockActs();
  }
  /* v12: 입출고내역도 처음에는 아무 기록도 고르지 않습니다. */
  function applyLedgerSel() {
    var box = $("#v7LBody");
    var rows = box ? box.querySelectorAll("tbody tr[data-tx]") : null;
    if (!rows || !rows.length) { selTx = ""; paintLedgerActs(); return; }
    var hit = null, i;
    for (i = 0; i < rows.length; i++) if (rows[i].getAttribute("data-tx") === selTx) { hit = rows[i]; break; }
    if (!hit) { markRows(rows, null); selTx = ""; paintLedgerActs(); return; }
    markRows(rows, hit);
    selTx = hit.getAttribute("data-tx") || "";
    paintLedgerActs();
  }

  /* 한 번 누르면 선택(예전처럼 상세 창이 열리지 않게 여기서 멈춥니다). */
  document.addEventListener("click", function (ev) {
    if (!ev.target.closest) return;
    var tr = ev.target.closest("#v7Body tbody tr[data-lot], #v7Body tbody tr[data-item]");
    if (!tr) return;
    ev.preventDefault(); ev.stopPropagation();
    /* v13: 이미 고른 행을 다시 누르면 선택을 풀고, 다른 행을 누르면 그 행을 고릅니다. */
    if (tr.classList.contains("v7sel")) {
      markRows(stockRowEls(), null);
      selStock = { lot: "", item: "", name: "", wh: "" };
    } else {
      markRows(stockRowEls(), tr);
      selStock = readStockRow(tr);
    }
    paintStockActs();
  }, true);
  document.addEventListener("click", function (ev) {
    if (!ev.target.closest) return;
    var tr = ev.target.closest("#v7LBody tbody tr[data-tx]");
    if (!tr) return;
    ev.preventDefault(); ev.stopPropagation();
    var box = $("#v7LBody");
    if (box) markRows(box.querySelectorAll("tbody tr[data-tx]"), tr);
    selTx = tr.getAttribute("data-tx") || "";
    paintLedgerActs();
  }, true);

  /* 두 번 누르면 예전처럼 로트/전표 상세 창 */
  document.addEventListener("dblclick", function (ev) {
    if (!ev.target.closest) return;
    var s = ev.target.closest("#v7Body tbody tr[data-lot], #v7Body tbody tr[data-item]");
    if (s) {
      ev.preventDefault();
      if (s.getAttribute("data-lot")) openLot(s.getAttribute("data-lot"), readStockRow(s).wh);
      else openItem(s.getAttribute("data-item"));
      return;
    }
    var t = ev.target.closest("#v7LBody tbody tr[data-tx]");
    if (t) { ev.preventDefault(); openTx(t.getAttribute("data-tx")); }
  }, true);

  /* 화면에 이미 있는 버튼과 똑같은 일을 시키기 위해, 같은 data-act 버튼을 눌러 줍니다. */
  function tapBtn(attrs) {
    var b = document.createElement("button");
    b.type = "button";
    for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) b.setAttribute(k, attrs[k]);
    b.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0";
    document.body.appendChild(b);
    b.click();
    if (b.parentNode) b.parentNode.removeChild(b);
  }

  /* v13: 재고현황 툴바 [입고]는 표에서 어떤 행을 골라 두었든 항상 "입고할 품목을 선택하세요."
     빈 상태로 엽니다. 특정 품목·로트를 바로 넣거나 빼려면 표의 행을 두 번 눌러 상세 창에서 하면 됩니다.
     [출고]는 지금까지처럼 고른 로트로 엽니다. */
  function doStockAct(kind, fromLedger) {
    if (st.canWrite === false) { toast("보기 전용 권한이라 등록할 수 없습니다."); return; }
    if (kind === "in") {
      tapBtn({ "data-act": "qin" });
      return;
    }
    /* v18: [출고]는 행을 고르지 않아도 열립니다.
       - 고른 로트에 재고가 있으면 그 로트로 바로 (예전과 같음)
       - 아무 행도 안 골랐거나 재고가 0인 행이면 빈 출고 창에서 품목·로트를 검색해 출고
       - 입출고내역 툴바의 [출고]는 재고현황에서 고른 행을 쓰지 않습니다(fromLedger). */
    var s = fromLedger ? { lot: "", item: "", name: "", wh: "" } : selStock;
    var L = s.lot ? st.lots.get(s.lot) : null;
    if (!L || !(totOf(s.lot) > 1e-9)) { tapBtn({ "data-act": "qout" }); return; }
    tapBtn({ "data-act": "qout", "data-v": prodKey(L), "data-wh": s.wh || "" });
    /* 창 위쪽 설명도 고른 로트의 원산지·업체·브랜드로 맞춥니다(기본값은 그 품목의 첫 로트). */
    if (st.qe) st.qe.ctxKey = [S(L.o), S(L.v), S(L.b)].join("|");
    var sel = document.querySelector('#pop select[data-qf="lot"]');
    if (sel) {
      var has = false;
      for (var i = 0; i < sel.options.length; i++) if (sel.options[i].value === s.lot) { has = true; break; }
      if (has && sel.value !== s.lot) sel.value = s.lot;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  document.addEventListener("click", function (ev) {
    if (!ev.target.closest) return;
    var b = ev.target.closest("[data-v7act]");
    if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    var k = b.getAttribute("data-v7act");
    if (k === "in" || k === "out") { doStockAct(k, !!b.closest("#v7LedActs")); return; }
    var t = txOf(selTx);
    if (!t) return;
    if (k === "txlot") tapBtn({ "data-act": "txLot", "data-id": t.l });
    else if (k === "txvoid") tapBtn({ "data-act": "void", "data-id": t.id });
  }, true);

  window.ERPV10 = {
    sel: function () { return { stock: selStock, tx: selTx }; },
    applyStock: applyStockSel,
    applyLedger: applyLedgerSel,
    resetStock: resetStockSelection,
    resetLedger: resetLedgerSelection
  };

  window.ERPV7 = {
    mode: mode,
    isDesk: isDesk,
    setMode: setMode,
    renderStock: renderStockDesk,
    renderLedger: renderLedgerDesk
  };
})();
