/* KIRA TOP UP — faixa de logos (marquee) e scroll reveal */
(function(){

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
}
var t=null;
function agendar(){clearTimeout(t);t=setTimeout(function(){montar();},250);}
var alvo=document.getElementById('games');
if(alvo)new MutationObserver(agendar).observe(alvo,{childList:true,subtree:true});
document.addEventListener('DOMContentLoaded',agendar);
agendar();
})();

/* Só aparência: tamanho dos cartões dos jogos (o style.css é grande demais para editar daqui) */
(function(){var s=document.createElement('style');s.textContent='html body #games#games.rows .fil-track .pc{flex:0 0 calc((100% - 28px) / 2.2);max-width:184px}html body #games#games .pc h3{min-height:2.6em}';document.head.appendChild(s);})();
