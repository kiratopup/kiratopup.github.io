// Lógica comum da integração ePay (documentação: https://painel.epay.co.mz/docs/api).
export const EPAY = "https://checkout.epay.co.mz/api/v1/payments"; // o mesmo URL em teste e produção: só a chave muda
const PROD_REF = "tgvyfodlmjheblzkeczx";

export type Config = { env: "live" | "test"; key: string; ok: boolean };

// KIRA_EPAY_ENV = "live" (omissão) ou "test". Em "test" a chave de produção nunca é lida,
// e é recusado na base de produção (um pagamento falso não pode marcar um pedido real).
export function epayConfig(get: (name: string) => string | undefined): Config {
  const raw = (get("KIRA_EPAY_ENV") ?? "").trim().toLowerCase() || "live";
  if (raw === "test") {
    const key = (get("KIRA_EPAY_TEST_KEY") ?? "").trim();
    const isProdDb = (get("SUPABASE_URL") ?? "").includes(PROD_REF);
    return { env: "test", key, ok: !isProdDb && key.startsWith("sk_test_") };
  }
  if (raw !== "live") return { env: "live", key: "", ok: false };
  const key = (get("KIRA_EPAY_LIVE_KEY") ?? "").trim();
  return { env: "live", key, ok: key.startsWith("sk_live_") };
}

export const headers = (cfg: Config) => ({
  Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json", Accept: "application/json",
});

// Tira números de telefone, emails e chaves antes de registar ou mostrar texto do fornecedor.
export function clean(value: unknown): string {
  return String(value ?? "")
    .replace(/sk_(live|test)_\w+/g, "[chave]")
    .replace(/[^\s@]+@[^\s@]+/g, "[email]")
    .replace(/\+?\d(?:[\s-]?\d){5,}/g, "[numero]")
    .slice(0, 240);
}

export async function providerError(label: string, res: Response) {
  const requestId = res.headers.get("x-request-id");
  const fields: Record<string, string> = {};
  let message = "";
  try {
    const body = JSON.parse(await res.text());
    message = clean(body?.message);
    for (const [name, list] of Object.entries(body?.errors ?? {}).slice(0, 12)) {
      fields[clean(name)] = clean(Array.isArray(list) ? list[0] : list);
    }
  } catch {
    message = "resposta não-JSON";
  }
  console.error(label, JSON.stringify({ status: res.status, request_id: requestId, message, errors: fields }));
  return { message, fields, requestId };
}

// Devolve o JSON de um GET à ePay, ou null (erro HTTP, timeout, resposta inválida).
async function getJson(url: string, cfg: Config): Promise<any> {
  try {
    const res = await fetch(url, { headers: headers(cfg), signal: AbortSignal.timeout(6000) });
    if (!res.ok) {
      await providerError("epay consulta", res);
      return null;
    }
    const body = await res.json();
    return body && typeof body === "object" ? body : null;
  } catch {
    console.error("epay consulta sem resposta");
    return null;
  }
}

export const rpcStatus = (status: string) => (status === "cancelled" ? "failed" : status);

// Consulta o estado real e, se já for final, confirma-o na base pela RPC epay_confirm.
// /status confirma com o banco mas não traz montante nem referência; por isso lê-se também o pagamento.
export async function syncPayment(db: any, providerId: string, cfg: Config): Promise<string> {
  const url = `${EPAY}/${encodeURIComponent(providerId)}`;
  const state = await getJson(`${url}/status`, cfg);
  if (!state) return "indisponivel";
  if (state.status === "pending") return "pendente";
  if (!["paid", "failed", "cancelled"].includes(state.status) || (state.id && state.id !== providerId)) return "invalido";

  const full = await getJson(url, cfg);
  if (!full) return "indisponivel";
  if (full.status === "pending") return "pendente";
  const amount = Number(full.amount);
  if (
    full.id !== providerId || !["paid", "failed", "cancelled"].includes(full.status) ||
    !Number.isFinite(amount) || typeof full.currency !== "string" ||
    typeof full.external_reference !== "string" || full.livemode !== (cfg.env === "live")
  ) return "invalido";

  const { data, error } = await db.rpc("epay_confirm", {
    p_provider_id: providerId,
    p_status: rpcStatus(full.status),
    p_cents: Math.round(amount * 100),
    p_currency: full.currency,
    p_ref: full.external_reference,
  });
  if (error) {
    console.error("epay_confirm", error.code);
    return "erro_bd";
  }
  return String(data);
}
