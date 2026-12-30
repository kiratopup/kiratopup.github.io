import { createClient } from "npm:@supabase/supabase-js@2";
import { epayConfig, rpcStatus } from "../_shared/epay.ts";

// Aviso assinado da ePay. Sem JWT: a autenticacao e a assinatura HMAC com a chave do ambiente.
const enc = new TextEncoder();
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Metodo nao permitido." }, 405);
  const cfg = epayConfig((n) => Deno.env.get(n));
  if (!cfg.ok) return json({ error: "ePay nao configurada." }, 503);

  const raw = await req.text();
  if (raw.length > 8192) return json({ error: "Demasiado grande." }, 413);
  const signature = (req.headers.get("x-educavelpay-signature") ?? "").trim();
  if (!/^[0-9a-f]{64}$/i.test(signature)) return json({ error: "Assinatura invalida." }, 401);
  const hmac = await crypto.subtle.importKey("raw", enc.encode(cfg.key), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const bytes = new Uint8Array(signature.match(/../g)!.map((h) => parseInt(h, 16)));
  if (!(await crypto.subtle.verify("HMAC", hmac, bytes, enc.encode(raw)))) return json({ error: "Assinatura invalida." }, 401);

  let body: any;
  try { body = JSON.parse(raw); } catch { return json({ error: "JSON invalido." }, 400); }
  // O aviso pode nao trazer livemode; se trouxer, tem de ser o do ambiente.
  const amount = Number(body?.amount);
  if (typeof body?.id !== "string" || !Number.isFinite(amount) ||
      (typeof body.livemode === "boolean" && body.livemode !== (cfg.env === "live"))) {
    return json({ error: "Evento invalido." }, 400);
  }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: result, error } = await db.rpc("epay_confirm", {
    p_provider_id: body.id,
    p_status: rpcStatus(String(body.status ?? "")),
    p_cents: Math.round(amount * 100),
    p_currency: String(body.currency ?? ""),
    p_ref: String(body.external_reference ?? ""),
  });
  if (error) {
    console.error("epay_confirm", error.code);
    return json({ error: "Erro interno." }, 500);
  }
  console.log("aviso epay", result);
  if (result === "desconhecido") return json({ error: "Pagamento desconhecido." }, 404);
  if (result === "nao_confere") return json({ error: "Os dados nao conferem." }, 422);
  return json({ received: true });
});
