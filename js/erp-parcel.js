/* =====================================================================
   MirstarFood ERP — 택배출고 (parcel_out1224)
   로젠택배 송장 엑셀(단건 + 복수건 두 표) → 출고 미리보기 → ERP 출고등록

   - 파싱: 상단 단건 표 / 하단 복수건(2줄 병합 헤더) 표를 한 시트에서 자동 감지.
     물품명의 "/" 다중 품목은 같은 운송장번호에 subIndex 0,1... 로 분리.
     수량·단위는 물품명 원문에서 추출(예: "… : 1박스", "(1박스)", ": 20kg").
     전화번호·안심번호·상세주소는 읽지도 저장하지도 않는다.
   - 분류: 확실(초록) / 확인 필요(노랑) / 중복(회색) / 제외.
   - 저장: Supabase public.docs의 허용 컬렉션 중 `items` 문서 `parcel_state`에
     {parcel:{rules, queue}} 로 보관한다. 품목 로더는 data.items 키만 읽으므로
     이 문서는 품목 목록에 섞이지 않는다. PC·폰이 같은 문서를 실시간으로 공유한다.
   - 출고등록: 본체의 inventoryPatches() + commitInventory()를 그대로 재사용해
     실제 단가·재고·입출고 저장(서버 검증 포함)을 거친다.
   ===================================================================== */
(function () {
  "use strict";

  const STATE_DOC = "parcel_state"; /* items 컬렉션 안의 문서 id */
  const E = function (v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  const S = (v) => String(v == null ? "" : v).trim();
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const nf = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 3 });
  const fmtQ = (v, u) => (v == null || !Number.isFinite(Number(v)) ? "-" : nf.format(Number(v))) + (u ? " " + u : "");
  const d2 = (iso) => (iso ? String(iso).slice(2).replace(/-/g, ".") : "-");
  const round4 = (v) => Math.round((Number(v) || 0) * 10000) / 10000;

  /* ================================================================
     상태
     ================================================================ */
  const P = {
    tab: "upload",          /* upload | queue | rules */
    filter: "all",          /* all | ready | check | duplicate | excluded */
    prev: null,             /* {fileName, uploadedAt, fileDate, rows:[...]} */
    shipDate: "",
    rules: [],
    queue: [],
    stamp: "",
    sel: new Set(),
    picker: null,           /* {kind:'row'|'rule', key, ctx, q} */
    pickQ: "",
    ruleForm: null,         /* {id, alias, label, itemId, factor, wh, exclude} */
    idx: null,
    busy: false,
    msg: "",
    msgErr: false,
    saveChain: Promise.resolve(),
    savePending: 0
  };

  /* ================================================================
     텍스트 정규화 · 물품명 파서
     ================================================================ */
  function normSpace(s) {
    return String(s == null ? "" : s).replace(/\u00a0/g, " ").replace(/[（）]/g, (m) => (m === "（" ? "(" : ")")).replace(/\s+/g, " ").trim();
  }
  function normKey(s) {
    return normSpace(s).toLowerCase().replace(/\s+/g, "");
  }

  /* 괄호 밖의 "/" 중 좌우 공백이 있거나 뒤쪽에 ":" 수량 표기가 있을 때만 분리한다.
     예: "A : 1박스  / B : 2팩" → 2개,  "(10kg/1박스)" → 1개 */
  function splitSegments(text) {
    const s = normSpace(text);
    const out = [];
    let cur = "", depth = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === "(") depth++;
      else if (ch === ")" && depth > 0) depth--;
      if (ch === "/" && depth === 0) {
        const before = s.slice(0, i), after = s.slice(i + 1);
        const spaced = /\s$/.test(before) && /^\s/.test(after);
        if (spaced || /:/.test(after)) { out.push(cur); cur = ""; continue; }
      }
      cur += ch;
    }
    out.push(cur);
    const list = out.map((x) => x.trim()).filter(Boolean);
    return list.length ? list : [s];
  }

  const UNIT_TOKEN = "(?:kg|KG|Kg|박스|팩|개|봉|롤|장|통)";
  function normUnit(u) {
    const t = String(u || "").trim();
    return t === "KG" || t === "Kg" ? "kg" : t;
  }
  function parseQtyPart(str) {
    const m = String(str || "").trim().match(new RegExp("^(\\d[\\d,]*(?:\\.\\d+)?)\\s*(" + UNIT_TOKEN + ")\\.?$"));
    if (!m) return null;
    const qty = Number(m[1].replace(/,/g, ""));
    if (!Number.isFinite(qty) || !(qty > 0)) return null;
    return { qty, unit: normUnit(m[2]) };
  }

  /* 물품명 원문 한 조각에서 [품목명, 수량, 단위, 날짜표기]를 뽑는다. */
  function parseSegment(raw) {
    let s = normSpace(raw);
    let qty = null, unit = null, name = s, dateTag = "", handled = false;

    /* 1) 마지막 ":" 뒤가 수량(20kg / 1박스) 또는 날짜(27.10.19) */
    const ci = Math.max(s.lastIndexOf(":"), s.lastIndexOf("："));
    if (ci >= 0) {
      const tail = s.slice(ci + 1).trim();
      const q = parseQtyPart(tail);
      if (q) { qty = q.qty; unit = q.unit; name = s.slice(0, ci).trim(); handled = true; }
      else {
        const dm = tail.match(/^(\d{2,4}[.\-\/]\d{1,2}[.\-\/]\d{1,2})$/);
        if (dm) { dateTag = dm[1]; name = s.slice(0, ci).trim(); handled = true; }
      }
    }
    /* 2) 끝 괄호 안 수량: "스페인산 로인립 10kg (1박스)" */
    if (!handled) {
      const m = s.match(new RegExp("\\(\\s*(\\d[\\d,]*(?:\\.\\d+)?\\s*" + UNIT_TOKEN + ")\\s*\\)\\s*$"));
      if (m) {
        const q = parseQtyPart(m[1]);
        if (q) { qty = q.qty; unit = q.unit; name = s.slice(0, m.index).trim(); handled = true; }
      }
    }
    /* 3) 끝의 맨 수량+단위: "윈너부어스트 빅 20팩" */
    if (!handled) {
      const m = s.match(new RegExp("(?:^|\\s)(\\d[\\d,]*(?:\\.\\d+)?\\s*" + UNIT_TOKEN + ")\\s*$"));
      if (m) {
        const q = parseQtyPart(m[1]);
        if (q) { qty = q.qty; unit = q.unit; name = s.slice(0, m.index).trim(); handled = true; }
      }
    }
    /* 4) 라벨 날짜 꼬리표: "부추만두소시지 라벨-27.08.19", "…라벨,27.08.19" */
    if (name) {
      const dm = name.match(/(?:\s*[-–—,]\s*|\s+)(\d{2,4}[.\-\/]\d{1,2}[.\-\/]\d{1,2})\s*$/);
      if (dm) { dateTag = dm[1]; name = name.slice(0, dm.index).trim(); }
    }
    if (!name) name = s;
    const core = productCore(name);
    const ci2 = name.indexOf(core);
    const spec = ci2 >= 0 ? normSpace(name.slice(ci2 + core.length)) : "";
    return {
      productText: normSpace(name),
      core: normSpace(core),
      alias: normKey(core),
      spec: spec || (qty != null ? (String(qty) + (unit || "")) : ""),
      qty: qty,
      unit: unit,
      dateTag: dateTag
    };
  }

  /* 품목명 핵심: 끝 괄호 규격·중량/팩 표기를 떼어낸다.
     "돈까스소스 5kg*4팩" → "돈까스소스"
     "단호박크림스프베이스 (2kg 5개입 10kg/1박스)" → "단호박크림스프베이스"
     "미르스타)한우국거리수육(1kg*10ea)" → "미르스타)한우국거리수육" */
  function productCore(name) {
    let s = normSpace(name);
    for (let i = 0; i < 4; i++) {
      const n = s.replace(/\s*\((?:[^()]|\([^()]*\))*\)\s*$/, "").trim();
      if (n === s) break; s = n;
    }
    for (let i = 0; i < 4; i++) {
      const n = s.replace(/\s+\d+(?:\.\d+)?\s*(?:kg|g|ea|개입|개|팩|박스|포|봉|롤|장|통)(?:\s*[*xX×]\s*\d+(?:\.\d+)?\s*(?:kg|g|ea|개입|개|팩|박스|포|봉|롤|장|통)?)*\s*$/i, "").trim();
      if (n === s) break; s = n;
    }
    return s || normSpace(name);
  }

  /* ================================================================
     엑셀 → 파싱 행
     ================================================================ */
  function normH(v) { return String(v == null ? "" : v).replace(/\s+/g, "").trim(); }

  function ymd(y, m, d) {
    y = Number(y); m = Number(m); d = Number(d);
    if (!(y >= 1990 && y <= 2100) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return "";
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return "";
    return y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  }
  function parseDateLike(v) {
    if (v == null || v === "") return "";
    if (v instanceof Date && !isNaN(v.getTime())) return ymd(v.getFullYear(), v.getMonth() + 1, v.getDate());
    let s = String(v).trim();
    if (!s) return "";
    if (/^\d{8}$/.test(s)) return ymd(s.slice(0,4), s.slice(4,6), s.slice(6));
    if (/^\d{5}$/.test(s)) { /* 엑셀 일련번호 */
      const dt = new Date(Date.UTC(1899, 11, 30) + Number(s) * 86400000);
      return ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    }
    const stamp = s.replace(/(?:일)?(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?$/, "");
    let m = stamp.match(/^(\d{4})[.\-\/년]\s*(\d{1,2})[.\-\/월]\s*(\d{1,2})$/);
    if (m) return ymd(m[1], m[2], m[3]);
    m = stamp.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
    if (m && (m[3].length === 4 || +m[1] <= 12)) return ymd(m[3].length === 2 ? 2000 + Number(m[3]) : m[3], m[1], m[2]);
    m = stamp.match(/^(\d{2})[.\-\/](\d{1,2})[.\-\/](\d{1,2})$/);
    return m ? ymd(2000 + Number(m[1]), m[2], m[3]) : "";
  }
  function dateFromName(name) {
    const s = String(name || "");
    const compact = s.match(/(?:^|[^\d])((?:19|20)\d{6})(?!\d)/);
    if (compact) return parseDateLike(compact[1]);
    const m = s.match(/(?:^|[^\d])(\d{2,4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})(?!\d)/);
    if (!m) return "";
    const y = m[1].length <= 2 ? 2000 + Number(m[1]) : Number(m[1]);
    return ymd(y, m[2], m[3]);
  }

  /* 헤더 행(운송장번호 포함)을 찾아 그 표의 열 위치를 잡는다. */
  function headerCols(row, nextRow) {
    const n1 = row.map(normH);
    const n2 = (nextRow || []).map(normH);
    const find = (...names) => {
      for (const nm of names) { const i = n1.indexOf(nm); if (i >= 0) return i; }
      return -1;
    };
    const findSub = (...names) => {
      for (const nm of names) { const i = n2.indexOf(nm); if (i >= 0) return i; }
      return -1;
    };
    let recipient = n1.indexOf("수하인");
    if (recipient < 0) recipient = findSub("이름");
    const hasSubHeader = n2.some((x) => x && ["이름", "주소", "상세주소", "전화", "휴대폰"].indexOf(x) >= 0);
    return {
      parcelNo: find("운송장번호"),
      recipient: recipient,
      product: find("물품명"),
      orderNo: find("주문번호"),
      deleted: find("삭제여부"),
      printDate: find("출력일자"),
      printTime: find("출력시간"),
      fileName: find("파일명"),
      hasSubHeader: hasSubHeader,
      isMulti: find("내품수량", "박스수량", "물품옵션", "파일명") >= 0
    };
  }

  /* 워크북(또는 시트 배열)을 읽어 출고 행 목록을 만든다.
     반환: {rows, tables:[{sheet,type,count,headerRow}], fileDate} */
  function parseGrids(grids, fileName, defaultDate) {
    const out = [], tables = [], deleted = new Set();
    const fileDate = dateFromName(fileName) || "";
    const baseDate = defaultDate || todayStr();
    for (const g of grids) {
      const grid = g.rows || g;
      const sheet = g.sheet || "";
      let r = 0;
      while (r < grid.length) {
        const row = grid[r] || [];
        const nh = row.map(normH);
        if (nh.indexOf("운송장번호") < 0 || !(nh.indexOf("물품명") >= 0 || nh.indexOf("수하인") >= 0 || nh.indexOf("차수") >= 0)) {
          r++; continue;
        }
        const nextRow = grid[r + 1] || [];
        const cm = headerCols(row, nextRow);
        if (cm.parcelNo < 0 || cm.product < 0) { r++; continue; }
        let start = r + 1;
        if (cm.hasSubHeader) start = r + 2;
        const type = cm.isMulti ? "multi" : "single";
        let count = 0, end = start;
        for (let i = start; i < grid.length; i++) {
          const rr = grid[i] || [];
          const first2 = [normH(rr[0]), normH(rr[1])];
          const anyCell = rr.some((c) => S(c) !== "");
          if (!anyCell) { end = i; break; }
          if (first2.indexOf("합계") >= 0 || normH(rr[0]) === "합계") { end = i + 1; break; }
          if (rr.map(normH).indexOf("운송장번호") >= 0) { end = i; break; }
          const parcelNo = S(rr[cm.parcelNo]).replace(/\s+/g, "");
          if (!parcelNo) { end = i + 1; continue; }
          if (cm.deleted >= 0 && S(rr[cm.deleted]).toUpperCase() === "Y") {
            deleted.add(parcelNo); end = i + 1; continue;
          }
          const rawProduct = S(rr[cm.product]);
          if (!rawProduct) { end = i + 1; continue; }
          const recipient = cm.recipient >= 0 ? S(rr[cm.recipient]) : "";
          const orderNo = cm.orderNo >= 0 ? S(rr[cm.orderNo]) : "";
          const hasDate = cm.printDate >= 0 && S(rr[cm.printDate]) !== "";
          const rowDate = hasDate ? parseDateLike(rr[cm.printDate]) : "";
          const fileCol = cm.fileName >= 0 ? S(rr[cm.fileName]) : "";
          const colDate = fileCol ? dateFromName(fileCol) : "";
          const printTime = cm.printTime >= 0 ? S(rr[cm.printTime]) : "";
          const shipDate = hasDate ? rowDate : (colDate || fileDate || baseDate);
          const segs = splitSegments(rawProduct);
          segs.forEach((seg, si) => {
            const p = parseSegment(seg);
            out.push({
              parcelNo: parcelNo,
              subIndex: segs.length > 1 ? si : 0,
              subCount: segs.length,
              recipient: recipient,
              rawName: seg,
              fullRaw: rawProduct,
              productText: p.productText,
              core: p.core,
              alias: p.alias,
              spec: p.spec,
              qty: p.qty,
              unit: p.unit,
              dateTag: p.dateTag,
              orderNo: orderNo,
              shipDate: shipDate,
              dateSource: hasDate ? "출력일자" : colDate ? "파일명" : fileDate ? "업로드 파일명" : "기본 출고일",
              source: type,
              fileName: fileCol || "",
              printedAt: printTime,
              sheet: sheet,
              tableRow: i + 1
            });
            count++;
          });
          end = i + 1;
        }
        tables.push({ sheet: sheet, type: type, count: count, headerRow: r + 1 });
        r = Math.max(end, r + 1);
      }
    }
    /* 같은 업로드 안에서 운송장번호+subIndex 가 겹치면 뒤 행의 subIndex 를 비켜 준다 */
    const used = new Set();
    for (const row of out) {
      let si = row.subIndex;
      while (used.has(row.parcelNo + "#" + si)) si++;
      if (si !== row.subIndex) row.subIndex = si;
      row.key = row.parcelNo + "#" + row.subIndex;
      used.add(row.key);
    }
    return { rows: out, tables: tables, fileDate: fileDate, deleted: Array.from(deleted) };
  }

  function parseWorkbook(wb, fileName, defaultDate) {
    const X = window.XLSX;
    isoDateCells(X, wb);
    const grids = [];
    for (const sn of wb.SheetNames) {
      const ws = wb.Sheets[sn];
      const rows = X.utils.sheet_to_json(ws, { header: 1, defval: "", raw: false, blankrows: true });
      grids.push({ sheet: sn, rows: rows });
    }
    return parseGrids(grids, fileName, defaultDate);
  }

  /* ================================================================
     ERP 품목 · 로트 판정
     ================================================================ */
  function itemById(id) {
    if (!id) return null;
    const it = st.items.get(id);
    return it && !it.off && it.c !== "U" ? it : null;
  }
  function findItemByAlias(alias) {
    const hits = [];
    if (!alias) return hits;
    for (const it of st.items.values()) {
      if (it.off || it.c === "U") continue;
      if (normKey(it.n) === alias || (it.code && normKey(it.code) === alias)) hits.push(it);
    }
    return hits;
  }

  /* 단위 환산: 1(원문 수량) × factor = ERP 기본 단위 수량 */
  function guessFactor(it, unit) {
    if (!it || !unit) return { ok: false };
    const iu = itemUnit(it);
    if (unit === iu) return { ok: true, factor: 1, note: "" };
    const box = Number(it.packBox) || 0, kg = Number(it.packKg) || 0;
    if (unit === "박스" && iu === "팩" && box > 0) return { ok: true, factor: box, note: "1박스 = " + box + "팩" };
    if (unit === "박스" && iu === "kg" && box > 0 && kg > 0) return { ok: true, factor: round4(box * kg), note: "1박스 = " + round4(box * kg) + "kg" };
    if (unit === "팩" && iu === "kg" && kg > 0) return { ok: true, factor: kg, note: "1팩 = " + kg + "kg" };
    return { ok: false };
  }

  function ruleFor(alias) {
    if (!alias) return null;
    for (const r of P.rules) if (r.alias === alias) return r;
    return null;
  }
  function upsertRule(alias, patch) {
    if (!alias) return false;
    let r = ruleFor(alias), changed = false;
    const at = new Date().toISOString(), by = st.me || "";
    if (!r) {
      r = { id: uid("pr"), alias: alias };
      P.rules.push(r);
      changed = true;
    }
    for (const k of Object.keys(patch)) {
      if (r[k] !== patch[k]) { r[k] = patch[k]; changed = true; }
    }
    if (changed) { r.at = at; r.by = by; }
    return changed;
  }

  /* 등록된 택배 출고 기록 색인: 운송장번호 → [{tx, sub, alias}] */
  function registeredParcelIndex() {
    const byNo = new Map();
    for (const t of st.txs) {
      if (t.vd || t.k !== "출고") continue;
      let no = S(t.parcelNo).replace(/\s+/g, "");
      if (!no && t.nt) {
        const m = String(t.nt).match(/\[택배\]\s*([0-9A-Za-z-]+)/);
        if (m) no = m[1];
      }
      if (!no) continue;
      const sub = t.parcelSub == null ? 0 : Number(t.parcelSub) || 0;
      const alias = t.parcelAlias || "";
      if (!byNo.has(no)) byNo.set(no, []);
      byNo.get(no).push({ tx: t, sub: sub, alias: alias });
    }
    return byNo;
  }
  function findRegisteredDup(row, idx) {
    const list = idx.get(row.parcelNo);
    if (!list) return null;
    for (const e of list) {
      if (e.sub === Number(row.subIndex)) return e;
      if (row.subCount > 1 && e.tx.parcelSub != null && e.tx.parcelProduct === row.fullRaw) continue;
      if (row.itemId && e.tx.parcelItemId && e.tx.parcelItemId === row.itemId) return e;
      if (row.alias && e.alias && e.alias === row.alias) return e;
    }
    return null;
  }
  function describeDup(e) {
    const t = e.tx || {};
    const L = st.lots.get(t.l);
    const bits = ["이미 등록됨"];
    if (L) bits.push(L.n);
    if (t.to) bits.push("출고처 " + t.to);
    if (t.d) bits.push(d2(t.d));
    return bits.join(" · ");
  }

  function rowDefaults() {
    return {
      itemId: "", wh: "", factor: null, lotId: "", qtyErp: null, qtyManual: false,
      remember: false, excluded: false, excludeReason: "", excludeAuto: false,
      ignoreExclude: false, manualItem: false, whManual: false, lotManual: false,
      factorManual: false, dupQueue: false, addedAt: new Date().toISOString()
    };
  }
  function ensureDefaults(row) {
    const d = rowDefaults();
    for (const k of Object.keys(d)) if (row[k] === undefined) row[k] = d[k];
    if (!row.addedAt) row.addedAt = d.addedAt;
  }

  function lotMatchesItem(L, it) {
    if (!L || L._missing) return false;
    if (catOf(L) !== it.c) return false;
    if (L.it) return L.it === it.id;
    return normKey(L.n) === normKey(it.n);
  }
  function stockInWh(L, wh) {
    if (catOf(L) === "M") return stockOf(L.id)[wh] || 0;
    return storeOf(L) === wh ? totOf(L.id) : 0;
  }

  /* 한 행의 상태(ready/check/duplicate/excluded)와 이유·기본 로트를 계산한다. */
  function resolveRow(row, idx) {
    ensureDefaults(row);
    row.reason = ""; row.convNote = ""; row.dupReason = ""; row.autoExcluded = false; row.dupTx = null;
    row.lotCandidates = []; row.lotStock = 0; row.dateBad = false;
    if (row.manualItem) { row.fromRule = ""; row.autoItem = false; }

    if (row.superseded) { row.status = "excluded"; row.reason = row.superseded; return row; }
    if (row.excluded) { row.status = "excluded"; row.reason = row.excludeReason || "제외"; return row; }

    if (!row.shipDate || parseDateLike(row.shipDate) !== row.shipDate) {
      row.status = "check"; row.dateBad = true; row.reason = "출력일자를 확인하고 송장을 다시 올려 주세요."; return row;
    }
    const rule = ruleFor(row.alias);
    if (row.fromRule && (!rule || rule.id !== row.fromRule)) row.fromRule = "";
    if (rule && rule.exclude && !row.ignoreExclude && !row.manualItem) {
      row.status = "excluded"; row.autoExcluded = true; row.reason = "자동 제외 규칙"; return row;
    }

    const dup = findRegisteredDup(row, idx);
    if (dup) { row.status = "duplicate"; row.dupReason = describeDup(dup); row.dupTx = dup.tx || null; return row; }
    if (row.dupQueue) { row.status = "duplicate"; row.dupReason = "대기함에 이미 있는 운송장"; return row; }

    let it = itemById(row.itemId);
    if (it && !row.manualItem && (rule?.itemId ? rule.itemId !== it.id :
        normKey(it.n) !== row.alias && normKey(it.code) !== row.alias)) {
      it = null;
      Object.assign(row, rowDefaults(), { addedAt: row.addedAt, dupQueue: row.dupQueue });
    }
    if (!it && !row.manualItem) {
      if (rule && rule.itemId) {
        it = itemById(rule.itemId);
        if (it) {
          row.itemId = it.id; row.fromRule = rule.id; row.autoItem = false;
          if (!row.whManual) row.wh = rule.wh || itemWh(it);
        }
      } else {
        const hits = findItemByAlias(row.alias);
        if (hits.length === 1) {
          it = hits[0]; row.itemId = it.id; row.autoItem = true; row.fromRule = "";
          if (!row.whManual) row.wh = itemWh(it);
        } else if (hits.length > 1) {
          row.itemId = ""; row.multiHits = hits.length;
        }
      }
    }

    if (!it) {
      row.status = "check";
      const hits = findItemByAlias(row.alias);
      if (row.multiHits > 1 || hits.length > 1) row.reason = "같은 이름 품목 " + Math.max(row.multiHits || 0, hits.length) + "개 · 선택 필요";
      else if (row.itemId) row.reason = "선택한 품목을 쓸 수 없습니다";
      else row.reason = "처음 보는 물품명 · 품목을 선택하세요";
      return row;
    }
    row.multiHits = 0;

    /* 단위 환산 */
    // 자동 환산은 매번 현재 송장의 단위와 품목 규격으로 다시 계산한다.
    if (!row.factorManual && !row.qtyManual) {
      const g = guessFactor(it, row.unit);
      const saved = !row.manualItem && rule && rule.itemId === it.id &&
        rule.targetUnit === itemUnit(it) && Number(rule.factor) > 0 &&
        (rule.factorUnit ? rule.factorUnit === row.unit :
          rule.manualRule && (row.unit === "박스" || row.unit === "팩"));
      const useRule = saved && (!g.ok || (rule.manualRule && rule.factorUnit && row.unit !== itemUnit(it)));
      row.factor = useRule ? Number(rule.factor) : g.ok ? g.factor : null;
      if (!useRule && g.ok) row.convNote = g.note;
    }
    const f = Number(row.factor);
    if (!(f > 0) && !row.qtyManual) {
      row.status = "check";
      if (row.qty == null) row.reason = row.unit ? "수량 없음 · 제외하거나 수량 입력" : "수량 없음 (라벨·증정?) · 제외하거나 수량 입력";
      else row.reason = "단위 환산 미확정 (" + row.unit + " → " + itemUnit(it) + ")";
      return row;
    }
    if (row.qty == null && !row.qtyManual) {
      row.qtyErp = null; row.status = "check";
      row.reason = "수량 없음 (라벨·증정?) · 제외하거나 수량 입력";
      return row;
    }
    if (!row.qtyManual && packCountError(row.qty, row.unit)) {
      row.qtyErp = null;
      row.status = "check"; row.reason = "송장 팩 수량은 정수여야 합니다."; return row;
    }
    const rawQty = row.qtyManual ? Number(row.qtyErp) : Number(row.qty) * f;
    const q = qtyDelta3(rawQty);
    if (Number.isFinite(rawQty) && Math.abs(q - rawQty) > 1e-10) {
      row.qtyErp = null;
      row.status = "check"; row.reason = "수량은 소수점 셋째 자리까지 입력하세요."; return row;
    }
    row.qtyErp = Number.isFinite(q) ? q : null;
    if (!(row.qtyErp > 0)) { row.status = "check"; row.reason = "수량을 입력하세요"; return row; }

    /* 창고 */
    if (it.c === "M") {
      if (row.wh !== "F" && row.wh !== "R") row.wh = itemWh(it);
    } else {
      row.wh = itemWh(it);
    }

    /* 출고일 확인 */
    const sd = row.shipDate;
    if (futureInventoryDate(sd)) { row.status = "check"; row.dateBad = true; row.reason = "출고일이 오늘 이후입니다"; return row; }
    if (locked(sd)) { row.status = "check"; row.dateBad = true; row.reason = ymLabel(ymOf(sd)) + " 마감됨 · 출고 불가"; return row; }

    /* 로트 후보: 같은 품목 · 창고 · 재고 있음 · 소비기한/입고일 유효 */
    const all = [];
    for (const L of st.lots.values()) {
      if (!lotMatchesItem(L, it)) continue;
      all.push(L);
    }
    const inWh = all.filter((L) => (it.c === "M" ? (row.wh === "F" || row.wh === "R") && stockOf(L.id)[row.wh] > 1e-9 : storeOf(L) === row.wh && totOf(L.id) > 1e-9));
    const usable = inWh.filter((L) => {
      if (L.i && sd < L.i) return false;
      if (expOutBlocked(L, sd)) return false;
      return true;
    }).map((L) => ({ L: L, stock: it.c === "M" ? stockOf(L.id)[row.wh] : totOf(L.id) }))
      .sort((a, b) => (a.L.e || "9999-99-99").localeCompare(b.L.e || "9999-99-99") || (a.L.i || "").localeCompare(b.L.i || ""));
    row.lotCandidates = usable.map((x) => x.L.id);
    if (!usable.length) {
      row.lotId = ""; row.status = "check";
      row.reason = inWh.length ? "소비기한 지남·입고 전 출고 불가 로트뿐" : (WHN[row.wh] || "") + " 재고 있는 로트 없음";
      return row;
    }

    /* FEFO 기본 선택 (소비기한 빠른 순, 수량을 채울 수 있는 첫 로트) */
    const canFill = x => x.stock + 1e-9 >= q && !withdrawalIssue(x.L, row.wh, sd, q);
    let sel = usable.find((x) => x.L.id === row.lotId) || null;
    if (sel && !row.lotManual && !canFill(sel)) {
      const better = usable.find(canFill);
      if (better) sel = better;
    }
    if (!sel) sel = usable.find(canFill) || usable[0];
    row.lotId = sel.L.id;
    row.lotStock = sel.stock;
    const Ls = sel.L, un = unitOf(Ls);

    if (packCountError(q, un)) {
      row.status = "check"; row.reason = "수량은 정수여야 합니다 (" + un + ")"; return row;
    }
    if (sel.stock + 1e-9 < q) {
      row.status = "check";
      row.reason = "가용 재고 부족 (" + (WHN[row.wh] || "") + " " + fmtQ(sel.stock, un) + " < " + fmtQ(q, un) + ")";
      return row;
    }
    const issue = withdrawalIssue(Ls, row.wh, sd, q);
    if (issue) { row.status = "check"; row.reason = issue; return row; }
    row.status = "ready";
    return row;
  }

  function resolveAll() {
    P.idx = registeredParcelIndex();
    if (P.prev && P.prev.rows) {
      for (const r of P.prev.rows) resolveRow(r, P.idx);
      const ready = new Set(P.prev.rows.filter((r) => r.status === "ready").map((r) => r.key));
      for (const k of Array.from(P.sel)) if (!ready.has(k)) P.sel.delete(k);
    }
    for (const q of P.queue) resolveRow(q, P.idx);
    updateBadges();
  }

  /* ================================================================
     공용 저장소 (items/parcel_state)
     ================================================================ */
  function queueForSave() {
    return P.queue.map((q) => {
      const o = clone(q);
      for (const k of ["reason", "convNote", "fromRule", "autoItem", "dupReason", "autoExcluded", "lotCandidates", "lotStock", "dateBad", "dupTx", "multiHits", "_fromQueue", "status", "excludedBad"]) delete o[k];
      return o;
    });
  }
  function saveState() {
    const stamp = new Date().toISOString();
    P.stamp = stamp;
    if (!st.db) return Promise.resolve();
    const doc = { parcel: { v: 1, rules: clone(P.rules), queue: queueForSave(), updatedAt: stamp, by: st.me || "" } };
    P.savePending++;
    P.saveChain = P.saveChain.then(() => st.db.doc("items/" + STATE_DOC).set(doc)).then(
      () => { P.savePending--; },
      (e) => { P.savePending--; console.warn("parcel state save failed", e); toast("매칭 규칙·대기함을 저장하지 못했습니다."); }
    );
    return P.saveChain;
  }

  function adoptServer(doc) {
    const p = doc && doc.parcel;
    if (!p) { updateBadges(); return; }
    if (P.savePending > 0) return;
    if (P.stamp && p.updatedAt === P.stamp) { updateBadges(); return; }
    P.rules = Array.isArray(p.rules) ? p.rules.map((x) => Object.assign({}, x)) : [];
    P.queue = Array.isArray(p.queue) ? p.queue.map((x) => Object.assign({}, x)) : [];
    P.stamp = p.updatedAt || "";
    resolveAll();
    if (st.ui && st.ui.route === "parcel" && !isTyping()) render();
    else updateBadges();
  }

  function isTyping() {
    const a = document.activeElement;
    return !!(a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName));
  }

  /* ================================================================
     배지
     ================================================================ */
  function pendingCount() {
    return P.queue.filter((q) => q.status === "check" && !q.excluded).length;
  }
  function updateBadges() {
    if (typeof PARCEL_WIP !== "undefined" && PARCEL_WIP) {
      /* 택배출고 준비 중(PARCEL_WIP): 대기 건수 배지를 표시하지 않습니다. (index.html renderParcelWip) */
      document.querySelectorAll(".erp-nav a[data-r='parcel'] .pc-nav-badge,[data-parcel-mm],[data-parcel-tab]").forEach((el) => { el.textContent = ""; el.hidden = true; });
      return;
    }
    const n = pendingCount();
    const label = n > 99 ? "99+" : String(n);
    document.querySelectorAll(".erp-nav a[data-r='parcel']").forEach((a) => {
      let b = a.querySelector(".pc-nav-badge");
      if (!b) { b = document.createElement("span"); b.className = "pc-nav-badge"; a.appendChild(b); }
      b.textContent = label; b.hidden = !n;
    });
    const mm = document.getElementById("moreMenu");
    if (mm) mm.querySelectorAll("[data-parcel-mm]").forEach((el) => { el.textContent = label; el.hidden = !n; });
    /* 모바일 등록 상단 택배 탭 옆 배지 (parcel_tab1224) */
    document.querySelectorAll("[data-parcel-tab]").forEach((el) => { el.textContent = label; el.hidden = !n; });
  }

  /* ================================================================
     업로드 · 대기함 · 규칙 조작
     ================================================================ */
  function ruleFactorOf(row) {
    if (row.qtyManual && Number(row.qty) > 0 && Number(row.qtyErp) > 0) return round4(Number(row.qtyErp) / Number(row.qty));
    const f = Number(row.factor);
    if (f > 0) return round4(f);
    return 0;
  }
  function rememberRow(row) {
    const f = ruleFactorOf(row), it = itemById(row.itemId);
    if (!row.alias || !it || !(f > 0)) return false;
    return upsertRule(row.alias, {
      label: row.core || row.rawName || row.alias,
      itemId: row.itemId, wh: row.wh || "", factor: f, factorUnit: row.unit || "", targetUnit: itemUnit(it), manualRule: false, exclude: false
    });
  }
  function autoRemember() {
    const seen = new Set();
    const list = (P.prev ? P.prev.rows : []).concat(P.queue);
    for (const row of list) {
      if (seen.has(row.key)) continue;
      if (!row.remember || row.excluded || row.status !== "ready" || !row.itemId || !(ruleFactorOf(row) > 0)) continue;
      seen.add(row.key);
      if (ruleFor(row.alias) && ruleFor(row.alias).exclude) row.ignoreExclude = true;
      rememberRow(row);
    }
  }

  function commitDecisions(noSave, row) {
    resolveAll();
    autoRemember();
    if (row && row.status === "ready" && P.prev && P.prev.rows.indexOf(row) >= 0) P.sel.add(row.key);
    updateBadges();
    if (!noSave) saveState();
    render();
  }

  function rowByKey(key, ctx) {
    if (ctx === "prev" && P.prev) { const r = P.prev.rows.find((x) => x.key === key); if (r) return r; }
    if (ctx === "queue") { const r = P.queue.find((x) => x.key === key); if (r) return r; }
    if (P.prev) { const r = P.prev.rows.find((x) => x.key === key); if (r) return r; }
    return P.queue.find((x) => x.key === key) || null;
  }

  function setItemForRow(row, it) {
    row.itemId = it.id;
    row.manualItem = true;
    row.fromRule = ""; row.autoItem = false; row.multiHits = 0;
    row.wh = itemWh(it);
    row.whManual = it.c === "M";
    row.lotId = ""; row.lotManual = false; row.qtyManual = false; row.qtyErp = null;
    const g = guessFactor(it, row.unit);
    row.factor = g.ok ? g.factor : "";
    row.factorManual = false;
    row.convNote = g.ok ? g.note : "";
  }

  async function handleFile(file, fileList) {
    if (P.busy) return;
    if (!file) return;
    if (!/\.(xlsx|xls|csv)$/i.test(file.name || "")) {
      P.msg = "엑셀 파일(.xlsx, .xls, .csv)만 올릴 수 있습니다."; P.msgErr = true; render(); return;
    }
    if (!window.XLSX) { toast("엑셀 기능을 준비하는 중입니다. 잠시 후 다시 시도해 주세요."); return; }
    P.busy = true; P.msg = "엑셀을 읽는 중…"; P.msgErr = false; render();
    let parsed;
    try {
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: "array", cellNF: true, raw: true });
      parsed = parseWorkbook(wb, file.name || "", P.shipDate || todayStr());
    } catch (e) {
      console.error(e);
      P.busy = false; P.msg = "엑셀을 읽지 못했습니다. 로젠택배 송장 엑셀인지 확인해 주세요."; P.msgErr = true; render(); return;
    }
    if (!parsed.rows.length && !parsed.deleted.length) {
      P.busy = false; P.msg = "출고 행을 찾지 못했습니다. '운송장번호'와 '물품명' 열이 있는 로젠택배 송장 엑셀인지 확인해 주세요."; P.msgErr = true; render(); return;
    }
    const deleted = new Set(parsed.deleted);
    const present = new Set(parsed.rows.map(r => r.parcelNo));
    const keys = new Set(parsed.rows.map(r => r.key));
    const existing = new Map(P.queue.map(q => [q.key, q]));
    for (const q of P.queue) {
      if (!keys.has(q.key) && (deleted.has(q.parcelNo) || present.has(q.parcelNo))) {
        q.superseded = deleted.has(q.parcelNo) ? "삭제된 송장" : "다시 올린 송장에 없는 품목";
      }
    }
    const rows = parsed.rows.map(pr => {
      const old = existing.get(pr.key);
      const fresh = Object.assign({}, pr, rowDefaults(), { _fromQueue: !!old });
      if (!old) return fresh;
      // 같은 번호라도 정정된 물품명·수량·단위에는 이전 선택을 물려주지 않는다.
      if (old.superseded || old.rawName !== pr.rawName || old.unit !== pr.unit ||
          old.qty !== pr.qty || old.orderNo !== pr.orderNo || old.recipient !== pr.recipient) {
        return fresh;
      }
      Object.assign(old, pr, { dupQueue: false, _fromQueue: true });
      return old;
    });
    const updated = new Map(rows.map(r => [r.key, r]));
    P.queue = P.queue.map(q => updated.get(q.key) || q);
    /* 대기함에 같은 운송장번호+같은 물품명이 다른 행으로 이미 있으면 중복 */
    const parcelAlias = new Map();
    for (const q of P.queue) if (!q.superseded) parcelAlias.set(q.parcelNo + "|" + q.alias, q);
    for (const row of rows) {
      row.dupQueue = false;
      if (row._fromQueue) continue;
      const pk = row.parcelNo + "|" + row.alias;
      const prior = parcelAlias.get(pk);
      // 한 셀의 여러 품목은 같은 이름이어도 각각 출고한다. 다른 행의 중복은 계속 차단한다.
      const sameCell = prior && row.subCount > 1 && prior.sheet === row.sheet &&
        prior.tableRow === row.tableRow && prior.fullRaw === row.fullRaw;
      if (prior && prior.key !== row.key && !sameCell) row.dupQueue = true;
      else parcelAlias.set(pk, row);
    }
    P.prev = {
      fileName: file.name || "업로드",
      uploadedAt: new Date().toISOString(),
      fileDate: parsed.fileDate,
      tables: parsed.tables,
      rows: rows
    };
    P.tab = "upload"; P.filter = "all"; P.sel = new Set();
    resolveAll();
    /* 확인 필요·확실·제외 행은 대기함에 보관(중복은 제외) */
    for (const row of rows) {
      if (row._fromQueue) continue;
      if (row.status === "duplicate") continue;
      P.queue.push(row);
    }
    rowFlags(rows);
    resolveAll();
    for (const r of rows) if (r.status === "ready") P.sel.add(r.key);
    const c = countRows(rows);
    P.msg = "파싱 완료: " + rows.length + "건 (확실 " + c.ready + " · 확인 필요 " + c.check + " · 중복 " + c.duplicate + " · 제외 " + c.excluded + ")";
    P.msgErr = false;
    P.busy = false;
    await saveState();
    render();
  }
  function rowFlags(rows) { for (const r of rows) { delete r._fromQueue; } return rows; }

  function countRows(rows) {
    const c = { all: rows.length, ready: 0, check: 0, duplicate: 0, excluded: 0 };
    for (const r of rows) c[r.status] = (c[r.status] || 0) + 1;
    return c;
  }

  function rowToTx(row, now) {
    const memo = "[택배] " + row.parcelNo + (row.subCount > 1 ? " (" + (row.subIndex + 1) + "/" + row.subCount + ")" : "") + (row.orderNo ? " · 주문 " + row.orderNo : "");
    return {
      _id: uid("t"), d: row.shipDate, l: row.lotId, w: row.wh, q: -Number(row.qtyErp),
      k: "출고", to: S(row.recipient) || "택배", pr: "", nt: memo, by: st.me || "", at: now,
      parcelNo: row.parcelNo, parcelProduct: row.fullRaw, parcelSub: Number(row.subIndex) || 0, parcelAlias: row.alias || "",
      parcelItemId: row.itemId || "", parcelOrder: row.orderNo || ""
    };
  }

  /* 같은 로트를 쓰는 여러 건의 합계가 재고를 넘지 않는지 계획한다. */
  function planBatch(rows) {
    const ok = [], bad = [];
    const rem = new Map(), dated = new Map();
    for (const row of rows) {
      resolveRow(row, P.idx);
      if (row.status !== "ready") { bad.push(row); continue; }
      const L = st.lots.get(row.lotId);
      if (!L) { row.status = "check"; row.reason = "로트 없음"; bad.push(row); continue; }
      const k = L.id + "|" + row.wh;
      const have = rem.has(k) ? rem.get(k) : stockInWh(L, row.wh);
      if (have + 1e-9 < Number(row.qtyErp)) {
        row.status = "check";
        row.reason = "같은 로트 합계 재고 부족 (" + fmtQ(Math.max(0, have), unitOf(L)) + " < " + fmtQ(row.qtyErp, unitOf(L)) + ")";
        bad.push(row); continue;
      }
      const issue = withdrawalIssue(L, row.wh, row.shipDate, Number(row.qtyErp), dated, true);
      if (issue) { row.status = "check"; row.reason = issue; bad.push(row); continue; }
      rem.set(k, have - Number(row.qtyErp));
      ok.push(row);
    }
    return { ok: ok, bad: bad };
  }

  async function registerRows(rows) {
    if (P.busy) return;
    if (st.canWrite === false) { toast("보기 전용 계정입니다."); render(); return; }
    if (!st.db) { toast("저장소에 연결되지 않았습니다."); render(); return; }
    if (!st.seen.lots || !st.seen.led || st.conn === "none") { toast("최신 재고가 연결되지 않았습니다. 잠시 후 다시 시도해 주세요."); render(); return; }
    P.idx = registeredParcelIndex();
    for (const r of rows) resolveRow(r, P.idx);
    const cand = rows.filter((r) => r.status === "ready");
    if (!cand.length) { P.msg = "등록할 확실 건이 없습니다."; P.msgErr = true; render(); return; }
    const badDate = cand.find((r) => futureInventoryDate(r.shipDate) || locked(r.shipDate));
    if (badDate) {
      P.msg = futureInventoryDate(badDate.shipDate) || (ymLabel(ymOf(badDate.shipDate)) + "은 마감된 달입니다.");
      P.msgErr = true; toast(P.msg); render(); return;
    }
    const plan = planBatch(cand);
    if (!plan.ok.length) {
      P.msg = "등록할 수 있는 건이 없습니다. " + (plan.bad[0] && plan.bad[0].reason ? plan.bad[0].reason : "");
      P.msgErr = true; render(); return;
    }
    P.busy = true; P.msg = ""; P.msgErr = false;
    const now = new Date().toISOString();
    for (const r of plan.ok) if (r.remember) rememberRow(r);
    const recs = plan.ok.map((r) => rowToTx(r, now));
    const patches = inventoryPatches(recs, []);
    const sig = JSON.stringify(["parcel", recs.map((r) => [r.parcelNo, r.parcelSub, r.l, r.q, r.d, r.w, r.to]).sort()]);
    const msg = "택배출고 " + plan.ok.length + "건을 등록했습니다";
    let result;
    try {
      result = await commitInventory("parcel", sig, patches, msg);
    } catch (err) {
      P.busy = false;
      P.msg = errMsg(err); P.msgErr = true;
      toast(P.msg);
      render();
      return;
    }
    const done = new Set(plan.ok.map((r) => r.key));
    P.queue = P.queue.filter((q) => !done.has(q.key));
    P.sel = new Set();
    P.idx = registeredParcelIndex();
    P.busy = false;
    P.msg = (result || msg) + (plan.bad.length ? " · " + plan.bad.length + "건은 확인 필요로 남았습니다" : "");
    P.msgErr = false;
    resolveAll();
    await saveState();
    toast(result || msg);
    render();
  }

  /* ================================================================
     그리기 — 조각
     ================================================================ */
  const ICON = {
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V5M7 10l5-5 5 5M5 20h14"/></svg>',
    search: '<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4"/></svg>',
    x: '<svg class="i2" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };
  const ST_LABEL = { ready: "확실", check: "확인 필요", duplicate: "중복", excluded: "제외" };

  function statusChip(row) {
    return '<span class="pp-st ' + row.status + '">' + ST_LABEL[row.status] + "</span>";
  }
  function whyHtml(row) {
    if (row.status === "check") return '<div class="pp-why">' + E(row.reason || "") + "</div>";
    if (row.status === "duplicate") return '<div class="pp-why gray">' + E(row.dupReason || "이미 등록됨") + "</div>";
    if (row.status === "excluded") return '<div class="pp-why gray">' + E(row.autoExcluded ? "자동 제외 규칙 · 되돌리려면 제외 해제" : (row.excludeReason || "제외됨")) + "</div>";
    return "";
  }
  function subTag(row) {
    return row.subCount > 1 ? '<span class="pp-tag">분리 ' + (row.subIndex + 1) + "/" + row.subCount + "</span>" : "";
  }
  function itemBtnHtml(row, ctx) {
    const k = E(row.key);
    const it = itemById(row.itemId);
    if (it) {
      const tag = row.fromRule ? "기억 규칙" : row.autoItem ? "이름 일치" : row.manualItem ? "직접 선택" : "";
      return '<button type="button" class="pp-itembtn" data-pp="item" data-key="' + k + '" data-ctx="' + ctx + '"><b>' + E(it.n) +
        "</b><small>" + E(tag) + (tag ? " · " : "") + E(CATN[it.c] || it.c) + " · " + E(itemUnit(it)) + "</small></button>";
    }
    return '<button type="button" class="pp-itembtn empty" data-pp="item" data-key="' + k + '" data-ctx="' + ctx + '"><b>품목 선택</b><small>' + E(row.core || row.alias || row.rawName || "") + "</small></button>";
  }
  function qtyHtml(row, ctx) {
    const it = itemById(row.itemId);
    const un = it ? itemUnit(it) : "";
    if (row.status === "duplicate" || row.status === "excluded") {
      return '<div class="pp-qrow"><span>' + E(row.qtyErp != null ? fmtQ(row.qtyErp, un) : "-") + "</span></div>";
    }
    let h = '<div class="pp-qrow"><input type="text" inputmode="decimal" class="pp-qty" data-pp="qty" data-key="' + E(row.key) + '" data-ctx="' + ctx +
      '" value="' + E(row.qtyErp == null ? "" : row.qtyErp) + '" placeholder="수량" aria-label="출고수량"><span>' + E(un) + "</span></div>";
    if (it && row.qty != null && (row.unit !== un || row.fromRule || row.factorManual)) {
      h += '<label class="pp-fac">환산 ×<input type="text" inputmode="decimal" data-pp="factor" data-key="' + E(row.key) + '" data-ctx="' + ctx +
        '" value="' + E(row.factor == null ? "" : row.factor) + '" placeholder="1" aria-label="단위 환산 배수"><span>' + E((row.unit || "") + "→" + un) + "</span></label>";
    }
    if (row.convNote && row.status === "ready") h += '<div class="pp-why blue">' + E(row.convNote) + "</div>";
    return h;
  }
  function whHtml(row, ctx) {
    const it = itemById(row.itemId);
    if (!it) return '<span class="pp-dim">품목 선택 후</span>';
    if (it.c === "M") {
      if (row.status === "excluded") {
        const w = row.wh === "R" ? "R" : "F";
        return '<span class="wh wh-' + w + '">' + WHN[w] + "</span>";
      }
      return '<div class="pp-whs" role="group" aria-label="출고 창고">' + ["F", "R"].map((w) =>
        '<button type="button" data-pp="wh" data-v="' + w + '" data-key="' + E(row.key) + '" data-ctx="' + ctx + '" aria-pressed="' + (row.wh === w) + '">' + WHN[w] + "</button>").join("") + "</div>";
    }
    const w = row.wh || itemWh(it);
    return '<span class="wh wh-' + E(w) + '">' + E(WHN[w] || w) + "</span>";
  }
  function dupLotOf(row) { return row.dupTx ? st.lots.get(row.dupTx.l) : null; }
  function itemCellHtml(row, ctx) {
    if (row.status === "duplicate") {
      const L = dupLotOf(row), t = row.dupTx || {};
      const it = itemById(row.itemId) || itemById(t.parcelItemId) || itemById(L && L.it);
      return '<span class="pp-dim">' + E(it ? it.n : (L ? L.n : "-")) + "</span>";
    }
    if (row.status === "excluded") {
      const it = itemById(row.itemId);
      return '<span class="pp-dim">' + E(it ? it.n : "-") + "</span>";
    }
    return itemBtnHtml(row, ctx);
  }
  function qtyCellHtml(row, ctx) {
    if (row.status === "duplicate") {
      const L = dupLotOf(row), t = row.dupTx;
      if (t && L) return '<div class="pp-qrow"><span>' + E(fmtQ(-Number(t.q), unitOf(L))) + "</span></div>";
      return '<div class="pp-qrow"><span>-</span></div>';
    }
    return qtyHtml(row, ctx);
  }
  function whLotCellHtml(row, ctx) {
    if (row.status === "duplicate") {
      const L = dupLotOf(row), t = row.dupTx;
      if (!t || !L) return "";
      return '<span class="wh wh-' + E(t.w) + '">' + E(WHN[t.w] || t.w) + '</span><div class="pp-lottxt">' + E(L.n) + " · 소비 " + E(L.e ? d2(L.e) : "없음") + " · 입고 " + E(d2(L.i)) + "</div>";
    }
    if (row.status === "excluded") return whHtml(row, ctx);
    return whHtml(row, ctx) + lotSelectHtml(row, ctx);
  }
  function lotSelectHtml(row, ctx) {
    if (row.status === "duplicate") {
      const L = st.lots.get(row.lotId);
      return L ? '<div class="pp-lottxt">' + E(L.n) + " · 소비 " + E(d2(L.e)) + "</div>" : "";
    }
    if (row.status === "excluded") return "";
    const it = itemById(row.itemId);
    if (!it) return "";
    const cands = (row.lotCandidates || []).map((id) => st.lots.get(id)).filter(Boolean);
    if (!cands.length) return '<span class="pp-nolot">선택할 수 있는 로트가 없습니다</span>';
    const un = itemUnit(it);
    const opts = cands.map((L) => {
      const stock = stockInWh(L, row.wh);
      const label = (L.e ? "소비 " + d2(L.e) : "소비기한 없음") + " · " + (WHN[row.wh] || "") + " " + fmtQ(stock, un) + " · 입고 " + d2(L.i);
      return '<option value="' + E(L.id) + '"' + (row.lotId === L.id ? " selected" : "") + ">" + E(label) + "</option>";
    }).join("");
    const hasSel = cands.some((L) => L.id === row.lotId);
    const selLot = cands.find((L) => L.id === row.lotId);
    const selTitle = selLot ? ((selLot.e ? "소비 " + d2(selLot.e) : "소비기한 없음") + " · " + (WHN[row.wh] || "") + " " + fmtQ(stockInWh(selLot, row.wh), un) + " · 입고 " + d2(selLot.i)) : "";
    return '<select class="pp-lot" data-pp="lot" data-key="' + E(row.key) + '" data-ctx="' + ctx + '" aria-label="로트 선택" title="' + E(selTitle) + '">' +
      (hasSel ? "" : '<option value="">로트 선택</option>') + opts + "</select>";
  }
  function actsHtml(row, ctx) {
    if (row.status === "duplicate" || row.superseded) return "";
    const k = E(row.key);
    if (row.status === "excluded") {
      return '<div class="pp-acts"><button type="button" class="pp-mini" data-pp="restore" data-key="' + k + '" data-ctx="' + ctx + '">되돌리기</button></div>';
    }
    let h = '<div class="pp-acts">';
    h += '<label class="pp-chk"><input type="checkbox" data-pp="remember" data-key="' + k + '" data-ctx="' + ctx + '"' + (row.remember ? " checked" : "") + ">다음에도 기억</label>";
    h += '<button type="button" class="pp-mini danger" data-pp="exclude" data-key="' + k + '" data-ctx="' + ctx + '">제외</button>';
    h += '<label class="pp-chk"><input type="checkbox" data-pp="excludeAuto" data-key="' + k + '" data-ctx="' + ctx + '"' + (row.excludeAuto ? " checked" : "") + ">다음에도 자동 제외</label>";
    if (row.status === "ready" && ctx === "queue") h += '<button type="button" class="pp-mini p" data-pp="register" data-key="' + k + '" data-ctx="' + ctx + '"' + (P.busy ? " disabled" : "") + ">등록</button>";
    h += "</div>";
    return h;
  }

  function tableHtml(rows, ctx) {
    if (!rows.length) return '<div class="pp-empty">표시할 건이 없습니다.</div>';
    const cols = '<colgroup><col style="width:34px"><col style="width:60px"><col style="width:114px"><col style="width:96px"><col><col style="width:122px"><col style="width:94px"><col style="width:148px"><col style="width:134px"></colgroup>';
    let h = '<div class="pp-wrap"><table class="pp-t">' + cols +
      '<thead><tr><th class="c" aria-label="선택"></th><th>상태</th><th>운송장 · 출고일</th><th>수하인(출고처)</th><th>물품명 (원문)</th><th>ERP 품목</th><th>수량</th><th>창고 · 로트</th><th>결정</th></tr></thead><tbody>';
    for (const row of rows) {
      const k = E(row.key);
      const sel = row.status === "ready" && ctx === "prev"
        ? '<input type="checkbox" data-pp="sel" data-key="' + k + '"' + (P.sel.has(row.key) ? " checked" : "") + ' aria-label="등록할 건 선택">' : "";
      h += '<tr class="st-' + row.status + '">' +
        '<td class="pp-selc">' + sel + "</td>" +
        "<td>" + statusChip(row) + "</td>" +
        '<td><div class="pp-no"><b>' + E(row.parcelNo) + subTag(row) + "</b><small>" + E(d2(row.shipDate)) + (row.orderNo ? " · 주문 " + E(row.orderNo) : "") + "</small></div></td>" +
        '<td><span class="pp-recip">' + E(row.recipient || "-") + "</span></td>" +
        '<td><div class="pp-prod"><b>' + E(row.rawName || "") + "</b>" + (row.core && row.core !== row.rawName ? "<small>별칭 " + E(row.core) + "</small>" : "") + whyHtml(row) + "</div></td>" +
        "<td>" + itemCellHtml(row, ctx) + "</td>" +
        "<td>" + qtyCellHtml(row, ctx) + "</td>" +
        "<td>" + whLotCellHtml(row, ctx) + "</td>" +
        "<td>" + actsHtml(row, ctx) + "</td></tr>";
    }
    h += "</tbody></table></div>";
    return h;
  }

  function cardHtml(row, ctx) {
    const k = E(row.key);
    let h = '<div class="pp-card st-' + row.status + '">';
    h += '<div class="pp-ch">' +
      (row.status === "ready" && ctx === "prev" ? '<input type="checkbox" class="pp-sel" data-pp="sel" data-key="' + k + '"' + (P.sel.has(row.key) ? " checked" : "") + ' aria-label="등록할 건 선택">' : "") +
      statusChip(row) +
      '<div class="pp-no"><b>' + E(row.parcelNo) + subTag(row) + "</b><small>" + E(d2(row.shipDate)) + (row.orderNo ? " · 주문 " + E(row.orderNo) : "") + "</small></div></div>";
    h += '<div class="pp-prod"><b>' + E(row.rawName || "") + "</b>" + (row.core && row.core !== row.rawName ? "<small>별칭 " + E(row.core) + "</small>" : "") + whyHtml(row) + "</div>";
    h += '<div class="pp-f"><span class="fl">수하인(출고처)</span><span class="pp-recip">' + E(row.recipient || "-") + "</span></div>";
    if (row.status === "duplicate") {
      h += '<div class="pp-f"><span class="fl">ERP 품목</span>' + itemCellHtml(row, ctx) + "</div>";
      h += '<div class="pp-f"><span class="fl">출고수량 (ERP 단위)</span>' + qtyCellHtml(row, ctx) + "</div>";
      h += '<div class="pp-f"><span class="fl">창고 · 로트</span><div class="pp-frow">' + whLotCellHtml(row, ctx) + "</div></div>";
    } else {
      h += '<div class="pp-f"><span class="fl">ERP 품목</span>' + itemCellHtml(row, ctx) + "</div>";
      h += '<div class="pp-f"><span class="fl">출고수량 (ERP 단위)</span>' + qtyCellHtml(row, ctx) + "</div>";
      h += '<div class="pp-f"><span class="fl">창고 · 로트</span><div class="pp-frow">' + whLotCellHtml(row, ctx) + "</div></div>";
      h += actsHtml(row, ctx);
    }
    h += "</div>";
    return h;
  }

  function listHtml(rows, ctx) {
    if (!rows.length) return '<div class="pp-empty">표시할 건이 없습니다.</div>';
    return PC_W() ? tableHtml(rows, ctx) : '<div class="pp-cards">' + rows.map((r) => cardHtml(r, ctx)).join("") + "</div>";
  }

  function chipBtn(v, label, n) {
    return '<button type="button" class="pp-chip ' + v + '" data-pp="filter" data-v="' + v + '" aria-pressed="' + (P.filter === v) + '">' +
      (v !== "all" ? '<span class="dot"></span>' : "") + E(label) + " <b>" + n + "</b></button>";
  }

  function tabBtn(v, label, count, wait) {
    return '<button type="button" role="tab" data-pp="tab" data-v="' + v + '" aria-selected="' + (P.tab === v) + '">' + E(label) +
      (count ? '<span class="pp-n' + (wait ? " badge-wait" : "") + '">' + (count > 99 ? "99+" : count) + "</span>" : "") + "</button>";
  }

  function filtered(rows) {
    if (P.filter === "all") return rows;
    return rows.filter((r) => r.status === P.filter);
  }

  function dropHtml() {
    return '<label class="pp-drop" id="ppDrop" for="ppFile"><span class="pp-dic">' + ICON.up + "</span>" +
      '<span class="pp-dt"><b>로젠택배 송장 엑셀 올리기</b><small>여기로 끌어 놓거나 눌러서 파일을 선택 · .xlsx / .xls / .csv</small></span>' +
      '<input type="file" id="ppFile" accept=".xlsx,.xls,.csv" hidden></label>';
  }

  function bulkBar(ctx, c) {
    if (ctx === "prev") {
      const readyAll = (P.prev ? P.prev.rows : []).filter((r) => r.status === "ready");
      const selN = readyAll.filter((r) => P.sel.has(r.key)).length;
      return '<div class="pp-bar">' +
        '<label class="pp-chk"><input type="checkbox" data-pp="selAll"' + (readyAll.length && selN === readyAll.length ? " checked" : "") + (readyAll.length ? "" : " disabled") + ">확실 건 전체 선택</label>" +
        '<span class="pp-info">선택 ' + selN + " / 확실 " + readyAll.length + "건</span>" +
        '<button type="button" class="b1 p" data-pp="bulkPrev"' + (selN && !P.busy ? "" : " disabled") + ">선택한 확실 건 일괄 출고등록 (" + selN + "건)</button></div>";
    }
    const rn = P.queue.filter((r) => r.status === "ready").length;
    const pc = P.queue.filter((r) => r.status === "check" && !r.excluded).length;
    return '<div class="pp-bar"><span class="pp-info">확실(초록) ' + rn + "건 · 확인 필요 " + pc + "건" + (P.busy ? " · 처리 중…" : "") + "</span>" +
      '<button type="button" class="b1 p" data-pp="bulkQueue"' + (rn && !P.busy ? "" : " disabled") + ">확실 건 일괄 출고등록 (" + rn + "건)</button></div>";
  }

  function commonDate(rows) {
    const s = Array.from(new Set(rows.map((r) => r.shipDate).filter(Boolean)));
    return s.length === 1 ? s[0] : (s.length ? s[0] + " ~ " + s[s.length - 1] : "-");
  }

  function renderUpload() {
    const prev = P.prev;
    let h = '<div class="pp-top">' + dropHtml() +
      '<label class="pp-date">출고일 기본값<input type="date" data-pp="shipDate" value="' + E(P.shipDate || todayStr()) + '"></label></div>' +
      '<p class="pp-note">출고일은 ① 행의 출력일자 → ② 파일명 안 날짜 → ③ 업로드 파일 이름 날짜 → ④ 위 기본 출고일 순서로 정합니다. 전화번호·안심번호·상세주소는 읽지도 저장하지도 않습니다.</p>';
    if (!prev) {
      return h + '<div class="pp-empty">로젠택배 송장 엑셀(.xlsx)을 올리면 여기에 출고 미리보기가 나옵니다.</div>';
    }
    const c = countRows(prev.rows);
    h += '<div class="pp-sum">' + chipBtn("all", "전체", c.all) + chipBtn("ready", "확실", c.ready) + chipBtn("check", "확인 필요", c.check) +
      chipBtn("duplicate", "중복", c.duplicate) + chipBtn("excluded", "제외", c.excluded) + "</div>";
    h += '<div class="pp-bar"><span class="pp-info">' + E(prev.fileName) + " · " + prev.rows.length + "건 · 출고일 " + E(commonDate(prev.rows)) + "</span></div>";
    const fr = filtered(prev.rows);
    h += bulkBar("prev", c);
    h += listHtml(fr, "prev");
    h += '<p class="pp-note">확인 필요 건은 대기함에 자동 저장되어 PC·폰 어디서든 정리할 수 있습니다. 확실 건을 먼저 등록해도 확인 필요 건은 대기함에 그대로 남습니다.' +
      (c.check ? ' <button type="button" class="dlink" data-pp="tab" data-v="queue">대기함 열기</button>' : "") + "</p>";
    return h;
  }

  function renderQueue() {
    const order = { check: 0, ready: 1, excluded: 2, duplicate: 3 };
    const all = P.queue.filter((q) => q.status !== "duplicate");
    const c = countRows(all);
    let h = '<div class="pp-sum">' + chipBtn("all", "전체", c.all) + chipBtn("check", "확인 필요", c.check) + chipBtn("ready", "확실", c.ready) + chipBtn("excluded", "제외", c.excluded) + "</div>";
    h += bulkBar("queue", c);
    const fr = filtered(all).slice().sort((a, b) => (order[a.status] - order[b.status]) || String(b.addedAt || "").localeCompare(String(a.addedAt || "")) || String(a.parcelNo).localeCompare(String(b.parcelNo), "ko", { numeric: true }));
    if (!all.length) h += '<div class="pp-empty">확인 대기 중인 건이 없습니다. 엑셀을 올려 확인 필요 건이 생기면 여기에 쌓입니다.</div>';
    else if (!fr.length) h += '<div class="pp-empty">이 상태의 대기 건이 없습니다.</div>';
    else h += listHtml(fr, "queue");
    h += '<p class="pp-note">대기함과 매칭 규칙은 Supabase 공용 저장소에 보관되어 PC와 폰이 같은 내용을 봅니다. 확실(초록) 건을 먼저 등록해도 확인 필요 건은 여기 남습니다.</p>';
    return h;
  }

  function renderRules() {
    const f = P.ruleForm || { id: "", alias: "", label: "", itemId: "", factor: "", wh: "", exclude: false };
    const fit = f.itemId ? itemById(f.itemId) : null;
    let h = '<div class="pp-form">';
    h += '<label>별칭 (엑셀 물품명 핵심)<input type="text" data-pp="rf" data-k="alias" value="' + E(f.alias) + '" placeholder="예: 단호박크림스프베이스"></label>';
    h += '<div class="pp-fitem"><span class="fl">ERP 품목</span><button type="button" class="pp-itembtn' + (fit ? "" : " empty") + '" data-pp="ruleItem"><b>' + E(fit ? fit.n : "품목 선택") + "</b><small>" +
      E(fit ? ("코드 " + (fit.code || "-") + " · 단위 " + itemUnit(fit) + " · 기본 " + WHN[itemWh(fit)]) : "눌러서 ERP 품목을 검색합니다") + "</small></button></div>";
    h += '<label>1박스/1팩 = ERP 몇 단위<input type="text" inputmode="decimal" data-pp="rf" data-k="factor" value="' + E(f.factor == null ? "" : f.factor) + '" placeholder="비우면 자동"></label>';
    h += '<label>기본 창고<select data-pp="rf" data-k="wh"><option value="">자동(품목 기준)</option>' + ["F", "R"].map((w) => '<option value="' + w + '"' + (f.wh === w ? " selected" : "") + ">" + WHN[w] + "</option>").join("") + "</select></label>";
    h += '<label class="pp-chk"><input type="checkbox" data-pp="rf" data-k="exclude"' + (f.exclude ? " checked" : "") + ">항상 제외 (자동 제외)</label>";
    h += '<div class="pp-fbtns"><button type="button" class="b1 p" data-pp="ruleSave">' + (f.id ? "규칙 수정 저장" : "규칙 추가") + "</button>" +
      (f.id ? '<button type="button" class="b1" data-pp="ruleCancel">취소</button>' : "") + "</div>";
    h += "</div>";
    if (!P.rules.length) h += '<div class="pp-empty">저장된 매칭 규칙이 없습니다. 확인 필요 행에서 품목을 연결하고 "다음에도 기억"을 켜면 여기에 추가됩니다.</div>';
    else {
      h += '<div class="pp-rules">' + P.rules.slice().sort((a, b) => String(a.label || a.alias).localeCompare(String(b.label || b.alias), "ko")).map((r) => {
        const it = r.itemId ? itemById(r.itemId) : null;
        const meta = r.exclude
          ? '<span class="pp-st excluded">항상 제외</span>'
          : "<span>" + (it ? E(it.n) : '<span class="neg">품목 없음</span>') + "</span>" +
            (Number(r.factor) > 0 ? '<span class="pp-tag">×' + E(r.factor) + "</span>" : '<span class="pp-tag">환산 자동</span>') +
            (r.wh ? '<span class="wh wh-' + E(r.wh) + '">' + E(WHN[r.wh] || r.wh) + "</span>" : "");
        return '<div class="pp-rule"><div class="pp-ra"><b>' + E(r.label || r.alias) + "</b><small>별칭 " + E(r.alias) + "</small></div>" +
          '<div class="pp-rmeta">' + meta + "</div>" +
          '<div class="pp-fbtns"><button type="button" class="pp-mini" data-pp="ruleEdit" data-id="' + E(r.id) + '">수정</button>' +
          '<button type="button" class="pp-mini danger" data-pp="ruleDel" data-id="' + E(r.id) + '">삭제</button></div></div>';
      }).join("") + "</div>";
    }
    return h;
  }

  function pickerListHtml() {
    if (!st.items || !st.items.size) return '<div class="pp-empty">품목을 불러오는 중입니다.</div>';
    const res = itemSearch(P.pickQ, 40);
    if (!res.list.length) return '<div class="pp-empty">' + (P.pickQ ? "검색 결과가 없습니다." : "품목이 없습니다.") + "</div>";
    let h = res.recent ? '<div class="pp-note" style="padding:2px 4px">최근 입고 품목</div>' : "";
    h += res.list.map((it) => '<button type="button" class="pp-pick-it" data-pp="pickItem" data-id="' + E(it.id) + '"><span class="pp-pi"><b>' + E(it.n) + "</b><small>" +
      E([it.code ? "코드 " + it.code : "", CATN[it.c] || it.c, itemDesc(it), "단위 " + itemUnit(it), "기본 " + WHN[itemWh(it)]].filter(Boolean).join(" · ")) + "</small></span></button>").join("");
    return h;
  }

  function renderPicker() {
    const pk = P.picker;
    if (!pk) return "";
    let sub = "";
    if (pk.kind === "row") {
      const row = rowByKey(pk.key, pk.ctx);
      sub = row ? "원문: " + (row.rawName || row.core || "") : "";
    } else if (pk.kind === "rule") {
      sub = "매칭 규칙에 연결할 ERP 품목을 고르세요";
    }
    return '<div class="pp-pick" role="dialog" aria-modal="true" aria-label="ERP 품목 검색"><div class="pp-pick-bd" data-pp="pickClose"></div>' +
      '<div class="pp-pick-panel"><div class="pp-pick-h"><b>ERP 품목 검색</b><button type="button" class="pp-pick-x" data-pp="pickClose" aria-label="닫기">✕</button></div>' +
      '<div class="srch">' + ICON.search + '<input id="ppPickQ" type="text" autocomplete="off" placeholder="품목명·코드·원산지·업체 검색" value="' + E(P.pickQ) + '"></div>' +
      (sub ? '<div class="pp-pick-sub">' + E(sub) + "</div>" : "") +
      '<div class="pp-pick-list" id="ppPickList">' + pickerListHtml() + "</div></div></div>";
  }

  let focusPickTimer = 0;
  function bindAfterRender() {
    const dz = document.getElementById("ppDrop");
    if (dz && !dz.__ppDrop) {
      dz.__ppDrop = true;
      dz.addEventListener("dragover", (ev) => { ev.preventDefault(); dz.classList.add("drag"); });
      dz.addEventListener("dragleave", () => dz.classList.remove("drag"));
      dz.addEventListener("drop", (ev) => {
        ev.preventDefault(); dz.classList.remove("drag");
        const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
        if (f) handleFile(f);
      });
    }
    if (P.picker && !focusPickTimer) {
      focusPickTimer = setTimeout(() => {
        focusPickTimer = 0;
        const q = document.getElementById("ppPickQ");
        if (q && P.picker) { try { q.focus({ preventScroll: true }); q.select(); } catch (e) {} }
      }, 30);
    }
  }

  function render() {
    if (typeof PARCEL_WIP !== "undefined" && PARCEL_WIP) {
      if (typeof renderParcelWip === "function") renderParcelWip();
      return;
    }
    const m = document.getElementById("main");
    if (!m || !st.ui || st.ui.route !== "parcel") return;
    if (!P.shipDate) P.shipDate = todayStr();
    resolveAll();
    const head = ph("택배출고", "로젠택배 송장 엑셀을 올려 출고를 등록합니다", "");
    /* 2026-12-24 (parcel_tab1224): 휴대폰(≤759px) 등록 상단 5칸 탭(입고·출고·택배·이동·조정). PC에서는 CSS가 숨김. */
    const modeTabs = typeof erpModeTabsHtml === "function" ? erpModeTabsHtml("parcel", "parcel") : "";
    const pending = pendingCount();
    const qAll = P.queue.filter((q) => q.status !== "duplicate");
    const qTxt = pending > 0 ? pending : qAll.length;
    const tabs = '<div class="pp-tabs" role="tablist" aria-label="택배출고 화면">' +
      tabBtn("upload", "업로드 · 미리보기", P.prev ? P.prev.rows.length : 0, false) +
      tabBtn("queue", "확인 대기함", qTxt, pending > 0) +
      tabBtn("rules", "매칭 규칙", P.rules.length, false) + "</div>";
    let body = "";
    if (P.tab === "queue") body = renderQueue();
    else if (P.tab === "rules") body = renderRules();
    else body = renderUpload();
    m.innerHTML = head + modeTabs + '<div class="pp">' + tabs +
      (P.msg ? '<div class="pp-msg' + (P.msgErr ? " err" : "") + '" role="status">' + E(P.msg) + "</div>" : "") +
      body + (P.picker ? renderPicker() : "") + "</div>";
    bindAfterRender();
    updateBadges();
  }

  /* ================================================================
     이벤트
     ================================================================ */
  function onPickerPick(id) {
    const pk = P.picker;
    if (!pk) return;
    const it = itemById(id);
    if (!it) { toast("사용할 수 있는 품목이 아닙니다."); return; }
    if (pk.kind === "row") {
      const row = rowByKey(pk.key, pk.ctx);
      if (!row) return;
      setItemForRow(row, it);
      P.picker = null; P.pickQ = "";
      commitDecisions(false, row);
    } else if (pk.kind === "rule") {
      if (!P.ruleForm) P.ruleForm = { id: "", alias: "", label: "", itemId: "", factor: "", wh: "", exclude: false };
      P.ruleForm.itemId = it.id;
      if (!P.ruleForm.wh && it.c === "M") P.ruleForm.wh = itemWh(it);
      P.picker = null; P.pickQ = "";
      render();
    }
  }

  function onRuleSave() {
    const f = P.ruleForm;
    if (!f) return;
    const aliasRaw = normSpace(f.alias);
    if (!aliasRaw) { toast("별칭(엑셀 물품명)을 입력하세요."); return; }
    const alias = normKey(aliasRaw);
    const exclude = !!f.exclude;
    if (!exclude && !itemById(f.itemId)) { toast("연결할 ERP 품목을 선택하세요."); return; }
    let factor = null;
    const fs = String(f.factor == null ? "" : f.factor).trim();
    if (fs !== "") {
      const n = evalExpr(fs);
      if (n == null || !(n > 0)) { toast("환산 배수는 0보다 큰 숫자로 입력하세요."); return; }
      factor = round4(n);
    }
    const wh = f.wh === "F" || f.wh === "R" ? f.wh : "";
    const targetUnit = exclude ? "" : itemUnit(itemById(f.itemId));
    const factorUnit = f.factorUnit || (targetUnit === "팩" ? "박스" : "");
    const other = P.rules.find((r) => r.alias === alias && r.id !== f.id);
    if (other) { toast("같은 별칭의 규칙이 이미 있습니다. 그 규칙을 수정하세요."); return; }
    if (f.id) {
      const r = P.rules.find((x) => x.id === f.id);
      if (r) Object.assign(r, { factorUnit, targetUnit, manualRule: true, alias: alias, label: aliasRaw, itemId: exclude ? "" : f.itemId, factor: exclude ? null : factor, wh: wh, exclude: exclude, at: new Date().toISOString(), by: st.me || "" });
    } else {
      P.rules.push({ id: uid("pr"), factorUnit, targetUnit, manualRule: true, alias: alias, label: aliasRaw, itemId: exclude ? "" : f.itemId, factor: exclude ? null : factor, wh: wh, exclude: exclude, at: new Date().toISOString(), by: st.me || "" });
    }
    P.ruleForm = null;
    resolveAll();
    saveState();
    render();
    toast("매칭 규칙을 저장했습니다.");
  }

  function onMainClick(ev) {
    const t = ev.target.closest ? ev.target.closest("[data-pp]") : null;
    if (!t) return;
    const act = t.getAttribute("data-pp");
    if (act === "tab") { P.tab = t.getAttribute("data-v"); if (P.tab !== "rules") { /* keep filter */ } P.msg = ""; P.msgErr = false; render(); return; }
    if (act === "filter") { P.filter = t.getAttribute("data-v"); render(); return; }
    if (act === "item") {
      const key = t.getAttribute("data-key"), ctx = t.getAttribute("data-ctx");
      P.picker = { kind: "row", key: key, ctx: ctx };
      P.pickQ = "";
      render();
      return;
    }
    if (act === "pickClose") { P.picker = null; P.pickQ = ""; render(); return; }
    if (act === "pickItem") { onPickerPick(t.getAttribute("data-id")); return; }
    if (act === "wh") {
      const row = rowByKey(t.getAttribute("data-key"), t.getAttribute("data-ctx"));
      if (!row) return;
      row.wh = t.getAttribute("data-v"); row.whManual = true; row.lotId = ""; row.lotManual = false;
      commitDecisions(false, row);
      return;
    }
    if (act === "exclude") {
      const row = rowByKey(t.getAttribute("data-key"), t.getAttribute("data-ctx"));
      if (!row) return;
      row.excluded = true; row.excludeReason = "제외"; row.autoExcluded = false;
      if (row.excludeAuto) upsertRule(row.alias, { label: row.core || row.rawName || row.alias, exclude: true });
      if (P.prev) P.sel.delete(row.key);
      commitDecisions();
      return;
    }
    if (act === "restore") {
      const row = rowByKey(t.getAttribute("data-key"), t.getAttribute("data-ctx"));
      if (!row) return;
      row.excluded = false; row.excludeAuto = false; row.ignoreExclude = true; row.excludeReason = "";
      commitDecisions();
      return;
    }
    if (act === "register") {
      const row = rowByKey(t.getAttribute("data-key"), t.getAttribute("data-ctx"));
      if (!row) return;
      registerRows([row]);
      return;
    }
    if (act === "bulkPrev") {
      if (!P.prev) return;
      const rows = P.prev.rows.filter((r) => r.status === "ready" && P.sel.has(r.key));
      registerRows(rows);
      return;
    }
    if (act === "bulkQueue") {
      const rows = P.queue.filter((r) => r.status === "ready");
      registerRows(rows);
      return;
    }
    if (act === "ruleItem") {
      if (!P.ruleForm) P.ruleForm = { id: "", alias: "", label: "", itemId: "", factor: "", wh: "", exclude: false };
      P.picker = { kind: "rule" };
      P.pickQ = "";
      render();
      return;
    }
    if (act === "ruleSave") { onRuleSave(); return; }
    if (act === "ruleCancel") { P.ruleForm = null; render(); return; }
    if (act === "ruleEdit") {
      const r = P.rules.find((x) => x.id === t.getAttribute("data-id"));
      if (!r) return;
      P.ruleForm = { id: r.id, factorUnit: r.factorUnit || "", alias: r.label || r.alias, label: r.label || "", itemId: r.itemId || "", factor: r.factor == null ? "" : String(r.factor), wh: r.wh || "", exclude: !!r.exclude };
      render();
      return;
    }
    if (act === "ruleDel") {
      const id = t.getAttribute("data-id");
      const r = P.rules.find((x) => x.id === id);
      if (!r) return;
      P.rules = P.rules.filter((x) => x.id !== id);
      if (P.ruleForm && P.ruleForm.id === id) P.ruleForm = null;
      resolveAll();
      saveState();
      render();
      toast("매칭 규칙을 삭제했습니다.");
      return;
    }
  }

  function onMainChange(ev) {
    const t = ev.target;
    if (!t || !t.getAttribute) return;
    const act = t.getAttribute("data-pp");
    if (!act) {
      if (t.id === "ppFile") {
        const f = t.files && t.files[0];
        t.value = "";
        if (f) handleFile(f);
      }
      return;
    }
    if (act === "shipDate") { P.shipDate = t.value || todayStr(); return; }
    if (act === "sel") {
      const k = t.getAttribute("data-key");
      if (t.checked) P.sel.add(k); else P.sel.delete(k);
      render();
      return;
    }
    if (act === "selAll") {
      if (!P.prev) return;
      if (t.checked) P.prev.rows.forEach((r) => { if (r.status === "ready") P.sel.add(r.key); });
      else P.sel.clear();
      render();
      return;
    }
    if (act === "qty") {
      const row = rowByKey(t.getAttribute("data-key"), t.getAttribute("data-ctx"));
      if (!row) return;
      const raw = String(t.value || "").trim();
      row.qtyManual = true;
      if (raw === "") row.qtyErp = null;
      else { const n = exactInput(raw,3); row.qtyErp = n != null && Number.isFinite(n) ? n : null; }
      commitDecisions(false, row);
      return;
    }
    if (act === "lot") {
      const row = rowByKey(t.getAttribute("data-key"), t.getAttribute("data-ctx"));
      if (!row) return;
      row.lotId = t.value; row.lotManual = true;
      commitDecisions(false, row);
      return;
    }
    if (act === "factor") {
      const row = rowByKey(t.getAttribute("data-key"), t.getAttribute("data-ctx"));
      if (!row) return;
      const raw = String(t.value || "").trim();
      row.factorManual = true;
      if (raw === "") row.factor = "";
      else { const n = evalExpr(raw); row.factor = n != null && Number.isFinite(n) && n > 0 ? round4(n) : ""; }
      row.qtyManual = false;
      commitDecisions(false, row);
      return;
    }
    if (act === "remember") {
      const row = rowByKey(t.getAttribute("data-key"), t.getAttribute("data-ctx"));
      if (!row) return;
      row.remember = !!t.checked;
      if (row.remember && row.status === "ready") rememberRow(row);
      commitDecisions(false, row);
      return;
    }
    if (act === "excludeAuto") {
      const row = rowByKey(t.getAttribute("data-key"), t.getAttribute("data-ctx"));
      if (!row) return;
      row.excludeAuto = !!t.checked;
      render();
      return;
    }
    if (act === "rf") {
      if (!P.ruleForm) P.ruleForm = { id: "", alias: "", label: "", itemId: "", factor: "", wh: "", exclude: false };
      const k = t.getAttribute("data-k");
      P.ruleForm[k] = t.type === "checkbox" ? !!t.checked : t.value;
      if (t.type === "checkbox" || t.tagName === "SELECT") render();
      return;
    }
  }

  function onMainInput(ev) {
    const t = ev.target;
    if (!t || !t.getAttribute) return;
    const act = t.getAttribute("data-pp");
    if (act === "rf") {
      if (!P.ruleForm) P.ruleForm = { id: "", alias: "", label: "", itemId: "", factor: "", wh: "", exclude: false };
      P.ruleForm[t.getAttribute("data-k")] = t.value;
      return;
    }
    if (t.id === "ppPickQ") {
      P.pickQ = t.value;
      const box = document.getElementById("ppPickList");
      if (box) box.innerHTML = pickerListHtml();
    }
  }

  function onMainKey(ev) {
    if (ev.key === "Escape" && P.picker) {
      ev.preventDefault(); ev.stopPropagation();
      P.picker = null; P.pickQ = "";
      render();
    }
  }

  /* ================================================================
     라우터 연결 · 시작
     ================================================================ */
  function refresh() {
    if (!st.ui || st.ui.route !== "parcel") return;
    if (typeof PARCEL_WIP !== "undefined" && PARCEL_WIP) {
      if (typeof renderParcelWip === "function") renderParcelWip();
      return;
    }
    resolveAll();
    if (!isTyping() && !P.picker) render();
  }

  function init() {
    if (window.__erpParcelInit) return;
    window.__erpParcelInit = true;
    const main = document.getElementById("main");
    if (main) {
      main.addEventListener("click", onMainClick);
      main.addEventListener("change", onMainChange);
      main.addEventListener("input", onMainInput);
      main.addEventListener("keydown", onMainKey);
    }
    /* items 컬렉션에서 공용 상태 문서를 받는다 (품목 목록 갱신과 같은 스냅샷). */
    const tryDb = () => {
      if (!st || !st.db) { setTimeout(tryDb, 400); return; }
      try {
        st.db.collection("items").onSnapshot((snap) => {
          let doc = null;
          snap.docs.forEach((d) => { if (d.id === STATE_DOC) doc = d.data() || null; });
          adoptServer(doc);
        }, () => {});
      } catch (e) { console.warn("parcel state subscribe failed", e); }
    };
    tryDb();
    /* 사이드바가 다시 그려지면 배지를 다시 붙인다. */
    const nav = document.querySelector(".erp-nav");
    if (nav) {
      try { new MutationObserver(() => updateBadges()).observe(nav, { childList: true }); } catch (e) {}
    }
    document.addEventListener("erp:ready", () => updateBadges());
    setInterval(updateBadges, 4000);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.ERPParcel = {
    render: render,
    refresh: refresh,
    pendingCount: function () { return pendingCount(); },
    updateBadges: updateBadges,
    parseWorkbook: parseWorkbook,
    parseGrids: parseGrids,
    parseProduct: function (raw) { return splitSegments(raw).map(function (s) { var p = parseSegment(s); return Object.assign({ raw: s }, p); }); },
    debug: function () {
      return { tab: P.tab, filter: P.filter, shipDate: P.shipDate, msg: P.msg, msgErr: P.msgErr, pending: pendingCount(), rules: clone(P.rules), queue: clone(P.queue), prev: P.prev ? clone(P.prev) : null, sel: Array.from(P.sel) };
    }
  };
})();
