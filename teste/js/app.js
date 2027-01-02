/* capa que falha: tenta a original, repete uma vez e depois mostra o emoji (sem código inline, por causa da CSP) */
document.addEventListener('error',function(e){
var i=e.target;
if(!i||i.tagName!=='IMG'||!i.hasAttribute('data-capa'))return;
var o=i.getAttribute('data-original');
if(o){i.removeAttribute('data-original');i.src=o;}
else if(!i.getAttribute('data-t')){i.setAttribute('data-t',1);setTimeout(function(){i.src=i.src;},1500);}
else{i.style.display='none';if(i.nextElementSibling)i.nextElementSibling.hidden=false;}
},true);
/* KIRA TOP UP — lógica principal: catálogo, pesquisa, checkout, pedidos, tema */
(function(){
'use strict';
var GAMES=window.KIRA_GAMES;
var STORE_ORDERS='teste_kira_orders_v1';
var STORE_THEME='teste_kira_theme_v1';
var STORE_VIEW='teste_kira_view_v1';
var WHATSAPP_NUMBER='258878329226'; // número do WhatsApp (código do país 258 + número, sem + nem espaços)
var PAYMENT={ // dados para receber o pagamento (preenche: num = número, name = nome do titular)
mpesa:{num:'',name:''},
emola:{num:'871603029',name:'CENILDO CÉSAR'}
};
var STATUS=['Enviado ao WhatsApp','Pendente','Pago','Entregue','Cancelado'];
function $(s,r){return (r||document).querySelector(s);}
function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));}
function fmtMZN(n){return n.toLocaleString('pt-MZ')+' MT';}
function hasPrice(g){return g.packs.some(function(p){return p.p>0;});}
function waLink(o){
var pay=o.pay==='mpesa'?'M-Pesa':'e-Mola';
var msg='*TESTE: não é um pedido real, não há pagamento.*\n\n'
+'Olá KIRA TOP UP! Quero confirmar o meu pedido:\n\n'
+'🧾 Código: '+o.code+'\n'
+'🎮 Jogo: '+o.game+'\n'
+'📦 Pacote: '+o.pack+'\n'
+(o.card?'📱 WhatsApp do cliente: ':o.riot?'🆔 Riot ID: ':'🆔 ID do jogador: ')+o.playerId+(o.zoneId?' (Zona: '+o.zoneId+')':'')+'\n'
+'💳 Pagamento: '+pay+'\n'
+'💰 Total: '+fmtMZN(o.total)+'\n\n'
+'*FIM DO TESTE*';
var base=WHATSAPP_NUMBER?('https://wa.me/'+String(WHATSAPP_NUMBER).replace(/\D/g,'')):'https://wa.me/';
return base+'?text='+encodeURIComponent(msg);
}
function loadOrders(){
if(window.KiraStorage&&KiraStorage.getArray)return KiraStorage.getArray(STORE_ORDERS);
try{var value=JSON.parse(localStorage.getItem(STORE_ORDERS)||'[]');return Array.isArray(value)?value:[];}catch(e){return [];}
}
function saveOrders(a){
if(window.KiraStorage&&KiraStorage.write)return KiraStorage.write(STORE_ORDERS,a);
try{localStorage.setItem(STORE_ORDERS,JSON.stringify(a));return true;}catch(e){console.warn('Histórico local:',e);return false;}
}
function packLabel(g,p){
if(p.label)return p.label;
if(g.cat==='passes')return 'Passe';
return p.d+' 💎';
}
function packVisual(g){
var emoji = '<span style="font-size:clamp(32px,10vw,48px);z-index:1;position:relative">'+g.emoji+'</span>';
if(g.img){
// se a capa nova falhar, volta à capa original
var reserva = g.imgOriginal ? ' data-original="'+g.imgOriginal+'"' : '';
return '<img src="'+g.img+'"'+reserva+' alt="" loading="lazy" decoding="async" style="position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;z-index:2" data-capa="1">' + emoji.replace('<span ','<span hidden ');
}
return emoji;
}
var themeBtn=$('#theme-btn');
function applyTheme(t){
if(t==='light'){document.documentElement.setAttribute('data-theme','light');}
else if(t==='dark'){document.documentElement.setAttribute('data-theme','dark');}
else{document.documentElement.removeAttribute('data-theme');}
}
applyTheme('dark');
if(themeBtn){
themeBtn.addEventListener('click',function(){
var cur=document.documentElement.getAttribute('data-theme');
var isLight=cur==='light'||(!cur&&window.matchMedia('(prefers-color-scheme: light)').matches);
var next=isLight?'dark':'light';
applyTheme(next);
if(window.KiraStorage&&KiraStorage.write)KiraStorage.write(STORE_THEME,next);
else{try{localStorage.setItem(STORE_THEME,next);}catch(e){console.warn('Tema local:',e);}}
});
}
document.querySelectorAll('[data-go]').forEach(function(b){b.addEventListener('click',function(){showView(b.getAttribute('data-go'));var t=b.getAttribute('data-anchor');var e=t&&document.getElementById(t);if(e&&e.tagName==='DETAILS')e.open=true;if(e)e.scrollIntoView({behavior:'smooth'});});});
function showView(name){
var views=$$('.view');
var found=false;
views.forEach(function(v){
var isTarget=v.getAttribute('data-view')===name;
v.classList.toggle('on',isTarget);
if(isTarget)found=true;
});
if(!found){
views.forEach(function(v){v.classList.toggle('on',v.getAttribute('data-view')==='inicio');});
name='inicio';
}
$$('nav.bot button').forEach(function(b){
var isActive=b.getAttribute('data-nav')===name;
b.classList.toggle('on',isActive);
if(isActive)b.setAttribute('aria-current','page');
else b.removeAttribute('aria-current');
});
$$('nav.top button').forEach(function(b){
b.classList.toggle('on',b.getAttribute('data-top')===name);
});
window.scrollTo({top:0,behavior:'smooth'});
if(window.KiraStorage&&KiraStorage.write)KiraStorage.write(STORE_VIEW,name);
else{try{localStorage.setItem(STORE_VIEW,name);}catch(e){}}
if(name==='pedidos')refreshStatus();
}
$$('nav.bot button').forEach(function(b){b.addEventListener('click',function(){showView(b.getAttribute('data-nav'));});});
$$('nav.top button').forEach(function(b){b.addEventListener('click',function(){showView(b.getAttribute('data-top'));});});
$$('[data-goto]').forEach(function(b){b.addEventListener('click',function(){showView(b.getAttribute('data-goto'));});});
var initialView='inicio'; // abre sempre em Explorar
showView(initialView);
function renderFFQuick(){
var ffPacksEl=$('#ff-packs');
if(!ffPacksEl)return;
var ff=GAMES.filter(function(g){return g.id==='ff';})[0];
if(!ff)return;
ffPacksEl.innerHTML=ff.packs.map(function(p,i){
return '<button class="pack-tile" data-ff="'+i+'"><b>'+p.d+' 💎</b><span class="pack-tile__price">'+fmtMZN(p.p)+'</span></button>';
}).join('');
}
renderFFQuick();
var ffPacksContainer=$('#ff-packs');
if(ffPacksContainer){
ffPacksContainer.addEventListener('click',function(e){
var b=e.target.closest('[data-ff]');if(!b)return;
openSheet('ff',+b.getAttribute('data-ff'));
});
}
var fadeIO=('IntersectionObserver' in window)?new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');fadeIO.unobserve(e.target);}});},{threshold:0.1}):null;
function observeFade(){[].forEach.call(document.querySelectorAll('.card-fade:not(.in)'),function(c){if(fadeIO)fadeIO.observe(c);else c.classList.add('in');});
// telemóveis fracos: se o observador falhar, os cartões aparecem na mesma
setTimeout(function(){[].forEach.call(document.querySelectorAll('.card-fade:not(.in)'),function(c){c.classList.add('in');});},2500);}
function renderFeatured(){
var el=$('#featured-games');
if(!el)return;
var lista=GAMES.filter(function(g){return g.id!=='ff'&&g.id!=='ff-ass'&&g.id!=='ff-pass'&&hasPrice(g);});
var novos=lista.filter(function(g){return g.tag==='Novo'&&!g.soon;});
function carta(g){
var v=g.packs.map(function(p){return p.p;}).filter(function(p){return p>0;});
var m=v.length?Math.min.apply(null,v):0;
return '<button type="button" class="featured-card" data-featured="'+esc(g.id)+'"><div class="im" style="background:linear-gradient(135deg,'+g.color+'55,#000)">'+packVisual(g)+'</div><div class="bd"><h3>'+esc(g.name)+'</h3><small>'+(m>0?'Desde '+fmtMZN(m):'A confirmar')+'</small></div></button>';
}
function fila(nome,l,todos){
if(!l.length)return '';
return '<section class="fil" aria-label="'+esc(nome)+'"><div class="fil-h"><h2 class="fil-t">'+esc(nome)+'</h2>'+(todos?'<button type="button" class="fil-all" data-goto="jogos">Ver todos</button>':'')+'</div><div class="fil-track">'+l.map(carta).join('')+'</div></section>';
}
el.innerHTML=fila('Jogos',lista,true)+fila('Novos',novos,false);
el.addEventListener('click',function(e){
var t=e.target.closest('[data-goto]');if(t){showView(t.getAttribute('data-goto'));return;}
var b=e.target.closest('[data-featured]');if(!b)return;
openSheet(b.getAttribute('data-featured'));
});
}
renderFeatured();
var gamesEl=$('#games'),countEl=$('#count'),noresEl=$('#nores');
var currentCat='all',currentQ='';
// fileiras horizontais: a secção vem da base (section); se vazia, vem da categoria
var SEC_CAT={battle:'Battle Royale',moba:'MOBA',passes:'Passes',assinatura:'Assinaturas',cartoes:'Cartões e vales'};
var SEC_ORD=['Novos','Battle Royale','MOBA','Passes','Assinaturas','Cartões e vales'];
function linhasHtml(list,cardHtml){
var grupos={},ordem=[];
function pôr(nome,g,cat){if(!grupos[nome]){grupos[nome]={cat:cat,jogos:[]};ordem.push(nome);}grupos[nome].jogos.push(g);}
list.forEach(function(g){
if(g.tag==='Novo'&&!g.soon)pôr('Novos',g,'');
pôr(g.sec||SEC_CAT[g.cat]||'Mais jogos',g,g.sec?'':g.cat);
});
ordem.sort(function(a,b){var i=SEC_ORD.indexOf(a),j=SEC_ORD.indexOf(b);return (i<0?99:i)-(j<0?99:j);});
return ordem.map(function(nome,k){
var gr=grupos[nome];
var todos=gr.cat&&document.querySelector('#cats button[data-cat="'+gr.cat+'"]')?'<button type="button" class="fil-all" data-cat="'+esc(gr.cat)+'">Ver todos</button>':'';
return '<section class="fil" aria-label="'+esc(nome)+'"><div class="fil-h"><h2 class="fil-t">'+esc(nome)+'</h2>'+todos+'</div>'
+'<div class="fil-box"><button type="button" class="fil-nav prev" aria-label="Anterior" hidden>‹</button>'
+'<div class="fil-track" tabindex="-1">'+gr.jogos.map(cardHtml).join('')+'</div>'
+'<button type="button" class="fil-nav next" aria-label="Seguinte">›</button></div></section>';
}).join('');
}
if(gamesEl)gamesEl.addEventListener('click',function(e){
var t=e.target.closest('.fil-all');
if(t){var c=document.querySelector('#cats button[data-cat="'+t.getAttribute('data-cat')+'"]');if(c)c.click();return;}
var n=e.target.closest('.fil-nav');
if(n){var tr=n.parentNode.querySelector('.fil-track');var calmo=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
tr.scrollBy({left:(n.classList.contains('prev')?-1:1)*tr.clientWidth*.85,behavior:calmo?'auto':'smooth'});}
});
if(gamesEl)gamesEl.addEventListener('scroll',function(e){
var tr=e.target;if(!tr.classList||!tr.classList.contains('fil-track'))return;
var box=tr.parentNode,p=box.querySelector('.prev'),n=box.querySelector('.next');
p.hidden=tr.scrollLeft<8;n.hidden=tr.scrollLeft+tr.clientWidth>=tr.scrollWidth-8;
},true);
function renderGames(){
if(!gamesEl)return;
var q=currentQ.trim().toLowerCase();
var list=GAMES.filter(function(g){
return (hasPrice(g)||g.soon)&&(currentCat==='all'||g.cat===currentCat)&&(!q||g.name.toLowerCase().indexOf(q)!==-1);
});
if(countEl)countEl.textContent=list.length+' '+(list.length===1?'produto':'produtos');
if(noresEl)noresEl.hidden=list.length>0;
var rows=!q&&list.length>0; // filas; grelha só na pesquisa
var cardHtml=function(g){
var validP = g.packs.map(function(p){return p.p;}).filter(function(p){return p > 0;});
var min = validP.length ? Math.min.apply(null, validP) : 0;
var priceText = g.soon ? 'Em breve' : min > 0 ? 'Desde ' + fmtMZN(min) : 'A confirmar';
var tag = g.tag || '';
return '<button class="pc" data-id="'+esc(g.id)+'" aria-label="Abrir '+esc(g.name)+'">'
+'<div class="im" style="background:linear-gradient(135deg,'+g.color+'55,#000)">'+packVisual(g)+'</div>'
+'<div class="bd"><small>'+(g.tag?esc(g.tag):tag)+'</small><h3>'+esc(g.name)+'</h3>'
+'<div class="go">'+priceText+'</div></div></button>';
};
if(rows){gamesEl.className='rows';gamesEl.innerHTML=linhasHtml(list,cardHtml);}else{gamesEl.className='grid';gamesEl.innerHTML=list.map(cardHtml).join('');}
gamesEl.classList.add('pronto');
observeFade();
}
window.kiraAbrirJogo=function(id){openSheet(id);};
(function(){
var hq=$('#hq'),res=$('#hq-res');
if(!hq||!res)return;
function norm(t){return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
function fechar(){res.hidden=true;res.textContent='';}
function mostrar(){
var q=norm(hq.value.trim());
if(!q){fechar();return;}
var l=GAMES.filter(function(g){return norm(g.name).indexOf(q)!==-1&&(hasPrice(g)||g.soon);}).slice(0,6);
res.textContent='';
if(!l.length){var p=document.createElement('p');p.textContent='Nenhum jogo encontrado.';res.appendChild(p);res.hidden=false;return;}
l.forEach(function(g){
var min=Math.min.apply(null,g.packs.map(function(p){return p.p;}).filter(function(p){return p>0;}).concat([Infinity]));
var b=document.createElement('button');b.type='button';b.setAttribute('data-id',g.id);
var a=document.createElement('b');a.textContent=g.name;a.style.fontWeight='600';
var c=document.createElement('span');c.textContent=g.soon?'Em breve':(min<Infinity?'Desde '+fmtMZN(min):'');
if(g.soon)b.disabled=true;
b.appendChild(a);b.appendChild(c);res.appendChild(b);
});
res.hidden=false;
}
hq.addEventListener('input',mostrar);
hq.addEventListener('keydown',function(e){
if(e.key==='Escape'){fechar();hq.blur();}
if(e.key==='Enter'){var b=res.querySelector('button:not(:disabled)');if(b)b.click();}
});
res.addEventListener('click',function(e){
var b=e.target.closest('button[data-id]');if(!b||b.disabled)return;
openSheet(b.getAttribute('data-id'));fechar();hq.value='';
});
document.addEventListener('click',function(e){if(!e.target.closest('#hero-search'))fechar();});
})();
var qInput=$('#q');
if(qInput)qInput.addEventListener('input',function(e){currentQ=e.target.value;renderGames();});
var catsEl=$('#cats');
if(catsEl){
catsEl.addEventListener('click',function(e){
var b=e.target.closest('button[data-cat]');if(!b)return;
$$('#cats button').forEach(function(x){x.classList.toggle('on',x===b);x.setAttribute('aria-selected',x===b?'true':'false');});
currentCat=b.getAttribute('data-cat');renderGames();
});
}
var sh=$('#sh'),shTitle=$('#sh-title'),shSub=$('#sh-sub'),shImg=$('#sh-img');
var shPacks=$('#sh-packs'),shId=$('#sh-id'),shHint=$('#sh-hint');
var shNext=$('#sh-next'),shBack=$('#sh-back'),shPay=$('#sh-pay');
var sumPack=$('#sum-pack'),sumId=$('#sum-id'),sumTotal=$('#sum-total');
var pgDots=$$('#sh-pg i');
var state={game:null,pack:null,playerId:'',zoneId:'',pay:null,step:1};
var shReturnFocus=null;
function ffIdOk(v){return window.KiraValidation?KiraValidation.ffIdOk(v):false;}
function idOk(){return window.KiraValidation?KiraValidation.idOk(state.game,state.playerId,state.zoneId):false;}
function rotuloContinuar(){return state.pack?'Continuar, '+fmtMZN(state.pack.p):'Continuar';}
function showStep(n){
state.step=n;
var tb=$('#turnstile-box');if(tb)tb.classList.toggle('espera',n!==3);
$$('[data-step]').forEach(function(el){el.hidden=el.getAttribute('data-step')!==String(n);});
pgDots.forEach(function(d,i){d.classList.toggle('on',i<=n-1);});
}
function copiarTexto(t){
function antigo(){
var a=document.createElement('textarea');a.value=t;a.setAttribute('readonly','');a.style.cssText='position:fixed;opacity:0';
document.body.appendChild(a);a.select();
var ok=false;try{ok=document.execCommand('copy');}catch(e){}
a.remove();
return ok?Promise.resolve():Promise.reject();
}
if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(t).catch(antigo);
return antigo();
}
function botaoCopiar(num,nome){
var b=document.createElement('button');
b.type='button';b.className='copiar';b.textContent='Copiar';b.setAttribute('aria-label',nome||'Copiar número');
b.addEventListener('click',function(){
copiarTexto(num).then(function(){b.textContent='Copiado ✓';},function(){b.textContent='Não copiou';})
.then(function(){clearTimeout(b._t);b._t=setTimeout(function(){b.textContent='Copiar';},2500);});
});
return b;
}
function showPayInfo(){
var el=$('#sh-payinfo');if(!el||!state.pay)return;
if($('#sh-pagar').firstChild){if(window.KiraPay)KiraPay.metodo(state.pay);return;}
var c=PAYMENT[state.pay]||{};
var label=state.pay==='mpesa'?'M-Pesa':'e-Mola';
var n=$('#sh-num');
n.hidden=!(window.KiraPay&&KiraPay.on);
n.placeholder=state.pay==='mpesa'?'Número M-Pesa (84 ou 85)':'Número e-Mola (86 ou 87)';
$('#sh-numerro').hidden=true;
if(window.KiraPay&&KiraPay.on){
el.hidden=true;return;
}else if(c.num){
el.innerHTML='Envia <b>'+fmtMZN(state.pack.p)+'</b> por <span style="white-space:nowrap">'+label+'</span> para <b>'+c.num+'</b>'+(c.name?' ('+c.name+')':'')+'.';
el.appendChild(document.createTextNode(' '));el.appendChild(botaoCopiar(c.num));
}else{
el.textContent='Depois de confirmares, enviamos no WhatsApp o número para pagares por '+label+'.';
}
el.hidden=false;
}
function textosId(game){
var c=game&&game.card,r=game&&game.riot,l=$('#sh-idlbl');
if(l)l.textContent=r?'Riot ID':c?'O teu número de WhatsApp':'ID do jogador';
if(shId){shId.placeholder=r?'Ex.: Kira#1234':c?'Ex.: 841234567':'Ex.: 123456789';shId.setAttribute('inputmode',r?'text':'numeric');}
if(shHint){shHint.className='hint';shHint.textContent=r?'Escreve o nome e o # com os números. Aparece no Valorant, em Perfil.':c?'Enviamos o código para este número, depois do pagamento.':'Introduz o ID público do teu perfil.';}
}
function resetState(game){
state={game:game,pack:null,playerId:'',zoneId:'',pay:null,step:1};
showStep(1);
if(shBack)shBack.hidden=true;
if(shNext){shNext.disabled=true;shNext.textContent='Continuar';}
if(shId)shId.value='';
var pi=$('#sh-payinfo');if(pi)pi.hidden=true;
var zw=$('#sh-zone-wrap'),zi=$('#sh-zone');if(zi)zi.value='';if(zw)zw.hidden=!(game&&game.zone);
textosId(game);
$$('#sh-pay .po').forEach(function(x){x.classList.remove('sel');});
$$('#sh-pay .po').forEach(function(x){x.setAttribute('aria-pressed','false');});
}
function limparPagamento(){
var c=$('#sh-pagar');if(c)c.textContent='';
var n=$('#sh-num');if(n)n.hidden=true;
var e=$('#sh-numerro');if(e)e.hidden=true;
shNext.parentNode.hidden=false;shPay.classList.remove('parado');
}
function pagarNaFolha(order){
EM_PAG[order.code]=true;renderOrders();
$('#sh-num').hidden=true;$('#sh-payinfo').hidden=true;shNext.parentNode.hidden=true;shPay.classList.add('parado');
shBack.disabled=false;
KiraPay.abrir(order,waLink(order),{dentro:$('#sh-pagar'),numero:state.num,ocupado:function(s){shPay.classList.toggle('parado',s);}});
}
function openSheet(gameId,preselect){
limparPagamento();
var g=GAMES.filter(function(x){return x.id===gameId;})[0];
if(!g||!sh||g.soon)return;
shReturnFocus=document.activeElement;
shTitle.textContent=g.name;
shSub.textContent=g.packs.length+' pacotes disponíveis'+(/^ff(-|$)/.test(g.id)?' · Região MENA':'');
if(shImg){
shImg.style.background='linear-gradient(135deg,'+g.color+'66,#000)';
shImg.innerHTML=packVisual(g);
}
resetState(g);
shPacks.innerHTML=g.packs.map(function(p,i){
return '<button class="po" data-i="'+i+'" aria-pressed="false"><span>'+esc(packLabel(g,p))+'</span><b>'+fmtMZN(p.p)+'</b></button>';
}).join('');
if(typeof preselect==='number'){
var target=shPacks.querySelector('[data-i="'+preselect+'"]');
if(target){
target.classList.add('sel');
target.setAttribute('aria-pressed','true');
state.pack=g.packs[preselect];
shNext.disabled=false;
shNext.textContent=rotuloContinuar();
}
}
sh.classList.add('on');
document.body.style.overflow='hidden';
if(shClose)shClose.focus();
}
function closeSheet(){
if(!sh)return;
if($('#sh-pagar').firstChild&&window.KiraPay)KiraPay.fechar();
limparPagamento();
sh.classList.remove('on');
document.body.style.overflow='';
var target=shReturnFocus;
shReturnFocus=null;
if(target&&document.contains(target))target.focus();
}
if(gamesEl){
gamesEl.addEventListener('click',function(e){
var b=e.target.closest('.pc');if(!b)return;
openSheet(b.getAttribute('data-id'));
});
}
var shClose=$('#sh-close');
if(shClose)shClose.addEventListener('click',closeSheet);
if(sh)sh.addEventListener('click',function(e){if(e.target===sh)closeSheet();});
document.addEventListener('keydown',function(e){
if(!sh||!sh.classList.contains('on'))return;
if(e.key==='Escape'){e.preventDefault();closeSheet();return;}
if(e.key!=='Tab')return;
var focusable=$$('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])',sh)
.filter(function(el){return !el.closest('[hidden]')&&el.getClientRects().length>0;});
if(!focusable.length){e.preventDefault();if(shClose)shClose.focus();return;}
var first=focusable[0],last=focusable[focusable.length-1];
if(e.shiftKey&&(document.activeElement===first||!sh.contains(document.activeElement))){e.preventDefault();last.focus();}
else if(!e.shiftKey&&(document.activeElement===last||!sh.contains(document.activeElement))){e.preventDefault();first.focus();}
});
if(shPacks){
shPacks.addEventListener('click',function(e){
var b=e.target.closest('.po');if(!b)return;
$$('#sh-packs .po').forEach(function(x){x.classList.toggle('sel',x===b);});
$$('#sh-packs .po').forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false');});
state.pack=state.game.packs[+b.getAttribute('data-i')];
shNext.textContent=rotuloContinuar();
if(state.pack.img&&shImg)shImg.innerHTML=packVisual({emoji:state.game.emoji,img:state.pack.img});
shNext.disabled=false;
});
}
if(shId){
shId.addEventListener('input',function(){
var rg=state.game&&state.game.riot,v=rg?shId.value.replace(/^\s+/,'').slice(0,22):shId.value.replace(/\D/g,'').slice(0,12);
shId.value=v;
state.playerId=v;
if(!idOk()){textosId(state.game);}
else{shHint.className='hint o';shHint.textContent=rg?'Riot ID válido.':state.game&&state.game.card?'Número válido.':'ID válido.';}
shNext.disabled=!idOk();
});
}
var shZone=$('#sh-zone');
if(shZone){
shZone.addEventListener('input',function(){
var v=shZone.value.replace(/\D/g,'').slice(0,6);
shZone.value=v;state.zoneId=v;
shNext.disabled=!idOk();
});
}
if(shPay){
shPay.addEventListener('click',function(e){
var b=e.target.closest('.po');if(!b)return;
$$('#sh-pay .po').forEach(function(x){x.classList.toggle('sel',x===b);});
$$('#sh-pay .po').forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false');});
state.pay=b.getAttribute('data-pay');
showPayInfo();
if(!$('#sh-pagar').firstChild)shNext.disabled=false;
});
}
if(shNext){
shNext.addEventListener('click',function(){
if(state.step===1){
if(!state.pack)return;
showStep(2);
shBack.hidden=false;
shNext.disabled=!idOk();
shId.focus();
} else if(state.step===2){
if(!idOk())return;
showStep(3);
sumPack.textContent=packLabel(state.game,state.pack);
$('#sum-game').textContent=state.game.name;
sumId.textContent=state.playerId+(state.zoneId?' ('+state.zoneId+')':'');
sumTotal.textContent=fmtMZN(state.pack.p);
shNext.textContent=window.KiraPay&&KiraPay.on?'Confirmar e pagar':'Confirmar e abrir WhatsApp';
shNext.disabled=true;
var paymentChoice=shPay.querySelector('.po');
if(paymentChoice)paymentChoice.focus();
} else {
if(!state.pay)return;
if(window.KiraPay&&KiraPay.on){
if(!KiraPay.numeroOk(state.pay,$('#sh-num').value)){var ne=$('#sh-numerro');ne.textContent='Número errado. '+(state.pay==='mpesa'?'M-Pesa começa em 84 ou 85.':'e-Mola começa em 86 ou 87.');ne.hidden=false;$('#sh-num').focus();return;}
state.num=KiraPay.limpo($('#sh-num').value);$('#sh-numerro').hidden=true;
}
  var game=state.game,pack=state.pack;
var order={
game:game.name,
pack:packLabel(game,pack),
playerId:state.playerId,
card:!!game.card,
riot:!!game.riot,
zoneId:state.zoneId,
pay:state.pay,
total:pack.p,
status:window.KiraValidation?KiraValidation.initialPendingStatus:1,
createdAt:Date.now()
};
shNext.disabled=true;
shBack.disabled=true;
shNext.textContent='A registar o pedido...';
function withTimeout(p){
return Promise.race([p,new Promise(function(_,rej){setTimeout(function(){rej(new Error('timeout'));},15000);})]);
}
function fail(e){
if(window.turnstile)window.turnstile.reset();
shNext.disabled=false;
shBack.disabled=false;
shNext.textContent='Tentar novamente';
alert(e&&e.code==='TESTE'?'Isto é um teste: nada foi gravado.':e&&e.code==='LIMITE'?'Já tens 3 pedidos pendentes com este ID. Fala connosco pelo WhatsApp ou tenta mais tarde.':'Não foi possível registar o pedido. Verifica a ligação e tenta novamente. Nada foi enviado.');
}
var tk=(window.turnstile&&window.turnstile.getResponse())||'';
if(!tk){shNext.disabled=false;shBack.disabled=false;shNext.textContent='Tentar novamente';alert('A verificação de segurança ainda não terminou. Espera uns segundos e tenta novamente. Se aparecer uma caixa, toca nela.');return;}
if(!window.db){fail();return;}
withTimeout(window.db.from('games').select('id').eq('slug',game.id).single())
.then(function(r){
if(r.error)throw r.error;
return withTimeout(window.db.from('products').select('id,name').eq('game_id',r.data.id).eq('is_active',true));
})
.then(function(r){
if(r.error)throw r.error;
var found=r.data.filter(function(x){if(pack.pid)return x.id===pack.pid;return pack.label?x.name===pack.label:x.name.indexOf(pack.d+' ')===0;})[0];
if(!found)throw new Error('Pacote nao encontrado');
return withTimeout(fetch('https://tgvyfodlmjheblzkeczx.supabase.co/functions/v1/create-order-secure',{method:'POST',headers:{'Content-Type':'application/json',apikey:SUPABASE_KEY},body:JSON.stringify({turnstileToken:tk,productId:found.id,playerId:order.playerId,zoneId:order.zoneId||null,payment:order.pay})}).then(function(res){return res.json().then(function(j){return res.ok?{data:j,error:null}:{data:null,error:Object.assign(new Error(j.error||'erro'),{code:j.code})};});}));
})
.then(function(r){
if(r.error)throw r.error;
if(!r.data||!r.data.order_code)throw new Error('Sem codigo do servidor');
return r.data;
})
.then(function(data){
order.code=data.order_code;
order.token=data.tracking_token||null;
order.total=Number(data.price_mt);
if(window.turnstile)window.turnstile.reset();
shBack.disabled=false;
var arr=loadOrders();
arr.unshift(order);
if(!saveOrders(arr))alert('O pedido de teste não foi guardado neste dispositivo.');
if(window.KiraPay&&KiraPay.on&&order.token){pagarNaFolha(order);}
else{closeSheet();renderOrders();showView('pedidos');window.location.href=waLink(order);}
},function(e){
console.warn('Supabase:',e);
if(e&&e.code==='TESTE'&&window.KiraPay){
order.code='KT-TESTE';order.token='teste';
shNext.disabled=false;shBack.disabled=false;
var lista=loadOrders();lista.unshift(order);
if(!saveOrders(lista))alert('O pedido de teste não foi guardado neste dispositivo.');
pagarNaFolha(order);return;
}
fail(e);
});
}
});
}
var shNum=$('#sh-num');if(shNum)shNum.addEventListener('input',function(){$('#sh-numerro').hidden=true;});
if(shBack){
shBack.addEventListener('click',function(){
if(state.step===2){
showStep(1);
shBack.hidden=true;
shNext.textContent=rotuloContinuar();
shNext.disabled=!state.pack;
var selectedPack=shPacks.querySelector('.po.sel');
if(selectedPack)selectedPack.focus();
} else if(state.step===3){
showStep(2);
shNext.textContent='Continuar';
shNext.disabled=!idOk();
shId.focus();
}
});
}
// KIRA: ler o estado dos pedidos no Supabase
function refreshStatus(){
if(!window.db)return;
var INDEX={pendente:1,pago:2,entregue:3,cancelado:4};
loadOrders().slice(0,20).forEach(function(o){
if(!/^KT-/.test(o.code||''))return;
(o.token?window.db.rpc('track_order_token',{p_token:o.token}):window.db.rpc('track_order',{code:o.code})).then(function(r){
if(r.error){console.warn('Supabase:',r.error);return;}
var row=r.data&&r.data[0];
if(!row||!INDEX[row.status])return;
var arr=loadOrders(),changed=false;
arr.forEach(function(x){if(x.code===o.code&&x.status!==INDEX[row.status]){x.status=INDEX[row.status];changed=true;}});
if(changed){saveOrders(arr);renderOrders();}
},function(e){console.warn('Supabase:',e);});
});
}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
var EM_PAG={};// pedidos a meio do pagamento online: só entram na lista depois de pagos ou ao fechar a janela
function renderOrders(){
var el=$('#orders');
if(!el)return;
var arr=loadOrders().filter(function(o){return !EM_PAG[o.code];});
if(!arr.length){
el.innerHTML='<div class="empty">Ainda não tens pedidos. Escolhe um jogo para começar.</div>';
return;
}
el.innerHTML=arr.map(function(o){
var payLabel=o.pay==='mpesa'?'M-Pesa':'e-Mola';
var stLabel=STATUS[o.status]||'—';
return '<article class="ord">'
+'<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:6px">'
+'<span data-codigo="'+esc(o.code)+'" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b>'+esc(o.code)+'</b></span><span class="st s'+esc(o.status)+'">'+esc(stLabel)+'</span></div>'
+'<div class="ord-l1"><b>'+esc(o.pack)+'</b><span class="ord-tot">'+fmtMZN(o.total)+'</span></div>'
+'<div class="ord-l2">'+esc(o.game)+' · ID '+esc(o.playerId)+(o.zoneId?' ('+esc(o.zoneId)+')':'')+' · '+payLabel+'</div>'
+(function(){
var aberto=o.status===0||o.status===1;
var pagar=window.KiraPay&&KiraPay.on&&o.token&&aberto;
return (aberto&&!pagar?'<p class="passo ord-nota">📷 Envia a foto do comprovativo no WhatsApp.</p>':'')
+'<div class="ord-acts">'
+(pagar?'<button class="btn" data-pagar="'+esc(o.code)+'">Pagar agora</button>':'')
+'<a class="btn wa'+(pagar?' sec':'')+'" href="'+esc(waLink(o))+'" target="_blank" rel="noopener">'+(pagar?'WhatsApp':'Enviar no WhatsApp')+'</a>'
+'<button class="ord-del" data-del="'+esc(o.code)+'" aria-label="Apagar pedido '+esc(o.code)+'">Apagar</button>'
+'</div>';
})()
+'</article>';
}).join('')+'<div class="ord-hist"><button class="ord-del" id="clear-orders">Apagar histórico</button></div>';
$$('#orders [data-codigo]').forEach(function(x){x.appendChild(botaoCopiar(x.getAttribute('data-codigo'),'Copiar código do pedido'));});
}
document.addEventListener('kirapay',renderOrders);
document.addEventListener('kirapay-pago',function(ev){var c=ev.detail&&ev.detail.code;if(c){delete EM_PAG[c];renderOrders();showView('pedidos');}refreshStatus();});
document.addEventListener('kirapay-fechou',function(ev){var c=ev.detail&&ev.detail.code;if(c&&EM_PAG[c]){delete EM_PAG[c];renderOrders();showView('pedidos');}});
var ordersEl=$('#orders');
if(ordersEl){
ordersEl.addEventListener('click',function(e){
var pg=e.target.closest('[data-pagar]');
if(pg){
var po=loadOrders().filter(function(o){return o.code===pg.getAttribute('data-pagar');})[0];
if(po&&window.KiraPay)KiraPay.abrir(po,waLink(po));
return;
}
var d=e.target.closest('[data-del]');
if(d){
if(confirm('Apagar este pedido do histórico? Isto só apaga neste dispositivo.')){
var code=d.getAttribute('data-del');
saveOrders(loadOrders().filter(function(o){return o.code!==code;}));
renderOrders();
}
return;
}
if(e.target.closest('#clear-orders')){
if(confirm('Apagar todo o histórico de pedidos? Isto só apaga neste dispositivo.')){saveOrders([]);renderOrders();}
}
});
}
 // KIRA: ler preços e pacotes do Supabase
function avisoReserva(mostrar){
$$('.kira-reserva').forEach(function(el){el.style.display='none';});
}
// a ordem e o número de cada pacote vêm da base de dados; do site vêm só as imagens e os textos
function juntarPacotes(locais,linhas){
var livres=locais.slice();
return linhas.map(function(x){
var base=null;
for(var i=0;i<livres.length;i++){
var l=livres[i];
if(l.label?x.name===l.label:(x.name===l.d+' Diamantes'||x.name===l.d+' CP')){base=livres.splice(i,1)[0];break;}
}
var extra={p:Number(x.price_mt),pid:x.id};
if(base)return Object.assign({},base,extra);
return Object.assign({d:parseInt(x.name,10)||0,label:x.name},extra);
});
}
function syncCatalog(){
if(!window.db){avisoReserva(true);return;}
var espera=setTimeout(function(){avisoReserva(true);},10000);
function falhou(){clearTimeout(espera);avisoReserva(true);}
Promise.all([
window.db.from('games').select('id,slug,name,category,image_url,description,sort_order,coming_soon,section').eq('is_active',true),
window.db.from('products').select('id,game_id,name,price_mt,is_active,sort_order').order('sort_order').order('id')
]).then(function(res){
if(res[0].error||res[1].error){console.warn('Supabase:',res[0].error||res[1].error);falhou();return;}
var dbGames=res[0].data||[],dbProducts=res[1].data||[];
if(!dbGames.length||!dbProducts.length){falhou();return;}
var novos=[];
GAMES.forEach(function(g){
var dg=dbGames.filter(function(x){return x.slug===g.id;})[0];
if(!dg)return;
var rest=dbProducts.filter(function(x){return x.game_id===dg.id&&x.is_active!==false&&Number(x.price_mt)>0;});
var packs=juntarPacotes(g.packs,rest);
var novo=Object.assign({},g,{name:dg.name,cat:dg.category||g.cat,packs:packs,ord:dg.sort_order||0,soon:!!dg.coming_soon,desc:dg.description||'',sec:dg.section||''});
if(/^capas\/[a-z0-9-]+\.(webp|jpg|png)$/.test(dg.image_url||'')){novo.imgOriginal=g.img;novo.img=window.SUPABASE_URL+'/storage/v1/object/public/imagens/'+dg.image_url;}
if(packs.length||novo.soon)novos.push(novo);
});
// jogos que existem só na base (adicionados no painel): aparecem sem mexer no código
dbGames.forEach(function(dg){
if(GAMES.some(function(g){return g.id===dg.slug;}))return;
var rest=dbProducts.filter(function(x){return x.game_id===dg.id&&x.is_active!==false&&Number(x.price_mt)>0;});
var soon=!!dg.coming_soon;
if(!rest.length&&!soon)return;
var img=/^capas\/[a-z0-9-]+\.(webp|jpg|png)$/.test(dg.image_url||'')?window.SUPABASE_URL+'/storage/v1/object/public/imagens/'+dg.image_url:'';
novos.push({id:dg.slug,name:dg.name,cat:dg.category||'outros',tag:soon?'Em breve':'Novo',emoji:'🎮',color:'#7c3aed',img:img,packs:juntarPacotes([],rest),ord:dg.sort_order||0,soon:soon,desc:dg.description||'',sec:dg.section||''});
});
novos.sort(function(a,b){return (a.ord||0)-(b.ord||0);});
if(!novos.length){falhou();return;}
clearTimeout(espera);avisoReserva(false);
GAMES=novos;
var ffEl=$('#ff-packs');if(ffEl)ffEl.innerHTML='';
renderFFQuick();
var feat=$('#featured-games');
if(feat)feat.parentNode.replaceChild(feat.cloneNode(false),feat);
renderFeatured();
renderGames();
}).catch(function(e){console.warn('Supabase:',e);falhou();});
}
document.addEventListener('DOMContentLoaded',syncCatalog);
document.addEventListener('DOMContentLoaded',refreshStatus);
document.addEventListener('visibilitychange',function(){if(!document.hidden)refreshStatus();}); 
renderGames();
renderOrders();
})();
(function(){
var track=document.getElementById('hero-track');
if(!track)return;
var bP=document.getElementById('hero-prev'),bN=document.getElementById('hero-next');
var f0=track.querySelector('.hero-slide');
var tT=f0.querySelector('h1').textContent,tP=f0.querySelector('p').textContent;
var calmo=!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
var n=0,timer=null,pausa=false,raf=0;
function lista(){return track.querySelectorAll('.hero-slide');}
function ir(i){var l=lista();if(!l.length)return;i=(i+l.length)%l.length;n=i;track.scrollTo({left:l[i].offsetLeft,behavior:calmo?'auto':'smooth'});}
function auto(){clearInterval(timer);if(calmo||pausa||lista().length<2)return;timer=setInterval(function(){if(!document.hidden&&!pausa)ir(n+1);},5000);}
function parar(){pausa=true;clearInterval(timer);}
function seguir(){pausa=false;auto();}
track.addEventListener('scroll',function(){
cancelAnimationFrame(raf);
raf=requestAnimationFrame(function(){var l=lista();if(!l.length)return;n=Math.min(l.length-1,Math.round(track.scrollLeft/(l[0].offsetWidth+12)));});
},{passive:true});
['pointerdown','touchstart','mouseenter','focusin'].forEach(function(ev){track.addEventListener(ev,parar,{passive:true});});
['pointerup','pointercancel','touchend','mouseleave','focusout'].forEach(function(ev){track.addEventListener(ev,function(){setTimeout(seguir,600);},{passive:true});});
if(bP)bP.addEventListener('click',function(){ir(n-1);});
if(bN)bN.addEventListener('click',function(){ir(n+1);});
function destinoOk(d){d=String(d||'').trim();return /^https:\/\/[^\s]+$/i.test(d)||/^(jogos|pedidos|ajuda|inicio)$/.test(d)||/^(jogo:)?[a-z0-9-]{1,40}$/.test(d);}
function pad(x){return (x<10?'0':'')+x;}
// escreve o texto, o botão e o contador de um slide
function preencher(a,m,k,total){
var velho=a.querySelector('.hc');if(velho)a.removeChild(velho);
var c=document.createElement('div');c.className='hc';
var tem=m&&m.titulo;
var h=document.createElement(k===0?'h1':'h2');h.textContent=tem?m.titulo:tT;c.appendChild(h);
var tx=tem?(m.texto||''):tP;
if(tx){var p=document.createElement('p');p.textContent=tx;c.appendChild(p);}
if(m&&m.botao_texto&&destinoOk(m.botao_destino)){
var d=String(m.botao_destino).trim(),b=document.createElement('a');
b.className='btn hero-btn';b.textContent=m.botao_texto;b.setAttribute('data-d',d);
if(/^https:/i.test(d)){b.href=d;b.target='_blank';b.rel='noopener noreferrer';}else{b.href='#';}
c.appendChild(b);
}
if(total>1){var sp=document.createElement('span');sp.className='hn';sp.textContent=pad(k+1)+' / '+pad(total);c.appendChild(sp);}
a.setAttribute('aria-label',(k+1)+' de '+total);
a.appendChild(c);
}
function fazSlide(im,k,total){
var a=document.createElement('article');a.className='hero-slide';a.setAttribute('role','group');a.setAttribute('aria-roledescription','slide');
a.appendChild(im);preencher(a,im._m,k,total);return a;
}
track.addEventListener('click',function(e){
var b=e.target.closest('.hero-btn');if(!b)return;
var d=b.getAttribute('data-d')||'';
if(/^https:/i.test(d))return;
e.preventDefault();
if(!/^(jogos|pedidos|ajuda|inicio)$/.test(d)){if(window.kiraAbrirJogo)window.kiraAbrirJogo(d.replace(/^jogo:/,''));return;}
if(d==='jogos'||d==='inicio'){var gj=document.getElementById('games');if(gj)gj.scrollIntoView({behavior:'smooth',block:'start'});return;}
var g=document.querySelector('[data-goto="'+d+'"],[data-nav="'+d+'"]');if(g)g.click();
});
function caminho(p){
if(/^images\/img-[a-z0-9]+\.webp$/.test(p))return '../'+p;
if(/^banner\/[a-z0-9-]+\.(webp|jpg|png)$/.test(p))return window.SUPABASE_URL+'/storage/v1/object/public/imagens/'+p;
return '';
}
function trocar(imgs){
var total=imgs.length,a=track.querySelector('.hero-slide'),ai=a&&a.querySelector('img');
var mesma=ai&&imgs[0]&&ai.getAttribute('src')===imgs[0].getAttribute('src')&&ai.classList.contains('logo')===imgs[0].classList.contains('logo');
if(mesma){
// a 1.ª imagem já está no ecrã: fica como está (sem piscar) e só se juntam as outras
[].slice.call(lista(),1).forEach(function(r){track.removeChild(r);});
preencher(a,imgs[0]._m,0,total);
for(var k=1;k<total;k++)track.appendChild(fazSlide(imgs[k],k,total));
}else{
track.textContent='';
imgs.forEach(function(im,k){track.appendChild(fazSlide(im,k,total));});
}
n=0;track.scrollLeft=0;
if(bP)bP.hidden=total<2;if(bN)bN.hidden=total<2;
auto();
}
// as capas do primeiro ecrã descem primeiro; o resto do banner vem depois (no máximo 6 s de espera)
function depoisDasCapas(seguir){
// regra: só espera pelas capas do primeiro ecrã (no máximo 8); as outras abrem com o scroll (loading lazy)
var capas=[].filter.call(document.querySelectorAll('#games img'),function(c){
var r=c.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;
}).slice(0,8);
var faltam=capas.length,feito=false;
function acabar(){if(feito)return;feito=true;clearTimeout(limite);seguir();}
var limite=setTimeout(acabar,6000);
if(!faltam)return acabar();
function uma(){if(--faltam===0)acabar();}
[].forEach.call(capas,function(c){var im=new Image();im.onload=uma;im.onerror=uma;im.src=c.getAttribute('src');});
}
// carrega tudo antes de trocar; uma imagem que falhe fica de fora
function preparar(linhas){
var prontas=[],faltam=0,feito=false,limite=null;
function acabar(){
if(feito)return;feito=true;clearTimeout(limite);
var boas=prontas.filter(Boolean);
track.classList.toggle('so1',boas.length===1);
if(boas.length)trocar(boas);
}
linhas.forEach(function(x,k){
var url=caminho(String(x.path||''));
if(!url)return;
faltam++;
var im=new Image();
im.alt='';im.decoding='async';im._m=x;im.className='hs'+(x.inteira?' logo':'');
im.onload=function(){prontas[k]=im;if(--faltam===0)acabar();};
im.onerror=function(){if(--faltam===0)acabar();};
im.setAttribute('src',url);
});
// com internet muito lenta, não troca por uma lista incompleta
limite=setTimeout(function(){feito=true;},30000);
}
document.addEventListener('DOMContentLoaded',function(){
// visita repetida: mostra logo a 1.ª imagem do banner guardada no telemóvel
try{
var g=JSON.parse(localStorage.getItem('kira_b0')||'null'),ug=g&&caminho(String(g.path||''));
if(ug&&track.querySelector('.hero-slide.ph')){var ic=new Image();ic.alt='';ic.decoding='async';ic._m=g;ic.className='hs'+(g.inteira?' logo':'');
ic.onload=function(){if(track.querySelector('.hero-slide.ph'))trocar([ic]);};ic.setAttribute('src',ug);}
}catch(e){}
if(!window.db)return;
function pedir(c){return window.db.from('banner_images').select(c).eq('removed',false).order('sort_order').order('id');}
function entrar(r){
if(r.error){console.warn('Banner:',r.error);return;}
var agora=Date.now();
var lista=(r.data||[]).filter(function(x){return x.ativo!==false&&(!x.inicio||new Date(x.inicio).getTime()<=agora)&&(!x.fim||new Date(x.fim).getTime()>=agora);});
// a 1.ª imagem do banner entra logo que chega; as outras vêm depois
var p0=lista[0],u0=p0?caminho(String(p0.path||'')):'';
try{if(p0)localStorage.setItem('kira_b0',JSON.stringify({path:p0.path,inteira:p0.inteira,titulo:p0.titulo,texto:p0.texto,botao_texto:p0.botao_texto,botao_destino:p0.botao_destino}));else localStorage.removeItem('kira_b0');}catch(e){}
if(u0){var i0=new Image();i0.alt='';i0.decoding='async';i0._m=p0;i0.className='hs'+(p0.inteira?' logo':'');
i0.onload=function(){if(track.querySelector('.hero-slide.ph'))trocar([i0]);};i0.setAttribute('src',u0);}
depoisDasCapas(function(){preparar(lista);});
}
var COLS='path,inteira,titulo,texto,botao_texto,botao_destino,ativo,inicio,fim';
(window.__bannerCedo?window.__bannerCedo.then(function(d){return d?{data:d,error:null}:pedir(COLS);}):pedir(COLS)).then(function(r){
if(r.error){pedir('path,inteira').then(entrar);return;}
entrar(r);
}).catch(function(e){console.warn('Banner:',e);});
});
})();
// KIRA: abrir uma política pelo link (#termos, #reembolsos…)
window.addEventListener('load',function(){var h=location.hash.slice(1);if(/^(termos|privacidade|pagamentos|entregas|reembolsos|suporte)$/.test(h)){var b=document.querySelector('[data-go="ajuda"][data-anchor="'+h+'"]');if(b)b.click();}});
