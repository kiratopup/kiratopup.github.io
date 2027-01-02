/* KIRA TOP UP — lógica do painel admin */
(function () {
  var SUPABASE_URL = "https://tgvyfodlmjheblzkeczx.supabase.co";
  var SUPABASE_KEY = "sb_publishable_pRwONHqgNXRA18Ex_uk8bA_lsFjKb_S";
  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    var loginBox = document.getElementById('login-box');
    var loginMessage = document.getElementById('login-msg');
    if (loginBox) loginBox.hidden = false;
    if (loginMessage) loginMessage.textContent = 'Não foi possível carregar o serviço de autenticação. Verifica a ligação e atualiza a página.';
    console.error('Supabase SDK failed to load; admin sign-in is unavailable.');
    return;
  }
  // Sessão só dura enquanto a aba estiver aberta: ao fechar o navegador, é preciso entrar outra vez
  var db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false }
  });

  var STATUS_LABEL = { pendente: 'Pendente', pago: 'Pago', entregue: 'Entregue', cancelado: 'Cancelado' };
  var ORDERS = [];
  var PRODUCTS = [];
  var SHOP_GAMES = [];
  var EPAY = [];

  // pagamentos ePay confirmados ou para rever (só leitura)
  function lerEpay() {
    return db.from('epay_payments').select('id,order_id,status,amount_mt,orders(order_code)')
      .in('status', ['pago', 'revisao']).order('created_at', { ascending: false }).limit(200);
  }
  function vistos() {
    try { return JSON.parse(localStorage.getItem('kira_epay_vistos') || '[]'); } catch (e) { return []; }
  }
  function avisoRever() {
    var v = vistos();
    var l = EPAY.filter(function (p) { return p.status === 'revisao' && v.indexOf(p.id) === -1; });
    if (!l.length) return null;
    return el('div', { cls: 'card rever' }, [el('strong', { text: '⚠️ Pagamentos ePay para rever' })].concat(l.map(function (p) {
      var codigo = (p.orders && p.orders.order_code) || ('pedido ' + p.order_id);
      var b = el('button', { type: 'button', cls: 'ghost', text: 'Já resolvi' });
      b.addEventListener('click', function () {
        if (!confirm('Tirar o aviso de ' + codigo + '?')) return;
        try { localStorage.setItem('kira_epay_vistos', JSON.stringify(vistos().concat(p.id))); } catch (e) {}
        renderOrders();
      });
      return el('div', { cls: 'row' }, [el('span', { text: codigo + ' · ' + fmt(p.amount_mt) }),
        el('button', { type: 'button', cls: 'cp', text: 'Copiar código', 'data-copy': codigo }), b]);
    })));
  }

  function $(id) { return document.getElementById(id); }

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'cls') n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) {
      if (c === null || c === undefined) return;
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return n;
  }

  function fmt(n) { return Number(n || 0).toLocaleString('pt-MZ') + ' MT'; }
  function fmtDate(s) { return new Date(s).toLocaleString('pt-MZ', { dateStyle: 'short', timeStyle: 'short' }); }

  var toastTimer = null;
  function toast(text, kind) {
    var t = $('toast');
    t.textContent = text;
    t.className = 'toast' + (kind ? ' ' + kind : '');
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 3500);
  }

  function copiar(txt) {
    function ok() { toast('Copiado: ' + txt); }
    function velho() {
      try {
        var t = document.createElement('textarea');
        t.value = txt; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select();
        var r = document.execCommand('copy');
        document.body.removeChild(t);
        if (r) ok(); else toast('Não foi possível copiar. Seleciona e copia à mão.', 'err');
      } catch (e) { toast('Não foi possível copiar. Seleciona e copia à mão.', 'err'); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, velho);
    else velho();
  }

  var SECTIONS = ['login-box', 'mfa-enroll', 'mfa-verify', 'panel'];
  var pendingFactorId = null;

  function showSection(which) {
    var target = which === 'login' ? 'login-box' : which;
    SECTIONS.forEach(function (s) { $(s).hidden = s !== target; });
  }

  async function isAdminMember() {
    var r = await db.rpc('is_admin_member');
    if (r.error) throw r.error;
    return r.data === true;
  }

  async function startEnrollment() {
    var f = await db.auth.mfa.listFactors();
    if (f.error) throw f.error;
    var stale = (f.data.totp || []).filter(function (x) { return x.status !== 'verified'; });
    for (var i = 0; i < stale.length; i++) {
      await db.auth.mfa.unenroll({ factorId: stale[i].id });
    }
    var e = await db.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'KIRA admin' });
    if (e.error) throw e.error;
    pendingFactorId = e.data.id;
    $('mfa-qr').src = e.data.totp.qr_code;
    $('mfa-secret').textContent = e.data.totp.secret;
    $('mfa-enroll-msg').textContent = '';
    showSection('mfa-enroll');
    $('mfa-code-1').focus();
  }

  async function enter() {
    try {
      var s = await db.auth.getSession();
      if (!s.data.session) { showSection('login'); return; }

      if (!(await isAdminMember())) {
        await db.auth.signOut();
        showSection('login');
        $('login-msg').textContent = 'Esta conta não tem acesso de administrador.';
        return;
      }

      var aal = await db.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal.error) throw aal.error;

      if (aal.data.currentLevel !== 'aal2') {
        var f = await db.auth.mfa.listFactors();
        if (f.error) throw f.error;
        var verified = (f.data.totp || []).filter(function (x) { return x.status === 'verified'; })[0];
        if (verified) {
          pendingFactorId = verified.id;
          $('mfa-verify-msg').textContent = '';
          showSection('mfa-verify');
          $('mfa-code-2').focus();
        } else {
          await startEnrollment();
        }
        return;
      }

      $('who').textContent = 'Sessão iniciada como ' + s.data.session.user.email;
      showSection('panel');
      await loadAll();
    } catch (e) {
      console.warn('Admin:', e);
      showSection('login');
      $('login-msg').textContent = 'Não foi possível verificar a sessão. Tenta novamente.';
    }
  }

  async function loadAll() {
    try {
      var o = await db.from('orders')
        .select('id,order_code,created_at,player_id,zone_id,customer_name,customer_whatsapp,price_mt,status,payment_method,hidden,products(name,games(name))')
        .order('created_at', { ascending: false })
        .limit(500);
      if (o.error) throw o.error;
      var p = await db.from('products')
        .select('id,game_id,name,price_mt,is_active,games(name,slug)')
        .eq('removed', false)
        .order('game_id').order('sort_order').order('id');
      if (p.error) throw p.error;
      var g = await db.from('games').select('id,name,slug,image_url').eq('is_active', true).order('id');
      if (g.error) throw g.error;
      SHOP_GAMES = g.data || [];
      ORDERS = o.data || [];
      PRODUCTS = p.data || [];
      var ep = await lerEpay();
      if (!ep.error) EPAY = ep.data || [];
      else console.warn('ePay:', ep.error);
      render();
      await loadBanner();
    } catch (e) {
      console.warn('Dados:', e);
      toast('Não foi possível carregar os dados. Verifica a ligação.', 'err');
    }
  }

  /* KIRA: aviso de pedido novo (vê de 30 em 30 segundos enquanto o painel está aberto) */
  var avisoPor = false, avisoSom = null, tituloBase = document.title;
  document.addEventListener('pointerdown', function () {
    try { avisoSom = avisoSom || new (window.AudioContext || window.webkitAudioContext)(); avisoSom.resume(); } catch (e) {}
    if (!avisoPor) document.title = tituloBase;
  });
  function apitar() {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    if (!avisoSom) return;
    [0, 0.25].forEach(function (t) {
      var o = avisoSom.createOscillator(), g = avisoSom.createGain();
      o.frequency.value = 880; g.gain.value = 0.2; o.connect(g); g.connect(avisoSom.destination);
      o.start(avisoSom.currentTime + t); o.stop(avisoSom.currentTime + t + 0.18);
    });
  }
  async function verNovos() {
    if (avisoPor || document.hidden || $('panel').hidden) return;
    avisoPor = true;
    try {
      var avisos = [];
      var r = await db.from('orders').select('id,created_at').order('created_at', { ascending: false }).limit(5);
      if (!r.error && r.data) {
        var conhecidos = {};
        ORDERS.forEach(function (o) { conhecidos[o.id] = true; });
        var topo = ORDERS.length ? new Date(ORDERS[0].created_at) : null;
        var novos = r.data.filter(function (o) { return !conhecidos[o.id] && (!topo || new Date(o.created_at) > topo); });
        if (novos.length) avisos.push(novos.length === 1 ? '🔔 Chegou um pedido novo' : '🔔 Chegaram ' + novos.length + ' pedidos novos');
      }
      var ep = await lerEpay();
      if (!ep.error && ep.data) {
        var ja = {};
        EPAY.forEach(function (p) { ja[p.id + p.status] = true; });
        var mudou = ep.data.filter(function (p) { return !ja[p.id + p.status]; });
        if (mudou.some(function (p) { return p.status === 'pago'; })) avisos.unshift('💰 Pagamento recebido');
        if (mudou.some(function (p) { return p.status === 'revisao'; })) avisos.unshift('⚠️ Pagamento para rever');
      }
      if (avisos.length) {
        apitar();
        document.title = avisos[0] + ' · ' + tituloBase;
        toast(avisos.join(' · '));
        // não actualiza a lista enquanto estás a escrever, para não apagar o que escreveste
        if (!/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) await loadAll();
      }
    } catch (e) { console.warn('Aviso:', e); }
    avisoPor = false;
  }
  setInterval(verNovos, 30000);
  document.addEventListener('visibilitychange', verNovos);

  function renderStats() {
    var c = { pendente: 0, pago: 0, entregue: 0, cancelado: 0 };
    var base = placarBase();
    ORDERS.forEach(function (o) { if (o.status === 'pendente' || o.status === 'pago') c[o.status]++; });
    base.forEach(function (o) { if (o.status === 'entregue' || o.status === 'cancelado') c[o.status]++; });
    $('st-total').textContent = base.length;
    $('st-pend').textContent = c.pendente;
    $('st-pago').textContent = c.pago;
    $('st-ent').textContent = c.entregue;
    $('st-canc').textContent = c.cancelado;
    renderChart();
    var ini = placarInicio();
    $('st-desde').textContent = ini ? 'Desde ' + new Date(ini).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' }) : 'Todo o histórico';
    ligarPlacar();
    placarNota();
    var d0 = new Date(); d0.setHours(0, 0, 0, 0);
    var d7 = new Date(d0); d7.setDate(d7.getDate() - 6);
    var v = { h: 0, hn: 0, s: 0, sn: 0 };
    base.forEach(function (o) {
      if (o.status !== 'pago' && o.status !== 'entregue') return;
      var t = new Date(o.created_at);
      if (t >= d7) { v.s += Number(o.price_mt) || 0; v.sn++; }
      if (t >= d0) { v.h += Number(o.price_mt) || 0; v.hn++; }
    });
    $('st-v-hoje').textContent = fmt(v.h);
    $('st-v-hoje-n').textContent = v.hn + (v.hn === 1 ? ' pedido' : ' pedidos');
    $('st-v-7').textContent = fmt(v.s);
    $('st-v-7-n').textContent = v.sn + (v.sn === 1 ? ' pedido' : ' pedidos');
    $('tab-pend').textContent = c.pendente;
    $('tab-pend').hidden = !c.pendente;
    $('st-prod').textContent = PRODUCTS.filter(function (p) { return p.is_active; }).length;
  }

  function placarInicio() {
    try { return Number(localStorage.getItem('teste_kira_placar_inicio') || 0); } catch (e) { return 0; }
  }
  function placarBase() {
    var t = placarInicio();
    return t ? ORDERS.filter(function (o) { return new Date(o.created_at).getTime() >= t; }) : ORDERS;
  }
  function placarNota() {
    var n = $('placar-nota'), b = $('placar-tudo'), t = placarInicio();
    if (!n) return;
    n.textContent = t ? 'A contar desde ' + new Date(t).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + '.' : 'A contar todos os pedidos.';
    if (b) b.hidden = !t;
  }
  function ligarPlacar() {
    var r = $('placar-reset'), b = $('placar-tudo');
    if (!r || r.dataset.on) return;
    r.dataset.on = '1';
    r.addEventListener('click', function () {
      if (!confirm('Recomeçar a contagem a partir de agora? Os pedidos não são apagados.')) return;
      try { localStorage.setItem('teste_kira_placar_inicio', String(Date.now())); } catch (e) {}
      renderStats();
    });
    b.addEventListener('click', function () {
      try { localStorage.removeItem('teste_kira_placar_inicio'); } catch (e) {}
      renderStats();
    });
  }

  function renderChart() {
    var box = $('chart7');
    box.textContent = '';
    var days = [];
    for (var i = 6; i >= 0; i--) {
      var d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      days.push({ date: d, n: 0 });
    }
    placarBase().forEach(function (o) {
      var key = new Date(o.created_at).toDateString();
      days.forEach(function (x) { if (x.date.toDateString() === key) x.n++; });
    });
    var max = Math.max.apply(null, days.map(function (x) { return x.n; }).concat(1));
    days.forEach(function (x) {
      var label = ('0' + x.date.getDate()).slice(-2) + '/' + ('0' + (x.date.getMonth() + 1)).slice(-2);
      box.appendChild(el('div', { cls: 'col' }, [
        el('strong', { text: String(x.n) }),
        el('div', { cls: 'track' }, [el('div', { cls: 'fill', style: 'height:' + Math.round(x.n / max * 100) + '%' })]),
        el('span', { text: label })
      ]));
    });
  }

  function filteredOrders() {
    var q = $('f-search').value.trim().toLowerCase();
    var st = $('f-status').value;
    var period = $('f-period').value;
    var since = null;
    if (period !== 'all') {
      since = new Date();
      if (period === '1') since.setHours(0, 0, 0, 0);
      else since = new Date(Date.now() - Number(period) * 86400000);
    }
    return ORDERS.filter(function (o) {
      // ao pesquisar, os filtros de estado e de período são ignorados
      if (!q && st && o.status !== st) return false;
      if (!q && since && new Date(o.created_at) < since) return false;
      if (q) {
        var hay = [o.order_code, o.player_id, o.customer_whatsapp].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  var STATUS_ORDER = ['pago', 'pendente', 'entregue', 'cancelado'];
  var OPEN_ORDER = {}, OPEN_PROD = {};

  // abre/fecha e lembra a escolha quando a lista é actualizada
  function dobra(cls, map, key, forcar, head, body) {
    var s = el('summary', {}, head);
    var d = el('details', { cls: cls }, [s, body]);
    d.open = forcar || !!map[key];
    s.addEventListener('click', function () { map[key] = !d.open; });
    return d;
  }
  var GROUP_LABEL = { pendente: 'Pendentes', pago: 'Por entregar', entregue: 'Entregues', cancelado: 'Cancelados' };
  // só as mudanças que a base de dados aceita
  var ACTIONS = {
    pendente: [['pago', 'Marcar pago', 'warn'], ['cancelado', 'Cancelar', 'bad']],
    pago: [['entregue', 'Marcar entregue', 'good'], ['pendente', 'Voltar a pendente', 'ghost'], ['cancelado', 'Cancelar', 'bad']],
    entregue: [],
    cancelado: [['pendente', 'Voltar a pendente', 'ghost']]
  };

  var VER_ESCONDIDOS = false;

  var PASSO = {
    pendente: ['pago', '✅ Já pagou', 'Vê se o dinheiro chegou.'],
    pago: ['entregue', '💎 Já entreguei', 'Copia o ID, carrega os diamantes e depois toca no botão verde.']
  };

  function botao(o, status, texto, cls) {
    return el('button', { type: 'button', cls: cls, text: texto, 'data-order': String(o.id), 'data-status': status });
  }

  function orderCard(o) {
    var prod = o.products || {}, game = prod.games || {};
    var passo = PASSO[o.status];
    var ep = EPAY.filter(function (p) { return p.order_id === o.id; });
    var rever = ep.some(function (p) { return p.status === 'revisao'; });
    var pay = o.payment_method === 'emola' ? 'e-Mola' : (o.payment_method === 'mpesa' ? 'M-Pesa' : (o.payment_method || ''));
    var outros = [];
    if (o.status === 'pendente') outros.push(botao(o, 'cancelado', 'Cancelar pedido', 'ghost'));
    if (o.status === 'pago') outros.push(botao(o, 'pendente', 'Ainda não pagou', 'ghost'), botao(o, 'cancelado', 'Cancelar pedido', 'ghost'));
    if (o.status === 'cancelado') {
      if (!o.hidden) outros.push(botao(o, 'pendente', 'Recuperar pedido', 'ghost'));
      outros.push(el('button', { type: 'button', cls: 'ghost', text: o.hidden ? 'Mostrar de novo' : 'Esconder', 'data-hide': String(o.id) }));
    }
    return el('div', { cls: 'order pedido' }, [
      el('div', { cls: 'o-main' }, [el('span', { cls: 'o-pack', text: prod.name || '—' }), el('span', { cls: 'o-price', text: fmt(o.price_mt) })]),
      el('div', { cls: 'muted', text: [game.name, fmtDate(o.created_at), pay].filter(Boolean).join(' · ') }),
      o.status === 'entregue' ? el('div', { cls: 'selo', text: '✔ Entregue' }) : null,
      o.status === 'cancelado' ? el('div', { cls: 'selo', text: '✖ Cancelado' }) : null,
      ep.length ? el('div', { cls: 'selo', text: rever ? '⚠️ ePay: confirma este pagamento' : '💰 Pago pela ePay' }) : null,
      el('div', { cls: 'o-id' }, [el('span', { text: 'ID' }), (o.player_id || '—') + (o.zone_id ? ' (zona ' + o.zone_id + ')' : ''),
        el('div', {}, [
          o.player_id ? el('button', { type: 'button', cls: 'cp', text: '📋 Copiar ID', 'data-copy': String(o.player_id) }) : null,
          o.zone_id ? el('button', { type: 'button', cls: 'cp', text: 'Copiar zona', 'data-copy': String(o.zone_id) }) : null
        ])]),
      o.customer_name || o.customer_whatsapp ? el('div', { cls: 'muted', text: [o.customer_name, o.customer_whatsapp].filter(Boolean).join(' · ') }) : null,
      el('div', { cls: 'muted', text: 'Código: ' + o.order_code }),
      passo ? el('p', { cls: 'dica', text: passo[2] }) : null,
      passo ? botao(o, passo[0], passo[1], 'full grande verde') : null,
      outros.length ? el('div', { cls: 'row' }, outros) : null
    ]);
  }

  var TAB = null;
  var GRUPOS = [['pendente', '1. Falta pagar', ['pendente']], ['pago', '2. Entregar', ['pago']], ['feitos', 'Terminados', ['entregue', 'cancelado']]];

  function renderOrders() {
    var box = $('orders'), tabs = $('o-tabs');
    box.textContent = ''; tabs.textContent = '';
    var aviso = avisoRever();
    if (aviso) box.appendChild(aviso);
    var list = filteredOrders();
    var searching = $('f-search').value.trim() !== '';
    function de(estados) { return list.filter(function (o) { return estados.indexOf(o.status) !== -1; }); }
    if (!TAB && ORDERS.length) TAB = de(['pago']).length ? 'pago' : 'pendente';
    var atual = GRUPOS.filter(function (g) { return g[0] === (TAB || 'pendente'); })[0];
    tabs.hidden = searching;
    GRUPOS.forEach(function (g) {
      var on = g === atual;
      var b = el('button', { type: 'button', cls: on ? 'on' : '', 'aria-pressed': String(on) },
        [el('b', { text: String(de(g[2]).filter(function (o) { return !o.hidden; }).length) }), el('span', { text: g[1] })]);
      b.addEventListener('click', function () { TAB = g[0]; VER_ESCONDIDOS = false; renderOrders(); });
      tabs.appendChild(b);
    });
    var items = searching ? list : de(atual[2]);
    var escondidos = searching ? 0 : items.filter(function (o) { return o.hidden; }).length;
    if (!searching) items = items.filter(function (o) { return !!o.hidden === (VER_ESCONDIDOS && escondidos > 0); });
    items.slice(0, 100).forEach(function (o) { box.appendChild(orderCard(o)); });
    if (!items.length) box.appendChild(el('div', { cls: 'empty', text: searching ? 'Nenhum pedido encontrado.' : 'Nada aqui. Tudo em dia 👍' }));
    if (items.length > 100) box.appendChild(el('div', { cls: 'muted', text: 'A mostrar 100 de ' + items.length + '.' }));
    if (escondidos) box.appendChild(el('button', { type: 'button', cls: 'ghost full', 'data-ver': '1', text: VER_ESCONDIDOS ? 'Voltar à lista' : 'Ver escondidos (' + escondidos + ')' }));
  }

  var OPEN_GAME = {};

  function sameGame(p) {
    var name = p.games && p.games.name;
    return PRODUCTS.filter(function (x) { return (x.games && x.games.name) === name; });
  }

  function moveButton(p, dir) {
    var group = sameGame(p);
    var i = group.indexOf(p);
    var b = el('button', {
      type: 'button', cls: 'ghost', text: dir < 0 ? '▲ Subir' : '▼ Descer',
      'data-move': String(p.id), 'data-dir': String(dir),
      'aria-label': (dir < 0 ? 'Subir ' : 'Descer ') + p.name
    });
    b.disabled = dir < 0 ? i === 0 : i === group.length - 1;
    return b;
  }

  var RPC_MSG = {
    'Sem permissao': 'Sem permissão. Entra novamente.',
    'Ja existe uma opcao com este nome': 'Já existe um pacote com este nome neste jogo.',
    'Opcao nao encontrada': 'Este pacote já não existe.',
    'Nome invalido': 'Nome inválido.',
    'Valor invalido': 'Valor inválido.',
    'Jogo invalido': 'Jogo inválido.',
    'Limite de 10 imagens': 'O banner já tem 10 imagens. Retira uma primeiro.',
    'O banner precisa de uma imagem': 'O banner precisa de pelo menos uma imagem.',
    'Imagem nao encontrada': 'Esta imagem já não está no banner.',
    'Datas invalidas': 'A data de fim tem de ser depois da data de início.',
    'Imagem invalida': 'A imagem não foi aceite. Tenta outra vez.'
  };
  var busy = false;

  // uma alteração de cada vez; no fim a lista é sempre lida de novo da base de dados
  async function productAction(name, args) {
    if (busy) return null;
    busy = true;
    try {
      var r = await db.rpc(name, args);
      if (r.error) {
        var text = RPC_MSG[r.error.message] || 'Não foi possível confirmar. Vê a lista antes de repetir.';
        await loadAll();
        toast(text, 'err');
        return { ok: false, text: text };
      }
      await loadAll();
      return { ok: true };
    } catch (e) {
      console.warn('Produtos:', e);
      var fail = 'Sem ligação. Toca em Atualizar e vê a lista antes de repetir.';
      toast(fail, 'err');
      return { ok: false, text: fail };
    } finally {
      busy = false;
    }
  }

  async function moveProduct(id, dir) {
    var find = function () { return document.querySelector('[data-move="' + id + '"][data-dir="' + dir + '"]'); };
    if (busy || !find()) return;
    var before = find().getBoundingClientRect().top;
    var r = await productAction('admin_move_product', { p_id: Number(id), p_dir: dir });
    if (!r || !r.ok) return;
    // o ecrã acompanha a opção, para se poder tocar várias vezes no mesmo sítio
    if (find()) window.scrollBy(0, find().getBoundingClientRect().top - before);
    toast('Ordem guardada.', 'ok');
  }

  function productRow(p) {
    var extra = el('details', { cls: 'extra' }, [el('summary', { text: 'Mais opções' }),
      el('div', { cls: 'row' }, [moveButton(p, -1), moveButton(p, 1)]),
      el('div', { cls: 'row' }, [
        el('button', { type: 'button', cls: 'ghost', text: p.is_active ? 'Esconder do site' : 'Mostrar no site', 'data-toggle': String(p.id) }),
        el('button', { type: 'button', cls: 'ghost', text: 'Apagar', 'data-remove': String(p.id) })
      ])]);
    extra.open = !!OPEN_PROD[p.id];
    extra.firstChild.addEventListener('click', function () { OPEN_PROD[p.id] = !extra.open; });
    return el('div', { cls: 'p-row' + (p.is_active ? '' : ' off') }, [
      el('div', { cls: 'p-top' }, [el('span', { cls: 'code', text: p.name + (p.is_active ? '' : ' (escondido)') }), el('span', { cls: 'o-price', text: fmt(p.price_mt) })]),
      el('button', { type: 'button', cls: 'full', text: '✏️ Mudar preço', 'data-price': String(p.id) }),
      extra
    ]);
  }

  function renderProducts() {
    var box = $('products');
    box.textContent = '';
    if (!PRODUCTS.length) {
      box.appendChild(el('div', { cls: 'empty', text: 'Não há produtos.' }));
      return;
    }
    var games = new Map();
    PRODUCTS.forEach(function (p) {
      var game = (p.games && p.games.name) || '—';
      if (!games.has(game)) games.set(game, []);
      games.get(game).push(p);
    });
    var q = $('p-search').value.trim().toLowerCase();
    function categoria(n) {
      if (/^(free fire|ff)\b/i.test(n)) return 'Free Fire';
      if (/gift|razer|steam|xbox|playstation|psn/i.test(n)) return 'Cartões e saldo';
      return 'Outros jogos';
    }
    ['Free Fire', 'Outros jogos', 'Cartões e saldo'].forEach(function (cat) {
      var primeiro = true;
      games.forEach(function (todos, game) {
      if (categoria(game) !== cat) return;
      var items = q && game.toLowerCase().indexOf(q) === -1
        ? todos.filter(function (p) { return p.name.toLowerCase().indexOf(q) !== -1; }) : todos;
      if (!items.length) return;
      if (primeiro) { box.appendChild(el('h3', { text: cat })); primeiro = false; }
      var title = el('summary', {}, [
        el('span', { text: game }),
        el('span', { cls: 'badge', text: String(items.length) })
      ]);
      var sec = el('details', { cls: 'sec' }, [title, el('div', { cls: 'sec-body' }, items.map(productRow))]);
      // cada jogo tem a sua cor (a partir do nome), as pacotes aparecem em gradiente
      var hue = 0; for (var i = 0; i < game.length; i++) hue = (hue * 31 + game.charCodeAt(i)) % 360;
      sec.style.setProperty('--h', String(hue));
      sec.open = !!q || !!OPEN_GAME[game];
      title.addEventListener('click', function () { if (!q) OPEN_GAME[game] = !sec.open; });
      box.appendChild(sec);
      });
    });
    if (!box.firstChild) box.appendChild(el('div', { cls: 'empty', text: 'Nada encontrado.' }));
  }

  function render() {
    renderStats();
    renderOrders();
    renderProducts();
  }

  $('orders').addEventListener('click', async function (ev) {
    if (ev.target.closest('[data-ver]')) { VER_ESCONDIDOS = !VER_ESCONDIDOS; renderOrders(); return; }
    var b = ev.target.closest('[data-hide]');
    if (!b) return;
    var o = ORDERS.find(function (x) { return String(x.id) === b.getAttribute('data-hide'); });
    if (!o) return;
    if (!o.hidden && !confirm('Esconder ' + o.order_code + ' da lista? Fica guardado em "Ver escondidos".')) return;
    b.disabled = true;
    try {
      var r = await db.rpc('admin_hide_order', { p_order_id: o.id, p_hide: !o.hidden });
      if (r.error) throw r.error;
      await loadAll();
      if (!ORDERS.some(function (x) { return x.hidden; })) { VER_ESCONDIDOS = false; renderOrders(); }
    } catch (e) {
      console.warn('Esconder:', e);
      b.disabled = false;
      toast('Não foi possível. Toca em Atualizar e tenta de novo.', 'err');
    }
  });

  async function setStatus(orderId, status) {
    var o = ORDERS.find(function (x) { return String(x.id) === String(orderId); });
    if (!o) return;
    var ref = null;
    if (status === 'pago') {
      ref = prompt('Escreve o código que veio na SMS do M-Pesa ou e-Mola:', '');
      if (ref === null) return;
      ref = ref.trim();
      if (ref.length < 4) { toast('A referência tem de ter pelo menos 4 caracteres.', 'err'); return; }
    }
    if (!confirm('Mudar ' + o.order_code + ' para "' + STATUS_LABEL[status] + '"?')) return;
    var r = await db.rpc('admin_set_status', { p_order_id: o.id, p_status: status, p_payment_ref: ref });
    if (r.error) { toast(r.error.message || 'Erro ao mudar o estado.', 'err'); return; }
    toast('Estado atualizado.', 'ok');
    await loadAll();
  }

  async function changePrice(productId) {
    var p = PRODUCTS.find(function (x) { return String(x.id) === String(productId); });
    if (!p) return;
    var v = prompt('Novo preço em MT para ' + p.name + ':', String(p.price_mt));
    if (v === null) return;
    var price = Number(v.replace(',', '.'));
    if (!isFinite(price) || price < 0) { toast('Preço inválido.', 'err'); return; }
    var r = await db.rpc('admin_update_product', { p_id: p.id, p_price: price, p_active: p.is_active });
    if (r.error) { toast(r.error.message || 'Erro ao alterar o preço.', 'err'); return; }
    toast('Preço atualizado.', 'ok');
    await loadAll();
  }

  async function toggleProduct(productId) {
    var p = PRODUCTS.find(function (x) { return String(x.id) === String(productId); });
    if (!p) return;
    if (!confirm((p.is_active ? 'Desativar ' : 'Ativar ') + p.name + '?')) return;
    var r = await db.rpc('admin_update_product', { p_id: p.id, p_price: p.price_mt, p_active: !p.is_active });
    if (r.error) { toast(r.error.message || 'Erro ao alterar o produto.', 'err'); return; }
    toast('Produto atualizado.', 'ok');
    await loadAll();
  }

  $('login-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var btn = $('login-btn');
    btn.disabled = true;
    $('login-msg').textContent = 'A verificar...';
    try {
      var r = await db.auth.signInWithPassword({
        email: $('email').value.trim(),
        password: $('password').value
      });
      if (r.error) throw r.error;
      $('password').value = '';
      $('login-msg').textContent = '';
      await enter();
    } catch (e) {
      console.warn('Login:', e);
      $('login-msg').textContent = 'Email ou palavra-passe incorretos, ou sem ligação.';
    } finally {
      btn.disabled = false;
    }
  });

  var manualLogout = false;

  $('mfa-enroll-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    $('mfa-enroll-msg').textContent = 'A verificar...';
    try {
      var r = await db.auth.mfa.challengeAndVerify({
        factorId: pendingFactorId,
        code: $('mfa-code-1').value.trim()
      });
      if (r.error) throw r.error;
      $('mfa-code-1').value = '';
      await enter();
    } catch (e) {
      console.warn('MFA:', e);
      $('mfa-enroll-msg').textContent = 'Código incorreto. Confirma a hora do telemóvel e tenta de novo.';
    }
  });

  $('mfa-verify-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    $('mfa-verify-msg').textContent = 'A verificar...';
    try {
      var r = await db.auth.mfa.challengeAndVerify({
        factorId: pendingFactorId,
        code: $('mfa-code-2').value.trim()
      });
      if (r.error) throw r.error;
      $('mfa-code-2').value = '';
      await enter();
    } catch (e) {
      console.warn('MFA:', e);
      $('mfa-verify-msg').textContent = 'Código incorreto ou expirado. Usa o código atual da app.';
    }
  });

  $('mfa-cancel').addEventListener('click', async function () {
    manualLogout = true;
    await db.auth.signOut();
    manualLogout = false;
    showSection('login');
  });

  $('logout-btn').addEventListener('click', async function () {
    manualLogout = true;
    await db.auth.signOut();
    manualLogout = false;
    showSection('login');
    $('login-msg').textContent = 'Sessão terminada.';
  });

  $('refresh-btn').addEventListener('click', loadAll);

  // ---- Cópia dos pedidos (CSV): só lê os dados ----
  function csvCell(v) {
    var t = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; // evita que a folha de cálculo execute fórmulas
    return '"' + t.replace(/"/g, '""') + '"';
  }

  function toCsv(head, rows) {
    return '﻿' + [head].concat(rows).map(function (r) { return r.map(csvCell).join(';'); }).join('\r\n');
  }

  async function fetchAllOrders() {
    var all = [], last = 0;
    while (true) {
      var r = await db.from('orders')
        .select('id,order_code,created_at,player_id,zone_id,customer_name,customer_whatsapp,price_mt,status,payment_method,products(name,games(name))')
        .gt('id', last).order('id').limit(500);
      if (r.error) throw r.error;
      if (!r.data.length) return all;
      all = all.concat(r.data);
      last = r.data[r.data.length - 1].id;
    }
  }

  async function fetchAllPayments() {
    var all = [], last = 0;
    while (true) {
      var r = await db.from('payments')
        .select('id,created_at,order_id,amount_mt,method,reference,received_at,notes')
        .gt('id', last).order('id').limit(500);
      if (r.error) throw r.error;
      if (!r.data.length) return all;
      all = all.concat(r.data);
      last = r.data[r.data.length - 1].id;
    }
  }

  function paymentsCsv(list, orders) {
    var codes = {};
    orders.forEach(function (o) { codes[o.id] = o.order_code; });
    return toCsv(['Código do pedido', 'Valor (MT)', 'Pagamento', 'Referência', 'Recebido em (UTC)', 'Registado em (UTC)', 'Notas'],
      list.map(function (p) {
        return [codes[p.order_id], p.amount_mt, p.method, p.reference, p.received_at, p.created_at, p.notes];
      }));
  }

  function ordersCsv(list) {
    return toCsv(['Código', 'Data (UTC)', 'Jogo', 'Pacote', 'ID do jogador', 'Zone ID', 'Valor (MT)', 'Pagamento', 'Estado', 'Nome', 'WhatsApp'],
      list.map(function (o) {
        var p = o.products || {};
        return [o.order_code, o.created_at, (p.games || {}).name, p.name, o.player_id, o.zone_id, o.price_mt, o.payment_method, o.status, o.customer_name, o.customer_whatsapp];
      }));
  }

  function download(name, text) {
    var url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    var a = el('a', { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }

  $('export-pay-btn').addEventListener('click', async function () {
    var btn = $('export-pay-btn');
    btn.disabled = true;
    try {
      var pays = await fetchAllPayments();
      var orders = await fetchAllOrders();
      download('kira-pagamentos-' + new Date().toISOString().slice(0, 10) + '.csv', paymentsCsv(pays, orders));
      toast('Cópia criada: ' + pays.length + ' pagamentos.', 'ok');
    } catch (e) {
      console.warn('Cópia:', e);
      toast('Não foi possível criar a cópia.', 'err');
    } finally {
      btn.disabled = false;
    }
  });

  $('export-btn').addEventListener('click', async function () {
    var btn = $('export-btn');
    btn.disabled = true;
    try {
      var list = await fetchAllOrders();
      download('kira-pedidos-' + new Date().toISOString().slice(0, 10) + '.csv', ordersCsv(list));
      toast('Cópia criada: ' + list.length + ' pedidos.', 'ok');
    } catch (e) {
      console.warn('Cópia:', e);
      toast('Não foi possível criar a cópia.', 'err');
    } finally {
      btn.disabled = false;
    }
  });

  function showTab(name) {
    document.querySelectorAll('[data-view]').forEach(function (v) { v.hidden = v.getAttribute('data-view') !== name; });
    document.querySelectorAll('[data-tab]').forEach(function (b) {
      var on = b.getAttribute('data-tab') === (name === 'resumo' || name === 'site' ? 'mais' : name);
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('[data-ir]').forEach(function (b) {
    b.addEventListener('click', function () { showTab(b.getAttribute('data-ir')); });
  });
  $('go-pend').addEventListener('click', function () {
    $('f-search').value = '';
    $('f-period').value = 'all';
    TAB = 'pendente';
    renderOrders();
    showTab('pedidos');
  });
  document.querySelector('.tabs').addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-tab]');
    if (b) showTab(b.getAttribute('data-tab'));
  });

  var addGame = null;
  // nestes jogos basta escrever a quantidade
  var UNIT = { ff: 'Diamantes', mlbb: 'Diamantes', codm: 'CP', hok: 'fichas' };
  function suggestGames() {
    var box = $('add-games');
    box.textContent = '';
    SHOP_GAMES.forEach(function (g) {
      var on = !!addGame && g.id === addGame.id;
      var b = el('button', { type: 'button', text: g.name, 'aria-pressed': String(on), cls: on ? 'on' : '' });
      b.addEventListener('click', function () { addGame = g; suggestGames(); });
      box.appendChild(b);
    });
  }
  function showAddForm(show) {
    $('add-form').hidden = !show;
    $('add-open').setAttribute('aria-expanded', String(show));
    if (!show) return;
    $('add-form').reset();
    $('add-msg').textContent = '';
    addGame = null;
    suggestGames();
  }
  $('add-open').addEventListener('click', function () { showAddForm($('add-form').hidden); });
  $('add-cancel').addEventListener('click', function () { showAddForm(false); });
  $('add-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    if (busy) return;
    var msg = $('add-msg');
    var name = $('add-pack').value.trim().replace(/\s+/g, ' ');
    var price = Number($('add-price').value.trim().replace(',', '.'));
    msg.textContent = '';
    if (!addGame) { msg.textContent = 'Escolhe o jogo.'; return; }
    if (!name) { msg.textContent = 'Escreve o nome ou a quantidade.'; return; }
    if (/[<>]/.test(name)) { msg.textContent = 'O nome não pode ter os sinais < ou >.'; return; }
    var unit = UNIT[addGame.slug];
    if (/^\d+$/.test(name)) {
      if (!unit) { msg.textContent = 'Neste jogo escreve o nome completo.'; return; }
      name = name + ' ' + unit;
    }
    if (addGame.slug === 'ff') {
      var m = /^(\d+)( diamantes)?$/i.exec(name);
      if (!m) { msg.textContent = 'Neste jogo escreve só a quantidade. Ex.: 115'; return; }
      name = m[1] + ' Diamantes';
    }
    if (name.length > 80) { msg.textContent = 'O nome é demasiado comprido.'; return; }
    if (!isFinite(price) || price <= 0 || price > 1000000) { msg.textContent = 'O valor deve ser um número maior que zero.'; return; }
    var game = addGame;
    if (!confirm('Adicionar "' + name + '" por ' + fmt(price) + ' em ' + game.name + '?\nVai aparecer no site.')) return;
    var submit = $('add-form').querySelector('[type=submit]');
    submit.disabled = true;
    OPEN_GAME[game.name] = true;
    var r = await productAction('admin_add_product', { p_game_id: game.id, p_name: name, p_price: price });
    submit.disabled = false;
    if (!r) return;
    if (!r.ok) { msg.textContent = r.text; return; }
    showAddForm(false);
    toast('Adicionado ao site.', 'ok');
  });

  async function removeProduct(id) {
    var p = PRODUCTS.find(function (x) { return String(x.id) === String(id); });
    if (!p || busy) return;
    if (!confirm('Remover "' + p.name + '" (' + fmt(p.price_mt) + ') do site?\nO painel não tem botão para o recuperar. Para esconder por um tempo, usa Desativar.')) return;
    var r = await productAction('admin_remove_product', { p_id: p.id });
    if (r && r.ok) toast('Removido do site.', 'ok');
  }

  $('p-search').addEventListener('input', renderProducts);

  ['f-search', 'f-status', 'f-period'].forEach(function (id) {
    $(id).addEventListener(id === 'f-search' ? 'input' : 'change', renderOrders);
  });

  $('orders').addEventListener('click', function (ev) {
    var c = ev.target.closest('button[data-copy]');
    if (c) { copiar(c.getAttribute('data-copy')); return; }
    var b = ev.target.closest('button[data-order]');
    if (b) setStatus(b.getAttribute('data-order'), b.getAttribute('data-status'));
  });

  $('products').addEventListener('click', function (ev) {
    var p = ev.target.closest('button[data-price]');
    if (p) { changePrice(p.getAttribute('data-price')); return; }
    var m = ev.target.closest('button[data-move]');
    if (m) { moveProduct(m.getAttribute('data-move'), Number(m.getAttribute('data-dir'))); return; }
    var d = ev.target.closest('button[data-remove]');
    if (d) { removeProduct(d.getAttribute('data-remove')); return; }
    var t = ev.target.closest('button[data-toggle]');
    if (t) toggleProduct(t.getAttribute('data-toggle'));
  });

  // ---- Imagens do banner e capas dos jogos ----
  var BANNER = null;
  // capas que já vêm com o site
  var CAPAS = {
    'ff': 'f6b5e8baa203', 'ff-ass': 'd14e6a8ce0ec', 'ff-pass': '14ce2e81727c', 'pubgm': '604e3cfb8976',
    'mlbb': 'fa28ea72c8dc', 'mlbb-pass': 'fa28ea72c8dc', 'hok': 'cc9c8d84140a', 'codm': '541d0f245057',
    'blood-strike': 'capa-blood-strike', 'razer-gold': 'capa-razer-gold', 'xbox': 'capa-xbox', 'steam': 'capa-steam',
    'roblox': 'capa-roblox', 'playstation': 'capa-playstation', 'valorant': 'capa-valorant'
  };
  function imgUrl(path) {
    return path.indexOf('images/') === 0 ? '../' + path : SUPABASE_URL + '/storage/v1/object/public/imagens/' + path;
  }

  async function loadBanner() {
    try {
      var r = await db.from('banner_images').select('id,path,inteira,sort_order,titulo,texto,botao_texto,botao_destino,ativo,inicio,fim').eq('removed', false).order('sort_order').order('id');
      if (r.error) throw r.error;
      BANNER = r.data || [];
    } catch (e) {
      console.warn('Banner:', e);
      BANNER = null;
    }
    renderBanner();
    renderCovers();
  }

  function renderBanner() {
    var box = $('banner-list');
    box.textContent = '';
    $('banner-count').textContent = BANNER ? String(BANNER.length) : '?';
    $('banner-add').disabled = !BANNER || BANNER.length >= 10;
    if (!BANNER) { box.appendChild(el('div', { cls: 'empty', text: 'Não foi possível carregar o banner. Toca em Atualizar.' })); return; }
    BANNER.forEach(function (b, i) {
      var up = el('button', { type: 'button', cls: 'ghost', text: '▲ Subir', 'data-banner': String(b.id), 'data-dir': '-1' });
      var down = el('button', { type: 'button', cls: 'ghost', text: '▼ Descer', 'data-banner': String(b.id), 'data-dir': '1' });
      var out = el('button', { type: 'button', cls: 'bad', text: 'Retirar', 'data-banner-remove': String(b.id) });
      up.disabled = i === 0;
      down.disabled = i === BANNER.length - 1;
      out.disabled = BANNER.length === 1;
      box.appendChild(el('div', { cls: 'p-row' }, [
        el('div', { cls: 'img-row' }, [
          el('img', { src: imgUrl(b.path), alt: 'Imagem ' + (i + 1), loading: 'lazy', cls: b.inteira ? 'inteira' : '' }),
          el('div', {}, [el('strong', { text: 'Slide ' + (i + 1) }), el('div', { cls: 'muted img-note', text: estadoSlide(b) })])
        ]),
        el('div', { cls: 'row' }, [up, down, out]),
        el('details', { cls: 'sec slide-edit' }, [el('summary', { text: 'Editar texto, botão e datas' }), slideForm(b)])
      ]));
    });
  }

  // destino do botão: valores antigos (ex.: "ff") passam a "jogo:ff"
  function destinoAtual(d) { d = d || ''; return /^(|jogos|pedidos|ajuda|inicio)$/.test(d) || /^(jogo:|https:)/.test(d) ? d : 'jogo:' + d; }
  function destinos() {
    var l = [['', 'Sem botão'], ['jogos', 'Descer até aos jogos'], ['pedidos', 'Abrir a aba Pedidos'], ['ajuda', 'Abrir a aba Ajuda']];
    SHOP_GAMES.forEach(function (g) { l.push(['jogo:' + g.slug, 'Abrir ' + g.name]); });
    return l;
  }
  function paraLocal(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return '';
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function estadoSlide(b) {
    var agora = Date.now();
    function d(x) { return new Date(x).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' }); }
    if (b.ativo === false) return 'Desligado: não aparece no site';
    if (b.inicio && new Date(b.inicio).getTime() > agora) return 'Agendado: começa a ' + d(b.inicio);
    if (b.fim && new Date(b.fim).getTime() < agora) return 'Terminado a ' + d(b.fim) + ': não aparece';
    return 'A aparecer no site' + (b.fim ? ' até ' + d(b.fim) : '');
  }

  function slideForm(b) {
    function campo(nome, rotulo, max, valor) {
      var i = el('input', { type: 'text', maxlength: String(max), 'data-f': nome, 'aria-label': rotulo, placeholder: rotulo + ' (opcional, até ' + max + ')' });
      i.value = valor || '';
      return i;
    }
    var atual = destinoAtual(b.botao_destino);
    var lista = destinos();
    if (!lista.some(function (d) { return d[0] === atual; })) lista.push([atual, atual.indexOf('https:') === 0 ? 'Link: ' + atual : atual]);
    var sel = el('select', { 'data-f': 'botao_destino', 'aria-label': 'Destino do botão' }, lista.map(function (d) {
      var o = el('option', { value: d[0], text: d[1] });
      if (atual === d[0]) o.selected = true;
      return o;
    }));
    var ativo = el('input', { type: 'checkbox', 'data-f': 'ativo', 'aria-label': 'Slide ativo' });
    ativo.checked = b.ativo !== false;
    ativo.style.width = 'auto';
    function data(nome, rotulo, valor) {
      var i = el('input', { type: 'datetime-local', 'data-f': nome, 'aria-label': rotulo });
      i.value = paraLocal(valor);
      return el('label', { cls: 'muted img-note' }, [document.createTextNode(rotulo + ' (opcional)'), i]);
    }
    return el('div', { cls: 'slide-txt', 'data-slide': String(b.id) }, [
      el('p', { cls: 'muted img-note', text: 'Texto deste slide. Escreve só campanhas e condições reais. Vazio = só a imagem.' }),
      campo('titulo', 'Título', 60, b.titulo),
      campo('texto', 'Descrição', 120, b.texto),
      campo('botao_texto', 'Texto do botão', 24, b.botao_texto),
      sel,
      el('label', { cls: 'muted img-note' }, [ativo, document.createTextNode(' Slide ativo (aparece no site)')]),
      data('inicio', 'Começa em', b.inicio),
      data('fim', 'Termina em', b.fim),
      el('button', { type: 'button', cls: 'full', 'data-banner-text': String(b.id), text: 'Guardar slide' })
    ]);
  }

  function renderCovers() {
    var box = $('cover-list');
    box.textContent = '';
    SHOP_GAMES.forEach(function (g) {
      var original = CAPAS[g.slug] ? '../images/' + (CAPAS[g.slug].indexOf('capa-') === 0 ? '' : 'img-') + CAPAS[g.slug] + '.webp' : '';
      var path = g.image_url || original;
      var buttons = [el('button', { type: 'button', cls: 'ghost', text: 'Trocar capa', 'data-cover': String(g.id) })];
      if (g.image_url) buttons.push(el('button', { type: 'button', cls: 'ghost', text: 'Repor original', 'data-cover-reset': String(g.id) }));
      box.appendChild(el('div', { cls: 'p-row' }, [
        el('div', { cls: 'img-row capa' }, [
          path ? el('img', { src: imgUrl(path), alt: '', loading: 'lazy' }) : null,
          el('strong', { text: g.name })
        ]),
        el('div', { cls: 'row' }, buttons)
      ]));
    });
  }

  // reduz a imagem no telefone antes de enviar
  async function reduceImage(file, maxSide) {
    var url = URL.createObjectURL(file);
    try {
      var img = new Image();
      img.src = url;
      await img.decode();
      var side = maxSide;
      for (var attempt = 0; attempt < 6; attempt++) {
        var k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        var ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, c.width, c.height);
        var blob = await new Promise(function (ok) { c.toBlob(ok, 'image/webp', 0.82); });
        if (!blob || blob.type !== 'image/webp') {
          // sem WebP: JPG com fundo escuro nas partes transparentes
          ctx.globalCompositeOperation = 'destination-over';
          ctx.fillStyle = '#000';
          ctx.fillRect(0, 0, c.width, c.height);
          blob = await new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', 0.82); });
        }
        if (blob && blob.size <= 300000) return blob;
        side = Math.round(side * 0.8);
      }
      throw new Error('grande');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  var imgTarget = null;
  var sending = false;
  function pickImage(target) {
    if (busy || sending) return;
    imgTarget = target;
    $('img-file').value = '';
    $('img-file').click();
  }

  async function sendImage(file, target) {
    if (busy || sending) return;
    sending = true;
    try {
      var blob;
      try { blob = await reduceImage(file, target.game ? 800 : 1200); }
      catch (e) { toast('Não foi possível ler esta imagem. Usa JPG, PNG ou WebP.', 'err'); return; }
      var question = target.game
        ? 'Trocar a capa de ' + target.game.name + ' por esta imagem?'
        : 'Adicionar esta imagem ao banner?';
      if (!confirm(question + '\nTamanho a enviar: ' + Math.ceil(blob.size / 1024) + ' KB')) return;
      var path = (target.game ? 'capas/' : 'banner/') + Date.now().toString(36) + '-' +
        Math.random().toString(36).slice(2, 8) + (blob.type === 'image/webp' ? '.webp' : '.jpg');
      toast('A enviar a imagem...');
      var up = await db.storage.from('imagens').upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
      if (up.error) { console.warn('Envio:', up.error); toast('Não foi possível enviar a imagem. Tenta outra vez.', 'err'); return; }
      var r = target.game
        ? await productAction('admin_set_game_cover', { p_game_id: target.game.id, p_path: path })
        : await productAction('admin_banner_add', { p_path: path });
      if (r && r.ok) toast(target.game ? 'Capa guardada.' : 'Imagem adicionada.', 'ok');
      else if (!r) toast('A imagem não foi guardada. Tenta outra vez.', 'err');
    } catch (e) {
      console.warn('Envio:', e);
      toast('Sem ligação. Toca em Atualizar e vê a lista antes de repetir.', 'err');
    } finally {
      sending = false;
    }
  }

  $('img-file').addEventListener('change', function () {
    var file = this.files && this.files[0];
    if (file && imgTarget) sendImage(file, imgTarget);
  });
  $('banner-add').addEventListener('click', function () { pickImage({}); });
  $('banner-list').addEventListener('click', async function (ev) {
    var b = ev.target.closest('button');
    if (!b || busy || sending) return;
    var r;
    if (b.hasAttribute('data-banner-text')) {
      var f = b.closest('.slide-txt');
      function v(n) { return (f.querySelector('[data-f="' + n + '"]').value || '').trim(); }
      if (v('botao_destino') && !v('botao_texto')) { toast('Escreve o texto do botão.', 'err'); return; }
      if (v('botao_texto') && !v('botao_destino')) { toast('Escolhe para onde o botão leva.', 'err'); return; }
      var ini = v('inicio'), fim = v('fim');
      if (ini && fim && new Date(fim) <= new Date(ini)) { toast('A data de fim tem de ser depois da data de início.', 'err'); return; }
      var idb = Number(b.getAttribute('data-banner-text'));
      r = await productAction('admin_banner_set_text', { p_id: idb, p_titulo: v('titulo'), p_texto: v('texto'), p_botao_texto: v('botao_texto'), p_botao_destino: v('botao_destino') });
      if (r && r.ok) {
        r = await productAction('admin_banner_set_schedule', { p_id: idb, p_ativo: f.querySelector('[data-f="ativo"]').checked, p_inicio: ini ? new Date(ini).toISOString() : null, p_fim: fim ? new Date(fim).toISOString() : null });
        if (r && r.ok) toast('Slide guardado.', 'ok');
      }
    } else if (b.hasAttribute('data-banner')) {
      r = await productAction('admin_banner_move', { p_id: Number(b.getAttribute('data-banner')), p_dir: Number(b.getAttribute('data-dir')) });
      if (r && r.ok) toast('Ordem guardada.', 'ok');
    } else if (b.hasAttribute('data-banner-remove')) {
      if (!confirm('Retirar esta imagem do banner?\nO painel não tem botão para a recuperar.')) return;
      r = await productAction('admin_banner_remove', { p_id: Number(b.getAttribute('data-banner-remove')) });
      if (r && r.ok) toast('Imagem retirada.', 'ok');
    }
  });
  $('cover-list').addEventListener('click', async function (ev) {
    var b = ev.target.closest('button');
    if (!b || busy || sending) return;
    var id = b.getAttribute('data-cover') || b.getAttribute('data-cover-reset');
    var game = SHOP_GAMES.find(function (g) { return String(g.id) === id; });
    if (!game) return;
    if (b.hasAttribute('data-cover')) { pickImage({ game: game }); return; }
    if (!confirm('Repor a capa original de ' + game.name + '?')) return;
    var r = await productAction('admin_set_game_cover', { p_game_id: game.id, p_path: null });
    if (r && r.ok) toast('Capa original reposta.', 'ok');
  });

  db.auth.onAuthStateChange(function (event) {
    if (event === 'SIGNED_OUT' && !manualLogout) showSection('login');
  });

  showSection('login');
  enter();
})();
