// MirstarFood ERP: 알림(notices) 한 건을 받는 사람의 모든 기기로 웹 푸시 발송.
// 데이터베이스 트리거(public.push_notice)가 x-push-key 헤더와 함께 호출합니다.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

let cfg: Record<string, string> | null = null;
async function config() {
  if (cfg) return cfg;
  const { data, error } = await db.from("app_secrets").select("k,v");
  if (error) throw error;
  cfg = Object.fromEntries((data || []).map((r: { k: string; v: string }) => [r.k, r.v]));
  webpush.setVapidDetails("mailto:admin@mirstarfood.com", cfg.vapid_public, cfg.vapid_private);
  return cfg;
}

function json(o: unknown, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const c = await config();
  if (!c.push_key || req.headers.get("x-push-key") !== c.push_key) return json({ error: "forbidden" }, 403);
  const { id } = await req.json().catch(() => ({}));
  if (!id) return json({ error: "id required" }, 400);

  const { data: n } = await db.from("notices").select("id,user_id,event_id,kind,title,body,pushed_at").eq("id", id).maybeSingle();
  if (!n) return json({ error: "not found" }, 404);
  if (n.pushed_at) return json({ ok: true, skipped: true });

  const { data: subs } = await db.from("push_subs").select("endpoint,p256dh,auth,base").eq("user_id", n.user_id);
  const route = "cal";   // 업무공유 메뉴를 없애 일정(업무 전달) 알림도 캘린더의 일정 상세로 엽니다
  let sent = 0, gone = 0;
  await Promise.all((subs || []).map(async (s: { endpoint: string; p256dh: string; auth: string; base: string }) => {
    const payload = JSON.stringify({
      title: n.title,
      body: n.body,
      tag: "erp-" + n.id,
      url: (s.base || "/erp/") + "#" + route + (n.event_id ? "/" + n.event_id : ""),
    });
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: "high" });
      sent++;
      await db.from("push_subs").update({ last_ok: new Date().toISOString() }).eq("endpoint", s.endpoint);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) { gone++; await db.from("push_subs").delete().eq("endpoint", s.endpoint); }
      else console.error("push failed", code, String(e));
    }
  }));
  await db.from("notices").update({ pushed_at: new Date().toISOString() }).eq("id", n.id);
  return json({ ok: true, sent, gone });
});
