// node --experimental-strip-types --test supabase/tests/epay.test.mjs
// Executa as três funções reais contra uma ePay e uma base simuladas. Não há rede nem cobranças.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { createHmac } from "node:crypto";
register("./hooks.mjs", import.meta.url);

let env, pedido, pags, epay, chamadas, logs;
const handlers = {};
let loading;
globalThis.Deno = { env: { get: (n) => env[n] }, serve: (h) => { handlers[loading] = h; } };
for (const nome of ["epay-pay", "epay-check", "epay-webhook"]) {
  loading = nome;
  await import(`../functions/${nome}/index.ts`);
}
console.log = (...a) => logs?.push(a.join(" "));
console.error = (...a) => logs?.push(a.join(" "));

// Imita a RPC epay_confirm (a SQL real foi testada à parte no projecto DEV).
function confirm(a) {
  const p = pags.find((x) => x.provider_id === a.p_provider_id);
  if (!p) return "desconhecido";
  if (a.p_cents !== p.amount_mt * 100 || a.p_currency !== "MZN" || a.p_ref !== pedido.order_code) {
    if (p.status === "pendente") p.status = "revisao";
    return "nao_confere";
  }
  if (a.p_status === "failed") { if (p.status === "pendente") p.status = "falhado"; return "falhado"; }
  if (a.p_status !== "paid") return "ignorado";
  if (["pago", "revisao"].includes(p.status)) return "repetido";
  p.status = "pago"; pedido.status = "pago"; return "pago";
}
globalThis.__db = {
  rpc: async (n, a) => ({ data: n === "epay_confirm" ? confirm(a) : true, error: null }),
  from(t) {
    let head = false, st;
    const q = {
      select: (_c, o) => { head = !!o?.head; return q; },
      eq: (c, v) => { if (c === "status") st = v; return q; },
      gt: () => q, order: () => q, limit: () => q,
      maybeSingle: async () => ({ data: { ...pedido }, error: null }),
      insert: async (r) => { pags.push({ id: pags.length + 1, status: "pendente", ...r }); return { error: null }; },
      then: (ok) => {
        const list = pags.filter((p) => !st || p.status === st).reverse().map((p) => ({ ...p }));
        ok(head ? { count: list.length, error: null } : { data: list, error: null });
      },
    };
    return q;
  },
};
const res = (status, body, h = {}) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: h });
globalThis.fetch = async (url, o = {}) => {
  chamadas.push({ url: String(url), method: o.method ?? "GET", auth: o.headers.Authorization });
  const path = String(url).replace("https://checkout.epay.co.mz/api/v1/payments", "");
  if (epay.timeout) throw new DOMException("timeout", "TimeoutError");
  if (path === "") return res(201, { id: "novo1", status: "pending", livemode: epay.live });
  if (path.endsWith("/charge")) return epay.charge?.() ?? res(202, { status: "pending" });
  const full = { id: "p1", status: epay.status, amount: "90.00", currency: "MZN", external_reference: "KT-1", livemode: epay.live, ...epay.full };
  return res(200, path.endsWith("/status") ? { id: "p1", status: epay.status } : full);
};

beforeEach(() => {
  env = { SUPABASE_URL: "https://tgvyfodlmjheblzkeczx.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "srv", KIRA_EPAY_LIVE_KEY: "sk_live_x",
    KIRA_EPAY_RECEIPT_EMAIL: "loja@loja.mz", KIRA_EPAY_ENABLED: "sim" };
  pedido = { id: 7, order_code: "KT-1", price_mt: 90, status: "pendente", products: { name: "x", games: { name: "y" } } };
  pags = [{ id: 1, order_id: 7, provider_id: "p1", amount_mt: 90, method: "emola", status: "pendente" }];
  epay = { status: "pending", live: true };
  chamadas = []; logs = [];
});

const token = "00000000-0000-4000-8000-000000000000";
const call = async (fn, body, h = {}) => {
  const r = await handlers[fn](new Request("http://x", { method: "POST", headers: h, body: typeof body === "string" ? body : JSON.stringify(body) }));
  return { code: r.status, body: await r.json() };
};
const estado = () => call("epay-pay", { action: "status", token });
const pagar = () => call("epay-pay", { action: "pay", token, method: "emola", phone: "861234567" });
const cron = () => call("epay-check", {}, { "x-cron-token": "a".repeat(64) });
const aviso = (b, key = env.KIRA_EPAY_LIVE_KEY) => {
  const raw = JSON.stringify({ id: "p1", status: "paid", amount: "90.00", currency: "MZN", external_reference: "KT-1", ...b });
  return call("epay-webhook", raw, { "x-educavelpay-signature": createHmac("sha256", key).update(raw).digest("hex") });
};

test("pago: o cron grava na base", async () => {
  epay.status = "paid"; await cron();
  assert.equal(pedido.status, "pago"); assert.equal(pags[0].status, "pago");
});
test("pago: a consulta de estado devolve o estado novo", async () => {
  epay.status = "paid"; const r = await estado();
  assert.deepEqual(r.body, { status: "pago", payment: "pago", provider: "ok" });
});
test("recusado e cancelado ficam falhado", async () => {
  for (const s of ["failed", "cancelled"]) {
    pags[0].status = "pendente"; epay.status = s;
    assert.equal((await estado()).body.payment, "falhado"); assert.equal(pedido.status, "pendente");
  }
});
test("pendente não muda nada", async () => {
  await cron(); assert.equal((await estado()).body.payment, "pendente"); assert.equal(pedido.status, "pendente");
});
test("pedido cancelado com pagamento pendente continua a ser consultado", async () => {
  pedido.status = "cancelado"; await estado(); assert.ok(chamadas.some((c) => c.url.endsWith("/status")));
});
test("webhook duplicado confirma uma só vez", async () => {
  assert.equal((await aviso()).code, 200); assert.equal((await aviso()).code, 200);
  assert.equal(pags[0].status, "pago"); assert.ok(logs.some((l) => l.includes("repetido")));
});
test("assinatura inválida: 401 e nada muda", async () => {
  assert.equal((await aviso({}, "sk_live_outra")).code, 401); assert.equal(pedido.status, "pendente");
});
test("montante, referência ou moeda errados não marcam como pago", async () => {
  for (const mau of [{ amount: "1.00" }, { external_reference: "KT-9" }, { currency: "USD" }]) {
    pags[0].status = "pendente"; assert.equal((await aviso(mau)).code, 422); assert.equal(pedido.status, "pendente");
    pags[0].status = "pendente"; epay.status = "paid"; epay.full = mau;
    await cron(); assert.equal(pedido.status, "pendente"); assert.equal(pags[0].status, "revisao");
  }
});
test("resposta incompleta ou de outro ambiente é ignorada", async () => {
  epay.status = "paid";
  for (const mau of [{ amount: null, currency: null }, { id: "outro" }, { livemode: false }]) {
    epay.full = mau; assert.equal((await estado()).body.provider, "indisponivel"); assert.equal(pags[0].status, "pendente");
  }
});
test("pagamento em revisão não permite nova cobrança", async () => {
  pags[0].status = "revisao"; assert.equal((await pagar()).code, 409); assert.equal(chamadas.length, 0);
});
test("já pago na ePay: pagar outra vez não cobra", async () => {
  epay.status = "paid"; assert.equal((await pagar()).code, 409);
  assert.ok(!chamadas.some((c) => c.method === "POST"));
});
test("timeout: estado local, sem confirmar", async () => {
  epay.timeout = true;
  assert.deepEqual((await estado()).body, { status: "pendente", payment: "pendente", provider: "indisponivel" });
  const r = await cron(); assert.equal(r.code, 200); assert.equal(pedido.status, "pendente");
});
test("timeout na cobrança: passa a consultar, não convida a repetir", async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (u, o) => { if (String(u).endsWith("/charge")) throw new Error("timeout"); return real(u, o); };
  try { assert.deepEqual((await pagar()).body, { sent: true, uncertain: true }); } finally { globalThis.fetch = real; }
});
test("422: regista campo e X-Request-Id sem número nem email", async () => {
  epay.charge = () => res(422, { message: "Número 861234567 de a@b.mz", errors: { method: ["O e-Mola está indisponível."] } }, { "x-request-id": "req-9" });
  const r = await pagar();
  assert.equal(r.code, 422); assert.equal(r.body.error, "O e-Mola está indisponível."); assert.equal(r.body.ref, "req-9");
  const tudo = logs.join("\n");
  assert.match(tudo, /req-9/); assert.match(tudo, /"method"/);
  assert.doesNotMatch(tudo, /861234567|a@b\.mz|sk_live/);
});
test("modo teste na base de produção fica desligado e não chama a ePay", async () => {
  Object.assign(env, { KIRA_EPAY_ENV: "test", KIRA_EPAY_TEST_KEY: "sk_test_x" });
  assert.equal((await call("epay-pay", { action: "config" })).body.mode, "off");
  assert.equal((await cron()).code, 503); assert.equal((await aviso()).code, 503); assert.equal((await pagar()).code, 503);
  assert.ok(!chamadas.some((c) => c.method === "POST"));
});
test("modo teste usa só a chave de teste", async () => {
  Object.assign(env, { SUPABASE_URL: "https://dev.supabase.co", KIRA_EPAY_ENV: "test", KIRA_EPAY_TEST_KEY: "sk_test_x" });
  epay.live = false; pags = [];
  assert.equal((await pagar()).code, 200);
  assert.ok(chamadas.length >= 2 && chamadas.every((c) => c.auth === "Bearer sk_test_x"));
});
test("modo teste sem chave de teste não recorre à de produção", async () => {
  Object.assign(env, { SUPABASE_URL: "https://dev.supabase.co", KIRA_EPAY_ENV: "test" });
  assert.equal((await pagar()).code, 503); assert.equal(chamadas.length, 0);
});
