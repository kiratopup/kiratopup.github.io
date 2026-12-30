-- OPCIONAL, NÃO APLICADO. Faz o cron continuar a consultar pendentes até 7 dias (antes: 24 h).
-- Não altera dados. Para reverter, volta a correr com interval '24 hours'.
create or replace function public.kira_epay_tick()
returns void language plpgsql set search_path to '' as $$
begin
  if exists (select 1 from public.epay_payments where status = 'pendente' and created_at > now() - interval '7 days') then
    perform net.http_post(
      url := 'https://tgvyfodlmjheblzkeczx.supabase.co/functions/v1/epay-check',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-cron-token', (select decrypted_secret from vault.decrypted_secrets where name = 'kira_epay_cron_token')),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000);
  end if;
end $$;
