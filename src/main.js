import "./style.css";
import { ApiError, isApiConfigured, searchProducts } from "./services/api.js";
import {
  addRecent,
  barcodeSupported,
  clearRecent,
  getRecent,
  isIos,
  isStandalone,
  removeRecent,
  scanBarcode,
  shareSearch,
} from "./features.js";
import { SOURCES, formatDateTime, formatPrice, formatTime, safeHref, storeSearchUrl } from "./format.js";

const $ = (id) => document.getElementById(id);
const form = $("search-form");
const input = $("search-input");
const toolbar = $("toolbar");
const filtersEl = $("filters");
const sortSelect = $("sort-select");
const noticesEl = $("notices");
const metaEl = $("meta");
const resultsEl = $("results");
const emptyEl = $("empty");
const offlineBanner = $("offline-banner");
const recentEl = $("recent");
const scanButton = $("scan-button");
const scanDialog = $("scan-dialog");
const scanVideo = $("scan-video");
const scanStatus = $("scan-status");
const installButton = $("install-button");
const iosInstall = $("ios-install");
const toastEl = $("toast");

const state = {
  query: "",
  data: null,
  loading: false,
  error: null,
  filter: "all",
  sort: "asc",
  controller: null,
};

// ---------------------------------------------------------------------------
// Helpers de DOM: todo texto vindo da API entra via textContent (sem innerHTML).
// ---------------------------------------------------------------------------
function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key in node && typeof value !== "string") node[key] = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  for (const child of [].concat(children)) if (child) node.append(child);
  return node;
}

// ---------------------------------------------------------------------------
// Busca
// ---------------------------------------------------------------------------
async function runSearch(rawQuery, { updateUrl = true } = {}) {
  const query = rawQuery.trim();
  if (query.length < 2) return;

  state.controller?.abort();
  const controller = new AbortController();
  state.controller = controller;

  state.query = query;
  state.loading = true;
  state.slow = false;
  clearTimeout(state.slowTimer);
  state.slowTimer = setTimeout(() => {
    if (state.controller === controller && state.loading) {
      state.slow = true;
      render();
    }
  }, 4000);
  state.error = null;
  state.filter = "all";
  render();

  if (updateUrl) {
    const url = new URL(location.href);
    url.searchParams.set("q", query);
    history.pushState({ q: query }, "", url);
  }
  document.title = `${query} — ComparAI`;

  try {
    state.data = await searchProducts(query, { signal: controller.signal });
    addRecent(query);
  } catch (error) {
    if (controller.signal.aborted) return; // outra busca começou
    state.data = null;
    state.error = error instanceof ApiError ? error.message : "Algo deu errado. Tente novamente.";
    console.error(error);
  } finally {
    if (state.controller === controller) {
      clearTimeout(state.slowTimer);
      state.loading = false;
      state.slow = false;
      render();
    }
  }
}

/** Produtos de verdade (os de exemplo das lojas sem credenciais ficam de fora). */
function realProducts() {
  return (state.data?.products ?? []).filter((p) => !p.isMock);
}

/** Lojas sem nenhum produto de verdade nesta busca: ganham o botão "Buscar na loja". */
function storesToSearch() {
  if (!state.data) return [];
  const withProducts = new Set(realProducts().map((p) => p.source));
  return Object.keys(SOURCES).filter(
    (s) => !withProducts.has(s) && (state.filter === "all" || state.filter === s),
  );
}

function visibleProducts() {
  if (!state.data) return [];
  const list = realProducts().filter((p) => state.filter === "all" || p.source === state.filter);
  const dir = state.sort === "desc" ? -1 : 1;
  // Itens sem preço vão sempre para o fim.
  return list.sort((a, b) => {
    const pa = typeof a.price === "number" ? a.price : null;
    const pb = typeof b.price === "number" ? b.price : null;
    if (pa === null && pb === null) return 0;
    if (pa === null) return 1;
    if (pb === null) return -1;
    return (pa - pb) * dir;
  });
}

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------
function render() {
  const hasSearch = state.loading || state.data || state.error;
  emptyEl.hidden = Boolean(hasSearch);
  toolbar.hidden = !state.data || state.loading || realProducts().length === 0;
  resultsEl.setAttribute("aria-busy", String(state.loading));

  renderRecent();
  renderFilters();
  renderNotices();
  renderMeta();
  renderResults();
}

function renderRecent() {
  const list = getRecent();
  recentEl.hidden = list.length === 0;
  if (!list.length) return recentEl.replaceChildren();
  recentEl.replaceChildren(
    el("div", { class: "recent__header" }, [
      el("p", { class: "recent__title", text: "Buscas recentes" }),
      el("button", { type: "button", class: "link-button", "data-action": "clear-recent", text: "Limpar" }),
    ]),
    el(
      "ul",
      { class: "recent__list" },
      list.map((q) =>
        el("li", { class: "recent__item" }, [
          el("button", { type: "button", class: "recent__query", "data-recent": q, text: q }),
          el("button", {
            type: "button",
            class: "recent__remove",
            "data-remove-recent": q,
            "aria-label": `Remover "${q}" das buscas recentes`,
            text: "×",
          }),
        ])
      ),
    ),
  );
}

function renderFilters() {
  if (!state.data) return filtersEl.replaceChildren();
  const products = realProducts();
  const counts = { all: products.length };
  for (const p of products) counts[p.source] = (counts[p.source] ?? 0) + 1;

  const options = [["all", "Todos"], ...Object.entries(SOURCES).map(([k, v]) => [k, v.label])];
  filtersEl.replaceChildren(
    ...options.map(([value, label]) => {
      const active = state.filter === value;
      return el(
        "button",
        {
          type: "button",
          class: `chip${active ? " chip--active" : ""}`,
          role: "radio",
          "aria-checked": String(active),
          "data-filter": value,
        },
        [label, el("span", { class: "chip__count", text: String(counts[value] ?? 0) })],
      );
    }),
  );
}

const STATUS_TEXT = {
  error: (name) => `Não foi possível consultar ${name} agora. Os resultados das outras lojas continuam abaixo.`,
  unavailable: (name) => `${name} está indisponível no momento.`,
  empty: (name) => `Nenhum resultado em ${name} para esta busca.`,
};

function renderNotices() {
  const notices = [];

  if (state.error) {
    notices.push(
      el("div", { class: "banner banner--error", role: "alert" }, [
        el("span", { text: state.error }),
        el("button", { type: "button", class: "link-button", "data-action": "retry", text: "Tentar novamente" }),
      ]),
    );
  }

  if (state.loading && state.slow) {
    notices.push(
      el("div", {
        class: "banner banner--info",
        text: "Pesquisando as lojas com IA… a primeira busca de um termo pode levar até 40 segundos.",
      }),
    );
  }

  if (state.data && !state.loading) {
    const aiNames = [];
    const aiEmpty = [];
    let aiLimit = false;
    // Ordem fixa das lojas (o jsonb do cache não preserva a ordem das chaves).
    for (const source of Object.keys(SOURCES)) {
      const info = state.data.sources?.[source];
      if (!info) continue;
      const name = SOURCES[source].label;
      if (state.filter !== "all" && state.filter !== source) continue;
      let kind = null;
      if (info.status === "mock") {
        if ((info.message ?? "").startsWith("Limite diário")) aiLimit = true;
      } else if (info.status === "ai") (info.count > 0 ? aiNames : aiEmpty).push(name);
      else if (info.status === "error") kind = info.status;
      else if (info.status === "ok" && info.count === 0) kind = "empty";
      if (!kind) continue;
      const tone = kind === "error" ? "warn" : "info";
      notices.push(el("div", { class: `banner banner--${tone}`, text: STATUS_TEXT[kind](name) }));
    }
    const joinNames = (n) => (n.length > 1 ? `${n.slice(0, -1).join(", ")} e ${n.at(-1)}` : n[0]);
    if (aiNames.length) {
      notices.push(
        el("div", {
          class: "banner banner--warn",
          text: `${joinNames(aiNames)}: preços encontrados pela IA pesquisando na web. Podem estar desatualizados; confira na loja antes de comprar.`,
        }),
      );
    }
    if (aiEmpty.length) {
      notices.push(el("div", { class: "banner banner--info", text: `A IA não encontrou ofertas em ${joinNames(aiEmpty)} para esta busca.` }));
    }
    if (aiLimit) {
      notices.push(
        el("div", {
          class: "banner banner--info",
          text: "O limite diário de pesquisas com IA acabou. Termos já pesquisados hoje continuam funcionando; os novos voltam amanhã.",
        }),
      );
    }
  }

  if (state.data?.searchSuggestionsHtml && !state.loading) {
    notices.push(
      el("iframe", {
        class: "search-suggestions",
        title: "Sugestões de pesquisa do Google",
        sandbox: "allow-popups allow-popups-to-escape-sandbox",
        srcdoc: `<base target="_blank">${state.data.searchSuggestionsHtml}`,
      }),
    );
  }

  noticesEl.replaceChildren(...notices);
}

function renderMeta() {
  if (!state.data || state.loading) {
    metaEl.hidden = true;
    return;
  }
  const count = visibleProducts().length;
  const when = formatTime(state.data.updatedAt);
  const text = count
    ? `${count} ${count === 1 ? "oferta" : "ofertas"} para "${state.data.query}"` +
      (when ? ` · preços consultados às ${when}` : "")
    : `Resultados para "${state.data.query}"`;
  metaEl.replaceChildren(
    el("span", { text }),
    el("button", { type: "button", class: "share-button", "data-action": "share", text: "Compartilhar" }),
  );
  metaEl.hidden = false;
}

function renderResults() {
  if (state.loading) {
    resultsEl.replaceChildren(...Array.from({ length: 8 }, skeletonCard));
    return;
  }
  if (!state.data) {
    resultsEl.replaceChildren();
    return;
  }

  const products = visibleProducts();
  const panel = storeSearchPanel(products.length > 0);
  if (products.length === 0 && !panel) {
    resultsEl.replaceChildren(
      el("div", { class: "no-results" }, [
        el("p", { class: "empty__title", text: "Nenhuma oferta encontrada" }),
        el("p", { text: "Tente outras palavras ou escolha outra loja." }),
      ]),
    );
    return;
  }
  resultsEl.replaceChildren(...[panel, ...products.map(productCard)].filter(Boolean));
}

/** Botões que abrem a busca da própria loja, para as lojas sem preços aqui. */
function storeSearchPanel(hasProducts) {
  const stores = storesToSearch();
  if (!stores.length) return null;
  return el("section", { class: "store-search", "aria-label": "Buscar direto nas lojas" }, [
    el("p", { class: "store-search__title", text: `Ver "${state.data.query}" direto nas lojas` }),
    el("p", {
      class: "store-search__hint",
      text: hasProducts
        ? "Estas lojas ainda não têm preços comparados aqui. Abra a busca no site de cada uma:"
        : "Ainda não comparamos preços destas lojas no app. Abra a busca no site de cada uma:",
    }),
    el(
      "div",
      { class: "store-search__buttons" },
      stores.map((source) => {
        const href = safeHref(storeSearchUrl(source, state.data.query));
        return href
          ? el("a", {
              class: `store-button store-button--${source}`,
              href,
              target: "_blank",
              rel: "noopener noreferrer",
              text: `Buscar ${SOURCES[source].em} ${SOURCES[source].label}`,
            })
          : null;
      }).filter(Boolean),
    ),
  ]);
}

function productCard(p) {
  const href = safeHref(p.url);
  const image = safeHref(p.imageUrl);
  const sourceLabel = SOURCES[p.source]?.label ?? p.source;

  return el("article", { class: "card" }, [
    el("div", { class: "card__media" }, [
      image
        ? el("img", {
            src: image,
            alt: "",
            loading: "lazy",
            decoding: "async",
            referrerpolicy: "no-referrer",
            onerror: (e) => e.currentTarget.replaceWith(el("div", { class: "card__noimg", text: "Sem imagem" })),
          })
        : el("div", { class: "card__noimg", text: "Sem imagem" }),
      el("span", { class: `badge badge--${p.source}`, text: sourceLabel }),
      p.isMock ? el("span", { class: "badge badge--mock", text: "Exemplo" }) : null,
      p.viaAi ? el("span", { class: "badge badge--ai", title: "Encontrado pela IA", text: "IA" }) : null,
    ]),
    el("div", { class: "card__body" }, [
      el("h2", { class: "card__title", title: p.title, text: p.title }),
      el("p", { class: "card__price", text: formatPrice(p.price, p.currency) }),
      el("p", {
        class: "card__updated",
        text: p.viaAi
          ? `Encontrado pela IA em ${formatDateTime(p.updatedAt)}`
          : `Atualizado em ${formatDateTime(p.updatedAt)}`,
      }),
      href
        ? el("a", {
            class: "button",
            href,
            target: "_blank",
            rel: "noopener noreferrer",
            text: p.approximate ? "Buscar na loja" : "Ver oferta",
          })
        : el("span", { class: "button button--disabled", text: "Link indisponível" }),
    ]),
  ]);
}

function skeletonCard() {
  return el("div", { class: "card card--skeleton", "aria-hidden": "true" }, [
    el("div", { class: "card__media skeleton" }),
    el("div", { class: "card__body" }, [
      el("div", { class: "skeleton skeleton--line" }),
      el("div", { class: "skeleton skeleton--line skeleton--short" }),
      el("div", { class: "skeleton skeleton--price" }),
      el("div", { class: "skeleton skeleton--button" }),
    ]),
  ]);
}

// ---------------------------------------------------------------------------
// Eventos
// ---------------------------------------------------------------------------
form.addEventListener("submit", (e) => {
  e.preventDefault();
  input.blur(); // fecha o teclado no celular
  runSearch(input.value);
});

filtersEl.addEventListener("click", (e) => {
  const chip = e.target.closest("[data-filter]");
  if (!chip) return;
  state.filter = chip.dataset.filter;
  render();
});

sortSelect.addEventListener("change", () => {
  state.sort = sortSelect.value;
  render();
});

recentEl.addEventListener("click", (e) => {
  const remove = e.target.closest("[data-remove-recent]");
  if (remove) {
    removeRecent(remove.dataset.removeRecent);
    return render();
  }
  if (e.target.closest("[data-action='clear-recent']")) {
    clearRecent();
    return render();
  }
  const item = e.target.closest("[data-recent]");
  if (item) {
    input.value = item.dataset.recent;
    runSearch(item.dataset.recent);
  }
});

metaEl.addEventListener("click", async (e) => {
  if (!e.target.closest("[data-action='share']") || !state.data) return;
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("q", state.data.query);
  try {
    const result = await shareSearch(state.data.query, url.href);
    if (result === "copied") showToast("Link copiado. É só colar onde quiser.");
  } catch {
    showToast("Não foi possível compartilhar neste aparelho.");
  }
});

// Leitor de código de barras.
let scanController = null;
scanButton.addEventListener("click", async () => {
  scanController?.abort();
  scanController = new AbortController();
  const { signal } = scanController;
  scanStatus.textContent = "Aponte a câmera para o código de barras do produto.";
  scanDialog.showModal();
  try {
    const code = await scanBarcode(scanVideo, signal);
    if (!code) return;
    scanDialog.close();
    if (navigator.vibrate) navigator.vibrate(60);
    input.value = code;
    runSearch(code);
  } catch (error) {
    scanStatus.textContent =
      error?.name === "NotAllowedError"
        ? "Sem permissão para usar a câmera. Libere a câmera nas configurações do navegador."
        : "Não foi possível abrir a câmera neste aparelho.";
  }
});
$("scan-close").addEventListener("click", () => scanDialog.close());
scanDialog.addEventListener("close", () => scanController?.abort());

// Instalar o app (Android/computador: evento do navegador; iPhone: instrução).
let installPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
  installButton.hidden = false;
});
installButton.addEventListener("click", async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice.catch(() => null);
  installPrompt = null;
  installButton.hidden = true;
});
window.addEventListener("appinstalled", () => {
  installButton.hidden = true;
  showToast("ComparAI instalado na tela inicial.");
});

let toastTimer;
function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastEl.hidden = true), 3500);
}

noticesEl.addEventListener("click", (e) => {
  if (e.target.closest("[data-action='retry']")) runSearch(state.query, { updateUrl: false });
});

window.addEventListener("popstate", () => {
  const q = new URL(location.href).searchParams.get("q") ?? "";
  input.value = q;
  if (q) runSearch(q, { updateUrl: false });
  else {
    state.controller?.abort();
    Object.assign(state, { query: "", data: null, error: null, loading: false });
    render();
  }
});

function updateOnline() {
  offlineBanner.hidden = navigator.onLine;
}
window.addEventListener("online", updateOnline);
window.addEventListener("offline", updateOnline);

// ---------------------------------------------------------------------------
// Início
// ---------------------------------------------------------------------------
updateOnline();
sortSelect.value = state.sort;
barcodeSupported().then((ok) => (scanButton.hidden = !ok));
iosInstall.hidden = !(isIos() && !isStandalone());

if (!isApiConfigured()) {
  state.error = "O app ainda não está configurado: defina VITE_API_URL no arquivo .env.";
}

const initialQuery = new URL(location.href).searchParams.get("q");
if (initialQuery) {
  input.value = initialQuery;
  runSearch(initialQuery, { updateUrl: false });
} else {
  render();
}

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}service-worker.js`)
      .catch((err) => console.warn("Service worker não registrado:", err));
  });
}
