// Único ponto de contato com o backend. Lê apenas VITE_API_URL
// (URL pública da Edge Function search-products). Nenhuma chave aqui.

const API_URL = (import.meta.env.VITE_API_URL ?? "").trim();
// A pesquisa com IA de um termo novo pode levar ~40 s.
const REQUEST_TIMEOUT_MS = 60_000;

export class ApiError extends Error {
  constructor(message, { status = 0, cause } = {}) {
    super(message, { cause });
    this.name = "ApiError";
    this.status = status;
  }
}

export function isApiConfigured() {
  return API_URL.length > 0;
}

/**
 * Busca produtos nas 4 lojas.
 * @param {string} query
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<{
 *   query: string, cached: boolean, updatedAt: string, expiresAt: string,
 *   sources: Record<string, { status: "ok"|"mock"|"unavailable"|"error", count: number, message?: string }>,
 *   products: Array<{ source: string, externalId: string, title: string, price: number|null,
 *     currency: string, imageUrl: string|null, url: string, updatedAt: string, isMock?: boolean }>
 * }>}
 */
export async function searchProducts(query, { signal } = {}) {
  if (!isApiConfigured()) {
    throw new ApiError("O app ainda não está configurado (VITE_API_URL ausente).");
  }

  const url = new URL(API_URL);
  url.searchParams.set("q", query);

  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const combined = signal && AbortSignal.any ? AbortSignal.any([signal, timeout]) : signal ?? timeout;

  let res;
  try {
    res = await fetch(url, { method: "GET", headers: { Accept: "application/json" }, signal: combined });
  } catch (error) {
    if (signal?.aborted) throw error; // busca substituída por outra: o chamador ignora
    if (timeout.aborted) {
      throw new ApiError("A busca demorou demais. Tente novamente.", { cause: error });
    }
    throw new ApiError("Não foi possível conectar ao servidor. Verifique sua internet.", { cause: error });
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(body?.error ?? "O servidor não conseguiu concluir a busca.", { status: res.status });
  }
  if (!body || !Array.isArray(body.products)) {
    throw new ApiError("Resposta inesperada do servidor.", { status: res.status });
  }
  return body;
}
