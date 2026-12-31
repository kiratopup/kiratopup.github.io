/* KIRA TOP UP: pede o banner logo no início da página, antes dos outros scripts, para a 1.ª imagem aparecer mais cedo */
(function(){
var U="https://tgvyfodlmjheblzkeczx.supabase.co",K="sb_publishable_pRwONHqgNXRA18Ex_uk8bA_lsFjKb_S",B="../";
function url(p){p=String(p||'');
if(/^images\/img-[a-z0-9]+\.webp$/.test(p))return B+p;
if(/^banner\/[a-z0-9-]+\.(webp|jpg|png)$/.test(p))return U+'/storage/v1/object/public/imagens/'+p;
return '';}
function pre(p){var u=url(p);if(!u)return;var i=new Image();i.decoding='async';try{i.fetchPriority='high';}catch(e){}i.src=u;window.__b0img=i;}
try{var g=JSON.parse(localStorage.getItem('kira_b0')||'null');if(g)pre(g.path);}catch(e){}
try{
var cols='path,inteira,titulo,texto,botao_texto,botao_destino,ativo,inicio,fim';
window.__bannerCedo=fetch(U+'/rest/v1/banner_images?select='+cols+'&removed=eq.false&order=sort_order.asc,id.asc',{headers:{apikey:K}})
.then(function(r){return r.ok?r.json():null;})
.then(function(d){
if(d&&d.length){var agora=Date.now();
var l=d.filter(function(x){return x.ativo!==false&&(!x.inicio||new Date(x.inicio).getTime()<=agora)&&(!x.fim||new Date(x.fim).getTime()>=agora);});
if(l[0])pre(l[0].path);}
return Array.isArray(d)?d:null;})
.catch(function(){return null;});
}catch(e){}
})();

/* Só aparência: tira a imagem antiga do Free Fire que aparecia antes dos banners */
(function(){var s=document.createElement('style');s.textContent='html body .w .hero-track .hero-slide.ph{background:#17171A}html body .hero-slide.ph .hc{visibility:hidden}';document.head.appendChild(s);})();
