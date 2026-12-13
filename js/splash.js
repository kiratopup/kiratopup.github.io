/* KIRA TOP UP — ecrã de entrada (splash) */
(function(){
var splash=document.getElementById('kira-splash');
if(!splash)return;
function remove(){if(splash&&splash.parentNode)splash.parentNode.removeChild(splash);}
if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches){remove();return;}
var fallback=setTimeout(remove,2200);
splash.addEventListener('animationend',function(e){
if(e.animationName==='kiraSpOut'){clearTimeout(fallback);remove();}
},{once:true});
})();
