# KIRA TOP UP — kiratopup.github.io

Plataforma de recargas gaming (Free Fire, PUBG Mobile, MLBB, COD Mobile e cartões) para Moçambique.
Site estático publicado no GitHub Pages: https://kiratopup.github.io/

## Estrutura

```
/
├── index.html              Página principal (só estrutura HTML)
├── admin.html              Painel de administração (noindex)
├── manifest.webmanifest    Instalação como app (PWA)
├── robots.txt, sitemap.xml SEO
├── googlecda80d9312091189.html   Verificação do Google Search Console (não apagar)
├── css/
│   ├── style.css           Estilos do site
│   └── admin.css           Estilos do painel admin
├── js/
│   ├── games-data.js       CATÁLOGO: jogos, pacotes e preços (MT)  ← edita aqui para mudar preços
│   ├── app.js              Lógica: pesquisa, checkout, pedidos, WhatsApp, tema
│   ├── splash.js           Ecrã de entrada
│   ├── motion.js           Animações de carregamento e folha deslizante
│   ├── supabase-init.js    Ligação ao Supabase (chave pública)
│   └── admin.js            Lógica do painel admin
├── images/                 Capas, ícones e banners (.webp / .png)
└── teste/                  Cópia de teste (nada é gravado na base real)
```

## Ordem de carregamento (index.html)
`splash.js` → `games-data.js` → `app.js` → (CDN: Turnstile, Supabase) → `supabase-init.js` → `motion.js`.
Não mudar esta ordem: o `app.js` precisa do catálogo carregado antes.

## Como fazer alterações comuns
- **Mudar preço ou pacote:** `js/games-data.js`
- **Mudar cores/aspeto:** `css/style.css` (variáveis no início, `:root{--p:...}`)
- **Nova imagem:** pôr em `images/` (preferir `.webp`) e referir como `images/nome.webp`
- **Depois de editar CSS/JS:** subir o número em `?v=1` nas tags `<link>`/`<script>` do HTML
  para o telemóvel dos clientes não usar a versão antiga em cache.

## Publicar
Commit e push para a branch principal; o GitHub Pages publica sozinho.

## Segurança
- A chave do Supabase em `js/supabase-init.js` é a chave **pública** (`sb_publishable_...`); a proteção vem do RLS nas tabelas.
- Nunca pôr no repositório: senha da base de dados, chave `service_role`/secreta, códigos de autenticação.
