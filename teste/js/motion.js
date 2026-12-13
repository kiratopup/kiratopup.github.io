/* KIRA TOP UP — animações de carregamento e arrastar a folha para fechar */
(function(){
function marcar(){
[].forEach.call(document.querySelectorAll('.pc .im img,.featured-card .im img,.hd .im img'),function(i){
if(!i.complete)i.parentNode.classList.add('a-carregar');
});
}
function pronta(e){if(e.target.tagName==='IMG')e.target.parentNode.classList.remove('a-carregar');}
document.addEventListener('load',pronta,true);
document.addEventListener('error',pronta,true);
var obs=new MutationObserver(marcar);
['app','sh'].forEach(function(id){var e=document.getElementById(id);if(e)obs.observe(e,{childList:true,subtree:true});});
marcar();
var sh=document.getElementById('sh'),folha=sh&&sh.querySelector('.sheet');
if(!folha)return;
var y0=null,dy=0;
folha.addEventListener('pointerdown',function(e){
if(innerWidth>=760||!e.isPrimary||e.target.closest('button'))return;
var topo=e.target.closest('.hd,.pg')||e.clientY-folha.getBoundingClientRect().top<24;
if(!topo||document.getElementById('sh-back').disabled)return;
y0=e.clientY;dy=0;folha.style.transition='none';folha.setPointerCapture(e.pointerId);
});
folha.addEventListener('pointermove',function(e){
if(y0===null)return;
dy=Math.max(0,e.clientY-y0);folha.style.transform='translateY('+dy+'px)';
});
function largar(e){
if(y0===null)return;
y0=null;folha.style.transition='transform .2s ease';
if(e.type==='pointerup'&&dy>90){
folha.style.transform='translateY(100%)';
setTimeout(function(){document.getElementById('sh-close').click();folha.style.transform=folha.style.transition='';},200);
}else folha.style.transform='';
}
folha.addEventListener('pointerup',largar);
folha.addEventListener('pointercancel',largar);
})();
