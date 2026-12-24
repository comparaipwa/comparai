// Recursos que não dependem da API: buscas recentes, compartilhar,
// leitor de código de barras e instalação do app.

// ---------------------------------------------------------------------------
// Buscas recentes (só no aparelho, em localStorage)
// ---------------------------------------------------------------------------
const RECENT_KEY = "comparai:recent";
const RECENT_MAX = 8;

export function getRecent() {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((q) => typeof q === "string" && q.trim()).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

function saveRecent(list) {
  try {
    if (list.length) localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    else localStorage.removeItem(RECENT_KEY);
  } catch {
    // modo privado ou armazenamento cheio: segue sem histórico
  }
}

export function addRecent(query) {
  const q = query.trim();
  if (!q) return;
  const key = q.toLowerCase();
  saveRecent([q, ...getRecent().filter((x) => x.toLowerCase() !== key)].slice(0, RECENT_MAX));
}

export function removeRecent(query) {
  saveRecent(getRecent().filter((x) => x !== query));
}

export function clearRecent() {
  saveRecent([]);
}

// ---------------------------------------------------------------------------
// Compartilhar (menu do celular; no computador, copia o link)
// ---------------------------------------------------------------------------
/** Retorna "shared", "copied" ou "cancelled". Lança erro se nada funcionar. */
export async function shareSearch(query, url) {
  const data = { title: `${query} — ComparAI`, text: `Compare os preços de "${query}" no ComparAI:`, url };
  if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
    try {
      await navigator.share(data);
      return "shared";
    } catch (error) {
      if (error?.name === "AbortError") return "cancelled";
      // outros erros: tenta copiar
    }
  }
  await navigator.clipboard.writeText(url);
  return "copied";
}

// ---------------------------------------------------------------------------
// Leitor de código de barras (BarcodeDetector nativo: Chrome/Android e outros).
// A imagem da câmera é lida no aparelho e não é enviada a lugar nenhum.
// ---------------------------------------------------------------------------
const BARCODE_FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"];

export async function barcodeSupported() {
  if (!("BarcodeDetector" in window) || !navigator.mediaDevices?.getUserMedia) return false;
  try {
    const formats = await window.BarcodeDetector.getSupportedFormats();
    return BARCODE_FORMATS.some((f) => formats.includes(f));
  } catch {
    return false;
  }
}

/**
 * Abre a câmera traseira no <video> e procura um código. Resolve com o código lido,
 * ou com null se for cancelado (signal). Lança erro se a câmera não abrir.
 */
export async function scanBarcode(video, signal) {
  const supported = await window.BarcodeDetector.getSupportedFormats();
  const detector = new window.BarcodeDetector({ formats: BARCODE_FORMATS.filter((f) => supported.includes(f)) });
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: "environment" } },
    audio: false,
  });
  const stop = () => {
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
  };
  if (signal.aborted) {
    stop();
    return null;
  }
  video.srcObject = stream;
  await video.play().catch(() => {});

  return new Promise((resolve) => {
    let timer;
    const finish = (value) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      stop();
      resolve(value);
    };
    const onAbort = () => finish(null);
    signal.addEventListener("abort", onAbort);

    const tick = async () => {
      if (signal.aborted) return;
      try {
        if (video.readyState >= 2) {
          const codes = await detector.detect(video);
          const value = codes.find((c) => /^\d{8,14}$/.test(c.rawValue) || c.rawValue.length >= 6)?.rawValue;
          if (value) return finish(value.trim());
        }
      } catch {
        // quadro ruim: tenta de novo
      }
      timer = setTimeout(tick, 250);
    };
    tick();
  });
}

// ---------------------------------------------------------------------------
// Instalar o app
// ---------------------------------------------------------------------------
export function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}

export function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
