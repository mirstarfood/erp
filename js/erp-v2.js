/* =====================================================================
   ERP v2 보강 스크립트
   1) 입출고내역 화면을 재고현황(.pcstock)과 같은 규격으로 다시 그립니다.
   2) 재고현황·품목구분 품목 상세에서 [+ 입고]·[출고]를 바로 실행합니다(간단 입력 창).
   3) 입고·출고 엑셀 일괄등록(양식 내려받기·업로드·미리보기·오류 표시·실행)을 붙입니다.
   저장은 앱 본체가 연결한 저장소(st.db)에 합니다.
   ===================================================================== */
(function () {
  "use strict";

  const S = (x) => String(x == null ? "" : x).trim();
  const T = () => todayStr();
  const nowIso = () => new Date().toISOString();
  const byMe = () => st.me || "";

  /* ------------------------------------------------------------------
     공통: 로트/품목
     ------------------------------------------------------------------ */
  function itemExactFor(c, t, n, o, v, b) {
    for (const it of st.items.values()) {
      if (it.off) continue;
      if (it.c !== c) continue;
      if (c === "M" && (it.t || "") !== (t || "")) continue;
      if (itemKey(it) !== itemKey({ c: c, t: c === "M" ? t || "" : "", n: n, o: o, v: v, b: b })) continue;
      return it;
    }
    return null;
  }
  function itemByCode(code, name, r) {
    const hits = code ? [...st.items.values()].filter((it) => !it.off && S(it.code) === S(code)) : [];
    if (hits.length < 2) return { item: hits[0] || null, many: false };
    /* 업체별로 나눈 품목은 코드가 같으므로 품목명 → 업체·브랜드 순서로 고릅니다. */
    const exact = hits.filter((it) => S(it.n) === S(name));
    if (exact.length === 1) return { item: exact[0], many: false };
    const near = narrowItems(name ? hits.filter((it) => itemNamed(it, name)) : hits, r);
    return near.length === 1 ? { item: near[0], many: false } : { item: null, many: true };
  }
  function itemByName(n, c, t, o, v, b) {
    const hits = [];
    for (const it of st.items.values()) {
      if (it.off) continue;
      if (c && it.c !== c) continue;
      if (!itemNamed(it, n)) continue;
      if (c === "M" && t && (it.t || "") !== t) continue;
      hits.push(it);
    }
    if (!hits.length) return { item: null, many: false };
    if (hits.every((it) => it.c === "M")) {
      /* 원료육: 국내육은 업체, 수입육은 브랜드가 품목을 가릅니다. 적힌 값이 다르면 같은 품목으로 보지 않습니다. */
      const same = hits.filter((it) => (!o || S(it.o) === S(o) || (isDomestic(o) && isDomestic(it.o))) &&
        (isDomestic(it.o) ? !vendorKey(v) || vendorKey(it.v) === vendorKey(v) : !brandKey(b) || brandKey(it.b) === brandKey(b)));
      if (same.length < 2) return { item: same[0] || null, many: false };
      const near = narrowItems(same, { v: v, b: b });
      return near.length === 1 ? { item: near[0], many: false } : { item: null, many: true };
    }
    const narrow = hits.filter((it) => (!o || S(it.o) === S(o)) && (!v || S(it.v) === S(v)) && (!b || S(it.b) === S(b)));
    if (narrow.length === 1) return { item: narrow[0], many: false };
    if (narrow.length > 1) return { item: null, many: true };
    if (hits.length === 1) return { item: hits[0], many: false };
    return { item: null, many: true };
  }
  function lotWh(L) {
    if (!L) return "F";
    if (catOf(L) !== "M") return storeOf(L);
    const s = stockOf(L.id);
    if (s.F > 1e-9) return "F";
    if (s.R > 1e-9) return "R";
    return storeOf(L) === "R" ? "R" : "F";
  }
  /* v20: 출고 창에서 뺄 창고. 고른 창고(F/R)가 있으면 재고가 0이어도 그대로 유지합니다(냉동으로 자동 전환 금지).
     고른 창고가 없을 때만 냉장 필터 → 재고 있는 창고 순으로 기본값을 잡습니다. */
  function outWhFor(lotId, prefer) {
    const L = lotId ? st.lots.get(lotId) : null;
    if (!L || catOf(L) !== "M") return L ? storeOf(L) : prefer === "R" ? "R" : "F";
    if (prefer === "R" || prefer === "F") return prefer;
    const s = stockOf(L.id);
    const hasF = qtyDelta3(s.F) > 1e-9, hasR = qtyDelta3(s.R) > 1e-9;
    if (st.ui.stock && st.ui.stock.room === "R" && hasR) return "R";
    if (hasF) return "F";
    if (hasR) return "R";
    return "F";
  }
  function qePin(q) { return q && (q.whPref === "F" || q.whPref === "R") ? q.whPref : ""; }
  /* v19: 출고 품목 고르기는 재고현황의 검색·분류·창고 필터와 무관하게 전체 재고에서 찾습니다. */
  function allOutRows() {
    const ws = WHS;
    const arr = [...st.lots.values()].filter((L) => !L._missing && totOf(L.id) > 1e-9);
    const val = (L) => {
      const s = lotStock(L);
      let a = 0;
      for (const w of ws) a += s[w] || 0;
      return qtyDelta3(a);
    };
    return { arr: arr, val: val, ws: ws };
  }
  function expBad(L) {
    const d = dday(L && L.e);
    return d != null && d < 0 ? d : null;
  }

  /* ------------------------------------------------------------------
     품목 상세의 [+ 입고] / [출고]
     ------------------------------------------------------------------ */
  function productByKey(k) {
    const r = allOutRows();
    const p = groupProds(r.arr, r.val, r.ws).find((x) => x.k === k);
    return p ? { p: p, val: r.val, ws: r.ws } : null;
  }
  function ctxOfLot(L) {
    return {
      c: catOf(L),
      t: catOf(L) === "M" ? L.t || "" : "",
      n: S(L.n),
      o: S(L.o),
      v: S(L.v),
      b: S(L.b),
      u: unitOf(L), packBox: L.packBox, packKg: L.packKg,
      w: catOf(L) === "M" ? "F" : storeOf(L),
    };
  }
  function ctxOptions(p) {
    const m = new Map();
    for (const L of p.lots) {
      if (totOf(L.id) <= 1e-9) continue;
      const k = [S(L.o), S(L.v), S(L.b)].join("|");
      if (!m.has(k)) m.set(k, { o: S(L.o), v: S(L.v), b: S(L.b) });
    }
    if (!m.size) m.set("||", { o: "", v: "", b: "" });
    return [...m.values()];
  }
  function openQuick(opts) {
    if (st.canWrite === false) {
      toast("보기 전용 권한이라 등록할 수 없습니다.");
      return;
    }
    const mode = opts.mode === "out" ? "out" : "in";
    st.qe = {
      mode: mode,
      pk: opts.pk || "",
      lot: opts.lot || "",
      item: opts.item || "",
      ctx: opts.ctx || null,
      ctxKey: "",
      wh: "F",
      whPref: opts.wh || "",
      date: T(),
      e: "",
      mg: "",
      q: "",
      p: "",
      to: "",
      pr: "",
      nt: "",
      err: "",
      ipq: "",
      pall: false,
      picking: false,
      busy: false,
    };
    const c = qeContext();
    if (c && c.c === "M" && mode === "in") st.qe.wh = WHN[opts.wh] ? opts.wh : c.w === "R" ? "R" : "F";
    if (!st.qe.lot && mode === "out") {
      const lots = qeOutLots();
      if (lots.length) st.qe.lot = lots[0].id;
    }
    if (mode === "out" && st.qe.lot) {
      st.qe.wh = outWhFor(st.qe.lot, qePin(st.qe));
    }
    /* v18: 출고 창을 빈 상태로 열면 곧바로 '출고할 품목 고르기' 화면을 보여 줍니다. */
    if (mode === "out" && !st.qe.pk && !st.qe.lot) st.qe.picking = true;
    renderQuick();
  }
  function qeItem() {
    return st.qe && st.qe.item ? st.items.get(st.qe.item) || null : null;
  }
  function qeProduct() {
    const f = st.qe && st.qe.pk ? productByKey(st.qe.pk) : null;
    return f ? f.p : null;
  }
  function qeContext() {
    const q = st.qe;
    if (!q) return null;
    const it = qeItem();
    if (it)
      return {
        c: it.c,
        t: it.c === "M" ? it.t || "" : "",
        n: S(it.n),
        o: S(it.o),
        v: S(it.v),
        b: S(it.b),
        u: itemUnit(it),
        w: itemWh(it),
      };
    if (q.pk) {
      const found = productByKey(q.pk);
      if (!found) return q.ctx || null;
      const base = ctxOfLot(found.p.lots[0]);
      if (!q.ctxKey) return base;
      const parts = String(q.ctxKey).split("|");
      return Object.assign({}, base, { o: parts[0] || "", v: parts[1] || "", b: parts[2] || "" });
    }
    return q.ctx || null;
  }
  function qeOutLots() {
    const p = qeProduct();
    if (!p) return [];
    return p.lots
      .filter((L) => totOf(L.id) > 1e-9)
      .sort((a, b) => (String(a.e || "9999") < String(b.e || "9999") ? -1 : String(a.e || "9999") > String(b.e || "9999") ? 1 : 0));
  }

  /* =================================================================
     v11: 입고 창에서 다른 품목 고르기
     - 위쪽 품목 칸을 누르거나 [다른 품목]을 누르면 그 자리에서 검색·선택합니다.
     - 목록은 지금 보고 있는 분류(완제품 등)의 품목만 보여 주고 [전체 분류 보기]로 넓힐 수 있습니다.
     - 휴대폰 화면(≤759px)은 예전 그대로입니다(이 기능은 데스크탑에서만 붙습니다).
     ================================================================= */
  function qeDesk() {
    /* 데스크탑(760px 이상 · 화면 보기 = 데스크탑)일 때만 새 기능을 붙입니다.
       실제 휴대폰과 [모바일] 보기는 예전 화면 그대로입니다. */
    if (!window.matchMedia("(min-width:760px)").matches) return false;
    try {
      if (window.ERPV7 && ERPV7.mode && ERPV7.mode() === "mob") return false;
    } catch (e) {}
    return true;
  }
  function qePickCodes() {
    const q = st.qe;
    if (!q || !qeDesk()) return null;
    if (q.pall) return null;
    const c = st.ui.cat;
    if (!c || c === "all") return null;
    const g = (window.erpCatCodes && erpCatCodes(c)) || [c];
    return g && g.length ? g : null;
  }
  function qePickItems(qs, lim) {
    const r = itemSearch(qs || "", 400);
    const codes = qePickCodes();
    const list = codes ? r.list.filter((x) => codes.indexOf(x.c) >= 0) : r.list;
    return { total: list.length, list: list.slice(0, lim || 40), recent: r.recent };
  }
  function qePickBar() {
    if (!qeDesk()) return "";
    const c = st.ui.cat;
    const all = !c || c === "all";
    const pal = !!(st.qe && st.qe.pall);
    const name = all ? "전체" : (window.erpCatLabel && erpCatLabel(c)) || CATN[c] || "";
    return (
      '<div class="qe-pickbar"><span>' +
      esc(all || pal ? "전체 분류의 품목을 보여 줍니다" : name + " 분류의 품목만 보여 줍니다") +
      "</span>" +
      (all
        ? ""
        : '<button type="button" class="b1 qe-allcat" data-qact="pickAll">' +
          (pal ? name + "만 보기" : "전체 분류 보기") +
          "</button>") +
      "</div>"
    );
  }
  function ipselOpen(clickable) {
    return (
      '<div class="ipsel' + (clickable ? " qe-pick" : "") + '"' +
      (clickable ? ' data-qact="pickItem" role="button" tabindex="0" title="눌러서 다른 품목 고르기"' : "") + ">"
    );
  }
  function qeChangeBtn() {
    return '<button type="button" class="b1 qe-chg" data-qact="pickItem" title="다른 품목으로 바꿉니다">다른 품목</button>';
  }

  function qeExpBtn(isIn) {
    /* v20: 만료 로트 일반 출고 확인 버튼은 없앴습니다. 대신 일반 출고와 분리된 [폐기 처리]로 안내합니다. */
    const q = st.qe;
    if (!q || isIn) return "";
    const L = q.lot ? st.lots.get(q.lot) : null;
    if (!L) return "";
    const dr = parseDateTxt(q.date), dIso = dr && dr.iso ? dr.iso : todayStr();
    if (expOutBlocked(L, dIso)) return '<button type="button" class="b1" data-qact="dispose">폐기 처리</button>';
    return "";
  }

  function renderQuick() {
    /* v12: 데스크탑 입고·출고 팝업은 입고등록·출고등록과 같은 입력창으로 그립니다.
       실제 휴대폰(≤759px)과 [모바일] 보기는 아래 기존 v11 화면 그대로입니다. */
    if (qeDesk()) { renderQuickV12(); return; }
    const q = st.qe;
    if (!q) {
      $("#pop").innerHTML = "";
      return;
    }
    const isIn = q.mode === "in";
    const ctx = qeContext();
    const it = qeItem();
    const p = qeProduct();
    const unit = ctx ? ctx.u : "kg";

    const deskQW = qeDesk();
    if (isIn && !it && !q.pk) {
      const r = qePickItems(q.ipq || "", 40);
      const body =
        '<label class="srch">' +
        IC2.search +
        '<input type="search" data-qf="ipq" value="' +
        esc(q.ipq || "") +
        '" placeholder="품목명, 원산지, 업체, 브랜드 검색" aria-label="품목 검색">' +
        "</label>" +
        qePickBar() +
        '<div class="iplist qe-iplist">' +
        (r.list.length
          ? r.list
              .map((x) => {
                const w = itemWh(x);
                const lp = itemLastPrice(x);
                return (
                  '<button type="button" class="ip" data-qact="item" data-id="' +
                  esc(x.id) +
                  '">' +
                  tileOf(x.c, x.t) +
                  "<span><b>" +
                  esc(x.n) +
                  "</b><small>" +
                  esc(itemDesc(x) || CATN[x.c]) +
                  '</small></span><em><span class="whp ' +
                  w +
                  '">' +
                  whName(w, x.c) +
                  "</span>" +
                  esc(itemUnit(x)) +
                  (lp ? " · " + won.format(lp) + "원" : "") +
                  "</em></button>"
                );
              })
              .join("")
          : '<p class="dempty">조건에 맞는 품목이 없습니다.</p>') +
        "</div>";
      $("#pop").innerHTML =
        '<div class="sheet modal fp qe"><div class="bd" data-qact="close"></div><div class="panel" role="dialog" aria-modal="true" aria-label="입고할 품목 선택">' +
        '<div class="sh-h"><h2>입고할 품목 선택<small>' +
        esc(window.erpCatLabel ? erpCatLabel(st.ui.cat) : (st.ui.cat === "all" ? "전체" : CATN[st.ui.cat])) +
        ' 분류에서 고릅니다</small></h2><button type="button" class="x" data-qact="close" aria-label="닫기">✕</button></div>' +
        body +
        "</div></div>";
      return;
    }

    let body = "";
    if (it) {
      const w = itemWh(it);
      body +=
        ipselOpen(isIn && deskQW) +
        tileOf(it.c, it.t) +
        '<span class="ipm"><b>' +
        esc(it.n) +
        "</b><small>" +
        esc(itemDesc(it) || CATN[it.c]) +
        '</small></span><span class="ipt"><span class="whp ' +
        w +
        '">' +
        (it.c === "M" ? ROOM[w] : WHN[w]) +
        '</span><span class="ipu">' +
        esc(itemUnit(it)) +
        "</span></span>" +
        (isIn && deskQW
          ? qeChangeBtn()
          : isIn && !q.pk
          ? '<button type="button" class="b1" data-qact="clearItem">변경</button>'
          : "") +
        "</div>";
    } else if (ctx) {
      body +=
        ipselOpen(isIn && deskQW) +
        tileOf(ctx.c, ctx.t) +
        '<span class="ipm"><b>' +
        esc(ctx.n) +
        "</b><small>" +
        esc([ctx.o, ctx.v, ctx.b, unit].filter(Boolean).join(" · ") || "원산지·업체 미기재") +
        "</small></span>" +
        (isIn && deskQW ? qeChangeBtn() : "") +
        "</div>";
    }

    let fields = "";
    if (isIn) {
      const opts = p ? ctxOptions(p) : [];
      if (opts.length > 1)
        fields +=
          '<label class="f full"><span class="fl">원산지·업체</span><select data-qf="ctxKey">' +
          opts
            .map((o) => {
              const k = [o.o, o.v, o.b].join("|");
              return (
                '<option value="' +
                esc(k) +
                '"' +
                (q.ctxKey === k ? " selected" : "") +
                ">" +
                esc([o.o || "원산지 미기재", o.v || "업체 미기재", o.b || ""].filter(Boolean).join(" · ")) +
                "</option>"
              );
            })
            .join("") +
          "</select></label>";
      if (ctx && ctx.c === "M")
        fields +=
          '<div class="f"><span class="fl">보관</span><div class="seg2 qe-wh" role="group" aria-label="보관">' +
          [
            ["F", "냉동고"],
            ["R", "냉장고"],
          ]
            .map((o) => '<button type="button" data-qact="wh" data-v="' + o[0] + '" aria-pressed="' + (q.wh === o[0]) + '">' + o[1] + "</button>")
            .join("") +
          "</div></div>";
    } else {
      const lots = qeOutLots();
      if (lots.length)
        fields +=
          '<label class="f full"><span class="fl">나갈 로트 <span class="h">(소비기한 빠른 순)</span></span><select data-qf="lot">' +
          lots
            .map(
              (L) =>
                '<option value="' +
                esc(L.id) +
                '"' +
                (q.lot === L.id ? " selected" : "") +
                ">" +
                esc([L.e ? "소비 " + fd(L.e) : "소비기한 없음", L.v || "업체 미기재", kg(totOf(L.id)) + " " + unitOf(L),priceLabel(L)].join(" · ")) +
                "</option>"
            )
            .join("") +
          "</select></label>";
      fields += qeOutWhField();
    }
    fields +=
      '<label class="f"><span class="fl">' +
      (isIn ? "입고일" : "출고일") +
      '</span><input type="date" data-qf="date" value="' +
      esc(q.date) +
      '"></label>';
    if (isIn && deskQW && ctx && ctx.c !== "M")
      fields +=
        '<label class="f"><span class="fl">제조일 <span class="h">(선택)</span></span><input type="date" data-qf="mg" value="' +
        esc(q.mg) +
        '"></label>';
    if (isIn)
      fields +=
        '<label class="f"><span class="fl">소비기한' +
        (EXP_REQ[ctx ? ctx.c : "M"] ? "" : ' <span class="h">(선택)</span>') +
        '</span><input type="date" data-qf="e" value="' +
        esc(q.e) +
        '"></label>';
    else {
      const L = q.lot ? st.lots.get(q.lot) : null;
      fields +=
        '<label class="f"><span class="fl">소비기한</span><input type="text" value="' +
        esc(L && L.e ? fd(L.e) : "없음") +
        '" readonly tabindex="-1"></label>';
    }
    fields +=
      '<label class="f"><span class="fl">수량 <span class="h">(' +
      esc(unit) +
      ')</span></span><input type="text" inputmode="decimal" data-qf="q" value="' +
      esc(q.q) +
      '" placeholder="' +
      (unit === "kg" ? "예: 340.5" : "예: 20") +
      '"></label>';
    if (isIn)
      fields +=
        '<label class="f"><span class="fl">단가 <span class="h">(원/' +
        esc(unit) +
        ', 선택)</span></span><input type="text" inputmode="decimal" data-qf="p" value="' +
        esc(q.p) +
        '" placeholder="예: 8500"></label>';
    else {
      const quick = outboundChoices().slice(0, 4);
      fields +=
        '<label class="f"><span class="fl">출고처</span><input type="text" data-qf="to" value="' +
        esc(q.to) +
        '" placeholder="예: 현장/가공실"></label>';
      if (quick.length)
        fields +=
          '<div class="full qchips">' +
          quick
            .map(
              (v) =>
                '<button type="button" data-qact="to" data-v="' + esc(v) + '" aria-pressed="' + (q.to === v) + '">' + esc(v) + "</button>"
            )
            .join("") +
          "</div>";
    }
    fields +=
      '<label class="f full"><span class="fl">비고 <span class="h">(선택)</span></span><input type="text" data-qf="nt" value="' +
      esc(q.nt) +
      '"></label>';

    body += '<div class="fgrid qe-grid">' + fields + "</div>";
    body += '<div class="qe-foot">';
    body += '<div class="preview qe-prev" id="qePrev">' + esc(qePreview()) + "</div>";
    if (q.err) body += '<div class="err" role="alert">' + esc(q.err) + "</div>";
    body +=
      '<div class="row qe-btns"><span class="grow"></span><button type="button" class="b1" data-qact="close">취소</button>' +
      qeExpBtn(isIn) +
      '<button type="button" class="b1 p" data-qact="save"' +
      (q.busy ? " disabled" : "") +
      ">" +
      (isIn ? "입고 등록" : "출고 등록") +
      "</button></div></div>";

    $("#pop").innerHTML =
      '<div class="sheet modal fp qe"><div class="bd" data-qact="close"></div><div class="panel" role="dialog" aria-modal="true" aria-label="' +
      (isIn ? "입고" : "출고") +
      ' 입력"><div class="sh-h"><h2>' +
      (isIn ? "입고" : "출고") +
      " <small>" +
      esc(ctx ? ctx.n : "") +
      "</small></h2><button type=\"button\" class=\"x\" data-qact=\"close\" aria-label=\"닫기\">✕</button></div>" +
      body +
      "</div></div>";
  }

  /* =================================================================
     v12: 데스크탑 입고·출고 모달 — 입고등록·출고등록 화면과 같은 입력창
     - 품목 선택 칸, 2열 균일 그리드, 빠른 날짜 입력(26/12/16 + 날짜 미리보기),
       계산식 안내, 등록 전 예상 결과 박스를 같은 규격으로 씁니다.
     - 실제 휴대폰(≤759px)과 [모바일] 보기는 이 함수를 타지 않습니다.
     ================================================================= */
  function qeDateHints() {
    const pop = document.querySelector("#pop");
    if (!pop) return;
    pop.querySelectorAll(".dt").forEach(function (inp) { if (typeof dtHint === "function") dtHint(inp); });
    const dInp = pop.querySelector('[data-qf="date"]'), eInp = pop.querySelector('[data-qf="e"]');
    if (dInp && eInp) {
      const dr = parseDateTxt(dInp.value), er = parseDateTxt(eInp.value);
      const h = eInp.parentElement && eInp.parentElement.querySelector(".dthint");
      if (h && dr.iso && er.iso && er.iso < dr.iso) h.innerHTML += ' <span class="warn">소비기한이 입고일보다 빠릅니다</span>';
    }
  }

  /* v19: 출고 창의 품목 고르기 -- 전체 재고(재고현황 검색·분류·창고 필터와 무관)에서 찾습니다. */
  function outPickProds(qs) {
    const r = allOutRows();
    const t = S(qs).toLowerCase();
    return groupProds(r.arr, r.val, r.ws)
      .filter((x) => x.q > 1e-9)
      .filter((x) => {
        if (!t) return true;
        const L = x.L || {};
        return [S(L.n), S(L.o), S(L.v), S(L.b), S(CATN[x.c] || "")].join(" ").toLowerCase().indexOf(t) >= 0;
      });
  }
  /* v20: 출고 창에서 뺄 창고 — 원료육 로트는 언제나 냉동고/냉장고를 고를 수 있습니다.
     고른 창고의 재고가 0이면 냉동으로 자동 전환하지 않고 창고를 다시 선택하라고 알립니다. */
  function qeOutWhField() {
    const q = st.qe;
    const L = q && q.lot ? st.lots.get(q.lot) : null;
    if (!L || catOf(L) !== "M") return "";
    const s = stockOf(L.id), un = unitOf(L);
    const f = s.F, r = s.R;
    const w = q.wh === "R" ? "R" : "F";
    const cur = w === "F" ? f : r;
    const both = qtyDelta3(f) > 1e-9 && qtyDelta3(r) > 1e-9;
    return '<div class="f full"><span class="fl">나갈 창고' + (both ? ' <span class="h">(냉동·냉장 모두 있음)</span>' : "") + '</span>' +
      '<div class="seg2 qe-wh" role="group" aria-label="나갈 창고">' +
      [["F", "냉동고"], ["R", "냉장고"]].map(function (o) {
        const amt = o[0] === "F" ? f : r;
        return '<button type="button" data-qact="qwh" data-v="' + o[0] + '" aria-pressed="' + (w === o[0]) + '">' + o[1] + " " + kg(amt) + " " + esc(un) + "</button>";
      }).join("") + "</div>" +
      (cur <= 1e-9 ? '<div class="neg" role="alert" style="font-size:12.5px;font-weight:600;margin-top:4px">' + esc(whEmptyReason(w)) + "</div>" : "") +
      "</div>";
  }
  function outPickListHtml(qs) {
    const all = outPickProds(qs);
    const arr = all.slice(0, 60);
    if (!arr.length) return '<p class="dempty">출고할 재고가 있는 품목이 없습니다.</p>';
    return (
      arr
        .map((x) => {
          const L = x.L || {};
          let whHtml;
          const gw = x.w || {};
          if (x.c === "M") {
            const bits = [];
            if (qtyDelta3(gw.F || 0) > 1e-9) bits.push('<span class="whp F">냉동고</span>');
            if (qtyDelta3(gw.R || 0) > 1e-9) bits.push('<span class="whp R">냉장고</span>');
            if (!bits.length) { const w0 = storeOf(L); bits.push('<span class="whp ' + esc(w0) + '">' + esc(ROOM[w0] || "") + "</span>"); }
            whHtml = bits.join("");
          } else {
            const w0 = qtyDelta3(gw.F || 0) > 1e-9 ? "F" : qtyDelta3(gw.R || 0) > 1e-9 ? "R" : qtyDelta3(gw.A || 0) > 1e-9 ? "A" : storeOf(L);
            whHtml = '<span class="whp ' + esc(w0) + '">' + esc(WHN[w0] || "") + "</span>";
          }
          return (
            '<button type="button" class="ip" data-qact="pout" data-v="' + esc(x.k) + '">' +
            tileOf(x.c, L.t) +
            "<span><b>" + esc(S(L.n)) + "</b><small>" +
            esc([S(L.o), S(L.v), S(L.b)].filter(Boolean).join(" · ") || CATN[x.c] || "") + "</small></span>" +
            "<em>" + whHtml + esc(fq(x.q, x.u)) + "</em></button>"
          );
        })
        .join("") +
      (all.length > arr.length ? '<p class="dempty">' + (all.length - arr.length) + "종 더 있습니다. 검색어를 넣어 찾아 주세요.</p>" : "")
    );
  }

  function renderQuickV12() {
    const q = st.qe;
    if (!q) { $("#pop").innerHTML = ""; return; }
    const isIn = q.mode === "in";
    const ctx = qeContext();
    const it = qeItem();
    const p = qeProduct();

    /* v18: 출고 창의 품목 검색·선택 화면 (재고가 있는 품목만) */
    if (!isIn && !it && !q.pk && q.picking) {
      $("#pop").innerHTML =
        '<div class="sheet modal fp qe qe-v12 qe-pickview"><div class="bd" data-qact="close"></div>' +
        '<div class="panel" role="dialog" aria-modal="true" aria-label="출고할 품목 선택">' +
        '<div class="sh-h"><h2>출고할 품목 선택<small>지금 재고가 있는 품목만 보여 줍니다</small></h2>' +
        '<button type="button" class="x" data-qact="close" aria-label="닫기">✕</button></div>' +
        '<label class="srch">' + IC2.search +
        '<input type="search" data-qf="ipq" value="' + esc(q.ipq || "") +
        '" placeholder="품목명, 원산지, 업체, 브랜드 검색" aria-label="품목 검색">' + "</label>" +
        '<div class="iplist qe-iplist">' + outPickListHtml(q.ipq || "") + "</div>" +
        "</div></div>";
      return;
    }

    /* 품목 검색·선택 화면: 빈 입고 칸을 눌렀거나 [다른 품목]을 눌렀을 때 */
    if (isIn && !it && !q.pk && q.picking) {
      const r = qePickItems(q.ipq || "", 40);
      const catTxt = window.erpCatLabel ? erpCatLabel(st.ui.cat) : (st.ui.cat === "all" ? "전체" : CATN[st.ui.cat] || "");
      const body =
        '<label class="srch">' + IC2.search +
          '<input type="search" data-qf="ipq" value="' + esc(q.ipq || "") +
          '" placeholder="품목명, 원산지, 업체, 브랜드 검색" aria-label="품목 검색">' +
        "</label>" +
        qePickBar() +
        '<div class="iplist qe-iplist">' +
        (r.list.length
          ? r.list
              .map((x) => {
                const w = itemWh(x), lp = itemLastPrice(x);
                return (
                  '<button type="button" class="ip" data-qact="item" data-id="' + esc(x.id) + '">' +
                  tileOf(x.c, x.t) +
                  "<span><b>" + esc(x.n) + "</b><small>" + esc(itemDesc(x) || CATN[x.c]) + "</small></span>" +
                  '<em><span class="whp ' + w + '">' + whName(w, x.c) + "</span>" + esc(itemUnit(x)) +
                  (lp ? " · " + won.format(lp) + "원" : "") + "</em></button>"
                );
              })
              .join("")
          : '<p class="dempty">조건에 맞는 품목이 없습니다.</p>') +
        "</div>";
      $("#pop").innerHTML =
        '<div class="sheet modal fp qe qe-v12 qe-pickview"><div class="bd" data-qact="close"></div>' +
        '<div class="panel" role="dialog" aria-modal="true" aria-label="입고할 품목 선택">' +
        '<div class="sh-h"><h2>입고할 품목 선택<small>' + esc(catTxt) + " 분류에서 고릅니다</small></h2>" +
        '<button type="button" class="x" data-qact="close" aria-label="닫기">✕</button></div>' +
        body + "</div></div>";
      return;
    }

    let catCode = "M";
    if (ctx && ctx.c) catCode = ctx.c;
    else if (st.ui.cat && st.ui.cat !== "all") {
      const codes = (window.erpCatCodes && erpCatCodes(st.ui.cat)) || [st.ui.cat];
      catCode = codes[0] || "M";
    }
    const unit = ctx ? ctx.u : (isIn ? (DEF_UNIT[catCode] || "kg") : "kg");

    /* 맨 위 품목 선택 칸 */
    let sel = "";
    if (it) {
      const w = itemWh(it);
      sel =
        '<div class="ipsel qe-pick" data-qact="pickItem" role="button" tabindex="0" title="눌러서 다른 품목 고르기">' +
        tileOf(it.c, it.t) +
        '<span class="ipm"><b>' + esc(it.n) + "</b><small>" + esc(itemDesc(it) || CATN[it.c]) + "</small></span>" +
        '<span class="ipt"><span class="whp ' + w + '">' + (it.c === "M" ? ROOM[w] : WHN[w]) +
        '</span><span class="ipu">' + esc(itemUnit(it)) + "</span></span>" +
        (isIn ? qeChangeBtn() : "") + "</div>";
    } else if (ctx) {
      sel =
        '<div class="ipsel qe-pick" data-qact="pickItem" role="button" tabindex="0" title="눌러서 다른 품목 고르기">' +
        tileOf(ctx.c, ctx.t) +
        '<span class="ipm"><b>' + esc(ctx.n) + "</b><small>" +
        esc([ctx.o, ctx.v, ctx.b, unit].filter(Boolean).join(" · ") || "원산지·업체 미기재") +
        "</small></span>" + qeChangeBtn() + "</div>";
    } else if (isIn) {
      sel = '<button type="button" class="e-select-empty qe-empty" data-qact="pickItem" title="눌러서 입고할 품목 검색">입고할 품목을 선택하세요.</button>';
    } else {
      sel = '<button type="button" class="e-select-empty qe-empty" data-qact="pickItem" title="눌러서 출고할 품목 검색">출고할 품목을 선택하세요.</button>';
    }

    let fields = "";
    if (isIn) {
      const opts = p ? ctxOptions(p) : [];
      const extra = [];
      if (opts.length > 1)
        extra.push(
          '<label class="f"><span class="fl">원산지·업체</span><select data-qf="ctxKey">' +
            opts.map((o) => {
              const k = [o.o, o.v, o.b].join("|");
              return '<option value="' + esc(k) + '"' + (q.ctxKey === k ? " selected" : "") + ">" +
                esc([o.o || "원산지 미기재", o.v || "업체 미기재", o.b || ""].filter(Boolean).join(" · ")) + "</option>";
            }).join("") + "</select></label>"
        );
      if (ctx && ctx.c === "M")
        extra.push(
          '<div class="f"><span class="fl">보관</span><div class="seg2 qe-wh" role="group" aria-label="보관">' +
            [["F", "냉동고"], ["R", "냉장고"]].map((o) =>
              '<button type="button" data-qact="wh" data-v="' + o[0] + '" aria-pressed="' + (q.wh === o[0]) + '">' + o[1] + "</button>"
            ).join("") + "</div></div>"
        );
      if (extra.length) fields += '<div class="full qe-extra">' + extra.join("") + "</div>";

      const eReq = ctx ? EXP_REQ[ctx.c] : EXP_REQ[catCode];
      fields +=
        '<label class="f">입고일<input type="text" class="dt" inputmode="decimal" autocomplete="off" data-qf="date" value="' +
        esc(dShort(q.date)) + '" placeholder="예: 11/20, 1120"><div class="dthint"></div></label>';
      fields +=
        '<label class="f">제조일 <span class="h">(필요할 때만)</span><input type="text" class="dt" inputmode="decimal" autocomplete="off" data-qf="mg" value="' +
        esc(dShort(q.mg)) + '" placeholder="예: 11/20, 1120"><div class="dthint"></div></label>';
      fields +=
        '<label class="f">소비기한' + (eReq ? "" : ' <span class="h">(선택)</span>') +
        '<input type="text" class="dt" inputmode="decimal" autocomplete="off" data-qf="e" data-exp="1" value="' +
        esc(dShort(q.e)) + '" placeholder="예: 11/20, 1120"><div class="dthint"></div></label>';
      fields +=
        '<div class="f"><label class="fl" for="qeQty">' + (catCode === "M" ? "입고 중량" : "입고 수량") +
        ' (<span class="uu">' + esc(unit) + '</span>)</label><input id="qeQty" type="text" inputmode="decimal" data-qf="q" value="' +
        esc(q.q) + '" placeholder="예: 340.5"><div class="e-input-example">수량 칸에 27.2*4처럼 계산식을 넣어도 됩니다.</div></div>';
      fields +=
        '<label class="f">단가 (원/<span class="uu">' + esc(unit) + '</span>, 선택)<input type="text" inputmode="decimal" data-qf="p" value="' +
        esc(q.p) + '" placeholder="예: 8500"></label>';
      fields +=
        '<label class="f full">비고<input type="text" data-qf="nt" value="' + esc(q.nt) + '"></label>';
    } else {
      const lots = qeOutLots();
      if (lots.length)
        fields +=
          '<label class="f full"><span class="fl">나갈 로트 <span class="h">(소비기한 빠른 순)</span></span><select data-qf="lot">' +
          lots.map((L) =>
            '<option value="' + esc(L.id) + '"' + (q.lot === L.id ? " selected" : "") + ">" +
            esc([L.e ? "소비 " + fd(L.e) : "소비기한 없음", L.v || "업체 미기재", kg(totOf(L.id)) + " " + unitOf(L),priceLabel(L)].join(" · ")) +
            "</option>"
          ).join("") + "</select></label>";
      fields += qeOutWhField();
      fields +=
        '<label class="f">출고일<input type="text" class="dt" inputmode="decimal" autocomplete="off" data-qf="date" value="' +
        esc(dShort(q.date)) + '" placeholder="예: 11/20, 1120"><div class="dthint"></div></label>';
      fields +=
        '<div class="f"><label class="fl" for="qeQty">출고 수량 (<span class="uu">' + esc(unit) +
        '</span>)</label><input id="qeQty" type="text" inputmode="decimal" data-qf="q" value="' + esc(q.q) +
        '" placeholder="예: 340.5"><div class="e-input-example">수량 칸에 27.2*4처럼 계산식을 넣어도 됩니다.</div></div>';
      const quick = outboundChoices().slice(0, 5);
      fields +=
        '<label class="f full">출고처<input type="text" list="dl-to" data-qf="to" value="' + esc(q.to) + '" placeholder="예: 현장/가공실"></label>';
      if (quick.length)
        fields +=
          '<div class="full qchips">' + quick.map((v) =>
            '<button type="button" data-qact="to" data-v="' + esc(v) + '" aria-pressed="' + (q.to === v) + '">' + esc(v) + "</button>"
          ).join("") + "</div>";
      fields +=
        '<label class="f">생산품목·용도 <span class="h">(선택)</span><input type="text" list="dl-pr" data-qf="pr" value="' + esc(q.pr) + '"></label>';
      fields +=
        '<label class="f">비고 <span class="h">(선택)</span><input type="text" data-qf="nt" value="' + esc(q.nt) + '"></label>';
    }

    const prev = $("#pop .panel") ? $("#pop .panel").scrollTop : 0;
    $("#pop").innerHTML =
      '<div class="sheet modal fp qe qe-v12"><div class="bd" data-qact="close"></div>' +
      '<div class="panel" role="dialog" aria-modal="true" aria-label="' + (isIn ? "입고" : "출고") + ' 입력">' +
        '<div class="sh-h"><h2>' + (isIn ? "입고" : "출고") + (ctx ? " <small>" + esc(ctx.n) + "</small>" : "") +
        '</h2><button type="button" class="x" data-qact="close" aria-label="닫기">✕</button></div>' +
        '<form class="e-form qe-form" autocomplete="off" novalidate>' +
          '<div class="e-formbody">' +
            '<div class="fgrid">' +
              '<div class="full e-selection qe-selection">' + sel + "</div>" +
              fields +
            "</div>" +
            '<section class="e-result" aria-label="등록 전 예상 결과"><h3>등록 전 예상 결과</h3>' +
            '<div class="preview" id="qePrev" aria-live="polite">' + esc(qePreview()) + "</div></section>" +
            (q.err ? '<div class="err" role="alert">' + esc(q.err) + "</div>" : "") +
          "</div>" +
          '<div class="e-btns qe-btns"><span class="grow"></span>' +
            '<button type="button" class="b1" data-qact="close">취소</button>' +
            qeExpBtn(isIn) +
            '<button type="button" class="b1 p" data-qact="save"' + (q.busy ? " disabled" : "") + ">" +
            (isIn ? "입고 등록" : "출고 등록") + "</button>" +
          "</div>" +
        "</form>" +
      "</div></div>";
    const panel = $("#pop .panel");
    if (panel) panel.scrollTop = prev;
    qeDateHints();
  }

  function qePreview() {
    const q = st.qe;
    if (!q) return "";
    const ctx = qeContext();
    const raw = S(q.q);
    if (q.mode !== "in") {
      /* v20: 출고 미리보기 — 만료 로트/빈 창고는 수량 입력 전에도 이유를 보여 주고, 원본 합산값에서 뺍니다. */
      const L = q.lot ? st.lots.get(q.lot) : null;
      if (!L) return raw ? "나갈 로트를 고르세요." : "";
      const isM = catOf(L) === "M", un = unitOf(L);
      const w = isM ? (q.wh === "R" ? "R" : "F") : storeOf(L);
      const cur = isM ? stockOf(L.id)[w] : totOf(L.id);
      const dr0 = parseDateTxt(q.date), d0 = dr0 && dr0.iso ? dr0.iso : todayStr();
      const warns = [];
      if (expOutBlocked(L, d0)) warns.push("⚠ " + expOutReason(L));
      else if (isM && cur <= 1e-9) warns.push("⚠ " + whEmptyReason(w));
      if (!raw) return warns.join(" · ");
      const v = exactInput(q.q,3);
      if (v == null || !Number.isFinite(v) || !(v > 0)) return warns.concat(["수량을 확인하세요."]).join(" · ");
      const issue = packCountError(v,unitOf(L));
      if (issue) return warns.concat([issue]).join(" · ");
      const where = isM ? ROOM[w] : "";
      if (isM && cur <= 1e-9) return warns.join(" · ");
      if (v > cur + 1e-9) return warns.concat([(where ? where + " " : "") + "재고(" + fq(cur, un) + ")보다 많이 뺄 수 없습니다."]).join(" · ");
      let out = (where ? where + " " : "재고 ") + fq(cur, un) + " → " + fq(cur - v, un);
      if (/[+\-*/()×xX÷]/.test(raw)) out = "= " + fq(v, un) + " · " + out;
      if (warns.length) out = warns.join(" · ") + " · " + out;
      return out;
    }
    if (!raw) return "";
    const v = exactInput(q.q,3);
    if (!ctx) return "품목을 먼저 고르세요.";
    if (v == null || !Number.isFinite(v) || !(v > 0)) return "수량을 확인하세요.";
    const unit = ctx.u;
    const dr = parseDateTxt(q.date), dIso = dr && dr.iso ? dr.iso : "";
    const er = parseDateTxt(q.e), eIso = er && er.iso ? er.iso : "";
    const w = ctx.c === "M" ? (WHN[q.wh] ? q.wh : "F") : WHN[ctx.w] ? ctx.w : DEF_WH[ctx.c] || "F";
    const mr = parseDateTxt(q.mg), mgIso = mr && mr.iso ? mr.iso : "";
    const pIt = qeItem();
    const issue = packCountError(v,unit);
    if (issue) return issue;
    const key = { it: pIt ? pIt.id : undefined, c: ctx.c, t: ctx.t, n: ctx.n, o: ctx.o, v: ctx.v, b: ctx.b, i: dIso, e: eIso, m: mgIso, u: unit };
    if (!pIt) Object.assign(key,{packBox:ctx.packBox,packKg:ctx.packKg});
    key.p = exactInput(q.p,6);
    const L = dIso ? findLot(key) : null;
    const before = L ? (ctx.c === "M" ? stockOf(L.id)[w] : totOf(L.id)) : 0;
    const where = ctx.c === "M" ? ROOM[w] : WHN[w] || "";
    let out = where + " " + fq(before, unit) + " → " + fq(before + v, unit) +
      (L ? " · 기존 로트에 더합니다" : " · 새 로트로 등록합니다");
    if (/[+\-*/()×xX÷]/.test(raw)) out = "= " + fq(v, unit) + " · " + out;
    const price = S(q.p) === "" ? null : exactInput(q.p,6);
    if (price != null && Number.isFinite(price) && price > 0) out += " · 입고금액 약 " + wonT(v * price);
    return out;
  }

  async function quickSave() {
    const q = st.qe;
    if (!q || q.busy) return;
    const bad = (m) => {
      q.err = m;
      q.busy = false;
      renderQuick();
    };
    if (!st.db) return bad("저장소에 연결되지 않았습니다.");
    const ctx = qeContext();
    if (!ctx) return bad("품목을 먼저 고르세요.");
    const dr = parseDateTxt(q.date);
    if (!dr.iso) return bad(dr.empty ? "날짜를 입력하세요." : "날짜를 확인하세요. 예: 11/20, 1120, 281120");
    const qDate = dr.iso;
    const scope="quick:"+q.mode,sig=JSON.stringify([qDate,q.item,q.pk,q.lot,q.wh,S(q.e),S(q.mg),S(q.q),S(q.p),S(q.to),S(q.pr),S(q.nt)]);
    if(pendingInventory(scope,sig)){
      q.busy=true;
      try{await finishQuickSave(scope,sig)}catch(err){bad(errMsg(err))}
      return;
    }
    const future = futureInventoryDate(qDate);
    if (future) return bad(future);
    if (locked(qDate)) return bad(ymLabel(ymOf(qDate)) + "은 마감된 달입니다.");
    const v = exactInput(q.q,3);
    if (v == null || !Number.isFinite(v) || !(v > 0)) return bad("수량을 확인하세요.");
    if (q.mode === "in" && ctx.c === "U") return bad("확인필요 품목은 분류를 확정한 뒤 입고하세요.");
    const packError = packCountError(v, q.mode === "in" ? ctx.u : unitOf(st.lots.get(q.lot)));
    if (packError) return bad(packError);
    let qE = "", qMg = "";
    if (q.mode === "in") {
      const er = parseDateTxt(q.e);
      if (er.err) return bad("소비기한을 확인하세요. 예: 11/20, 1120, 281120");
      qE = er.iso || "";
      const mr = parseDateTxt(q.mg);
      if (mr.err) return bad("제조일을 확인하세요. 예: 11/20, 1120, 281120");
      qMg = mr.iso || "";
      const issue = lotDateIssue(ctx.c, qDate, qMg, qE);
      if (issue) return bad(issue[1]);
    }
    const price = S(q.p) === "" ? null : exactInput(q.p,6);
    if (price != null && (isNaN(price) || price < 0)) return bad("단가를 숫자로 입력하세요.");
    const it = qeItem();
    const by = byMe();
    const at = nowIso();
    let lotDoc = null,
      lotId = null,
      lotRec = null,
      lotMerge = false;
    const recs = [];
    const w = q.mode === "in" ? (ctx.c === "M" ? (WHN[q.wh] ? q.wh : "F") : WHN[ctx.w] ? ctx.w : DEF_WH[ctx.c] || "F") : null;

    q.err = "";
    q.busy = true;
    renderQuick();
    try {
      if (q.mode === "in") {
        const key = { it: it ? it.id : undefined, c: ctx.c, t: ctx.t, n: ctx.n, o: ctx.o, v: ctx.v, b: ctx.b, i: qDate, e: qE, m: qMg, u: ctx.u };
        if (!it) Object.assign(key,{packBox:ctx.packBox,packKg:ctx.packKg});
        key.p = price;
        const L = findLot(key);
        if (L) {
          lotId = L.id;
          lotDoc = L._doc;
          const upd = {};
          if (qMg && qMg !== L.m) upd.m = qMg;
          if (!L.it && it) upd.it = it.id;
          if (ctx.c !== "M" && w !== "N" && storeOf(L) !== w) upd.s = w;
          if (Object.keys(upd).length) {
            lotRec = upd;
            lotMerge = true;
          }
        } else {
          lotId = uid("L");
          lotDoc = ymOf(T());
          lotRec = Object.assign(
            { c: ctx.c, t: ctx.t, n: ctx.n, o: ctx.o, v: ctx.v, b: ctx.b, i: qDate, e: qE, m: qMg, u: ctx.u, p: price, src: "등록", by: by, at: at },
            it ? { it: it.id } : {},
            ctx.c === "M" ? {} : { s: w }
          );
          /* v19: 팩 규격 품목은 포장 규격(packBox·packKg)을 함께 복사해 같은 로트로 병합되게 합니다. */
          const spec = packSpec(it || ctx, ctx.u);
          if (spec.box) lotRec.packBox = spec.box;
          if (spec.kg) lotRec.packKg = spec.kg;
        }
        recs.push({ _id: uid("t"), d: qDate, to: "", pr: "", nt: S(q.nt), by: by, at: at, l: lotId, w: w, q: v, k: "입고", unitPrice: price });
      } else {
        const L = q.lot ? st.lots.get(q.lot) : null;
        if (!L) return bad("나갈 로트를 고르세요.");
        const isM = catOf(L) === "M";
        const ow = isM ? (q.wh === "R" ? "R" : "F") : storeOf(L);
        const cur = isM ? stockOf(L.id)[ow] : totOf(L.id);
        /* v20: 소비기한이 출고일보다 지난 로트는 빠른 출고에서도 절대 일반 출고하지 않습니다. */
        if (outBeforeReceipt(L, qDate)) return bad(outReceiptReason(L));
        if (expOutBlocked(L, qDate)) return bad(expOutReason(L));
        /* v20: 고른 창고에 재고가 없으면 냉동으로 바꾸지 않고 창고 재선택을 안내하며 막습니다. */
        if (isM && cur <= 1e-9) return bad(whEmptyReason(ow));
        if (v > cur + 1e-9) return bad((isM ? ROOM[ow] : WHN[ow] || "") + " 재고(" + fq(cur, unitOf(L)) + ")보다 많이 뺄 수 없습니다.");
        const issue = withdrawalIssue(L, ow, qDate, v);
        if (issue) return bad(issue);
        recs.push({ _id: uid("t"), d: qDate, to: outboundDest(q.to), pr: S(q.pr), nt: S(q.nt), by: by, at: at, l: L.id, w: ow, q: -v, k: "출고" });
      }
      const lots=lotRec?[[lotDoc,{[lotId]:lotRec}]]:[];
      await finishQuickSave(scope,sig,inventoryPatches(recs,lots),
        ctx.n + " " + fq(v, ctx.u) + (q.mode === "in" ? " 입고했습니다" : " 출고했습니다"));
    } catch (e) {
      bad(errMsg(e));
    }
  }
  async function finishQuickSave(scope,sig,patches,message){
    toast(await commitInventory(scope,sig,patches,message));
    st.qe=null;
    $("#pop").innerHTML="";
    if(typeof closeSheet==="function"&&document.querySelector("#sheet .panel"))closeSheet();
    refreshAfterWrite();
  }

  function refreshAfterWrite() {
    try {
      const r = st.ui.route;
      if (r === "stock") updateStock();
      else if (r === "ledger") updateLedger();
      else if (r === "entry") renderEntry();
      else renderPage();
    } catch (e) {
      renderPage();
    }
  }

  /* ------------------------------------------------------------------
     입출고내역: 재고현황과 같은 규격
     ------------------------------------------------------------------ */
  function ledgerWide() {
    return window.matchMedia("(min-width:951px)").matches;
  }
  function ledTabs() {
    return (
      '<nav class="stock-category-tabs" aria-label="입출고내역 품목 구분">' +
      [["all", "전체"]]
        .concat(CATS.map((c) => [c.k, c.label]))
        .map(([k, l]) => '<button type="button" data-act="cat" data-v="' + k + '" aria-pressed="' + (st.ui.cat === k) + '">' + l + "</button>")
        .join("") +
      "</nav>"
    );
  }
  function ledKind() {
    const f = (st.ui.ledger.f || {}).k || [];
    return f.length === 1 ? f[0] : "";
  }
  function kindSeg() {
    const cur = ledKind();
    return (
      '<div class="seg2 led-kseg" role="group" aria-label="기록 종류">' +
      [["", "전체"], ["입고", "입고"], ["출고", "출고"], ["해동", "해동"], ["조정", "조정"], ["폐기", "폐기"]]
        .map((o) => '<button type="button" data-qact="kind" data-v="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + o[1] + "</button>")
        .join("") +
      "</div>"
    );
  }
  /* 기간 프리셋: 오늘·이번 주·이번 달·지난 달·최근 3개월·전체 기간 */
  function perRanges() {
    const t = T();
    const now = new Date();
    const ym = ymOf(t),
      pym = addMonths(ym, -1);
    const add = (n) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
      return isoD(d);
    };
    const dow = (now.getDay() + 6) % 7;
    return [
      { k: "today", l: "오늘", f: t, t: t },
      { k: "week", l: "이번 주", f: add(-dow), t: add(6 - dow) },
      { k: "month", l: "이번 달", f: ym + "-01", t: lastDay(ym) },
      { k: "prev", l: "지난 달", f: pym + "-01", t: lastDay(pym) },
      { k: "quarter", l: "최근 3개월", f: addMonths(ym, -2) + "-01", t: lastDay(ym) },
      { k: "all", l: "전체 기간", f: "", t: "" },
    ];
  }
  /* 칸(98px) 안에 들어가는 짧은 기간 표기
     · 한 달 전체       2026.12
     · 같은 달 일부     12.05–10
     · 여러 달          2026.10–12
     · 하루             12.15
     · 해를 넘기는 기간 25.12–26.01
     · 제한 없음        전체 기간 */
  function perShort(f, t) {
    if (!f && !t) return "전체 기간";
    const ty = T().slice(0, 4);
    const mon = (d) => d.slice(0, 7).replace("-", ".");
    const md = (d) => fd(d).slice(3);
    if (f && !t) return "~" + (f.slice(0, 4) === ty ? md(f) : fd(f));
    if (!f && t) return (t.slice(0, 4) === ty ? md(t) : fd(t)) + "~";
    if (f === t) return f.slice(0, 4) === ty ? md(f) : fd(f);
    if (f.slice(0, 4) === t.slice(0, 4)) {
      const sameMon = f.slice(0, 7) === t.slice(0, 7);
      const full = f.slice(8) === "01" && t === lastDay(t.slice(0, 7));
      if (sameMon && full) return mon(f);
      if (sameMon) return (f.slice(0, 4) === ty ? md(f) : fd(f)) + "–" + t.slice(8);
      return mon(f) + "–" + t.slice(5, 7);
    }
    return fd(f).slice(0, 5) + "–" + fd(t).slice(0, 5);
  }
  /* 기간 칸에는 날짜 대신 늘 '기간설정'을 보여 줍니다(고른 기간은 title·aria-label 로 안내). */
  const PER_LABEL = "기간설정";
  function perOptions() {
    let o = '<option value="cur" selected>' + PER_LABEL + "</option>";
    for (const p of perRanges()) o += '<option value="' + p.k + '">' + p.l + "</option>";
    return o + '<option value="pick">직접 입력…</option>';
  }
  /* 재고현황 [↑↓ 소비기한 ▾] 박스와 같은 규격(높이·테두리·모서리·구분선·꺾쇠)의 [📅 기간설정 ▾] */
  function periodBox() {
    const u = st.ui.ledger;
    const sig = (u.from || "") + "|" + (u.to || "");
    return (
      '<div class="erp-sort per-set" role="group" aria-label="기간 설정">' +
      '<button type="button" data-act="openPeriod" aria-label="기간 설정" title="달력에서 기간 직접 고르기">' + IC2.cal + "</button>" +
      '<select data-led-period data-sig="' + esc(sig) + '" aria-label="기간 설정, ' + esc(perShort(u.from, u.to)) + '" title="' + esc(periodText(u.from, u.to)) + '">' + perOptions() + "</select></div>"
    );
  }
  /* v22: 재고현황과 같은 자리 순서 — [필터] -> [📅 기간설정 ▾] -> [전체·입고·출고·이동·조정·폐기].
     PC 모바일 뷰에서도 기록 종류 세그먼트를 제목줄이 아니라 필터 줄에 둡니다. */
  function ledTools() {
    return filterBtn("ledger") + periodBox() + kindSeg();
  }
  /* 종류 버튼의 선택 표시와 기간 칸의 현재 값을 다시 그립니다(목록만 바뀔 때도 상태가 어긋나지 않게). */
  function syncLedTools() {
    const u = st.ui.ledger,
      cur = ledKind();
    document.querySelectorAll(".led-kseg button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === cur)));
    const fb = document.querySelector("#ledTools .fbtn");
    if (fb) {
      const n = String(fCount("ledger"));
      if (fb.dataset.fn !== n) {
        fb.outerHTML = filterBtn("ledger");
        const nb = document.querySelector("#ledTools .fbtn");
        if (nb) nb.dataset.fn = n;
      }
    }
    const sel = document.querySelector("#ledTools [data-led-period]");
    if (!sel) return;
    const sig = (u.from || "") + "|" + (u.to || "");
    if (sel.dataset.sig !== sig) {
      sel.innerHTML = perOptions();
      sel.dataset.sig = sig;
    }
    sel.value = "cur";
    sel.setAttribute("aria-label", "기간 설정, " + perShort(u.from, u.to));
    sel.title = periodText(u.from, u.to);
  }
  function ledRow(t) {
    const L = st.lots.get(t.l) || { n: "?" };
    const k = kindOf(t);
    const un = unitOf(L);
    const ww = movementNote(t) || whName(whOfTx(t, L), catOf(L));
    const a = ledgerAmount(t);
    const tm = t.at && t.by && t.by !== "import" ? new Date(t.at).toTimeString().slice(0, 5) : "";
    const meta = [k, movementNote(t), t.k === "출고" ? outboundDest(t.to) : "", t.dr ? "폐기 사유: " + t.dr : "", t.pr || "", t.nt || ""].filter(Boolean).join(" · ");
    const when = fd(t.d).slice(3);
    return (
      '<button type="button" class="pc-row led-row' +
      (t.vd ? " void" : "") +
      '" data-act="tsel" data-v="' + esc(t.id) + '" aria-pressed="' + (st.ui.ledger.sel === t.id) + '">' +
      '<span class="pc-identity">' + tileOf(catOf(L), L.t) +
      '<span class="pc-ptext"><b title="' + esc(L.n) + '">' + esc(L.n) + (t.vd ? ' <span class="tag v">취소</span>' : "") + "</b>" +
      '<small title="' + esc(meta) + '">' + esc(meta) + (tm ? " · " + esc(tm) : "") + "</small></span></span>" +
      '<span class="pc-count">' + esc(when) + "</span>" +
      '<span class="pc-qty"><b class="' + displayTxQtyClass(t) + '">' + displayTxQty(t) + " <small>" + esc(un) + "</small></b>" +
      '<span class="pc-roomnote">' + ledgerAfterHtml(t,true) + "</span></span></button>"
    );
  }
  function ledDetailEmpty() {
    return '<div class="pc-empty"><b>기록 상세정보</b><span>왼쪽 기록 목록에서 한 건을 고르면 여기에 상세가 보입니다.</span></div>';
  }
  function ledDetailCard(t) {
    const L = st.lots.get(t.l) || { n: "?" };
    const un = unitOf(L);
    const k = kindOf(t);
    const ww = movementNote(t) || whName(whOfTx(t, L), catOf(L));
    const pv = txPrice(t);
    const a = ledgerAmount(t);
    const canVoid = !t.vd && movementCanVoid(t) && !locked(t.d) && st.db && st.canWrite !== false;
    const f = (lab, val, wide) => '<div' + (wide ? ' class="wide"' : "") + "><span>" + lab + "</span><b>" + val + "</b></div>";
    const stat = (lab, val, suffix, cls) =>
      '<div class="pc-stat"><label>' + lab + '</label><div class="pc-num' + (cls ? " " + cls : "") + '">' +
      val + (suffix ? "<small>" + suffix + "</small>" : "") + "</div></div>";
    return (
      '<div class="pc-detailhead led-dhead">' + tileOf(catOf(L), L.t) +
      '<div><h2 title="' + esc(L.n) + '">' + esc(L.n) + '</h2><span>' +
      esc([k + " 기록", dLong(t.d), isMovement(t)?"":ww].filter(Boolean).join(" · ")) + "</span></div>" +
      '<div class="pc-actions2"><button type="button" class="b1 sm" data-act="txLot" data-id="' + esc(t.l) + '">로트 보기</button>' +
      transactionEditButton(t) + (canVoid ? '<button type="button" class="b1 sm danger needs-write" data-act="void" data-id="' + esc(t.id) + '">이 기록 취소</button>' : "") +
      "</div></div>" +
      '<div class="pc-stats">' +
      stat("수량", esc(displayTxQty(t)), esc(un), displayTxQtyClass(t)) +
      stat("금액", a != null ? won.format(Math.round(a)) : "-", a != null ? "원" : "", a != null ? "" : "mut") +
      stat(priceSource(t), pv != null ? stockMoney.format(pv) : "-", pv != null ? "원/" + esc(un) : "", pv != null ? "" : "mut") +
      "</div>" +
      '<div class="pc-sechead"><h3>전표 정보</h3>' + (t.vd ? '<span class="tag v">취소됨</span>' : "<span></span>") + "</div>" +
      '<div class="pc-facts led-facts">' +
      f("상품코드", esc(txItemCode(L))) + f("업체", esc(L.v || "-")) + f(isMovement(t)?"이동 경로":"보관", esc(ww || "-")) +
      (catOf(L)==="M" ? f("입고일", L.i ? esc(fd(L.i)) : "-") : "") +
      f("소비기한", L.e ? esc(fd(L.e) + " (" + ddText(dday(L.e)) + ")") : "-") +
      f("출고처", t.k === "출고" ? esc(outboundDest(t.to) || "-") : "-") +
      (t.dr ? f("폐기 사유", esc(t.dr), 1) : "") +
      f("생산품목·용도", esc(t.pr || "-")) +
      f("작성자", esc(t.by === "import" ? "엑셀 이관" : who(t.by) || "-")) +
      f("등록 시각", t.at && t.by !== "import" ? esc(localDay(t.at) + " " + new Date(t.at).toTimeString().slice(0, 5)) : "-") +
      f("날짜", esc(dLong(t.d))) +
      (t.nt ? f("비고", esc(t.nt), 1) : "") +
      (t.vd ? f("취소", '<span class="neg">' + esc(localDay(t.vd.at || "")) + " " + esc(who(t.vd.by)) + (t.vd.why ? ", 사유: " + esc(t.vd.why) : "") + "</span>", 1) : "") +
      "</div>" +
      '<p class="pc-note">' +
      (isMovement(t)&&!movementPair(t)?"연결 확인이 필요한 이동 기록입니다. 원장 확인 전 취소할 수 없습니다.":canVoid ? "취소한 기록은 재고에서 빠지고 내역에는 남습니다. 마감된 달의 기록은 취소할 수 없습니다." : t.vd ? "취소된 기록입니다." : "마감된 달의 기록이라 취소할 수 없습니다.") +
      "</p>"
    );
  }

  function ledBodyHtml() {
    const rows = ledgerRows();
    st.ledRows = rows;
    const u = st.ui.ledger;
    if (ledgerWide() && !rows.slice(0, u.limit).some(t => t.id === u.sel)) u.sel = null;
    if (!rows.length) return { html: '<p class="pc-note">이 조건의 기록이 없습니다.</p>', total: 0 };
    const shown = rows.slice(0, u.limit);
    const cnt = {};
    for (const t of rows) cnt[t.d] = (cnt[t.d] || 0) + 1;
    const groups = [];
    let cur = null;
    for (const t of shown) {
      if (!cur || cur.d !== t.d) {
        cur = { d: t.d, list: [] };
        groups.push(cur);
      }
      cur.list.push(t);
    }
    const wide = ledgerWide();
    let html = groups
      .map((g) => {
        if (wide) return g.list.map(t=>'<div class="purchase-row">'+ERPPurchase.checkbox(t)+ledRow(t)+'</div>').join("");
        return '<section class="lg"><h2>' + esc(dayTitle(g.d)) + " · " + cnt[g.d] + "건</h2>" + g.list.map(t=>'<div class="purchase-row">'+ERPPurchase.checkbox(t)+txLine(t,false,true)+'</div>').join("") + "</section>";
      })
      .join("");
    if (rows.length > shown.length)
      html += '<button type="button" class="more1" data-act="more" data-k="ledger">' + (rows.length - shown.length) + "건 더 보기</button>";
    return { html: html, total: rows.length };
  }

  function renderLedger() {
    erpNavSync();
    const u = st.ui.ledger;
    /* v9: 입출고내역은 보기·내려받기 화면이라 [엑셀 다운로드]만 둡니다. */
    const acts = '<button type="button" class="b1 needs-dl" data-act="xLedger">' + IC2.dl + "엑셀 다운로드</button>" + ERPPurchase.button();
    const head = ph(
      "입출고내역",
      ledgerWide() ? "기간과 조건으로 기록을 찾고, 고르면 오른쪽에 상세가 보입니다" : "기간과 조건으로 기록을 찾습니다",
      acts
    );
    if (ledgerWide()) {
      $("#main").innerHTML =
        head + ledTabs() +
        '<div id="ledgerBody"><div class="pcstock led-stock"><section class="pc-left">' +
        '<div class="pc-panelhead"><h2>기록 목록 <span class="led-count" id="ledCount"></span></h2></div>' +
        '<div class="pc-tools"><label class="srch">' + IC2.search +
        '<input type="search" data-f="ledger.q" placeholder="품목명, 업체, 출고처, 용도, 비고 검색" value="' + esc(u.q) + '" aria-label="검색"></label>' +
        '<div class="pc-tools-row" id="ledTools"></div></div>' +
        '<div class="chips pc-chips" id="ledChips"></div>' +
        '<div class="pc-listhead"><span>품목 / 업체·비고</span><span>날짜</span><span>수량 / 출고후</span></div>' +
        '<div class="pc-list" id="ledList"></div></section>' +
        '<section class="pc-right" aria-label="기록 상세정보"><div class="pc-panelhead"><h2>기록 상세정보</h2><button type="button" class="b1 sm" data-act="tclose" hidden>선택 해제</button></div>' +
        '<div class="pc-detail" id="ledDetail"></div></section></div></div>';
    } else {
      $("#main").innerHTML =
        head + ledTabs() +
        '<div class="tb1"><label class="srch">' + IC2.search +
        '<input type="search" data-f="ledger.q" placeholder="품목명, 업체, 출고처, 용도, 비고 검색" value="' + esc(u.q) + '" aria-label="검색"></label>' +
        '<div class="row led-mtools" id="ledTools"></div></div>' +
        '<div class="chips" id="ledChips"></div>' +
        '<div id="ledgerBody"><div class="plist lgl" id="ledList"></div></div>';
    }
    updateLedger(true);
  }

  function updateLedger(shell) {
    const list = $("#ledList");
    if (!list) return;
    const u = st.ui.ledger;
    const ch = $("#ledChips");
    if (ch) ch.innerHTML = chipsHtml("ledger");
    const tools = $("#ledTools");
    /* 도구 줄은 처음 한 번만 그리고, 이후에는 종류 선택 표시와 기간 칸 값만 맞춥니다. */
    if (tools && !tools.firstElementChild) tools.innerHTML = ledTools();
    syncLedTools();
    const cnt = $("#ledCount");
    const nd = noData();
    const det = $("#ledDetail");
    const clear = det?.parentElement.querySelector('[data-act="tclose"]');
    if (nd) {
      list.innerHTML = nd;
      if (det) det.innerHTML = "";
      if (clear) clear.hidden = true;
      if (cnt) cnt.textContent = "";
      ERPPurchase.sync();
      return;
    }
    const body = ledBodyHtml();
    const sig = "led|" + u.limit + "|" + u.q + "|" + (u.from || "") + "|" + (u.to || "") + "|" + JSON.stringify(u.f || {});
    const keep = !shell && list.dataset.sig === sig ? list.scrollTop : 0;
    list.dataset.sig = sig;
    list.innerHTML = body.html;
    ERPPurchase.sync();
    list.scrollTop = keep;
    if (cnt) cnt.textContent = body.total + "건";
    if (det) {
      const rows = st.ledRows || [];
      const sel = rows.find((t) => t.id === u.sel);
      if (clear) clear.hidden = !sel;
      det.innerHTML = sel ? ledDetailCard(sel) : ledDetailEmpty();
    }
  }

  /* ------------------------------------------------------------------
     입출고 엑셀 일괄등록
     ------------------------------------------------------------------ */
  const IN_COLS = ["품목코드", "구분", "육류", "품목명", "원산지", "업체", "브랜드", "단위", "보관방법", "입고일", "제조일", "소비기한", "수량", "단가", "비고"];
  const OUT_COLS = ["로트ID", "품목명", "원산지", "업체", "브랜드", "단위", "소비기한", "창고", "수량", "출고일", "출고처", "생산품목·용도", "비고"];

  const IO_LABEL = { in: "입고", open: "기초재고", out: "출고" };
  function ioMode(m) { return m === "out" || m === "open" ? m : "in"; }
  function ioState(mode) {
    if (!st.io) st.io = { mode: ioMode(mode), recs: [], err: "", busy: false, file: "", base: T(), picks: {}, page: !!document.getElementById("ioPage") };
    if (st.io.page) st.io.mode = "open";
    return st.io;
  }
  function impIoOpen(mode) {
    if (st.canWrite === false) {
      toast("보기 전용 권한이라 등록할 수 없습니다.");
      return;
    }
    if (st.io && st.io.page) { if (st.io.busy) return; st.io = null; }
    const I = ioState(mode);
    I.page = false;
    if (IO_LABEL[mode]) I.mode = mode;
    renderImpIo();
  }
  function ioFileEl() {
    let f = document.getElementById("impIoFile");
    if (!f) {
      f = document.createElement("input");
      f.type = "file";
      f.id = "impIoFile";
      f.accept = ".xlsx,.xls,.csv";
      f.hidden = true;
      f.addEventListener("change", (ev) => {
        const file = ev.target.files && ev.target.files[0];
        if (file) impIoRead(file);
        ev.target.value = "";
      });
      document.body.appendChild(f);
    }
    return f;
  }
  function ioPick() {
    if (!window.XLSX) {
      toast("엑셀 기능을 준비하는 중입니다. 잠시 후 다시 눌러 주세요");
      return;
    }
    const f = ioFileEl();
    f.value = "";
    f.click();
  }
  async function saveXlsx2(filename, sheets) {
    if (st.dl) return saveXlsx(filename, sheets);
    const X = window.XLSX;
    if (!X) return toast("엑셀 기능을 준비하는 중입니다.");
    const wb = X.utils.book_new();
    for (const s of sheets) {
      const ws = X.utils.aoa_to_sheet(s.rows);
      ws["!cols"] = s.rows[0].map((h, i) => ({
        wch: Math.min(40, Math.max(8, ...s.rows.slice(0, 200).map((r) => String(r[i] == null ? "" : r[i]).length * 1.6))),
      }));
      X.utils.book_append_sheet(wb, ws, s.name);
    }
    const buf = X.write(wb, { bookType: "xlsx", type: "array" });
    try {
      const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast("양식을 내려받았습니다");
    } catch (e) {
      toast("파일을 내려받지 못했습니다");
    }
  }
  function sampleIn() {
    const out = [];
    const seen = new Set();
    for (const it of st.items.values()) {
      if (it.off) continue;
      seen.add(it.c);
      const w = itemWh(it);
      out.push([
        it.code || "",
        CATN[it.c],
        it.c === "M" ? meatOf(it.t).label : "",
        it.n,
        it.o || "",
        it.v || "",
        it.b || "",
        itemUnit(it),
        it.c === "M" ? ROOM[w] : WHN[w],
        T(),
        "",
        "",
        100,
        itemLastPrice(it) || "",
        "예시 줄입니다. 지우고 쓰세요",
      ]);
      if (out.length >= 4) break;
    }
    return out;
  }
  function sampleOut() {
    return [...st.lots.values()]
      .filter((L) => !L._missing && totOf(L.id) > 1e-9)
      .sort((a, b) => (String(a.e || "9999") < String(b.e || "9999") ? -1 : 1))
      .slice(0, 4)
      .map((L) => [
        L.id,
        L.n,
        L.o || "",
        L.v || "",
        L.b || "",
        unitOf(L),
        L.e || "",
        whName(lotWh(L), catOf(L)),
        Math.min(10, qtyDelta3(stockOf(L.id)[lotWh(L)] || totOf(L.id))),
        T(),
        "가공실",
        "",
        "예시 줄입니다. 지우고 쓰세요",
      ]);
  }
  function impIoTpl(mode) {
    const isIn = mode !== "out", isOpen = mode === "open", sheet = IO_LABEL[ioMode(mode)];
    const rows = [isIn ? IN_COLS.slice() : OUT_COLS.slice()];
    const samples = isIn ? sampleIn() : sampleOut();
    if (samples.length) samples.forEach((r) => rows.push(r));
    else
      rows.push(
        isIn
          ? ["0000000028", "원료육", "계육", "닭가슴살S/L", "국내산", "장수푸드", "", "kg", "냉동고", T(), "", "", 100, 5000, "예시 줄입니다. 지우고 쓰세요"]
          : ["", "닭가슴살S/L", "국내산", "장수푸드", "", "kg", "", "냉동고", 10, T(), "가공실", "", "예시 줄입니다. 지우고 쓰세요"]
      );
    const guide = isIn
      ? [
          ["항목", "넣는 값"],
          ["품목코드", "품목관리에 있는 코드. 있으면 코드로 먼저 찾습니다"],
          ["품목명", "필수. 품목관리에 있는 품목과 같아야 합니다"],
          ["구분·육류·단위", "비우면 품목에 등록된 값을 씁니다"],
          ["보관방법", "비우면 품목에 등록된 값을 씁니다. 품목에도 없으면 ‘확인요망’으로 등록하고 나중에 지정합니다"],
          ["원산지·업체·브랜드", "비우면 품목에 등록된 값을 씁니다"],
          ["입고일", "YYYY-MM-DD (예: 2026-12-15)" + (isOpen ? ". 비우면 기초재고 기준일로 등록합니다" : "")],
          ["제조일·소비기한", "YYYY-MM-DD. 원료육·완제품·부재료는 소비기한이 필요합니다"],
          ["수량", "품목 단위로 숫자만 (예: 340.5)"],
          ["단가", "선택. 원/단위. 나중에 입력하면 단가 없이 등록한 입출고에도 적용됩니다"],
          ["같은 로트", "품목·날짜·규격·실제 단가가 같은 로트에 더합니다. 단가가 다르거나 비어 있으면 분리합니다."],
          ["비고", "‘예시 줄입니다’로 시작하는 줄은 등록하지 않습니다"],
        ]
      : [
          ["항목", "넣는 값"],
          ["로트ID", "단가가 다른 후보가 여럿이면 재고 엑셀의 로트ID를 입력하세요"],
          ["품목명", "필수. 같은 이름 품목이 여럿이면 원산지·업체를 같이 넣어 주세요"],
          ["소비기한", "넣으면 그 기한의 로트를 찾습니다. 출고일에 만료된 로트는 제외합니다"],
          ["창고", "냉동고·냉장고·실온. 여러 창고에 재고가 있으면 반드시 지정하세요"],
          ["수량", "재고보다 많으면 그 줄은 오류로 건너뜁니다"],
          ["출고일", "비우면 오늘로 등록합니다"],
          ["출고처", "예: 가공실, 택배"],
          ["비고", "‘예시 줄입니다’로 시작하는 줄은 등록하지 않습니다"],
        ];
    saveXlsx2(sheet + "일괄등록_양식_" + T().replace(/-/g, "") + ".xlsx", [
      { name: sheet, rows: rows },
      { name: "안내", rows: guide },
    ]);
  }
  /* v19: 날짜 파싱 — 두 자리 연도(앱 표시 형식 YY/MM/DD: 26/12/19)와 시간이 붙은 문자열도 받습니다. */
  function ymd(v) {
    if (v == null) return "";
    let t = S(v);
    if (!t) return "";
    const isoOk = (y, m, d) =>
      y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= dim(y, m)
        ? y + "-" + pad(m) + "-" + pad(d)
        : "";
    t = t.replace(/[T\s]+\d{1,2}:\d{2}(:\d{2}(?:\.\d+)?)?\s*(?:[AaPp][Mm])?$/, "").replace(/\s*(?:[AaPp][Mm])$/, "").trim();
    let m = t.match(/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})$/);
    if (m) return isoOk(+m[1], +m[2], +m[3]);
    m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
    if (m) {
      const a = +m[1], b2 = +m[2], y = +m[3];
      if (a > 12 && b2 <= 12) return isoOk(y, b2, a); /* 15/12/2026 → 일/월/연 */
      return isoOk(y, a, b2); /* 12/15/2026 → 월/일/연 */
    }
    m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2})$/);
    if (m) {
      const a = +m[1], b2 = +m[2], c = +m[3];
      /* 두 자리 연도는 앱이 보여 주는 YY/MM/DD (26/12/19)를 먼저 읽습니다.
         12/5/26처럼 그렇게 읽으면 터무니없는 연도(2012년)가 되고 월/일/연으로도 읽히면
         추측하지 않고 오류로 돌려 YYYY-MM-DD로 다시 쓰게 합니다. */
      if (b2 >= 1 && b2 <= 12 && c >= 1 && c <= 31) {
        const now = Number(T().slice(0, 4));
        const odd = (y) => y < now - 5 || y > now + 15;
        if (odd(2000 + a) && !odd(2000 + c) && a >= 1 && a <= 31) return "";
        return isoOk(2000 + a, b2, c);
      }
      if (a >= 1 && a <= 12 && b2 >= 1 && b2 <= 31) return isoOk(2000 + c, a, b2); /* 12/19/26 → 월/일/연 */
      if (a >= 1 && a <= 31 && b2 >= 1 && b2 <= 12) return isoOk(2000 + c, b2, a); /* 19/12/26 → 일/월/연 */
      return "";
    }
    const d = parseDateTxt(t);
    return d && d.iso ? d.iso : "";
  }
  /* CSV는 UTF-8이 아니면(엑셀에서 저장한 경우가 많습니다) EUC-KR로 다시 읽습니다. */
  function decodeBytes(buf) {
    const bytes = new Uint8Array(buf);
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
    } catch (e) {
      try {
        return new TextDecoder("euc-kr").decode(bytes).replace(/^\uFEFF/, "");
      } catch (e2) {
        return new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
      }
    }
  }
  /* 엑셀 날짜 셀은 표시 서식(m/d/yy 등)이 아니라 실제 날짜 값으로 읽어 YYYY-MM-DD로 통일합니다. */
  async function receiptDigest(value) {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2,"0")).join("");
  }
  /* 이미 등록된 내용과 겹치는지 확인합니다. 취소했거나 지운 기록은 겹침으로 보지 않습니다. */
  const isReceipt = (t) => t.k === "입고" || t.k === "기초";
  function ioDup(I, rows) {
    const none = { same: null, last: null, dupRows: new Set(), open: 0, any: false };
    if (I.mode === "out" || !rows.length || !I.receiptHash) return none;
    const key = (L, i, q) => JSON.stringify([L.c || "M", S(L.n), S(L.o), S(L.v), S(L.b), i || "", L.e || "", qtyDelta3(q)]);
    const have = new Map();
    let same = null, last = null, n = 0, open = 0;
    for (const t of st.txs) {
      if (!isReceipt(t)) continue;
      if (t.importHash === I.receiptHash && (!last || (t.at || "") >= (last.at || ""))) last = t;
      if (t.vd) continue;
      if (t.importHash === I.receiptHash) { n++; if (!same || (t.at || "") > (same.at || "")) same = t; }
      if (t.k === "기초") open++;
      const L = st.lots.get(t.l);
      if (!L || L._missing) continue;
      const k = key({ ...L, c: catOf(L) }, L.i, t.q);
      have.set(k, (have.get(k) || 0) + 1);
    }
    const dupRows = new Set();
    for (const r of rows) {
      const k = key({ ...r, n: r.name }, r.date, r.q), left = have.get(k) || 0;
      if (left) { have.set(k, left - 1); dupRows.add(r.row); }
    }
    if (I.mode !== "open") open = 0;
    return { same: same && { at: same.at, n: n }, last: last, dupRows: dupRows, open: open, any: !!(same || dupRows.size || open) };
  }
  function dupText(I, d) {
    const p = [];
    if (d.same) p.push("이 파일은 <b>" + esc(localDay(d.same.at)) + "에 " + d.same.n + "줄</b> 등록한 파일입니다.");
    if (d.dupRows.size) p.push("이미 등록된 것과 품목·입고일·소비기한·수량이 같은 줄이 <b>" + d.dupRows.size + "줄</b> 있습니다.");
    if (d.open) p.push("기초재고가 이미 <b>" + d.open + "건</b> 등록되어 있습니다. 다시 등록하면 재고가 더해집니다.");
    return p.join("<br>");
  }
  /* 최근 엑셀로 올린 입고·기초재고 묶음(취소되지 않은 것만) */
  function ioBatches() {
    const m = new Map();
    for (const t of st.txs) {
      if (t.vd || !isReceipt(t) || !t.importRequest) continue;
      if (!m.has(t.importRequest)) m.set(t.importRequest, { id: t.importRequest, at: t.at || "", k: t.k, rows: [] });
      m.get(t.importRequest).rows.push(t);
    }
    return [...m.values()].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 5);
  }
  async function ioUndo(id) {
    const I = ioState();
    if (I.busy || st.canWrite === false) return;
    const find = () => ioBatches().find((b) => b.id === id);
    const blocked = (b) => {
      if (!st.fresh.led || !st.fresh.lots) return "최신 재고를 불러온 뒤 다시 시도하세요.";
      const closed = b.rows.find((t) => locked(t.d));
      if (closed) return ymLabel(ymOf(closed.d)) + "은 마감된 달이라 취소할 수 없습니다.";
      const mine = new Set(b.rows.map((t) => t.id)), lots = new Set(b.rows.map((t) => t.l)), used = new Set();
      for (const t of st.txs) if (!t.vd && !mine.has(t.id) && lots.has(t.l) && !isReceipt(t)) used.add(t.l);
      if (used.size) return "이미 출고·이동·조정한 로트가 " + used.size + "개 있어 전체 취소할 수 없습니다(" +
        [...used].slice(0, 3).map((x) => (st.lots.get(x) || {}).n || "").join(", ") + (used.size > 3 ? " 등" : "") + "). 그 기록을 먼저 취소하세요.";
      return "";
    };
    let b = find();
    if (!b) return;
    I.err = blocked(b);
    if (I.err) { renderImpIo(); return; }
    const why = await ask("업로드 전체 취소", esc(localDay(b.at)) + "에 등록한 " + (b.k === "기초" ? "기초재고 " : "입고 ") + b.rows.length + "건을 모두 취소합니다.<br>재고에서 빠지고 내역에는 취소로 남습니다.", "취소 사유 (선택)", "전체 취소");
    if (why == null || st.io !== I) return;
    b = find();
    I.err = b ? blocked(b) : "이미 취소되었습니다.";
    if (I.err) { renderImpIo(); return; }
    I.busy = true;
    renderImpIo();
    const vd = { by: st.me || "", at: nowIso(), why: why.trim() }, docs = new Map();
    for (const t of b.rows) {
      if (!docs.has(t._doc)) docs.set(t._doc, {});
      docs.get(t._doc)[t.id] = { vd: vd };
    }
    const patches = [...docs].map(([doc, tx]) => ({ coll: "ledger", id: doc, patch: { tx: tx } }));
    try {
      const msg = await commitInventory("cancel", "batch:" + id, patches, b.rows.length + "건을 취소했습니다");
      for (const p of patches) {
        const doc = st.ledDocs.get(p.id);
        if (!doc) continue;
        const tx = { ...(doc.tx || {}) };
        for (const [k, v] of Object.entries(p.patch.tx)) if (tx[k]) tx[k] = { ...tx[k], ...v };
        st.ledDocs.set(p.id, { ...doc, tx: tx });
      }
      recompute();
      refreshAfterWrite();
      toast(msg);
    } catch (e) { I.err = errMsg(e); }
    I.busy = false;
    if (st.io === I) { if (I.rows) ioReparse(I); renderImpIo(); }
  }
  async function impIoRead(file) {
    const I = ioState();
    const mode = I.mode;
    const upload = I.upload = {};
    let rows;
    try {
      const X = window.XLSX;
      const buf = await file.arrayBuffer();
      const isText = /\.(csv|txt)$/i.test(file.name || "");
      const wb = isText ? X.read(decodeBytes(buf), { type: "string", raw: true }) : isoDateCells(X, X.read(buf, { type: "array", cellNF: true }));
      const want = I.mode === "out" ? "출고" : I.mode === "open" ? "기초재고" : "입고";
      const sn = wb.SheetNames.find((n) => S(n) === want) || wb.SheetNames[0];
      rows = excelRows(X, wb.Sheets[sn], ["수량", "단가"]);
      const hash = mode !== "out" ? await receiptDigest(rows) : "";
      if (st.io !== I || I.mode !== mode || I.upload !== upload) return;
      I.receiptHash = hash;
    } catch (e) {
      if (st.io !== I || I.mode !== mode || I.upload !== upload) return;
      I.recs = [];I.intent="";
      I.err = "엑셀 파일을 읽지 못했습니다. 내려받은 양식을 사용해 주세요.";
      renderImpIo();
      return;
    }
    I.file = file.name || "";
    I.err = "";
    I.rows = rows;
    I.picks = {};
    ioReparse(I);
    if (!I.recs.length && !I.err) I.err = "등록할 줄을 찾지 못했습니다. 양식의 제목 줄 아래에 내용을 채워 주세요.";
    renderImpIo();
  }
  /* 기준일·창고 선택이 바뀌면 같은 파일을 다시 판독합니다. */
  function ioReparse(I) {
    I.confirm = false;
    I.intent = JSON.stringify([I.file,I.rows].concat(I.mode === "open" ? [I.base] : [],Object.keys(I.picks).length ? [I.picks] : []));
    I.recs = parseIoRows(I.mode, I.rows);
  }
  function outBeforeReceipt(lot, date) {
    return !!(lot && date && /^\d{4}-\d{2}-\d{2}$/.test(lot.i || "") && date < lot.i);
  }
  function outReceiptReason(lot) { return "출고일이 로트 입고일(" + lot.i + ")보다 빠릅니다."; }
  function parseIoRows(mode, rows) {
    const isIn = mode !== "out";
    const I = ioState();
    const hi = rows.findIndex((r) => Array.isArray(r) && r.some((c) => S(c) === "품목명"));
    if (hi < 0) {
      I.err = '"품목명" 제목 줄을 찾지 못했습니다. 내려받은 양식의 첫 줄을 그대로 두고 채워 주세요.';
      return [];
    }
    const H = rows[hi].map((c) => S(c));
    const get = (r, n) => {
      const j = H.indexOf(n);
      return j < 0 ? "" : S(r[j]);
    };
    const out = [];
    const reserved = new Map(), dated = new Map();
    const reservationKey = (lot, wh) => JSON.stringify([lot.id, wh]);
    const availableIn = (lot, wh) => catOf(lot) === "M" ? stockOf(lot.id)[wh] : totOf(lot.id);
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i];
      if (!Array.isArray(r) || r.every((c) => S(c) === "")) continue;
      const nt = get(r, "비고");
      if (nt.indexOf("예시 줄입니다") === 0) continue;
      const rec = { row: i + 1, errs: [], nt: nt, to: outboundDest(get(r, "출고처")), pr: get(r, "생산품목·용도") };
      if (isIn) {
        const code = get(r, "품목코드");
        const name = get(r, "품목명");
        const cLabel = get(r, "구분");
        const c = cLabel ? Object.keys(CATN).find((k) => CATN[k] === cLabel) : "";
        if (cLabel && !c) rec.errs.push("구분을 확인하세요: " + cLabel);
        if (c === "U") rec.errs.push("확인필요 품목은 분류를 확정한 뒤 입고하세요.");
        const byCode = itemByCode(code, name, { o: get(r, "원산지"), v: get(r, "업체"), b: get(r, "브랜드") });
        let it = byCode.item;
        if (byCode.many) rec.errs.push("같은 품목코드를 쓰는 품목이 여러 개입니다. 업체나 브랜드를 적어 주세요: " + (name || code));
        else if (code && !it) rec.errs.push("등록된 품목코드를 찾을 수 없습니다: " + code);
        if (it && c && c !== "U" && c !== it.c) rec.errs.push("엑셀 구분(" + cLabel + ")과 등록 품목 구분(" + CATN[it.c] + ")이 다릅니다.");
        if (it && name && !itemNamed(it, name)) rec.errs.push("품목코드와 품목명이 다릅니다. 코드의 품목: " + it.n);
        if (!it && name && !code) {
          const m = itemByName(name, c, "", get(r, "원산지"), get(r, "업체"), get(r, "브랜드"));
          if (m.many) rec.errs.push("같은 이름 품목이 여러 개입니다. 품목코드나 업체·브랜드를 넣어 주세요: " + name);
          it = m.item;
        }
        if (!it) {
          /* 품목 목록에 없어도 구분이 있으면 그 이름으로 로트를 만듭니다(품목 없이 쌓인 기존 로트와 같은 방식). */
          if (!name) rec.errs.push("품목명이 비어 있습니다");
          else if (!c && !byCode.many) rec.errs.push("품목을 찾을 수 없습니다. 구분(원료육·완제품·부재료·부자재)을 넣으면 이름으로 등록합니다: " + name);
          else {
            const ml = get(r, "육류");
            let t = "";
            if (ml) {
              const mm = MEATS.find((x) => x.label === ml || x.k === ml || x.old === ml);
              if (!mm) rec.errs.push("육류를 확인하세요: " + ml);
              else t = mm.k;
            }
            const uRow = get(r, "단위") || DEF_UNIT[c] || "kg";
            if (!UNITS.includes(uRow)) rec.errs.push("단위를 확인하세요: " + uRow);
            const w = c === "M" ? "" : "N";
            if (!rec.errs.length) {
              rec.noItem = true;
              rec.name = name;
              rec.c = c;
              rec.t = c === "M" ? t : "";
              rec.u = uRow;
              rec.o = get(r, "원산지");
              rec.v = get(r, "업체");
              rec.b = get(r, "브랜드");
              rec.w = w;
            }
          }
        } else {
          rec.item = it.id;
          rec.name = it.n;
          rec.c = it.c;
          rec.t = it.c === "M" ? it.t || "" : "";
          const meat = get(r, "육류") || get(r, "축종");
          if (meat) {
            const kind = MEATS.find(m => [m.label,m.k,m.old].includes(meat));
            if (!kind || kind.k !== rec.t) rec.errs.push("엑셀 육류(" + meat + ")와 등록 품목의 육류 구분이 다릅니다.");
          }
          rec.u = itemUnit(it);
          const suppliedUnit = get(r, "단위");
          if (suppliedUnit && suppliedUnit.toLowerCase() !== String(rec.u).toLowerCase())
            rec.errs.push("엑셀 단위(" + suppliedUnit + ")와 품목 단위(" + rec.u + ")가 다릅니다. 품목 단위로 환산한 뒤 다시 올려 주세요.");
          rec.o = get(r, "원산지") || it.o || "";
          rec.v = get(r, "업체") || it.v || "";
          rec.b = get(r, "브랜드") || it.b || "";
          if (it.c === "M") { /* 표기만 다른 업체·브랜드는 품목에 적힌 이름으로 맞춥니다. */
            if (it.b && brandKey(rec.b) === brandKey(it.b)) rec.b = it.b;
            rec.v = S(it.v).split(" / ").find((x) => vendorKey(x) && vendorKey(x) === vendorKey(rec.v)) || rec.v;
          }
          rec.w = it.c === "M" ? (["F","R"].includes(it.w) ? it.w : "") : itemWh(it);
          if (it.c === "U" && c !== "U") rec.errs.push("확인필요 품목은 분류를 확정한 뒤 입고하세요.");
        }
        const storage = parseStorage(get(r, "보관방법") || get(r, "기본창고"),rec.c);
        if (storage.error) rec.errs.push(storage.error);
        else if (storage.w && !(rec.item && rec.c !== "M" && WHN[st.items.get(rec.item)?.w])) { rec.w = storage.w; rec.fileW = true; }
        const dRaw = get(r, "입고일");
        if (!dRaw && mode === "open") { rec.date = I.base; rec.noDate = true; }
        else if (!dRaw) rec.errs.push("입고일이 비어 있습니다");
        else if (!ymd(dRaw)) rec.errs.push("입고일을 확인하세요: " + dRaw);
        else rec.date = ymd(dRaw);
        if (mode === "open" && rec.date > I.base) rec.errs.push("입고일(" + rec.date + ")이 기초재고 기준일(" + I.base + ")보다 늦습니다");
        if (rec.c === "M" && !rec.w && I.picks[rec.row]) rec.w = I.picks[rec.row];
        const er = get(r, "소비기한");
        if (er) {
          if (!ymd(er)) rec.errs.push("소비기한을 확인하세요: " + er);
          else rec.e = ymd(er);
        }
        const mgRaw = get(r, "제조일");
        if (mgRaw) {
          if (!ymd(mgRaw)) rec.errs.push("제조일을 확인하세요: " + mgRaw);
          else rec.mg = ymd(mgRaw);
        }
        if (rec.date) {
          const issue = lotDateIssue(rec.c, rec.date, rec.mg, rec.e);
          if (issue && !rec.errs.includes(issue[1])) rec.errs.push(issue[1]);
        }
        const q = exactInput(get(r, "수량"),3);
        if (q == null || !Number.isFinite(q) || !(q > 0)) rec.errs.push("수량을 확인하세요. 소수점 셋째 자리까지 입력할 수 있습니다: " + (get(r, "수량") || "(비어 있음)"));
        else rec.q = q;
        const pRaw = get(r, "단가");
        if (pRaw) {
          const p = exactInput(pRaw,6);
          if (p == null || isNaN(p) || p < 0) rec.errs.push("단가를 확인하세요. 소수점 여섯째 자리까지 입력할 수 있습니다: " + pRaw);
          else rec.p = p;
        }
      } else {
        const lotId = get(r, "로트ID");
        const name = get(r, "품목명");
        const dRaw = get(r, "출고일");
        if (!dRaw) rec.date = T();
        else if (!ymd(dRaw)) rec.errs.push("출고일을 확인하세요: " + dRaw);
        else rec.date = ymd(dRaw);
        const q = exactInput(get(r, "수량"),3);
        if (q == null || !Number.isFinite(q) || !(q > 0)) rec.errs.push("수량을 확인하세요. 소수점 셋째 자리까지 입력할 수 있습니다: " + (get(r, "수량") || "(비어 있음)"));
        else rec.q = q;
        const rawWh = get(r, "창고") || get(r, "출고창고") || get(r, "보관방법");
        const requestedWh = rawWh && WHS.find((w) => rawWh === w || rawWh === ROOM[w] || rawWh === WHN[w] || (w === "A" && (rawWh === "실온" || rawWh === "상온")));
        if (rawWh && !requestedWh) rec.errs.push("창고를 확인하세요: " + rawWh);
        const expiryRaw = get(r, "소비기한");
        const expiry = expiryRaw && ymd(expiryRaw);
        if (expiryRaw && !expiry) rec.errs.push("소비기한을 확인하세요: " + expiryRaw);
        const choices = (x) => catOf(x) === "M" ? ["F","R"].filter((w) => stockOf(x.id)[w] > 1e-9) : totOf(x.id) > 1e-9 ? [storeOf(x)] : [];
        let L = lotId ? st.lots.get(lotId) : null;
        if (lotId && (!L || L._missing)) { rec.errs.push("로트ID를 찾을 수 없습니다: " + lotId); L = null; }
        if (!name && !lotId) rec.errs.push("품목명이 비어 있습니다");
        if (!lotId && name) {
          const cands = [...st.lots.values()].filter((x) => !x._missing && S(x.n) === name && choices(x).length &&
            (!get(r, "원산지") || S(x.o) === get(r, "원산지")) &&
            (!get(r, "업체") || S(x.v) === get(r, "업체")) &&
            (!get(r, "업체명") || S(x.v) === get(r, "업체명")) &&
            (!get(r, "브랜드") || S(x.b) === get(r, "브랜드")) &&
            (!expiry || expiry === S(x.e || "")));
          const received = cands.filter((x) => !outBeforeReceipt(x, rec.date));
          const valid = received.filter((x) => !expOutBlocked(x, rec.date));
          const matching = valid.filter((x) => !requestedWh || choices(x).includes(requestedWh));
          if (!cands.length) rec.errs.push("재고가 있는 로트를 찾을 수 없습니다: " + name);
          else if (!received.length) rec.errs.push("출고일에 아직 입고되지 않은 로트입니다: " + name);
          else if (!valid.length) rec.errs.push("출고 가능한 로트가 없습니다. 일치하는 로트의 소비기한이 지났습니다: " + name);
          else if (!matching.length) rec.errs.push("지정한 창고에 출고 가능한 로트가 없습니다: " + rawWh);
          else if (!requestedWh && new Set(matching.flatMap(choices)).size > 1) rec.errs.push("여러 창고에 재고가 있습니다. 엑셀의 창고 칸을 지정하세요.");
          else if (new Set(matching.map(x=>actualPrice(x.p))).size > 1)
            rec.errs.push("단가가 다른 로트가 여러 개입니다. 재고 엑셀의 로트ID를 입력하세요.");
          else {
            const lots = matching.sort((x,y) => String(x.e || "9999").localeCompare(String(y.e || "9999")) ||
              String(x.i || "").localeCompare(String(y.i || "")) || String(x.id).localeCompare(String(y.id)));
            const canFill = (x) => {
              const w = requestedWh || choices(x)[0];
              return rec.q <= availableIn(x, w) - (reserved.get(reservationKey(x, w)) || 0) + 1e-9 &&
                !withdrawalIssue(x, w, rec.date, rec.q, dated);
            };
            L = lots.find(canFill) || lots[0];
          }
        }
        if (L) {
          rec.lot = L.id;
          rec.lotPrice = actualPrice(L.p);
          rec.name = L.n;
          rec.c = catOf(L);
          rec.u = unitOf(L);
          rec.o = L.o || "";
          rec.v = L.v || "";
          rec.b = L.b || "";
          rec.e = L.e || "";
          const places = choices(L);
          for (const [label,key] of [["원산지","o"],["업체","v"],["업체명","v"],["브랜드","b"]]) {
            const supplied = get(r, label);
            if (supplied && supplied !== S(L[key])) rec.errs.push(label + " 값이 로트 정보와 다릅니다.");
          }
          if (name && S(L.n) !== name) rec.errs.push("로트ID와 품목명이 다릅니다.");
          if (expiry && expiry !== rec.e) rec.errs.push("입력한 소비기한과 로트의 소비기한이 다릅니다.");
          const suppliedUnit = get(r, "단위");
          if (suppliedUnit && suppliedUnit.toLowerCase() !== String(rec.u).toLowerCase())
            rec.errs.push("엑셀 단위(" + suppliedUnit + ")와 로트 단위(" + rec.u + ")가 다릅니다.");
          if (!requestedWh && places.length > 1) rec.errs.push("같은 로트에 냉동·냉장 재고가 있습니다. 엑셀의 창고 칸을 지정하세요.");
          if (requestedWh && !places.includes(requestedWh)) rec.errs.push("선택한 창고에 이 로트의 재고가 없습니다: " + rawWh);
          if (outBeforeReceipt(L, rec.date)) rec.errs.push(outReceiptReason(L));
          if (rec.date && expOutBlocked(L, rec.date)) rec.errs.push(expOutReason(L));
          rec.w = requestedWh || (places.length === 1 ? places[0] : "");
        }
      }
      const rowIssue = !rec.errs.length && ioRowIssue(rec,isIn);
      if (rowIssue) rec.errs.push(rowIssue);
      const future = rec.date && futureInventoryDate(rec.date);
      if (future) rec.errs.push(future);
      const day = mode === "open" ? I.base : rec.date;
      if (day && locked(day)) rec.errs.push(ymLabel(ymOf(day)) + "은 마감된 달입니다");
      if (!isIn && !rec.errs.length && rec.lot && rec.w && rec.q > 0) {
        const lot = st.lots.get(rec.lot);
        const key = reservationKey(lot, rec.w);
        const prior = reserved.get(key) || 0;
        if (prior + rec.q <= availableIn(lot, rec.w) + 1e-9) {
          const issue = withdrawalIssue(lot, rec.w, rec.date, rec.q, dated, true);
          if (issue) rec.errs.push(issue);
          else reserved.set(key, prior + rec.q);
        }
      }
      out.push(rec);
    }
    return out;
  }
  function ioRowIssue(r, isIn) {
    const target = isIn ? st.items.get(r.item) : st.lots.get(r.lot);
    if (isIn && (r.c === "U" || target?.c === "U")) return "확인필요 품목은 분류를 확정한 뒤 입고하세요.";
    if (isIn && r.item && (!target || target.off || target.c !== r.c || itemUnit(target) !== r.u || (r.c === "M" && (target.t || "") !== r.t)))
      return "품목 정보가 변경되었습니다. 엑셀을 다시 올려 주세요.";
    if (!isIn && target && (target._missing || catOf(target) !== r.c ||
        ["n","o","v","b","e"].some(k => S(target[k]) !== S(k === "n" ? r.name : r[k]))))
      return "로트 정보가 변경되었습니다. 엑셀을 다시 올려 주세요.";
    if (!isIn && target && unitOf(target) !== r.u) return "로트 단위가 변경되었습니다. 엑셀을 다시 올려 주세요.";
    if (!isIn && target && actualPrice(target.p) !== r.lotPrice) return "로트 단가가 바뀌었습니다. 엑셀을 다시 올려 주세요.";
    return packCountError(r.q,r.u);
  }
  function txDay(I, r) { return I.mode === "open" ? I.base : r.date; }
  function ioPlan() {
    const I = ioState();
    const rows = I.recs || [];
    const bad = rows.filter((r) => r.errs.length);
    const ok = [];
    for (const r of rows) {
      if (r.errs.length || !(r.q > 0)) continue;
      const issue = ioRowIssue(r,I.mode !== "out");
      if (issue) bad.push({...r,errs:[issue]});
      else ok.push(r);
    }
    if (I.mode !== "out") {
      const keep=[],pick=[];
      for(const r of ok){
        const day=txDay(I,r);
        if(locked(day))bad.push({...r,errs:[ymLabel(ymOf(day))+"은 마감된 달입니다"]});
        else if(!r.w)pick.push(r);
        else keep.push(r);
      }
      return {ok:keep,bad,pick};
    }
    /* v19: 출고는 로트 총량이 아니라 실제 차감할 창고(냉동고/냉장고)의 잔량으로 검사합니다. */
    const used = new Map(), dated = new Map();
    const keep = [];
    for (const r of ok) {
      const L = st.lots.get(r.lot);
      const isM = !!L && catOf(L) === "M";
      const w = r.w;
      if (!L || L._missing || !w || (isM ? !["F","R"].includes(w) : w !== storeOf(L))) {
        bad.push({...r,errs:["로트 또는 창고가 바뀌었습니다. 엑셀을 다시 올려 주세요."]});
        continue;
      }
      if (locked(r.date)) {
        bad.push({...r,errs:[ymLabel(ymOf(r.date)) + "은 마감된 달입니다"]});
        continue;
      }
      /* v20: 일괄 출고에서도 소비기한이 출고일보다 지난 로트는 일반 출고 불가로 막습니다. */
      if (L && L.e && r.date && L.e < r.date) {
        bad.push({...r,errs:[expOutReason(L)]});
        continue;
      }
      if (outBeforeReceipt(L, r.date)) {
        bad.push({...r, errs:[outReceiptReason(L)]});
        continue;
      }
      const avail = L ? (isM ? stockOf(L.id)[w] : totOf(L.id)) : 0;
      const k = r.lot + "|" + w;
      const prev = used.get(k) || 0;
      if (prev + r.q > avail + 1e-9) {
        bad.push({...r,errs:[(isM ? ROOM[w] + " " : "") + "재고(" + fq(avail, r.u) + ")보다 많이 출고합니다. 같은 로트·창고 합계 " + fq(prev + r.q, r.u)]});
        continue;
      }
      const issue = withdrawalIssue(L, w, r.date, r.q, dated, true);
      if (issue) { bad.push({...r,errs:[issue]}); continue; }
      used.set(k, prev + r.q);
      keep.push(r);
    }
    return { ok: keep, bad: bad, pick: [] };
  }
  function excelIntent(I){
    return I.intent||JSON.stringify([I.file,I.recs.map(r=>[r.row,r.item,r.lot,r.name,r.w,r.date,r.q,r.u,r.p,r.e,r.mg,r.o,r.v,r.b,r.to,r.pr,r.nt])]);
  }
  function whPick(r) {
    return '<select data-iowh="' + r.row + '" aria-label="' + esc(r.name) + ' 보관방법"><option value="">보관 선택</option>' +
      ["F", "R"].map((w) => '<option value="' + w + '"' + (r.w === w ? " selected" : "") + ">" + ROOM[w] + "</option>").join("") + "</select>";
  }
  function renderImpIo() {
    const I = ioState(), page = I.page ? document.getElementById("ioPage") : null;
    if (I.page && !page) return; /* 다른 화면으로 옮긴 뒤에는 그리지 않습니다. */
    const isIn = I.mode !== "out";
    const pl = ioPlan();
    const isOpen = I.mode === "open", picking = pl.pick;
    const rowsHtml = picking.concat(pl.ok)
      .map(
        (r) =>
          '<tr><td>' + (r.w ? '<span class="pos">등록</span>' : '<span class="neg">선택 필요</span>') + (isIn ? " · " + (r.c === "M" && !st.items.get(r.item)?.w && !r.fileW ? whPick(r) : '<span class="wh wh-' + r.w + '">' + esc(whName(r.w, r.c)) + "</span>") : "") + "</td><td>" + esc(r.date || "-") + (r.noDate ? ' <small class="muted">기준일</small>' : "") + "</td><td>" + esc(r.name || "-") + "</td><td>" +
          esc([r.o, r.v, r.b].filter(Boolean).join(" · ")) + "</td><td>" + esc(r.e ? fd(r.e) : "") + "</td>" +
          (isIn ? "" : "<td>" + esc(r.lot) + "</td><td>" + esc(whName(r.w, r.c) || r.w) + "</td>") + "<td>" +
          esc(kg(r.q)) + " " + esc(r.u || "") + "</td><td>" + esc(isIn ? (r.p != null ? stockMoney.format(r.p) : "미입력") : r.to || "") + "</td></tr>"
      )
      .join("");
    const errHtml = pl.bad.length
      ? '<ul class="imp-err">' +
        pl.bad.slice(0, 30).map((r) => "<li><b>" + r.row + "행</b> " + esc(r.errs.join(", ")) + "</li>").join("") +
        (pl.bad.length > 30 ? "<li>외 " + (pl.bad.length - 30) + "건</li>" : "") +
        "</ul>"
      : "";
    const sum = I.recs.length
      ? '<div class="imp-sum"><div><b class="pos">' + pl.ok.length + "</b><span>등록할 줄</span></div><div><b" +
        (pl.bad.length ? ' class="neg"' : "") + ">" + pl.bad.length + "</b><span>오류, 건너뜀</span></div><div><b>" +
        IO_LABEL[I.mode] + "</b><span>종류</span></div>" + '<div class="iofile"><b>' + esc(I.file || "-") + "</b><span>파일</span></div></div>"
      : "";
    const table = rowsHtml
      ? '<div class="tbl-wrap" style="max-height:38vh"><table class="tbl"><thead><tr><th>처리</th><th>날짜</th><th>품목</th><th>원산지·업체</th><th>소비기한</th>' + (isIn ? "" : "<th>로트ID</th><th>창고</th>") + '<th>수량</th><th>' +
        (isIn ? "단가" : "출고처") + "</th></tr></thead><tbody>" + rowsHtml + "</tbody></table></div>"
      : '<div class="empty">' + (I.recs.length ? "등록할 줄이 없습니다." : "아직 올린 파일이 없습니다. 양식을 내려받아 채운 뒤 올려 주세요.") + "</div>";
    const resuming = !!(I.recs.length && pendingInventory("excel:"+I.mode,excelIntent(I)));
    const d = resuming ? null : ioDup(I, pl.ok);
    const warning = d && d.any && !I.confirm ? '<p class="io-err" role="alert">' + dupText(I, d) + "</p>" : "";
    const noItem = pl.ok.filter((r) => r.noItem).length;
    const note = noItem
      ? '<p class="io-note">품목관리에 없는 이름 ' + noItem + "줄은 그 이름으로 새 로트를 만들어 등록합니다. 같은 이름이 여러 개면 품목코드를 넣어 주세요.</p>"
      : "";
    const unset = isIn ? pl.ok.filter((r) => r.w === "N").length : 0;
    const noDate = pl.ok.filter((r) => r.noDate).length;
    const more = (picking.length ? '<p class="io-err" role="alert">보관방법이 없는 원료육 ' + picking.length + "줄은 표에서 냉동 또는 냉장을 골라야 등록됩니다.</p>" : "") +
      (unset ? '<p class="io-note">보관방법이 없는 ' + unset + "줄은 ‘확인요망’으로 등록합니다. 등록한 뒤 재고현황에서 한꺼번에 지정할 수 있습니다.</p>" : "") +
      (noDate ? '<p class="io-note">입고일이 빈 ' + noDate + "줄은 기준일(" + esc(I.base) + ")을 입고일로 씁니다.</p>" : "");
    const base = isOpen
      ? '<label class="io-base">기준일 <input type="date" data-iobase value="' + esc(I.base) + '" max="' + T() + '"><span>이 날짜의 기초재고로 등록하며 입고량에는 더하지 않습니다.</span></label>'
      : "";
    const batches = isIn && !I.recs.length ? ioBatches() : [];
    const past = batches.length
      ? '<div class="io-past"><b>최근 올린 파일</b>' + batches.map((x) => "<div><span>" + esc(localDay(x.at)) + " · " + (x.k === "기초" ? "기초재고" : "입고") + " " + x.rows.length +
          '건</span><button type="button" class="btn" data-qact="undo" data-v="' + esc(x.id) + '"' + (I.busy ? " disabled" : "") + ">전체 취소</button></div>").join("") + "</div>"
      : "";
    const fresh = d ? pl.ok.length - d.dupRows.size : 0;
    const foot = I.confirm && d && d.any && !I.busy
      ? '<div class="io-dup" role="alertdialog" aria-label="중복 등록 확인"><p>' + dupText(I, d) + '</p><div class="row"><button type="button" class="btn" data-qact="dupno">취소</button>' +
        (d.dupRows.size && fresh ? '<button type="button" class="btn primary" data-qact="dupskip">겹치는 줄 빼고 ' + fresh + "줄 등록</button>" : "") +
        '<button type="button" class="btn danger" data-qact="dupall">그래도 ' + pl.ok.length + "줄 모두 등록</button></div></div>"
      : "";

    const body = base +
      (I.err ? '<p class="io-err" role="alert">' + esc(I.err) + "</p>" : "") +
      sum + foot + warning + errHtml + more + table + note + past;
    const runBtn = '<button type="button" class="btn primary" data-qact="run"' + ((pl.ok.length || resuming) && !I.busy && !foot ? "" : " disabled") + ">" +
      (I.busy ? "등록하는 중" : resuming ? "이전 저장 확인" : pl.ok.length + "줄 등록하기") + "</button>";
    if (page) {
      page.innerHTML = '<div class="row io-tools"><button type="button" class="btn" data-qact="tpl" data-v="open">' + IC2.dl + '기초재고 양식 내려받기</button><span class="grow"></span>' +
        '<button type="button" class="btn primary" data-qact="pick"' + (I.busy ? " disabled" : "") + ">" + IC2.up + "엑셀 파일 올리기</button></div>" + body +
        (I.recs.length ? '<div class="row cnt-foot"><button type="button" class="btn" data-qact="close"' + (I.busy ? " disabled" : "") + '>파일 비우기</button><span class="grow"></span>' + runBtn + "</div>" : "");
      return;
    }
    $("#pop").innerHTML =
      '<div class="sheet modal fp io"><div class="bd" data-qact="close"></div><div class="panel" role="dialog" aria-modal="true" aria-label="입출고 엑셀 일괄등록">' +
      '<div class="sh-h"><h2>입출고 엑셀 일괄등록<small>양식을 채워 올리면 미리보기 후 한 번에 등록합니다</small></h2>' +
      '<button type="button" class="x" data-qact="close" aria-label="닫기">✕</button></div>' +
      '<div class="seg2 io-seg" role="group" aria-label="입고/출고">' +
      '<button type="button" data-qact="mode" data-v="in" aria-pressed="' + (I.mode === "in") + '">입고</button>' +
      '<button type="button" data-qact="mode" data-v="open" aria-pressed="' + isOpen + '">기초재고</button>' +
      '<button type="button" data-qact="mode" data-v="out" aria-pressed="' + !isIn + '">출고</button></div>' +
      '<div class="row io-tools"><button type="button" class="btn" data-qact="tpl" data-v="in">' + IC2.dl + "입고 양식 내려받기</button>" +
      '<button type="button" class="btn" data-qact="tpl" data-v="open">' + IC2.dl + "기초재고 양식 내려받기</button>" +
      '<button type="button" class="btn" data-qact="tpl" data-v="out">' + IC2.dl + "출고 양식 내려받기</button>" +
      '<span class="grow"></span><button type="button" class="btn primary" data-qact="pick">' + IC2.up + "엑셀 파일 올리기</button></div>" +
      body +
      '<div class="row io-foot"><button type="button" class="btn" data-qact="close">취소</button><span class="grow"></span>' +
      runBtn + "</div></div></div>";
  }
  async function impIoRun(how) {
    const I = ioState();
    if (!st.db || I.busy) return;
    if (st.canWrite === false) {
      I.err = "보기 전용 권한이라 등록할 수 없습니다.";
      renderImpIo();
      return;
    }
    const scope="excel:"+I.mode,sig=excelIntent(I);
    if(I.recs.length&&pendingInventory(scope,sig)){
      I.busy=true;renderImpIo();
      try{await finishExcelSave(scope,sig)}catch(e){I.busy=false;I.err=errMsg(e);renderImpIo()}
      return;
    }
    const pl = ioPlan();
    if (!pl.ok.length) return;
    I.busy = true;
    I.err = "";
    renderImpIo();
    const isIn = I.mode !== "out";
    const by = byMe();
    const at = nowIso();
    const recs = [];
    const lotWrites = new Map();
    const pending = new Map();
    const keyOf = (k, w) => JSON.stringify([k.it || "", k.c, k.t, k.n, k.o, k.v, k.b, k.i, k.e, k.m, k.u, k.p, k.c === "M" ? "" : w]);
    try {
      let requestId, rowsIn = pl.ok;
      if (isIn) {
        const d = ioDup(I, pl.ok), hash = I.receiptHash;
        if (d.any && !how) { I.busy = false; I.confirm = true; renderImpIo(); return; }
        if (how === "skip") rowsIn = pl.ok.filter((r) => !d.dupRows.has(r.row));
        if (!rowsIn.length) { I.busy = false; I.confirm = false; renderImpIo(); return; }
        requestId = "excel-in-" + await receiptDigest([hash, I.mode, d.last?.importRequest || d.last?.id || ""]);
        if (st.io !== I || hash !== I.receiptHash) { I.busy = false; if (st.io === I) renderImpIo(); return; }
      }
      for (const r of rowsIn) {
        if (isIn) {
          const it = r.item ? st.items.get(r.item) : null;
          const key = {
            it: it ? it.id : undefined,
            c: r.c,
            t: r.c === "M" ? (it ? it.t || "" : r.t || "") : "",
            n: r.name,
            o: r.o,
            v: r.v,
            b: r.b,
            i: r.date,
            e: r.e || "",
            m: r.mg || "",
            u: r.u,
            p: r.p ?? null,
          };
          const w = r.w;
          const L = findLot(key, true, w);
          const batchKey = keyOf(key, w);
          let lid = L ? L.id : key.p == null ? null : pending.get(batchKey);
          if (!lid) {
            lid = uid("L");
            const doc = ymOf(T());
            /* v19: 제조일은 앱 본체 표준 필드 `m`에 저장합니다(예전 `mg` 표기 제거). */
            const rec = Object.assign(
              { c: r.c, t: key.t || "", n: r.name, o: r.o, v: r.v, b: r.b, i: r.date, e: r.e || "", m: r.mg || "", u: r.u, p: r.p == null ? null : r.p, src: "등록", by: by, at: at },
              it ? { it: it.id } : {},
              r.c === "M" ? {} : { s: w }
            );
            if (it) {
              const spec = packSpec(it, r.u);
              if (spec.box) rec.packBox = spec.box;
              if (spec.kg) rec.packKg = spec.kg;
            }
            if (!lotWrites.has(doc)) lotWrites.set(doc, {});
            lotWrites.get(doc)[lid] = rec;
            if (key.p != null) pending.set(batchKey, lid);
          }
          recs.push({ _id: uid("t"), d: txDay(I, r), to: "", pr: "", nt: r.nt, by: by, at: at, l: lid, w: w, q: r.q, k: I.mode === "open" ? "기초" : "입고", unitPrice: key.p, importHash: I.receiptHash, importRequest: requestId });
        } else {
          const L = st.lots.get(r.lot);
          if (!L) continue;
          const isM = catOf(L) === "M";
          const w = r.w;
          recs.push({ _id: uid("t"), d: r.date, to: outboundDest(r.to), pr: r.pr, nt: r.nt, by: by, at: at, l: L.id, w: w, q: -r.q, k: "출고" });
        }
      }
      await finishExcelSave(scope,sig,inventoryPatches(recs,lotWrites,true),
        IO_LABEL[I.mode] + " " + recs.length + "건을 등록했습니다", requestId);
    } catch (e) {
      I.busy=false;I.err=errMsg(e);renderImpIo();
    }
  }
  async function finishExcelSave(scope,sig,patches,message,requestId){
    toast(await commitInventory(scope,sig,patches,message,requestId));
    st.io=null;$("#pop").innerHTML="";refreshAfterWrite();
  }

  /* ------------------------------------------------------------------
     연결
     ------------------------------------------------------------------ */
  document.addEventListener("change", function (ev) {
    const I = st.io, el = ev.target;
    if (!I || I.busy || !el.matches || !el.matches("[data-iobase],[data-iowh]")) return;
    if (el.matches("[data-iobase]")) {
      if (!ymd(el.value) || el.value > T()) { toast("기준일은 오늘까지만 고를 수 있습니다."); el.value = I.base; return; }
      I.base = el.value;
    } else if (el.value) I.picks[el.dataset.iowh] = el.value;
    else delete I.picks[el.dataset.iowh];
    if (I.rows) ioReparse(I);
    renderImpIo();
  });
  document.addEventListener("click", function (ev) {
    const el = ev.target.closest("[data-qact]");
    if (!el) return;
    const act = el.dataset.qact;
    const q = st.qe,
      I = st.io;
    if (act === "close") {
      if (st.io && st.io.page) { st.io = null; renderImpIo(); return; }
      st.qe = null;
      st.io = null;
      $("#pop").innerHTML = "";
      return;
    }
    if (act === "item") {
      if (!q) return;
      q.item = el.dataset.id;
      q.pk = "";
      q.picking = false;
      q.ipq = "";
      const it = st.items.get(q.item);
      if (it) {
        q.ctx = { c: it.c, t: it.c === "M" ? it.t || "" : "", n: it.n, o: it.o || "", v: it.v || "", b: it.b || "", u: itemUnit(it), w: itemWh(it) };
        q.p = "";
        if (it.c === "M") q.wh = itemWh(it) === "R" ? "R" : "F";
      }
      q.err = "";
      renderQuick();
      return;
    }
    if (act === "pout") {
      /* v18: 출고 창에서 고른 품목(상품) -- 소비기한이 가장 빠른 로트를 기본으로 잡습니다. */
      if (!q) return;
      const r = allOutRows();
      const prod = groupProds(r.arr, r.val, r.ws).find((x) => x.k === el.dataset.v);
      if (!prod) return;
      const roomR = st.ui.stock && st.ui.stock.room === "R";
      const lots = prod.lots
        .filter((L) => totOf(L.id) > 1e-9)
        .sort((a, b) => {
          if (roomR) {
            const ra = qtyDelta3(stockOf(a.id).R) > 1e-9, rb = qtyDelta3(stockOf(b.id).R) > 1e-9;
            if (ra !== rb) return ra ? -1 : 1;
          }
          return String(a.e || "9999").localeCompare(String(b.e || "9999"));
        });
      q.pk = el.dataset.v;
      q.item = "";
      q.ctx = null;
      q.ctxKey = "";
      q.ipq = "";
      q.p = "";
      q.picking = false;
      q.lot = lots.length ? lots[0].id : "";
      q.whPref = "";
      q.wh = outWhFor(q.lot, "");
      q.err = "";
      renderQuick();
      return;
    }
    if (act === "clearItem") {
      if (!q) return;
      q.item = "";
      q.ipq = "";
      q.p = "";
      renderQuick();
      return;
    }
    if (act === "pickItem") {
      /* v12: 빈 품목 칸이나 [다른 품목]을 누르면 검색·선택 화면을 엽니다. */
      if (!q) return;
      q.item = "";
      q.pk = "";
      q.ctx = null;
      q.ipq = "";
      q.p = "";
      q.picking = true;
      q.err = "";
      renderQuick();
      const box = document.querySelector('#pop input[data-qf="ipq"]');
      if (box) { try { box.focus(); } catch (e) {} }
      return;
    }
    if (act === "pickAll") {
      if (!q) return;
      q.pall = !q.pall;
      renderQuick();
      return;
    }
    if (act === "to") {
      if (!q) return;
      q.to = el.dataset.v;
      const inp = document.querySelector("#pop [data-qf='to']");
      if (inp) inp.value = q.to;
      document.querySelectorAll("#pop .qchips button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === q.to)));
      return;
    }
    if (act === "wh") {
      if (!q) return;
      q.wh = el.dataset.v === "R" ? "R" : "F";
      renderQuick();
      return;
    }
    if (act === "qwh") {
      /* v20: 출고 창고 고르기 — 고른 창고(F/R)는 재고가 0이어도 저장 전까지 유지합니다. */
      if (!q) return;
      q.wh = el.dataset.v === "R" ? "R" : "F";
      q.whPref = q.wh;
      q.err = "";
      renderQuick();
      return;
    }
    if (act === "dispose") {
      /* v20: 만료 로트는 일반 출고 대신 분리된 폐기 처리 창으로 보냅니다. */
      if (!q || !q.lot) return;
      const lot = q.lot, dr = parseDateTxt(q.date), date = dr && dr.iso ? dr.iso : todayStr(), wh = q.wh, qv = q.q;
      st.qe = null;
      if (typeof openDisposal === "function") openDisposal(lot, { date: date, wh: wh, q: qv });
      return;
    }
    if (act === "save") {
      quickSave();
      return;
    }
    if (act === "kind") {
      const u = st.ui.ledger;
      const v = el.dataset.v;
      u.f = u.f || {};
      if (!v) delete u.f.k;
      else u.f.k = [v];
      u.limit = 150;
      updateLedger();
      return;
    }
    if (act === "mode") {
      if (!I) return;
      I.mode = ioMode(el.dataset.v);
      I.rows = null; I.picks = {}; I.confirm = false;
      I.upload = null; I.receiptHash = "";
      I.recs = [];
      I.err = "";
      I.file = "";
      renderImpIo();
      return;
    }
    if (act === "tpl") {
      impIoTpl(el.dataset.v);
      return;
    }
    if (act === "undo") { ioUndo(el.dataset.v); return; }
    if (act === "dupno") { if (I) { I.confirm = false; renderImpIo(); } return; }
    if (act === "dupskip" || act === "dupall") { if (I) impIoRun(act === "dupskip" ? "skip" : "all"); return; }
    if (act === "pick") {
      ioPick();
      return;
    }
    if (act === "run") {
      impIoRun();
      return;
    }
  });

  document.addEventListener("input", function (ev) {
    const f = ev.target.closest("[data-qf]");
    if (!f || !st.qe) return;
    const k = f.dataset.qf;
    st.qe[k] = f.value;
    if (k === "q" || k === "p" || k === "e" || k === "date" || k === "mg") {
      const pv = $("#qePrev");
      if (pv) pv.textContent = qePreview();
      if (k === "date" || k === "e" || k === "mg") qeDateHints();
      if (st.qe.err) {
        st.qe.err = "";
        const box = document.querySelector("#pop .err");
        if (box) box.remove();
      }
    } else if (k === "ctxKey" || k === "lot") {
      st.qe.err = "";
      if (k === "lot") {
        st.qe.wh = outWhFor(st.qe.lot, qePin(st.qe));
      }
      renderQuick();
    } else if (k === "ipq") {
      const list = document.querySelector("#pop .qe-iplist");
      if (!list) return;
      if (st.qe.mode === "out") { list.innerHTML = outPickListHtml(f.value || ""); return; }
      const r = qePickItems(f.value || "", 40);
      list.innerHTML = r.list.length
        ? r.list
            .map((x) => {
              const w = itemWh(x);
              const lp = itemLastPrice(x);
              return (
                '<button type="button" class="ip" data-qact="item" data-id="' + esc(x.id) + '">' + tileOf(x.c, x.t) +
                "<span><b>" + esc(x.n) + "</b><small>" + esc(itemDesc(x) || CATN[x.c]) + '</small></span><em><span class="whp ' + w + '">' +
                whName(w, x.c) + "</span>" + esc(itemUnit(x)) + (lp ? " · " + won.format(lp) + "원" : "") + "</em></button>"
              );
            })
            .join("")
        : '<p class="dempty">조건에 맞는 품목이 없습니다.</p>';
    }
  });
  document.addEventListener("change", function (ev) {
    const ps = ev.target.closest("[data-led-period]");
    if (ps) {
      const u = st.ui.ledger,
        v = ps.value;
      if (v === "cur") return;
      if (v === "pick") {
        ps.value = "cur";
        openPeriod();
        return;
      }
      const p = perRanges().find((x) => x.k === v);
      if (!p) return;
      u.from = p.f;
      u.to = p.t;
      u.limit = 150;
      u.sel = null;
      updateLedger();
      return;
    }
    const f = ev.target.closest("[data-qf]");
    if (!f || !st.qe) return;
    const k = f.dataset.qf;
    st.qe[k] = f.value;
    if (k === "ctxKey" || k === "lot") {
      st.qe.err = "";
      if (k === "lot") {
        st.qe.wh = outWhFor(st.qe.lot, qePin(st.qe));
      }
      renderQuick();
    }
  });

  /* 메인 스크립트 동작표에 없는 새 동작 */
  document.addEventListener(
    "click",
    function (ev) {
      const a = ev.target.closest("[data-act]");
      if (!a) return;
      const act = a.dataset.act;
      if (act === "qin" || act === "qout") {
        ev.preventDefault();
        ev.stopPropagation();
        if (a.dataset.item) openQuick({ mode: "in", item: a.dataset.item });
        else if (a.dataset.lot) {
          const L = st.lots.get(a.dataset.lot);
          openQuick({ mode: "in", ctx: L ? ctxOfLot(L) : null });
        } else openQuick({ mode: act === "qout" ? "out" : "in", pk: a.dataset.v, wh: a.dataset.wh || "" });
        return;
      }
      if (act === "newIn") {
        ev.preventDefault();
        ev.stopPropagation();
        openQuick({ mode: "in" });
        return;
      }
      if (act === "impIo") {
        ev.preventDefault();
        ev.stopPropagation();
        try { moreMenu(false); } catch (e) {}
        const v = a.dataset.v;
        impIoOpen(ioMode(v));
        return;
      }
      if (act === "popClose") {
        st.qe = null;
        st.io = null;
      }
    },
    true
  );

  window.ERPV2 = {
    renderQuick: function () { if (st.qe) renderQuick(); else if (st.io) renderImpIo(); },
    outWhFor: outWhFor,
    qePreview: qePreview,
    ymd: ymd,
    openingPage: function () { if (st.io && !st.io.page && !st.io.busy) st.io = null; ioState("open"); renderImpIo(); },
    saveXlsx: saveXlsx2,
    readRows: async function (file, sheet, numeric) {
      const X = window.XLSX, buf = await file.arrayBuffer();
      const wb = /\.(csv|txt)$/i.test(file.name || "") ? X.read(decodeBytes(buf), { type: "string", raw: true }) : isoDateCells(X, X.read(buf, { type: "array", cellNF: true }));
      return excelRows(X, wb.Sheets[wb.SheetNames.find((n) => S(n) === sheet) || wb.SheetNames[0]], numeric);
    }
  };

  /* 업로드용 파일 입력은 미리 만들어 둡니다(테스트·자동화에서도 바로 쓸 수 있게). */
  ioFileEl();

  /* 미리보기를 단독 HTML로 열면 저장 도구(st.dl)가 없어 엑셀 내려받기가 막힙니다.
     그때는 브라우저 기본 내려받기로 대신합니다(원격 저장소·DB와 무관). */
  const _saveXlsx = window.saveXlsx;
  window.saveXlsx = function (filename, sheets) {
    if (st.dl) return _saveXlsx(filename, sheets);
    return saveXlsx2(filename, sheets);
  };

  /* v18: 실제 휴대폰(≤759px)에서는 erp-v2 의 입출고내역 레이아웃을 쓰지 않고
     원래 화면(main 스크립트의 renderLedger)을 그대로 그립니다. */
  const baseRenderLedgerV2 = window.renderLedger,
    baseUpdateLedgerV2 = window.updateLedger;
  const wideLedgerNow = () => window.matchMedia("(min-width:760px)").matches;
  window.renderLedger = function () {
    if (!wideLedgerNow()) return baseRenderLedgerV2.apply(this, arguments);
    return renderLedger.apply(this, arguments);
  };
  window.updateLedger = function () {
    if (!wideLedgerNow()) return baseUpdateLedgerV2.apply(this, arguments);
    return updateLedger.apply(this, arguments);
  };
  window.ledgerWide = ledgerWide;
  window.ledDetailCard = ledDetailCard;
  window.ledDetailEmpty = ledDetailEmpty;
})();
