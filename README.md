# pwa-buscador-frontend

PWA mobile-first que compara preços do Mercado Livre, Amazon, Shopee e AliExpress em uma única busca. É feito com Vite e JavaScript puro, sem framework.

Este repositório é **público**. Ele não guarda nenhuma chave: só conhece a URL pública da Edge Function `search-products`, que fica num backend separado e privado.

## Rodar localmente

```bash
npm install
cp .env.example .env      # preencha VITE_API_URL
npm run dev               # http://localhost:5173
```

`VITE_API_URL` é a URL da função, por exemplo `https://<project-ref>.supabase.co/functions/v1/search-products`, ou `http://localhost:54321/functions/v1/search-products` com o Supabase local. O domínio do app precisa constar em `ALLOWED_ORIGIN` no backend.

## Build e publicação

```bash
npm run build     # gera dist/
npm run preview   # testa o build (o service worker só é registrado no build)
```

O build usa caminhos relativos (`base: "./"`), então `dist/` funciona na raiz de um domínio ou numa subpasta.

Publicação: `.github/workflows/pages.yml` gera o build e publica no GitHub Pages (https://comparaipwa.github.io/pwa-buscador-frontend/) a cada push em `main`. A URL da API vem da **variável** do repositório `VITE_API_URL` (Settings → Secrets and variables → Actions → Variables). Ela não é segredo.

Ícones: gerados a partir da logo, em `public/icons/` (`icon-192/512` com cantos transparentes, `icon-maskable-512` e `apple-touch-icon` sangrando até a borda, `favicon-32`).

## Estrutura

- `src/services/api.js`: única chamada ao backend (lê só `VITE_API_URL`).
- `src/main.js`: estado, eventos e renderização (busca, filtros por loja, ordenação, avisos por loja, skeletons). Todo texto vindo da API entra via `textContent`, e só links `http(s)` viram `href`.
- `src/format.js`: preço em BRL, data/hora e validação de links.
- `public/service-worker.js`: guarda o app (HTML/JS/CSS/ícones) para abrir offline. As buscas e as imagens das lojas não são guardadas. Ao mudar esse arquivo, aumente `CACHE_VERSION`.
- `public/manifest.json` e `public/icons/`: manifest e ícones placeholder.
