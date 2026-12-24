// Service worker: cache do "shell" do app (HTML, JS, CSS, ícones) para abrir offline.
// As buscas (Edge Function, outro domínio) e as imagens das lojas NÃO são cacheadas.
// Ao mudar este arquivo, aumente CACHE_VERSION para limpar o cache antigo.

const CACHE_VERSION = "v4";
const CACHE_NAME = `comparai-shell-${CACHE_VERSION}`;

const scope = new URL(self.registration.scope);
const shellUrl = (path) => new URL(path, scope).href;

const SHELL = [
  "./",
  "./index.html",
  "./privacidade.html",
  "./manifest.json",
  "./icons/favicon-32.png",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
].map(shellUrl);

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(SHELL);
      // Também guarda os arquivos com hash do build citados no index.html,
      // para o app abrir offline já na segunda visita.
      const html = await (await cache.match(shellUrl("./index.html"))).text();
      const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) => shellUrl(m[1]));
      await cache.addAll(assets);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("comparai-shell-") && k !== CACHE_NAME).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // API e imagens externas: rede direta

  // Navegação: rede primeiro (pega versão nova), cache se offline.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        // Cada página guarda a própria cópia (a de privacidade não pode sobrescrever o app).
        const page = url.pathname.endsWith("/privacidade.html") ? "./privacidade.html" : "./index.html";
        try {
          const fresh = await fetch(request);
          if (fresh.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(shellUrl(page), fresh.clone());
          }
          return fresh;
        } catch {
          return (await caches.match(shellUrl(page))) ?? Response.error();
        }
      })(),
    );
    return;
  }

  // Arquivos estáticos: cache primeiro, atualiza em segundo plano.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      const network = fetch(request)
        .then((res) => {
          if (res.ok) cache.put(request, res.clone());
          return res;
        })
        .catch(() => undefined);
      if (cached) {
        event.waitUntil(network);
        return cached;
      }
      return (await network) ?? Response.error();
    })(),
  );
});
