import { defineConfig } from "vite";

export default defineConfig({
  // Caminhos relativos: o build funciona na raiz de um domínio ou numa
  // subpasta (ex.: GitHub Pages em usuario.github.io/pwa-buscador-frontend/).
  base: "./",
  build: {
    target: "es2020",
  },
});
