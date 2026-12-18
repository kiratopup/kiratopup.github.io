/* =====================================================================
   KIRA TOP UP — PACOTES DE MEGAS (Vodacom, Movitel, Tmcel)
   Para activar/mudar pacotes, edita só este ficheiro.
   Cada pacote: { id, name, cat, sub, period, price, data, voice, sms, credit }
   (price em MT). Com demo:true aparece o aviso "pacotes de exemplo".
   ===================================================================== */
/* Catálogo de megas. Para activar pacotes reais: editar aqui (ou ligar ao Supabase) e pôr demo:false.
   Cada pacote: { id, name, cat, sub, period, price, data, voice, sms, credit }  (price em MT) */
window.KIRA_MEGAS = {
  whatsapp: '258878329226',
  demo: false,
  categories: ['Dados', 'Chamadas', 'Diamante', 'Crédito'],
  periods: ['Bom dia', 'Diário', 'Semanal', 'Mensal', 'Crédito'],
  operators: {
    vodacom: { name: 'Vodacom', prefixes: ['84', '85'] },
    movitel: { name: 'Movitel', prefixes: ['86', '87'] },
    tmcel:   { name: 'Tmcel',   prefixes: ['82', '83'] }
  },
  packages: {
    vodacom: [],
    tmcel: [],
    movitel: [
      { id: 'mv-s-50', name: 'Net Semanal', period: 'Semanal', price: 50, cat: 'Dados', sub: 'Só dados', data: '1,5 GB' },
      { id: 'mv-s-90', name: 'Net Semanal', period: 'Semanal', price: 90, cat: 'Dados', sub: 'Só dados', data: '3,2 GB' },
      { id: 'mv-m-94', name: 'Net Mensal', period: 'Mensal', price: 94, cat: 'Dados', sub: 'Só dados', data: '3 GB' },
      { id: 'mv-m-190', name: 'Net Mensal', period: 'Mensal', price: 190, cat: 'Dados', sub: 'Só dados', data: '6,3 GB' },
      { id: 'mv-m-500', name: 'Net Mensal', period: 'Mensal', price: 500, cat: 'Dados', sub: 'Só dados', data: '16,6 GB' },
      { id: 'mv-m-1000', name: 'Net Mensal', period: 'Mensal', price: 1000, cat: 'Dados', sub: 'Só dados', data: '33,3 GB' },
      { id: 'mv-c-95', name: 'Chamadas todas as redes', period: 'Mensal', price: 95, cat: 'Chamadas', sub: 'Chamadas todas as redes', voice: '220 min' },
      { id: 'mv-c-200', name: 'Chamadas todas as redes', period: 'Mensal', price: 200, cat: 'Chamadas', sub: 'Chamadas todas as redes', voice: '465 min' },
      { id: 'mv-ds-200', name: 'Diamante Semanal', period: 'Semanal', price: 200, cat: 'Diamante', sub: 'Chamadas + Dados + SMS', data: '5,2 GB', voice: 'Ilimitadas', sms: 'Ilimitados' },
      { id: 'mv-dm-1000', name: 'Diamante Mensal', period: 'Mensal', price: 1000, cat: 'Diamante', sub: 'Chamadas + Dados + SMS', data: '23,9 GB', voice: 'Ilimitadas', sms: 'Ilimitados' },
      { id: 'mv-dm-1400', name: 'Diamante Mensal', period: 'Mensal', price: 1400, cat: 'Diamante', sub: 'Chamadas + Dados + SMS', data: '36 GB', voice: 'Ilimitadas', sms: 'Ilimitados' },
      { id: 'mv-cr-50', name: 'Crédito Movitel', period: 'Crédito', price: 48, cat: 'Crédito', credit: '50 MT' },
      { id: 'mv-cr-100', name: 'Crédito Movitel', period: 'Crédito', price: 95, cat: 'Crédito', credit: '100 MT' },
      { id: 'mv-cr-150', name: 'Crédito Movitel', period: 'Crédito', price: 133, cat: 'Crédito', credit: '150 MT' },
      { id: 'mv-cr-200', name: 'Crédito Movitel', period: 'Crédito', price: 190, cat: 'Crédito', credit: '200 MT' },
      { id: 'mv-cr-300', name: 'Crédito Movitel', period: 'Crédito', price: 285, cat: 'Crédito', credit: '300 MT' },
      { id: 'mv-cr-400', name: 'Crédito Movitel', period: 'Crédito', price: 380, cat: 'Crédito', credit: '400 MT' },
      { id: 'mv-cr-500', name: 'Crédito Movitel', period: 'Crédito', price: 465, cat: 'Crédito', credit: '500 MT' },
      { id: 'mv-cr-1000', name: 'Crédito Movitel', period: 'Crédito', price: 880, cat: 'Crédito', credit: '1 000 MT' },
      { id: 'mv-cr-2000', name: 'Crédito Movitel', period: 'Crédito', price: 1900, cat: 'Crédito', credit: '2 000 MT' }
    ]
  }
};
