/* KIRA: "Pagar agora" (ePay). Desligado enquanto o servidor disser "off".
   Na pasta /teste/ é sempre simulado: não chama o servidor. */
(function(){
var URL_PAY='https://tgvyfodlmjheblzkeczx.supabase.co/functions/v1/epay-pay';
var SIM=/\/teste\//.test(location.pathname);
var KiraPay=window.KiraPay={on:SIM,abrir:abrir,fechar:fechar,metodo:function(m){if(aberto)aberto.metodo(m);},numeroOk:numeroOk,limpo:limpo};
function limpo(v){return window.KiraValidation?KiraValidation.normalizePhone(v):String(v).replace(/\s/g,'').replace(/^\+?258/,'');}
function numeroOk(m,v){return window.KiraValidation?KiraValidation.phoneOk(m,v):(m==='mpesa'?/^8[45]\d{7}$/:/^8[67]\d{7}$/).test(limpo(v));}

function pedir(dados){
if(SIM)return simular(dados);
var c=new AbortController(),t=setTimeout(function(){c.abort();},20000);
return fetch(URL_PAY,{method:'POST',headers:{'Content-Type':'application/json',apikey:window.SUPABASE_KEY},body:JSON.stringify(dados),signal:c.signal})
.then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Erro');return j;});})
.finally(function(){clearTimeout(t);});
}
var simFim=0,simFalha=false;
function simular(d){
if(d.action==='pay'){simFim=Date.now()+6000;simFalha=/0000002$/.test(d.phone);return Promise.resolve({sent:true});}
var fim=Date.now()>=simFim;
return Promise.resolve({status:fim&&!simFalha?'pago':'pendente',payment:fim?(simFalha?'falhado':'pago'):'pendente'});
}

function el(tag,css,texto){var e=document.createElement(tag);if(css)e.style.cssText=css;if(texto)e.textContent=texto;return e;}
var aberto=null;
function fechar(){
if(!aberto)return;
var c=aberto.code,target=aberto.returnFocus;
clearTimeout(aberto.timer);
if(aberto.keyHandler)document.removeEventListener('keydown',aberto.keyHandler);
aberto.fundo.remove();
aberto=null;
document.dispatchEvent(new CustomEvent('kirapay-fechou',{detail:{code:c}}));
if(target&&document.contains(target))target.focus();
}

// opts {dentro, numero}: paga dentro do passo 3, sem segunda janela
function abrir(order,waUrl,opts){
fechar();
var returnFocus=document.activeElement;
var fundo=el('div','position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center');
var caixa=el('div','background:var(--bg2);color:var(--t);width:100%;max-width:560px;max-height:94dvh;overflow:auto;border-radius:22px 22px 0 0;padding:18px 16px calc(20px + env(safe-area-inset-bottom,0px))');
caixa.setAttribute('role','dialog');caixa.setAttribute('aria-label','Pagar pedido');
caixa.setAttribute('aria-modal','true');
var titulo=el('p','margin:0 0 4px;font-size:18px;font-weight:800');
var sub=el('p','margin:0 0 12px;font-size:13px;color:var(--m)',(SIM?'TESTE, sem dinheiro. ':'')+'Pedido '+order.code);
var metodo=order.pay==='mpesa'?'mpesa':'emola';
var linha=el('div','display:none;gap:8px;margin-bottom:10px');// o método já foi escolhido; só volta se o pagamento falhar
var botoes={};
[['mpesa','M-Pesa'],['emola','e-Mola']].forEach(function(m){
var b=el('button','flex:1',m[1]);b.type='button';b.className='btn g';
b.addEventListener('click',function(){metodo=m[0];pintar();});
botoes[m[0]]=b;linha.appendChild(b);
});
var num=el('input','width:100%;box-sizing:border-box;min-height:48px;border-radius:12px;border:1px solid var(--el);background:var(--card);color:var(--t);padding:0 14px;font-size:16px');
num.type='tel';num.inputMode='numeric';num.autocomplete='tel-national';num.setAttribute('aria-label','Número que vai pagar');
function pintar(){
titulo.textContent='Pagar '+Number(order.total).toLocaleString('pt-PT')+' MT por '+(metodo==='mpesa'?'M-Pesa':'e-Mola');
Object.keys(botoes).forEach(function(k){var s=k===metodo;botoes[k].style.background=s?'var(--p)':'';botoes[k].style.color=s?'#fff':'';botoes[k].setAttribute('aria-pressed',String(s));});
num.placeholder=metodo==='mpesa'?'Número M-Pesa (84 ou 85)':'Número e-Mola (86 ou 87)';
}
var aviso=el('p','min-height:20px;margin:10px 0;font-size:14px;font-weight:700');aviso.setAttribute('role','status');
var pagar=el('button','width:100%','Pagar agora');pagar.type='button';pagar.className='btn';
var acoes=el('div','display:flex;gap:8px;margin-top:8px');
var sair=el('button','flex:1','Fechar');sair.type='button';sair.className='btn g';sair.addEventListener('click',fechar);
acoes.appendChild(sair);
if(waUrl){var wa=el('a','flex:1;text-align:center','Pagar pelo WhatsApp');wa.className='btn g';wa.href=waUrl;wa.target='_blank';wa.rel='noopener';acoes.appendChild(wa);}
[titulo,sub,linha,num,aviso,pagar,acoes].forEach(function(x){caixa.appendChild(x);});
if(opts){
fundo=caixa;caixa.style.cssText='margin-top:12px';caixa.removeAttribute('role');caixa.removeAttribute('aria-modal');titulo.hidden=true;
opts.dentro.appendChild(caixa);
}else{fundo.appendChild(caixa);document.body.appendChild(fundo);}
pintar();
var eu=aberto={fundo:fundo,timer:null,code:order.code,returnFocus:returnFocus,keyHandler:null,metodo:function(m){metodo=m;aviso.textContent='';pintar();}};
if(!opts){
eu.keyHandler=function(e){
if(e.key==='Escape'){e.preventDefault();fechar();return;}
if(e.key!=='Tab')return;
var itens=Array.prototype.slice.call(caixa.querySelectorAll('button:not([disabled]),input:not([disabled]),a[href]'))
.filter(function(x){return !x.hidden&&x.getClientRects().length>0;});
if(!itens.length){e.preventDefault();num.focus();return;}
var primeiro=itens[0],ultimo=itens[itens.length-1];
if(e.shiftKey&&(document.activeElement===primeiro||!caixa.contains(document.activeElement))){e.preventDefault();ultimo.focus();}
else if(!e.shiftKey&&(document.activeElement===ultimo||!caixa.contains(document.activeElement))){e.preventDefault();primeiro.focus();}
};
document.addEventListener('keydown',eu.keyHandler);
setTimeout(function(){if(aberto===eu)num.focus();},0);
}

function soltar(texto){if(opts){opts.ocupado(false);}else linha.style.display='flex';aviso.textContent=texto;pagar.disabled=false;pagar.textContent='Tentar outra vez';}
function esperar(fim){
eu.timer=setTimeout(function(){
pedir({action:'status',token:order.token}).then(function(r){
if(aberto!==eu)return;
if(r.status==='pago'||r.status==='entregue'){
aviso.textContent='✓ Pagamento recebido. Vamos entregar o teu pedido.';
pagar.hidden=true;linha.style.display='none';num.hidden=true;if(acoes.children[1])acoes.children[1].remove();
document.dispatchEvent(new CustomEvent('kirapay-pago',{detail:{code:order.code}}));
}else if(r.payment==='falhado')soltar('O pagamento não passou.');
else if(Date.now()>fim)soltar('Ainda sem confirmação. Se já pagaste, não pagues outra vez: vê o estado em Pedidos.');
else esperar(fim);
},function(){if(aberto!==eu)return;if(Date.now()>fim)soltar('Sem ligação. Vê o estado em Pedidos antes de pagar outra vez.');else esperar(fim);});
},5000);
}
pagar.addEventListener('click',function(){
var n=num.value.replace(/\s/g,'').replace(/^\+?258/,'');
if(!(metodo==='mpesa'?/^8[45]\d{7}$/:/^8[67]\d{7}$/).test(n)){aviso.textContent='Número errado. M-Pesa: 84 ou 85. e-Mola: 86 ou 87.';return;}
if(opts)opts.ocupado(true);
pagar.disabled=true;pagar.textContent='A aguardar...';aviso.textContent='A enviar o pedido ao celular...';
pedir({action:'pay',token:order.token,method:metodo,phone:n}).then(function(){
if(aberto!==eu)return;
aviso.textContent='📲 Confirma no teu celular com o PIN.';
esperar(Date.now()+180000);
},function(e){if(aberto===eu)soltar(e.message==='Failed to fetch'||e.name==='AbortError'?'Sem ligação. Tenta outra vez.':e.message);});
});
if(opts){num.value=opts.numero;pagar.click();}
}

if(!SIM){
document.addEventListener('DOMContentLoaded',function(){
pedir({action:'config'}).then(function(r){
KiraPay.on=r.mode==='sim'||(r.mode==='teste'&&/[?&]epay=1\b/.test(location.search));
if(KiraPay.on)document.dispatchEvent(new Event('kirapay'));
},function(){});
});
}
})();
