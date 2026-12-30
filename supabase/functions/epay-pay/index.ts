import { createClient } from "npm:@supabase/supabase-js@2";
import { EPAY, epayConfig, headers, providerError, syncPayment } from "../_shared/epay.ts";

// Porta do site para pagar um pedido pela ePay. Sem JWT (os clientes nao tem conta):
// o que prova a posse do pedido e o tracking_token. Desligada enquanto faltar algum segredo:
//  KIRA_EPAY_ENABLED = "sim" (todos) ou "teste" (so com ?epay=1 no site). ATENCAO: isto e so
//    visibilidade do botao; com KIRA_EPAY_ENV=live o dinheiro e real.
//  KIRA_EPAY_ENV = "live" (omissao) ou "test" (sandbox, so fora da base de producao)
//  KIRA_EPAY_LIVE_KEY = sk_live_... | KIRA_EPAY_TEST_KEY = sk_test_...
//  KIRA_EPAY_RECEIPT_EMAIL = email da loja
const cors = {
  "Access-Control-Allow-Origin": "https://kiratopup.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const PHONES: Record<string, RegExp> = { mpesa: /^8[45]\d{7}$/, emola: /^8[67]\d{7}$/ };
const enc = new TextEncoder();

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  const cfg = epayConfig((n) => Deno.env.get(n));
  const email = (Deno.env.get("KIRA_EPAY_RECEIPT_EMAIL") ?? "").trim();
  const flag = (Deno.env.get("KIRA_EPAY_ENABLED") ?? "").trim().toLowerCase();
  const mode = cfg.ok && email && (flag === "sim" || flag === "teste") ? flag : "off";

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

  try {
    const readOrder = async () => {
      const r = await db.from("orders")
        .select("id, order_code, price_mt, status, products(name, games(name))").eq("tracking_token", token).maybeSingle();
      if (r.error) throw r.error;
      return r.data as any;
    };
    let order = await readOrder();
    if (!order) return json({ error: "Pedido não encontrado." }, 404);

    const latest = async () => {
      const r = await db.from("epay_payments").select("id, provider_id, status").eq("order_id", order.id)
        .order("created_at", { ascending: false }).limit(1);
      if (r.error) throw r.error;
      return r.data?.[0] as any;
    };

    if (body.action === "status") {
      let p = await latest();
      let provider = "ok";
      // Sincroniza mesmo com o pedido cancelado: um pagamento recebido tem de aparecer para revisao.
      if (p?.status === "pendente" && cfg.ok) {
        const outcome = await syncPayment(db, p.provider_id, cfg);
        if (["indisponivel", "invalido", "erro_bd"].includes(outcome)) provider = "indisponivel";
        order = await readOrder();
        p = await latest();
      }
      return json({ status: order.status, payment: p?.status ?? null, provider });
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
    // Antes de cobrar, saber se a tentativa anterior ja foi paga ou ja falhou.
    if (payment?.status === "pendente") {
      const outcome = await syncPayment(db, payment.provider_id, cfg);
      if (outcome === "erro_bd") return json({ error: "Erro interno. Tenta pelo WhatsApp." }, 500);
      payment = await latest();
    }
    if (payment?.status === "pago" || payment?.status === "revisao") {
      return json({ error: "Já existe um pagamento para este pedido. Não pagues outra vez: fala connosco pelo WhatsApp." }, 409);
    }

    if (payment?.status !== "pendente") {
      const { count, error: countError } = await db.from("epay_payments").select("id", { count: "exact", head: true }).eq("order_id", order.id);
      if (countError) throw countError;
      if ((count ?? 0) >= 5) return json({ error: "Muitas tentativas. Fala connosco pelo WhatsApp." }, 429);
      const product: any = order.products;
      const response = await fetch(EPAY, {
        method: "POST",
        headers: { ...headers(cfg), "Idempotency-Key": `kira-${order.id}-${count ?? 0}` },
        body: JSON.stringify({
          amount: Number(order.price_mt),
          currency: "MZN",
          description: `KIRA TOP UP ${product?.games?.name ?? ""} - ${product?.name ?? ""}`.slice(0, 255),
          external_reference: order.order_code,
          customer_email: email,
          callback_url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/epay-webhook`,
        }),
        signal: AbortSignal.timeout(15000),
      }).catch(() => null);
      if (!response) return json({ error: "A ePay não respondeu. Tenta outra vez." }, 504);
      if (!response.ok) {
        await providerError("epay criacao rejeitada", response);
        return json({ error: "Não foi possível iniciar o pagamento." }, 502);
      }
      const result: any = await response.json().catch(() => null);
      const wrongEnv = cfg.env === "live" ? result?.livemode === false : result?.livemode !== false;
      if (typeof result?.id !== "string" || wrongEnv) {
        console.error("epay criacao: resposta invalida", response.status);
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
      method: "POST", headers: headers(cfg), body: JSON.stringify({ method, phone }), signal: AbortSignal.timeout(15000),
    }).catch(() => null);
    // Sem resposta nao se sabe se o PIN saiu: o site passa a consultar o estado em vez de convidar a repetir.
    if (!charge) {
      console.error("epay cobranca sem resposta");
      return json({ sent: true, uncertain: true });
    }
    // 409 = ja ha um pedido a espera no telemovel.
    if (!charge.ok && charge.status !== 409) {
      const e = await providerError("epay cobranca rejeitada", charge);
      const ref = e.requestId;
      if (charge.status === 422) {
        const forBuyer = e.fields.phone || e.fields.method;
        return json({ error: forBuyer || "Pagamento automático indisponível para este pedido. Usa o WhatsApp.", ref }, 422);
      }
      if (charge.status === 429) return json({ error: "Muitos pedidos. Espera um minuto.", ref }, 429);
      if (charge.status === 503) return json({ error: "Pagamentos suspensos de momento. Usa o WhatsApp.", ref }, 503);
      return json({ error: "Não foi possível enviar o pedido ao celular.", ref }, 502);
    }
    return json({ sent: true });
  } catch {
    console.error("epay-pay erro");
    return json({ error: "Erro interno. Tenta pelo WhatsApp." }, 500);
  }
});
