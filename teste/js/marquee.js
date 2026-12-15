/* KIRA TOP UP — faixa de logos (marquee) e scroll reveal */
(function(){
var reduz=window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches;

/* scroll reveal: títulos das filas, faixa e rodapé */
var io=null;
if('IntersectionObserver' in window&&!reduz){
io=new IntersectionObserver(function(es){
es.forEach(function(e){
if(e.isIntersecting){e.target.classList.add('rv-on');io.unobserve(e.target);}
});
},{threshold:.12});
}
function revelar(){
if(!io)return;
[].forEach.call(document.querySelectorAll('.marquee:not(.rv),.fil-h:not(.rv),.ft-home:not(.rv)'),function(el){
el.classList.add('rv');io.observe(el);
});
}

/* marquee: usa as imagens dos jogos que já estão no catálogo */
var faixa=document.getElementById('marquee-faixa'),caixa=document.getElementById('marquee');
var assinatura='';
function montar(){
if(!faixa||!caixa)return;
var todos=document.querySelector('#cats .on');
if(!todos||todos.getAttribute('data-cat')!=='all')return;
var q=document.getElementById('hq');if(q&&q.value.trim())return;
var vistos={},srcs=[];
[].forEach.call(document.querySelectorAll('#games .pc .im img'),function(i){
var s=i.getAttribute('src');
if(s&&!vistos[s]){vistos[s]=1;srcs.push(s);}
});
if(srcs.length<4){caixa.hidden=true;return;}
var a=srcs.join('|');
if(a===assinatura)return;
assinatura=a;
var largura=64+14,vezes=Math.max(1,Math.ceil(1400/(srcs.length*largura)));
var html='';
for(var v=0;v<vezes;v++){srcs.forEach(function(s){html+='<img src="'+s+'" alt="" width="64" height="64" loading="lazy" decoding="async">';});}
faixa.innerHTML=html+html;
faixa.style.animationDuration=Math.max(20,Math.round(srcs.length*vezes*2.2))+'s';
caixa.hidden=false;
revelar();
}
var t=null;
function agendar(){clearTimeout(t);t=setTimeout(function(){montar();revelar();},250);}
var alvo=document.getElementById('games');
if(alvo)new MutationObserver(agendar).observe(alvo,{childList:true,subtree:true});
document.addEventListener('DOMContentLoaded',agendar);
agendar();
})();
