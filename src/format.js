export const SOURCES = {
  mercadolivre: { label: "Mercado Livre", em: "no" },
  amazon: { label: "Amazon", em: "na" },
  shopee: { label: "Shopee", em: "na" },
  aliexpress: { label: "AliExpress", em: "no" },
};

const priceFormatters = new Map();

export function formatPrice(value, currency = "BRL") {
  if (typeof value !== "number" || !Number.isFinite(value)) return "Preço indisponível";
  if (!priceFormatters.has(currency)) {
    try {
      priceFormatters.set(currency, new Intl.NumberFormat("pt-BR", { style: "currency", currency }));
    } catch {
      priceFormatters.set(currency, new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }));
    }
  }
  return priceFormatters.get(currency).format(value);
}

const dateFormatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });
const timeFormatter = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short" });

export function formatDateTime(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : dateFormatter.format(d);
}

export function formatTime(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : timeFormatter.format(d);
}

/** Só aceita links http(s); qualquer outra coisa (javascript:, data:) vira null. */
export function safeHref(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

/** Página de busca da própria loja para o termo (abre em nova aba). */
export function storeSearchUrl(source, query) {
  const q = encodeURIComponent(query.trim());
  const dashed = query.trim().split(/\s+/).map(encodeURIComponent).join("-");
  switch (source) {
    case "mercadolivre":
      return `https://lista.mercadolivre.com.br/${dashed}`;
    case "amazon":
      return `https://www.amazon.com.br/s?k=${q}`;
    case "shopee":
      return `https://shopee.com.br/search?keyword=${q}`;
    case "aliexpress":
      return `https://pt.aliexpress.com/wholesale?SearchText=${q}`;
    default:
      return null;
  }
}
