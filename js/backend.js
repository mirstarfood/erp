/* MirstarFood ERP: Supabase connection, sign-in, accounts.
   The inventory screens (index.html) were first written for a store with the
   shape window.claude.use('db'|'user'|'downloads'). This file gives them the
   same shape, backed by Supabase, and keeps them hidden until the person is
   signed in with an approved account. */
(function () {
  "use strict";

  var SUPABASE_URL = "https://djhgrfqsmuszywyhivyc.supabase.co";
  // Public (anon) key: safe in the browser; row level security decides what each account can see.
  var SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRqaGdyZnFzbXVzenl3eWhpdnljIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3OTc5OTcsImV4cCI6MjExMjM3Mzk5N30.UZj_Zw_eUXVFaeUuvJz8nH3YoCQn38SlPV0sldUQ4gw";
  var LOGO = "assets/logo.png";
  var COLLS = ["lots", "ledger", "closings", "items", "partners"];

  /* ---------- helpers ---------- */
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function note(msg) { if (typeof window.toast === "function") window.toast(msg); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { return null; } }

  // "로그인 상태 유지" was off: forget the saved session once the browser has been closed.
  if (ls("erp.nopersist") === "1" && !ss("erp.alive")) {
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf("sb-djhgrfqsmuszywyhivyc-") === 0) localStorage.removeItem(k); }); } catch (e) {}
  }
  ss("erp.alive", "1");

  if (!window.supabase || !window.supabase.createClient) {
    window.claude = { use: function () { return Promise.resolve(null); } };
    document.addEventListener("DOMContentLoaded", function () {
      document.body.insertAdjacentHTML("beforeend", '<div class="au-fail">서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.</div>');
    });
    return;
  }

  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });

  var session = null, profile = null, started = false;
  function appendOnly() { return !!profile && profile.role === "writer"; }
  window.erpAppendOnly = appendOnly;
  function roleLabel(role) { return role === "admin" ? "관리자" : role === "writer" ? "조회·신규 작성" : "직원"; }
  function assertAmend() {
    if (!appendOnly()) return;
    var e = new Error("조회·신규 작성 계정은 기존 자료를 수정하거나 취소할 수 없습니다.");
    e.code = "42501"; throw e;
  }
  var markReady;
  var ready = new Promise(function (r) { markReady = r; });

  /* ---------- storage the inventory screens use ---------- */
  function mapErr(e) {
    var msg = (e && e.message) || "";
    var denied = (e && e.code === "42501") || /row-level security|permission denied/i.test(msg);
    var err = new Error(msg || "save failed");
    err.code = denied ? "invalid_argument" : (e && e.code) || "unknown";
    return err;
  }

  var listeners = {}, timers = {}, loaded = {}, generation = {};
  async function fetchColl(c) {
    var rows = [], from = 0;
    for (;;) {
      var res = await sb.from("docs").select("id,data").eq("coll", c).order("id").range(from, from + 999);
      if (res.error) throw res.error;
      rows = rows.concat(res.data || []);
      if (!res.data || res.data.length < 1000) break;
      from += 1000;
    }
    return rows;
  }
  function emit(c, rows) {
    var snap = { docs: rows.map(function (r) { return { id: r.id, data: function () { return r.data; } }; }), metadata: { fromCache: false } };
    (listeners[c] || []).forEach(function (l) { try { l.cb(snap); } catch (e) { console.error(e); } });
  }
  function refresh(c, delay) {
    // Invalidate outstanding reads as soon as a newer refresh is scheduled.
    var request = generation[c] = (generation[c] || 0) + 1;
    clearTimeout(timers[c]);
    timers[c] = setTimeout(function () {
      fetchColl(c).then(function (rows) {
        if (generation[c] !== request) return;
        loaded[c] = true;
        emit(c, rows);
      }, function (e) {
        if (generation[c] !== request) return;
        console.warn("refresh failed", c, e);
        if (!loaded[c]) (listeners[c] || []).forEach(function (l) { if (l.err) l.err(e); });
      });
    }, delay == null ? 120 : delay);
  }
  function refreshAll() { COLLS.forEach(function (c) { if (listeners[c]) refresh(c, 0); }); }

  async function assertUnlocked() {
    if (!(await dbApi.writeLock()).locked) return;
    var e = new Error("자료 등록이 잠겨 있어 저장하지 않았습니다. 잠금을 푼 뒤 다시 등록하세요.");
    e.code = "MST04";
    throw e;
  }
  var dbApi = {
    inventoryUserId: function () { return session && session.user && session.user.id; },
    writeLock: async function () {
      // 2026-12-28 사용자 요청으로 잠금 해제. DB에 잠금 테이블이 있고 locked=true일 때만 잠긴 것으로 봅니다.
      try {
        var res = await sb.from("erp_write_lock").select("locked").eq("id", 1).maybeSingle();
        return { locked: !res.error && !!res.data && res.data.locked === true };
      } catch (e) { return { locked: false }; }
    },
    editLedgerRecord: async function (doc,id,expected,quantity,note,reason) {
          assertAmend();
      await assertUnlocked();
      var res=await sb.rpc("erp_edit_ledger_record",{p_doc:doc,p_id:id,p_expected:expected,p_quantity:quantity,p_note:note,p_reason:reason});
      if(res.error)throw mapErr(res.error);
      refresh("lots");refresh("ledger");return res.data;
    },
    editLedgerRecordDetails: async function (doc,id,expected,lotExpected,changes,reason) {
          assertAmend();
      await assertUnlocked();
      var res=await sb.rpc("erp_edit_ledger_record_details",{p_doc:doc,p_id:id,p_expected:expected,p_lot_expected:lotExpected,p_changes:changes,p_reason:reason});
      if(res.error){
        var err=new Error(res.error.message||"서버에서 수정 요청을 처리하지 못했습니다.");
        err.code=res.error.code||"unknown";throw err;
      }
      // The RPC is the commit authority. Verify persisted rows with a new
      // database read before claiming that the corrected stock was verified.
      var result=res.data;
      refresh("lots");refresh("ledger");
      if(!result||!result.saved||result.unchanged)return result;
      try {
        var reads=await Promise.all([
          sb.from("docs").select("data").eq("coll","ledger").eq("id",doc).maybeSingle(),
          sb.from("docs").select("data").eq("coll","lots").eq("id",result.lotDoc).maybeSingle()
        ]);
        if(reads.some(function(r){return r.error||!r.data;}))return Object.assign({},result,{readback:"unavailable"});
        var row=reads[0].data.data.tx[id],lot=reads[1].data.data.lots[result.row.l];
        var stable=function(v){
          if(!v||typeof v!=="object")return JSON.stringify(v);
          if(Array.isArray(v))return "["+v.map(stable).join(",")+"]";
          return "{"+Object.keys(v).sort().map(function(k){return JSON.stringify(k)+":"+stable(v[k]);}).join(",")+"}";
        };
        return Object.assign({},result,{readback:stable(row)===stable(result.row)&&stable(lot)===stable(result.lot)?"verified":"changed"});
      }catch(e){return Object.assign({},result,{readback:"unavailable"});}
    },
    commitInventory: async function (id, patches) {
      await assertUnlocked();
      var res = await sb.rpc(appendOnly() ? "erp_append_inventory" : "erp_commit_inventory", { p_request: id, p_patches: patches });
      if (res.error) throw mapErr(res.error);
      refresh("lots"); refresh("ledger");
      return res.data;
    },
    collection: function (c) {
      return {
        onSnapshot: function (cb, err) {
          (listeners[c] = listeners[c] || []).push({ cb: cb, err: err });
          refresh(c, 0);
          return function () { listeners[c] = (listeners[c] || []).filter(function (l) { return l.cb !== cb; }); };
        }
      };
    },
    doc: function (path) {
      var i = path.indexOf("/"), c = path.slice(0, i), id = path.slice(i + 1);
      return {
        get: async function () {
          var res = await sb.from("docs").select("data").eq("coll", c).eq("id", id).maybeSingle();
          if (res.error) throw mapErr(res.error);
          return { exists: !!res.data, data: function () { return res.data ? res.data.data : undefined; } };
        },
        set: async function (obj) {
          assertAmend();
          await assertUnlocked();
          var res;
          if (c === "closings") {
            res = await sb.from("docs").upsert({ coll: c, id: id, data: obj, updated_at: new Date().toISOString() });
          } else {
            // a new document: if someone else created it a moment ago, merge into theirs instead of replacing it
            res = await sb.from("docs").insert({ coll: c, id: id, data: obj });
            if (res.error && res.error.code === "23505") res = await sb.rpc("doc_merge", { p_coll: c, p_id: id, p_patch: obj });
          }
          if (res.error) throw mapErr(res.error);
          refresh(c);
        },
        update: async function (patch) {
          assertAmend();
          await assertUnlocked();
          var res = await sb.rpc("doc_merge", { p_coll: c, p_id: id, p_patch: patch });
          if (res.error) throw mapErr(res.error);
          refresh(c);
        },
        delete: async function () {
          assertAmend();
          var res = await sb.from("docs").delete().eq("coll", c).eq("id", id).select("id");
          if (res.error) throw mapErr(res.error);
          if (!res.data || !res.data.length) { var e = new Error("not allowed"); e.code = "invalid_argument"; throw e; }
          refresh(c);
        }
      };
    }
  };

  var userApi = {
    id: async function () { return session.user.id; },
    can: async function () { return !!profile && profile.status === "approved"; },
    canEdit: async function () { return !!profile && profile.role === "admin"; },
    profiles: async function (ids) {
      var out = {};
      if (!ids || !ids.length) return out;
      var res = await sb.from("profiles").select("id,name").in("id", ids);
      (res.data || []).forEach(function (r) { out[r.id] = { name: r.name }; });
      return out;
    }
  };

  var dlApi = {
    save: async function (o) {
      var url = URL.createObjectURL(o.data), a = document.createElement("a");
      a.href = url; a.download = o.filename || "download";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    }
  };

  window.claude = {
    use: function (name) {
      return ready.then(function () {
        if (name === "db") return dbApi;
        if (name === "user") return userApi;
        if (name === "downloads") return dlApi;
        return null;
      });
    }
  };

  function startLive() {
    if (started) return;
    started = true;
    sb.channel("docs-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "docs" }, function (p) {
        var c = (p.new && p.new.coll) || (p.old && p.old.coll);
        if (c && listeners[c]) refresh(c); else refreshAll();
      })
      .subscribe();
    // safety net if the live connection drops: catch up when the screen comes back and every 2 minutes
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") refreshAll(); });
    setInterval(function () { if (document.visibilityState === "visible") refreshAll(); }, 120000);
  }

  /* ---------- sign-in screens ---------- */
  var ICON = {
    frz: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 6l2.5-1.5M9.5 19.5L12 18l2.5 1.5"/></svg>',
    move: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h15M15.5 4.5L19 8l-3.5 3.5M20 16H5M8.5 12.5L5 16l3.5 3.5"/></svg>',
    clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"/></svg>',
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    wait: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/></svg>'
  };

  function shell() {
    var el = document.createElement("div");
    el.id = "auth";
    el.className = "au";
    el.innerHTML =
      '<section class="au-side" aria-label="MirstarFood ERP 소개">' +
        '<div class="au-brand"><img src="' + LOGO + '" alt="MirstarFood 로고"><div><b>MirstarFood ERP</b><small>원료·제품 재고관리</small></div></div>' +
        '<div class="au-pitch"><h2>재고 확인과 입출고 등록을<br>한 곳에서</h2><div class="au-feats">' +
          '<div class="au-feat"><span class="ic f">' + ICON.frz + '</span><div><b>냉동고·냉장고별 재고</b><span>원료육은 창고별로, 로트마다 수량을 나눠 봅니다.</span></div></div>' +
          '<div class="au-feat"><span class="ic m">' + ICON.move + '</span><div><b>입고·출고·해동 등록</b><span>등록한 기록은 오늘 기록에 바로 쌓입니다.</span></div></div>' +
          '<div class="au-feat"><span class="ic c">' + ICON.clock + '</span><div><b>소비기한 알림</b><span>지난 것, 90일 이내, 180일 이내로 나눠 알려줍니다.</span></div></div>' +
        '</div></div>' +
        '<div class="au-copy">© MirstarFood</div>' +
      '</section>' +
      '<main class="au-main"><div class="au-box">' +
        '<div class="au-mbrand"><img src="' + LOGO + '" alt="MirstarFood 로고"><b>MirstarFood ERP</b><small>원료·제품 재고관리</small></div>' +
        '<div id="auView" aria-live="polite"></div>' +
      '</div></main>';
    document.body.appendChild(el);
    document.body.classList.add("au-on");
    el.addEventListener("submit", onSubmit);
    el.addEventListener("click", onClick);
    return el;
  }
  function au() { return $("#auth") || shell(); }

  function pwField(id, label, auto, extra) {
    return '<div class="au-f"><div class="au-lab"><label for="' + id + '">' + label + '</label>' + (extra || "") + '</div>' +
      '<div class="au-pw"><input id="' + id + '" name="' + id + '" type="password" autocomplete="' + auto + '" required>' +
      '<button type="button" class="au-eye" data-au="eye" data-for="' + id + '" aria-label="비밀번호 보기">' + ICON.eye + '</button></div></div>';
  }

  var view = "login", lastEmail = "";
  function show(v, msg) {
    view = v;
    var root = au(), box = $("#auView", root), h = "";
    if (v === "loading") {
      h = '<p class="au-muted au-center">불러오는 중입니다.</p>';
    } else if (v === "login") {
      h = '<form class="au-form" data-form="login" novalidate>' +
        '<div class="au-head"><h1 id="auT">로그인</h1><p>회사 이메일과 비밀번호를 입력하세요.</p></div>' +
        '<div class="au-f"><label for="au-email">이메일</label><input id="au-email" name="email" type="email" autocomplete="username" placeholder="이메일 주소" value="' + esc(lastEmail) + '" required></div>' +
        pwField("au-pw", "비밀번호", "current-password", '<button type="button" class="au-link" data-au="forgot">비밀번호 찾기</button>') +
        '<div class="au-forgot" hidden>메일로 재설정하는 기능은 아직 꺼져 있어요. 관리자에게 비밀번호 초기화를 요청하세요.</div>' +
        '<label class="au-chk"><input type="checkbox" name="remember"' + (ls("erp.nopersist") === "1" ? "" : " checked") + '>로그인 상태 유지</label>' +
        '<div class="au-err" role="alert">' + esc(msg || "") + '</div>' +
        '<button type="submit" class="au-btn">로그인</button>' +
        '<div class="au-or"><span></span>처음 사용하시나요?<span></span></div>' +
        '<button type="button" class="au-btn2" data-au="to-signup">계정 만들기</button>' +
        '<p class="au-muted au-center au-small">계정을 만든 뒤 관리자가 승인하면 사용할 수 있어요.</p>' +
        '</form>';
    } else if (v === "signup") {
      h = '<form class="au-form" data-form="signup" novalidate>' +
        '<div class="au-head"><h1 id="auT">계정 만들기</h1><p>계정을 만든 뒤 관리자의 승인을 받아 주세요.</p></div>' +
        '<div class="au-f"><label for="au-name">이름</label><input id="au-name" name="name" type="text" autocomplete="name" placeholder="예: 김도윤" required></div>' +
        '<div class="au-f"><label for="au-email">이메일</label><input id="au-email" name="email" type="email" autocomplete="username" placeholder="이메일 주소" value="' + esc(lastEmail) + '" required></div>' +
        pwField("au-pw", "비밀번호 <span class=\"au-muted\">(8자 이상)</span>", "new-password") +
        pwField("au-pw2", "비밀번호 확인", "new-password") +
        '<div class="au-err" role="alert">' + esc(msg || "") + '</div>' +
        '<button type="submit" class="au-btn">계정 만들기</button>' +
        '<p class="au-muted au-center">이미 계정이 있나요? <button type="button" class="au-link" data-au="to-login">로그인</button></p>' +
        '</form>';
    } else if (v === "pending" || v === "rejected") {
      var p = profile || {};
      h = '<div class="au-form">' +
        '<div class="au-state ' + v + '">' + ICON.wait + '</div>' +
        '<div class="au-head"><h1 id="auT">' + (v === "pending" ? "승인을 기다리고 있어요" : "사용이 승인되지 않은 계정이에요") + '</h1>' +
        '<p>' + (v === "pending" ? "관리자가 승인하면 바로 사용할 수 있어요. 승인 소식을 들으면 아래 버튼을 눌러 주세요." : "관리자에게 문의해 주세요.") + '</p></div>' +
        '<div class="au-who"><b>' + esc(p.name || "") + '</b><span>' + esc(p.email || "") + '</span></div>' +
        '<div class="au-err" role="alert">' + esc(msg || "") + '</div>' +
        (v === "pending" ? '<button type="button" class="au-btn" data-au="recheck">승인됐는지 확인</button>' : "") +
        '<button type="button" class="au-btn2" data-au="logout">로그아웃</button>' +
        '</div>';
    } else if (v === "error") {
      h = '<div class="au-form"><div class="au-head"><h1 id="auT">연결하지 못했어요</h1><p>' + esc(msg || "잠시 후 다시 시도해 주세요.") + '</p></div>' +
        '<button type="button" class="au-btn" data-au="reload">새로고침</button>' +
        '<button type="button" class="au-btn2" data-au="logout">로그아웃</button></div>';
    }
    box.innerHTML = h;
    var first = box.querySelector("input:not([type=checkbox])");
    if (first && !first.value) { try { first.focus({ preventScroll: true }); } catch (e) {} }
    else if (first) { var pw = box.querySelector("#au-pw"); if (pw) try { pw.focus({ preventScroll: true }); } catch (e) {} }
  }

  function setErr(msg) { var e = $("#auth .au-err"); if (e) e.textContent = msg || ""; }
  function busy(form, on, label) {
    var b = form.querySelector('button[type="submit"]');
    if (!b) return;
    if (on) { b.dataset.label = b.textContent; b.textContent = label || "확인하는 중"; b.disabled = true; }
    else { b.textContent = b.dataset.label || b.textContent; b.disabled = false; }
  }

  function authMsg(e) {
    var m = (e && e.message) || "";
    if (/invalid login credentials/i.test(m)) return "이메일 또는 비밀번호가 맞지 않아요.";
    if (/already registered|already exists/i.test(m)) return "이미 가입된 이메일이에요. 로그인해 주세요.";
    if (/password should be|weak password|at least/i.test(m)) return "비밀번호가 너무 짧거나 쉬워요. 8자 이상으로 정해 주세요.";
    if (/invalid.*email|email.*invalid|unable to validate email/i.test(m)) return "이메일 주소를 확인해 주세요.";
    if (/rate limit|too many/i.test(m)) return "시도가 너무 많았어요. 잠시 후 다시 해 주세요.";
    if (/email not confirmed/i.test(m)) return "이메일 확인이 필요한 계정이에요. 관리자에게 알려 주세요.";
    if (/fetch|network/i.test(m)) return "서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.";
    return "처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }

  async function onSubmit(ev) {
    ev.preventDefault();
    var f = ev.target, kind = f.dataset.form;
    if (!kind) return;
    var email = (f.email && f.email.value || "").trim();
    lastEmail = email;
    var pw = f["au-pw"] ? f["au-pw"].value : "";
    setErr("");
    if (!email || email.indexOf("@") < 1) { setErr("이메일 주소를 입력해 주세요."); return; }
    if (kind === "login") {
      if (!pw) { setErr("비밀번호를 입력해 주세요."); return; }
      ls("erp.nopersist", f.remember && f.remember.checked ? "0" : "1");
      busy(f, true, "로그인하는 중");
      var r = await sb.auth.signInWithPassword({ email: email, password: pw });
      busy(f, false);
      if (r.error) { setErr(authMsg(r.error)); return; }
      session = r.data.session;
      await afterSignIn();
    } else if (kind === "signup") {
      var name = (f.name.value || "").trim(), pw2 = f["au-pw2"].value;
      if (!name) { setErr("이름을 입력해 주세요."); return; }
      if (pw.length < 8) { setErr("비밀번호는 8자 이상으로 정해 주세요."); return; }
      if (pw !== pw2) { setErr("비밀번호 확인이 맞지 않아요."); return; }
      busy(f, true, "만드는 중");
      var s = await sb.auth.signUp({ email: email, password: pw, options: { data: { name: name } } });
      busy(f, false);
      if (s.error) { setErr(authMsg(s.error)); return; }
      if (s.data && s.data.user && Array.isArray(s.data.user.identities) && s.data.user.identities.length === 0) {
        setErr("이미 가입된 이메일이에요. 로그인해 주세요."); return;
      }
      if (!s.data.session) { show("login", "계정을 만들었어요. 로그인해 주세요."); return; }
      session = s.data.session;
      await afterSignIn();
    }
  }

  async function onClick(ev) {
    var b = ev.target.closest("[data-au]");
    if (!b) return;
    var a = b.dataset.au;
    if (a === "to-signup") { var e1 = $("#au-email"); if (e1) lastEmail = e1.value.trim(); show("signup"); }
    else if (a === "to-login") { var e2 = $("#au-email"); if (e2) lastEmail = e2.value.trim(); show("login"); }
    else if (a === "forgot") { var fg = $("#auth .au-forgot"); if (fg) fg.hidden = !fg.hidden; }
    else if (a === "eye") {
      var inp = document.getElementById(b.dataset.for);
      if (inp) { var on = inp.type === "password"; inp.type = on ? "text" : "password"; b.setAttribute("aria-label", on ? "비밀번호 숨기기" : "비밀번호 보기"); b.classList.toggle("on", on); }
    }
    else if (a === "recheck") { b.disabled = true; await afterSignIn(); }
    else if (a === "logout") { await signOut(); }
    else if (a === "reload") { location.reload(); }
  }

  async function loadProfile() {
    var res = await sb.from("profiles").select("id,email,name,role,status").eq("id", session.user.id).maybeSingle();
    if (res.error) throw res.error;
    return res.data;
  }

  async function afterSignIn() {
    try { profile = await loadProfile(); }
    catch (e) { show("error", authMsg(e)); return; }
    if (!profile) { show("error", "계정 정보를 찾지 못했어요. 관리자에게 알려 주세요."); return; }
    if (profile.status === "pending") { show("pending"); return; }
    if (profile.status === "rejected") { show("rejected"); return; }
    enterApp();
  }

  function enterApp() {
    var el = $("#auth");
    if (el) el.remove();
    document.body.classList.remove("au-on");
    document.body.classList.toggle("erp-append-writer", appendOnly());
    fillAccount();
    markReady();
    startLive();
    window.erpSB = sb; window.erpMe = { id: profile.id, name: profile.name, role: profile.role };
    try { document.dispatchEvent(new CustomEvent("erp:ready")); } catch (e) {}
    if (profile.role === "admin") countPending();
  }

  async function signOut() {
    try { await sb.auth.signOut(); } catch (e) {}
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf("sb-djhgrfqsmuszywyhivyc-") === 0) localStorage.removeItem(k); }); } catch (e) {}
    location.reload();
  }

  /* ---------- account sheet and user management ---------- */
  function fillAccount() {
    var role = roleLabel(profile.role);
    document.querySelectorAll(".acct-name").forEach(function (n) { n.textContent = profile.name || "내 계정"; });
    document.querySelectorAll(".acct-role").forEach(function (n) { n.textContent = role; });
    document.querySelectorAll(".acct-av").forEach(function (n) { n.textContent = (profile.name || "?").trim().slice(0, 1); });
  }
  var pendingCount = 0;
  async function countPending() {
    var res = await sb.from("profiles").select("id", { count: "exact", head: true }).eq("status", "pending");
    pendingCount = res.count || 0;
    window.__erpPending = pendingCount;
    document.querySelectorAll(".acct-badge").forEach(function (n) { n.textContent = pendingCount; n.hidden = !pendingCount; });
  }

  var users = [], resetFor = null, tempPw = {};
  function tempPassword() {
    var abc = "abcdefghjkmnpqrstuvwxyz23456789", a = new Uint32Array(10), s = "";
    crypto.getRandomValues(a);
    for (var i = 0; i < a.length; i++) s += abc[a[i] % abc.length];
    return s;
  }

  async function openAccount() {
    if (!profile) return;
    var el = $("#acct");
    if (!el) {
      el = document.createElement("div");
      el.id = "acct";
      el.addEventListener("click", onAcctClick);
      el.addEventListener("submit", onAcctSubmit);
      document.body.appendChild(el);
    }
    resetFor = null;
    if (profile.role === "admin") await loadUsers();
    renderAccount();
    var x = el.querySelector(".ac-x");
    if (x) x.focus();
  }
  async function loadUsers() {
    var res = await sb.from("profiles").select("id,email,name,role,status,created_at").order("created_at");
    users = res.data || [];
    pendingCount = users.filter(function (u) { return u.status === "pending"; }).length;
    window.__erpPending = pendingCount;
    document.querySelectorAll(".acct-badge").forEach(function (n) { n.textContent = pendingCount; n.hidden = !pendingCount; });
  }
  var STATUS = { pending: "승인 대기", approved: "사용 중", rejected: "거절됨" };
  function renderAccount(msg) {
    var el = $("#acct");
    if (!el) return;
    var isAdmin = profile.role === "admin";
    var list = "";
    if (isAdmin) {
      var order = { pending: 0, approved: 1, rejected: 2 };
      var sorted = users.slice().sort(function (a, b) { return (order[a.status] - order[b.status]) || (a.created_at < b.created_at ? -1 : 1); });
      list = '<section class="ac-sec"><button class="ac-b" type="button" data-ac="closing">월 마감 관리</button></section><section class="ac-sec"><h3>사용자 관리 <small>' + users.length + '명' + (pendingCount ? ', 승인 대기 ' + pendingCount + '명' : '') + '</small></h3><div class="ac-users">' +
        sorted.map(function (u) {
          var me = u.id === profile.id, acts = "";
          if (!me) {
            if (u.status !== "approved") acts += '<button type="button" class="ac-b pri" data-ac="approve" data-id="' + u.id + '">승인 (' + esc(roleLabel(u.role)) + ')</button>';
            if (u.status === "pending") acts += '<button type="button" class="ac-b" data-ac="reject" data-id="' + u.id + '">거절</button>';
            if (u.status === "approved") {
              ["writer","staff","admin"].filter(function(r){return u.role!==r;}).forEach(function(r){
                acts += '<button type="button" class="ac-b" data-ac="role" data-id="' + u.id + '" data-role="' + r + '">' + esc(roleLabel(r)) + '로</button>';
              });
              acts += '<button type="button" class="ac-b" data-ac="reset" data-id="' + u.id + '">비밀번호 초기화</button>';
              acts += '<button type="button" class="ac-b" data-ac="block" data-id="' + u.id + '">사용 중지</button>';
            }
          }
          var tp = tempPw[u.id] ? '<div class="ac-temp">임시 비밀번호 <code>' + esc(tempPw[u.id]) + '</code> 이 비밀번호를 직원에게 알려 주고, 로그인한 뒤 바꾸라고 해 주세요.</div>' : "";
          var confirm = resetFor === u.id ? '<div class="ac-temp">' + esc(u.name) + '님의 비밀번호를 새 임시 비밀번호로 바꿀까요? <button type="button" class="ac-b pri" data-ac="reset-go" data-id="' + u.id + '">바꾸기</button><button type="button" class="ac-b" data-ac="reset-no">취소</button></div>' : "";
          return '<div class="ac-u"><div class="ac-ui"><b>' + esc(u.name || "(이름 없음)") + (me ? ' <span class="ac-me">나</span>' : '') + '</b><span>' + esc(u.email || "") + '</span></div>' +
            '<div class="ac-us"><span class="ac-st ' + u.status + '">' + STATUS[u.status] + '</span>' + (u.status === "approved" ? '<span class="ac-role">' + roleLabel(u.role) + '</span>' : '') + '</div>' +
            (acts ? '<div class="ac-ua">' + acts + '</div>' : '') + confirm + tp + '</div>';
        }).join("") + '</div></section>';
    }
    el.innerHTML = '<div class="ac-bd" data-ac="close"></div><div class="ac-panel" role="dialog" aria-modal="true" aria-labelledby="acT">' +
      '<div class="ac-h"><span class="ac-av" aria-hidden="true">' + esc((profile.name || "?").slice(0, 1)) + '</span><div class="ac-hi"><h2 id="acT">' + esc(profile.name || "내 계정") + '</h2><span>' + esc(profile.email || "") + ' · ' + roleLabel(profile.role) + '</span></div>' +
      '<button type="button" class="ac-x" data-ac="close" aria-label="닫기">✕</button></div>' +
      (msg ? '<div class="ac-msg" role="status">' + esc(msg) + '</div>' : '') +
      (typeof erpDiscardSetting === "function" ? erpDiscardSetting(profile.id) : "") +
      '<section class="ac-sec"><h3>비밀번호 바꾸기</h3><form class="ac-pw" data-acf="pw" novalidate>' +
        '<label>새 비밀번호 <span class="au-muted">(8자 이상)</span><input name="p1" type="password" autocomplete="new-password"></label>' +
        '<label>새 비밀번호 확인<input name="p2" type="password" autocomplete="new-password"></label>' +
        '<div class="ac-err" role="alert"></div><button type="submit" class="ac-b pri">비밀번호 바꾸기</button></form></section>' +
      list +
      '<div class="ac-foot"><button type="button" class="ac-b" data-ac="logout">로그아웃</button></div></div>';
  }
  async function adminSet(id, status, role) {
    var r = await sb.rpc("admin_set_user", { p_user: id, p_status: status, p_role: role });
    if (r.error) { renderAccount("바꾸지 못했어요. 잠시 후 다시 시도해 주세요."); return false; }
    await loadUsers();
    return true;
  }
  async function onAcctClick(ev) {
    var b = ev.target.closest("[data-ac]");
    if (!b) return;
    var a = b.dataset.ac, id = b.dataset.id, u = users.find(function (x) { return x.id === id; });
    if (a === "closing" && profile.role === "admin") { closeAccount(); if (typeof erpNavInternal === "function") erpNavInternal(); location.hash = "report"; return; }
    if (a === "close") { closeAccount(); return; }
    if (a === "logout") { await signOut(); return; }
    b.disabled = true;
    if (a === "approve" && u) { if (await adminSet(id, "approved", u.role)) renderAccount(u.name + "님을 승인했어요."); }
    else if (a === "reject" && u) { if (await adminSet(id, "rejected", u.role)) renderAccount(u.name + "님을 거절했어요."); }
    else if (a === "block" && u) { if (await adminSet(id, "rejected", u.role)) renderAccount(u.name + "님의 사용을 중지했어요. 다시 승인하면 쓸 수 있어요."); }
    else if (a === "role" && u) { var nr = b.dataset.role; if (["writer","staff","admin"].includes(nr) && await adminSet(id, "approved", nr)) renderAccount(u.name + "님을 " + roleLabel(nr) + " 권한으로 바꿨어요."); }
    else if (a === "reset") { resetFor = id; renderAccount(); }
    else if (a === "reset-no") { resetFor = null; renderAccount(); }
    else if (a === "reset-go" && u) {
      var pw = tempPassword();
      var r = await sb.rpc("admin_reset_password", { p_user: id, p_password: pw });
      resetFor = null;
      if (r.error) renderAccount("비밀번호를 바꾸지 못했어요.");
      else { tempPw[id] = pw; renderAccount(u.name + "님의 비밀번호를 바꿨어요."); }
    }
    else b.disabled = false;
  }
  async function onAcctSubmit(ev) {
    ev.preventDefault();
    var f = ev.target;
    if (f.dataset.acf !== "pw") return;
    var e = f.querySelector(".ac-err"), p1 = f.p1.value, p2 = f.p2.value;
    if (p1.length < 8) { e.textContent = "8자 이상으로 정해 주세요."; return; }
    if (p1 !== p2) { e.textContent = "비밀번호 확인이 맞지 않아요."; return; }
    var btn = f.querySelector("button"); btn.disabled = true;
    var r = await sb.auth.updateUser({ password: p1 });
    btn.disabled = false;
    if (r.error) { e.textContent = authMsg(r.error); return; }
    renderAccount("비밀번호를 바꿨어요.");
  }
  function closeAccount() { var el = $("#acct"); if (el) el.innerHTML = ""; resetFor = null; }

  document.addEventListener("click", function (ev) {
    if (ev.target.closest("[data-acct]")) { ev.preventDefault(); openAccount(); }
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && $("#acct .ac-panel")) { ev.stopPropagation(); closeAccount(); }
  }, true);

  /* ---------- start ---------- */
  async function boot() {
    au();
    show("loading");
    var r;
    try { r = await sb.auth.getSession(); } catch (e) { show("error", authMsg(e)); return; }
    session = r && r.data && r.data.session;
    if (!session) { show("login"); return; }
    await afterSignIn();
  }
  sb.auth.onAuthStateChange(function (event, s) {
    if (event === "SIGNED_OUT" && profile) location.reload();
    if (s) session = s;
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
