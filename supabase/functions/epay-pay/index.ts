import { createClient } from "npm:@supabase/supabase-js@2";

// Porta do site para pagar um pedido pela ePay. Sem JWT (os clientes nao tem conta):
// o que prova a posse do pedido e o tracking_token. Desligada enquanto faltar algum segredo:
//  KIRA_EPAY_ENABLED = "sim" (todos) ou "teste" (so com ?epay=1 no site)
//  KIRA_EPAY_LIVE_KEY = sk_live_...   KIRA_EPAY_RECEIPT_EMAIL = email da loja
const cors = {
  "Access-Control-Allow-Origin": "https://kiratopup.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const EPAY = "https://checkout.epay.co.mz/api/v1/payments";
const PHONES: Record<string, RegExp> = { mpesa: /^8[45]\d{7}$/, emola: /^8[67]\d{7}$/ };
const enc = new TextEncoder();

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  const key = (Deno.env.get("KIRA_EPAY_LIVE_KEY") ?? "").trim();
  const email = (Deno.env.get("KIRA_EPAY_RECEIPT_EMAIL") ?? "").trim();
  const flag = (Deno.env.get("KIRA_EPAY_ENABLED") ?? "").trim().toLowerCase();
  const mode = key.startsWith("sk_live_") && email && (flag === "sim" || flag === "teste") ? flag : "off";

  let body: any;
  try {
    const raw = await req.text();
    if (raw.length > 1024) return json({ error: "Pedido demasiado grande." }, 413);
    body = JSON.parse(raw);
  } catch { return json({ error: "Pedido inválido." }, 400); }

  if (body?.action === "config") return json({ mode });
  const token = String(body?.token ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) return json({ error: "Pedido inválido." }, 400);

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, { auth: { persistSession: false } });
  const epayHeaders = { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" };

  try {
    const { data: order, error } = await db.from("orders")
      .select("id, order_code, price_mt, status, products(name, games(name))").eq("tracking_token", token).maybeSingle();
    if (error) throw error;
    if (!order) return json({ error: "Pedido não encontrado." }, 404);

    const latest = async () => {
      const r = await db.from("epay_payments").select("id, provider_id, status").eq("order_id", order.id)
        .order("created_at", { ascending: false }).limit(1);
      if (r.error) throw r.error;
      return r.data?.[0];
    };

    if (body.action === "status") {
      const p = await latest();
      if (p?.status === "pendente" && order.status === "pendente" && key.startsWith("sk_live_")) {
        await fetch(`${EPAY}/${encodeURIComponent(p.provider_id)}/status`, { headers: epayHeaders, signal: AbortSignal.timeout(8000) })
          .catch(() => null);
      }
      return json({ status: order.status, payment: p?.status ?? null });
    }
    if (body.action !== "pay") return json({ error: "Acção inválida." }, 400);
    if (mode === "off") return json({ error: "Pagamento automático indisponível." }, 503);
    if (order.status !== "pendente") return json({ error: "Este pedido já não aguarda pagamento." }, 409);

    const method = String(body.method ?? "");
    const phone = String(body.phone ?? "").replace(/\s/g, "").replace(/^\+?258/, "");
    if (!Object.hasOwn(PHONES, method) || !PHONES[method].test(phone)) {
      return json({ error: "Número errado. M-Pesa: 84 ou 85. e-Mola: 86 ou 87." }, 400);
    }

    let payment = await latest();
    if (payment?.status !== "pendente") {
      const { count, error: countError } = await db.from("epay_payments").select("id", { count: "exact", head: true }).eq("order_id", order.id);
      if (countError) throw countError;
      if ((count ?? 0) >= 5) return json({ error: "Muitas tentativas. Fala connosco pelo WhatsApp." }, 429);
      const product: any = order.products;
      const response = await fetch(EPAY, {
        method: "POST",
        headers: { ...epayHeaders, "Idempotency-Key": `kira-${order.id}-${count ?? 0}` },
        body: JSON.stringify({
          amount: Number(order.price_mt),
          currency: "MZN",
          description: `KIRA TOP UP ${product?.games?.name ?? ""} - ${product?.name ?? ""}`.slice(0, 255),
          external_reference: order.order_code,
          customer_email: email,
          callback_url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/epay-webhook`,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || typeof result?.id !== "string" || result.livemode === false) {
        console.error("epay recusou", response.status);
        return json({ error: "Não foi possível iniciar o pagamento." }, 502);
      }
      const { error: insertError } = await db.from("epay_payments")
        .insert({ order_id: order.id, provider_id: result.id, amount_mt: order.price_mt, method });
      if (insertError && insertError.code !== "23505") throw insertError;
      payment = await latest();
    }
    if (!payment) throw new Error("sem pagamento");

    const hmac = await crypto.subtle.importKey("raw", enc.encode(serviceKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const phoneHash = Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", hmac, enc.encode(phone))), (b) => b.toString(16).padStart(2, "0")).join("");
    const { data: allowed, error: claimError } = await db.rpc("epay_claim", { p_id: payment.id, p_phone_hash: phoneHash, p_method: method });
    if (claimError) throw claimError;
    if (allowed !== true) return json({ error: "Espera um minuto antes de tentar outra vez." }, 429);

    const charge = await fetch(`${EPAY}/${encodeURIComponent(payment.provider_id)}/charge`, {
      method: "POST", headers: epayHeaders, body: JSON.stringify({ method, phone }), signal: AbortSignal.timeout(15000),
    });
    // 409 = ja ha um pedido a espera no telemovel.
    if (!charge.ok && charge.status !== 409) {
      const requestId = charge.headers.get("x-request-id") ?? charge.headers.get("X-Request-Id");
      const responseText = await charge.text().catch(() => "");
      let errorFields: string[] = [];
      let providerMessage = "";
      try {
        const providerError = JSON.parse(responseText);
        if (typeof providerError?.message === "string") providerMessage = providerError.message.slice(0, 240);
        if (providerError?.errors && typeof providerError.errors === "object") {
          errorFields = Object.keys(providerError.errors).slice(0, 12);
        }
      } catch {
        providerMessage = "Resposta não-JSON da ePay";
      }
      console.error("epay cobranca rejeitada", JSON.stringify({
        status: charge.status,
        request_id: requestId,
        message: providerMessage,
        error_fields: errorFields
      }));
      return json({ error: "Não foi possível enviar o pedido ao celular." }, 502);
    }
    return json({ sent: true });
  } catch {
    console.error("epay-pay erro");
    return json({ error: "Erro interno. Tenta pelo WhatsApp." }, 500);
  }
});
