/* Liga o site ao Supabase (chave pública "publishable"; a segurança vem do RLS) */
var SUPABASE_URL = "https://tgvyfodlmjheblzkeczx.supabase.co";
var SUPABASE_KEY = "sb_publishable_pRwONHqgNXRA18Ex_uk8bA_lsFjKb_S";
if (!window.supabase || typeof window.supabase.createClient !== 'function') {
  console.error('Supabase SDK failed to load; live catalog and checkout are unavailable.');
  window.db = null;
} else {
  window.db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
}
