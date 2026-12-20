/* =====================================================================
   Desktop inventory and transaction tables, with a separate mobile layout.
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
  function memoText(L) {
    var it = itemOfLot(L) || itemByName(L);
    var m = S(it ? it.memo : "");
    return m && m !== CATN[catOf(L)] ? m : "";
  }
  // Reuse column widths for individual lots and grouped product rows.
  var STOCK_COLUMNS = [["구분",6],["품목명",19],["현재재고",10,"r"],["소비기한",13],
    ["보관",7],["업체 · 원산지",13],["입고일 · 제조일",9],["단가",7,"r"],["재고금액",8,"r"],["비고",8]];
  var LEDGER_COLUMNS = [["날짜",8],["유형",7],["구분",7],["품목명",25],["업체 · 원산지",15],
    ["창고",8],["수량",11,"r"],["출고처 · 비고",19]];

  function desktopTable(wrap, style, columns, rows, foot) {
    var widths = columns.map(function (c) { return '<col style="width:' + c[1] + '%">'; }).join("");
    var labels = columns.map(function (c) { return '<th scope="col"' + (c[2] ? ' class="' + c[2] + '"' : "") + ">" + c[0] + "</th>"; }).join("");
    return '<div class="v7wrap ' + wrap + '"><table class="v7t ' + style + '"><colgroup>' +
      widths + '</colgroup><thead><tr>' + labels + '</tr></thead><tbody>' + rows + '</tbody>' + (foot || '') + '</table></div>';
  }

  function emptyTableRow(columns, message) {
    return '<tr class="v7none"><td colspan="' + columns + '">' + esc(message) + "</td></tr>";
  }

  function stockIsGrouped() {
    var c = st.ui.cat;
    var categories = (window.erpCatCodes && erpCatCodes(c)) || [c];
    return c !== "all" && categories.indexOf("M") < 0;
  }

  function stockDate(date, amount, unit) {
    if (!date) return v7m();
    var remaining = dday(date);
    if (remaining == null) return v7m();
    var level = remaining < 0 ? "expired" : remaining <= 7 ? "urgent" : "";
    return '<span class="v7exp ' + level + '">' + fd(date) + '<small>' + ddText(remaining) +
      (amount == null ? "" : " · " + kg(amount) + " " + esc(unit)) + "</small></span>";
  }

  function stockRoomLabel(w) {
    return '<span class="wh wh-' + esc(w) + '">' + esc(WHN[w] || "") + "</span>";
  }

  function stockIdentity(L, item, wh) {
    return L.id ? 'data-lot="' + esc(L.id) + '" data-wh="' + esc(wh || "") + '"' : 'data-item="' + esc(item.id) + '"';
  }

  function lotStockRows(result) {
    var rows = [];
    result.arr.forEach(function (L) {
      var s = lotStock(L), c = catOf(L);
      var rooms = result.ws.filter(function (w) { return Math.abs(s[w]) > 1e-9; });
      if (!rooms.length) {
        var store = storeOf(L);
        if (c !== "M" && !result.ws.includes(store)) return;
        rooms = [result.ws.includes(store) ? store : result.ws[0]];
      }
      rooms.forEach(function (w) {
        var q = qtyDelta3(s[w] || 0), u = unitOf(L), p = priceOf(L);
        rows.push({
          target: stockIdentity(L, null, w), category: c === "M" && L.t ? mchip(L.t) : cchip(c),
          name: L.n, spec: [specText(L, u), L.b].filter(Boolean).join(" · "),
          q: q, u: u, expiry: stockDate(L.e), room: stockRoomLabel(w),
          supply: [L.v, L.o].filter(Boolean).join(" · "),
          date: L.i ? fd(L.i) : "", price: p, value: p ? q * p : null,
          memo: c === "M" ? noteM(L, w) : memoText(L)
        });
      });
    });
    return rows;
  }

  function productStockRows(result) {
    var rows = [], listed = new Set();
    groupProds(result.arr, result.val, result.ws).forEach(function (p) {
      var item = itemOfProduct(p);
      if (item) listed.add(item.id);
      var positive = p.lots.filter(function (L) { return result.val(L) > 1e-9; });
      var relevant = positive.length ? positive : p.lots;
      var first = relevant.reduce(function (a, b) {
        return (a.e || "9999") <= (b.e || "9999") ? a : b;
      });
      var expiry = p.e ? positive.reduce(function (sum, L) { return sum + (L.e === p.e ? result.val(L) : 0); }, 0) : null;
      var supply = [...new Set(relevant.map(function (L) { return [L.v, L.o].filter(Boolean).join(" · "); }).filter(Boolean))];
      var byStore = [...new Set(relevant.map(storeOf))];
      var valued = positive.length && positive.every(function (L) { return priceOf(L) > 0; }) && p.q > 0;
      rows.push({
        target: stockIdentity(first, item), category: cchip(p.c),
        name: p.L.n, spec: [item && item.code, specText(first, p.u)].filter(Boolean).join(" · "),
        q: p.q, u: p.u, expiry: stockDate(p.e, expiry, p.u), room: byStore.map(stockRoomLabel).join(" "),
        supply: supply.length > 1 ? supply.length + "개 업체·원산지 조합" : supply[0],
        date: relevant.length===1 && first.m ? fd(first.m) : "",
        price: valued ? p.m / p.q : null, value: valued ? p.m : null, memo: item && item.memo
      });
    });
    if (st.ui.stock.zero && !st.ui.stock.flag && !fCount("stock")) {
      var codeList = (window.erpCatCodes && erpCatCodes(st.ui.cat)) || [st.ui.cat];
      var query = st.ui.stock.q.trim();
      st.lots.forEach(function (L) { if (L.it && !L._missing) listed.add(L.it); });
      var items = [...st.items.values()].filter(function (it) {
        return !it.off && !listed.has(it.id) && codeList.includes(it.c) && result.ws.includes(itemWh(it)) &&
          qMatch([it.n,it.code,it.o,it.v,it.b,it.memo],query);
      });
      items.sort(function (a,b) {return String(a.code||a.n).localeCompare(String(b.code||b.n),"ko",{numeric:true});});
      items.forEach(function (it) {
        rows.push({
          target: stockIdentity({}, it), category: cchip(it.c), name: it.n,
          spec: [it.code, specText(it, itemUnit(it))].filter(Boolean).join(" · "),
          q: 0, u: itemUnit(it), expiry: v7m(), room: stockRoomLabel(itemWh(it)),
          supply: [it.v,it.o].filter(Boolean).join(" · "), memo: it.memo
        });
      });
    }
    return rows;
  }

  function stockTable(rows, grouped) {
    var sums = new Map(), value = 0, priced = 0;
    var content = rows.map(function (r) {
      sums.set(r.u, (sums.get(r.u) || 0) + r.q);
      if (r.value != null) { value += r.value; priced++; }
      return '<tr ' + r.target + ' tabindex="0">' +
        cell("", r.category) +
        cell("", '<span class="v7name">' + esc(r.name) + '</span>' +
          (r.spec ? '<small class="v7sub">' + esc(r.spec) + '</small>' : ''), [r.name,r.spec].filter(Boolean).join(" · ")) +
        cell("r", '<b>' + num(r.q,r.u,true) + '</b>') +
        cell("", r.expiry) +
        cell("", r.room) +
        cell("", txt(r.supply), r.supply) +
        cell("", txt(r.date)) +
        cell("r", money(r.price), grouped && r.price ? "재고 수량으로 가중한 평균 단가" : "") +
        cell("r", r.value==null ? v7m() : won.format(Math.round(r.value))) +
        cell("", txt(r.memo), r.memo) + "</tr>";
    }).join("");
    if (!content) content = emptyTableRow(STOCK_COLUMNS.length, "조건에 맞는 재고가 없습니다.");
    var total = [...sums].map(function (pair) { return kg(pair[1]) + " " + esc(pair[0]); }).join(" · ");
    var foot = '<tfoot><tr><td colspan="2">' + (grouped ? "품목 " : "재고 ") + rows.length + '행</td>' +
      cell("r total-qty", '<b>' + (total || "0") + '</b>', total) + '<td colspan="5"></td>' +
      cell("r", priced ? won.format(Math.round(value)) : v7m(), "단가가 있는 재고의 금액 합계") + '<td></td></tr></tfoot>';
    return desktopTable("hstock","stock-grid",STOCK_COLUMNS,content,foot);
  }

  function kcell(k) {
    return '<span class="kk ' + kcls(k) + '">' + esc(k) + "</span>";
  }
  function inOut(q, unit) {
    return '<span class="' + (q > 0 ? "pos" : "neg") + '">' + sgn(q) + "</span>" + (unit ? '<span class="v7unit">' + esc(unit) + "</span>" : "");
  }
  function destOf(t) {
    return [t.k === "출고" ? S(t.to) : "", S(t.pr)].filter(Boolean).join(" · ");
  }
  function noteOfTx(t) {
    return [t.dr ? "폐기 사유: " + S(t.dr) : "", S(t.nt), t.vd ? "취소" : ""].filter(Boolean).join(" · ");
  }

  function tableLedAll(rows) {
    var out = [], last = "";
    rows.forEach(function (t) {
      var L = st.lots.get(t.l) || {}, c = catOf(L), un = unitOf(L), spec = specText(L, un);
      var sep = t.d !== last; last = t.d;
      var who = [S(L.v), S(L.o)].filter(Boolean).join(" · ");
      var note = [destOf(t), noteOfTx(t)].filter(Boolean).join(" · ");
      var w = whOfTx(t, L);
      out.push('<tr class="' + (sep && out.length ? "daysep " : "") + (t.vd ? "v7void" : "") + '" data-tx="' + esc(t.id) + '" tabindex="0">' +
        cell("c", fd(t.d)) +
        cell("", kcell(kindOf(t))) +
        cell("", c === "M" && L.t ? mchip(L.t) : cchip(c)) +
        cell("", '<span class="v7name">' + esc(L.n || "?") + "</span>" + (spec ? ' <span class="v7sub">(' + esc(spec) + ")</span>" : "")) +
        cell("", who ? esc(who) : v7m(), who) +
        cell("c", '<span class="wh wh-' + esc(w) + '">' + (mvDir(kindOf(t)) || WHN[w] || "") + "</span>") +
        cell("r", inOut(t.q, un)) +
        cell("", esc(note), note) +
        "</tr>");
    });
    return out.join("");
  }

  /* ---------------------------------------------------------------- 화면 그리기 */
  function stockActs() {
    return '<button type="button" class="b1 needs-write" data-act="impIo" data-v="in">' + IC2.up + "엑셀 일괄등록</button>" +
      '<button type="button" class="b1 needs-dl" data-act="xStock">' + IC2.dl + "엑셀 다운로드</button>";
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
      '<div class="v7tl"><label class="srch">' + IC2.search + '<input type="search" data-f="stock.q" placeholder="품목·업체 검색" value="' + esc(u.q) + '" aria-label="품목명, 업체, 원산지, 브랜드 검색"></label>' +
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
    var head = ph(erpStockTitle(), stockIsGrouped() ? "품목별 합계 · 소비기한은 해당 수량과 함께 표시" : "로트별 재고", stockActs());
    var nd = noData();
    if (nd) { $("#main").innerHTML = head + erpStockTabs() + nd; return; }
    $("#main").innerHTML = head + erpStockTabs() + stockTools() +
      '<div class="chips v7chips" id="stockChips"></div><div id="v7Body"></div>';
    updateStockDesk();
  }

  function updateStockDesk() {
    var box = $("#v7Body");
    if (!box) return false;
    var ch = $("#stockChips");
    if (ch) ch.innerHTML = chipsHtml("stock");
    var nd = noData();
    if (nd) { box.innerHTML = nd; selStock = { lot: "", item: "", name: "", wh: "" }; paintStockActs(); return true; }
    var r = stockRows();
    var grouped = stockIsGrouped();
    box.innerHTML = stockTable(grouped ? productStockRows(r) : lotStockRows(r), grouped);
    applyStockSel();
    return true;
  }

  function renderLedgerDesk() {
    resetLedgerSelection();
    if (typeof erpNavSync === "function") erpNavSync();
    var head = ph("입출고내역", "", ledgerActs());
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
    var content = shown.length ? tableLedAll(shown) :
      emptyTableRow(8, u.q.trim() || fCount("ledger") ? "조건에 맞는 기록이 없습니다." : "이 기간의 기록이 없습니다.");
    var body = desktopTable("wl", "led", LEDGER_COLUMNS, content);
    var foot = '<div class="v7foot"><span class="v7cnt">' + rows.length + "건 중 " + shown.length + "건 표시" +
      (rows.length ? " · " + fd(rows[rows.length - 1].d) + " ~ " + fd(rows[0].d) : "") + "</span>" +
      (rows.length > shown.length ? '<button type="button" class="more1" data-act="more" data-k="ledger">' + (rows.length - shown.length) + "건 더 보기</button>" : "") +
      "</div>";
    box.innerHTML = body + foot;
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
  }
  function paintLedgerActs() {
    var b = $("#v7LedActs");
    if (b) b.innerHTML = ledgerActsHtml();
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
