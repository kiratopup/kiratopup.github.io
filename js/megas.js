/* KIRA TOP UP — ecrã "Megas": escolha de rede, pacote e envio pelo WhatsApp (dados em megas-dados.js) */
(function () {
  'use strict';
  var D = window.KIRA_MEGAS, $ = function (id) { return document.getElementById('mg-' + id); };
  var VAL = { 'Bom dia': 'Válido hoje', 'Diário': '1 dia', 'Semanal': '7 dias', 'Mensal': '30 dias' };
  var st = { op: null, cat: null, sub: null, period: null, pkg: null, digits: '' };
  var list = $('list'), tabs = $('tabs'), cats = $('cats'), subs = $('subs'), phone = $('phone'), cta = $('cta'), msg = $('msg'), dock = $('dock');

  function money(v) { return Number(v).toLocaleString('pt-PT') + ' MT'; }
  function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls.split(' ').map(function (c) { return 'mg-' + c; }).join(' '); if (txt != null) n.textContent = txt; return n; }
  function all() { return D.packages[st.op] || []; }
  function inCat() { return all().filter(function (p) { return p.cat === st.cat; }); }
  function catList() { return D.categories.filter(function (c) { return all().some(function (p) { return p.cat === c; }); }); }
  function subList() { var s = []; inCat().forEach(function (p) { if (p.sub && s.indexOf(p.sub) < 0) s.push(p.sub); }); return s; }
  function inSub() { return inCat().filter(function (p) { return !st.sub || p.sub === st.sub; }); }
  function perList() { return D.periods.filter(function (n) { return inSub().some(function (p) { return p.period === n; }); }); }
  function setCat(c) { st.cat = c; var s = subList(); st.sub = s.length > 1 ? s[0] : null; st.period = perList()[0] || null; st.pkg = null; }
  function main(p) { return p.data || p.voice || p.credit || ''; }
  function parts(p) { return [p.data, p.voice, p.sms, p.credit].filter(Boolean); }
  function fmt(d) { return d.length > 5 ? d.slice(0, 2) + ' ' + d.slice(2, 5) + ' ' + d.slice(5) : d.length > 2 ? d.slice(0, 2) + ' ' + d.slice(2) : d; }
  function opByPrefix(pre) { return Object.keys(D.operators).filter(function (k) { return D.operators[k].prefixes.indexOf(pre) > -1; })[0]; }

  function renderCats() {
    cats.textContent = '';
    catList().forEach(function (c) {
      var b = el('button', 'cat', c); b.type = 'button'; b.setAttribute('aria-pressed', String(c === st.cat));
      b.onclick = function () { setCat(c); renderAll(); };
      cats.appendChild(b);
    });
  }

  function renderSubs() {
    var ss = subList(); subs.textContent = ''; subs.hidden = ss.length < 2;
    if (ss.length < 2) return;
    var i = ss.indexOf(st.sub), n = ss.length;
    function go(label, text, to) {
      var b = el('button', 'sub-arrow', text); b.type = 'button'; b.setAttribute('aria-label', label);
      b.onclick = function () { st.sub = ss[(i + to + n) % n]; st.period = perList()[0] || null; st.pkg = null; renderAll(); };
      return b;
    }
    subs.appendChild(go('Combinação anterior', '‹', -1));
    subs.appendChild(el('span', 'sub-name', st.sub));
    subs.appendChild(go('Combinação seguinte', '›', 1));
  }

  function renderTabs() {
    var ps = perList(); tabs.textContent = ''; tabs.hidden = ps.length < 2;
    if (ps.length < 2) return;
    ps.forEach(function (n) {
      var b = el('button', 'tab', n); b.type = 'button'; b.setAttribute('aria-pressed', String(n === st.period));
      b.onclick = function () { st.period = n; st.pkg = null; renderAll(); };
      tabs.appendChild(b);
    });
  }

  function empty(t, s) { var e = el('div', 'empty'); e.appendChild(el('b', '', t)); e.appendChild(document.createTextNode(s)); list.appendChild(e); }

  function renderList() {
    list.textContent = '';
    if (!st.op) return empty('Escolhe uma rede', 'Os pacotes disponíveis aparecem aqui.');
    var items = inSub().filter(function (p) { return perList().length < 2 || p.period === st.period; })
      .sort(function (a, b) { return a.price - b.price; });
    if (!items.length) return empty('Sem pacotes activos na ' + D.operators[st.op].name, 'Fala connosco no WhatsApp para pedir o teu pacote.');
    items.forEach(function (p) {
      var c = el('button', 'pack'); c.type = 'button'; c.setAttribute('aria-pressed', String(st.pkg === p));
      var info = el('span', 'p-info');
      info.appendChild(el('span', 'p-name', p.name));
      info.appendChild(el('span', 'price', money(p.price)));
      info.appendChild(el('span', 'p-det', parts(p).join(' + ') + (VAL[p.period] ? ' · ' + VAL[p.period] : '')));
      c.appendChild(el('span', 'p-ico', main(p))); c.appendChild(info); c.appendChild(el('span', 'pick', st.pkg === p ? 'Escolhido' : 'Escolher'));
      c.onclick = function () { st.pkg = p; renderList(); update(); };
      list.appendChild(c);
    });
  }

  function renderAll() { renderCats(); renderSubs(); renderTabs(); renderList(); update(); }

  function update() {
    var d = st.digits, text = '', ok = false;
    if (d.length >= 2 && st.op) {
      var own = opByPrefix(d.slice(0, 2));
      if (!own) text = 'Número inválido: deve começar por 82, 83, 84, 85, 86 ou 87.';
      else if (own !== st.op) text = 'Este número parece ser da ' + D.operators[own].name + '. Muda a rede ou confirma o número.';
    }
    if (!text && d.length === 9 && st.op) ok = true;
    msg.textContent = text;
    $('s-op').textContent = st.op ? D.operators[st.op].name : '—';
    $('s-pk').textContent = st.pkg ? st.pkg.name + ' · ' + main(st.pkg) : '—';
    $('s-price').textContent = st.pkg ? money(st.pkg.price) : '—';
    cta.disabled = !(ok && st.pkg);
    dock.hidden = !st.pkg;
    if (st.pkg) { $('dk-name').textContent = D.operators[st.op].name + ' · ' + main(st.pkg); $('dk-price').textContent = money(st.pkg.price); }
  }

  Array.prototype.forEach.call(document.querySelectorAll('.mg-op'), function (b) {
    b.onclick = function () {
      st.op = b.getAttribute('data-op'); setCat(catList()[0] || null);
      document.getElementById('mg').setAttribute('data-op', st.op);
      Array.prototype.forEach.call(document.querySelectorAll('.mg-op'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      renderAll();
    };
  });

  phone.addEventListener('input', function () {
    var d = phone.value.replace(/\D/g, ''); if (d.indexOf('258') === 0 && d.length > 9) d = d.slice(3);
    st.digits = d.slice(0, 9); phone.value = fmt(st.digits); update();
  });

  cta.addEventListener('click', function () {
    if (cta.disabled) return;
    var t = 'Olá KIRA TOP UP! Quero um pacote.\n\nRede: ' + D.operators[st.op].name + '\nPacote: ' + st.pkg.name + (VAL[st.pkg.period] ? ' (' + st.pkg.period + ')' : '') + '\nInclui: ' + parts(st.pkg).join(' + ') + '\nPreço: ' + money(st.pkg.price) + '\nNúmero: +258 ' + fmt(st.digits) + '\n\nConfirmem a disponibilidade e as instruções de pagamento, por favor.';
    window.location.href = 'https://wa.me/' + D.whatsapp + '?text=' + encodeURIComponent(t);
  });

  $('demo').hidden = !D.demo;
  renderAll();
})();
