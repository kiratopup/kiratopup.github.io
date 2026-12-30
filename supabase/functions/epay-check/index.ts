import { createClient } from "npm:@supabase/supabase-js@2";

// Chamada pelo pg_cron. Pergunta a ePay o estado dos pendentes; quem marca como pago e o epay-webhook.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Metodo nao permitido." }, 405);
  const token = req.headers.get("x-cron-token") ?? "";
  if (!/^[0-9a-f]{64}$/.test(token)) return json({ error: "Nao autorizado." }, 401);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: ok } = await db.rpc("kira_epay_check_token", { p_token: token });
  if (ok !== true) return json({ error: "Nao autorizado." }, 401);
  const key = (Deno.env.get("KIRA_EPAY_LIVE_KEY") ?? "").trim();
  if (!key.startsWith("sk_live_")) return json({ error: "ePay nao configurada." }, 503);

  // Recentes (10 min): sempre. Antigos (ate 24 h): so na primeira passagem de cada minuto.
  const window = new Date().getSeconds() < 10 ? 24 * 60 : 10;
  const since = new Date(Date.now() - window * 60000).toISOString();
  const { data: pending, error } = await db.from("epay_payments").select("provider_id")
    .eq("status", "pendente").gt("created_at", since).order("created_at", { ascending: false }).limit(20);
  if (error) return json({ error: "Erro interno." }, 500);

  const results = await Promise.all((pending ?? []).map(async (p) => {
    try {
      const r = await fetch(`https://checkout.epay.co.mz/api/v1/payments/${encodeURIComponent(p.provider_id)}/status`, {
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      const body = await r.json().catch(() => null);
      return `${r.status}:${body?.status ?? "?"}`;
    } catch {
      return "indisponivel";
    }
  }));
  console.log("verificacao epay", results.length, results.join(","));
  return json({ checked: results.length });
});
