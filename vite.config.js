import { defineConfig } from "vite";

export default defineConfig({
  // Caminhos relativos: o build funciona na raiz de um domínio ou numa
  // subpasta (ex.: GitHub Pages em usuario.github.io/comparai/).
  base: "./",
  build: {
    target: "es2020",
  },
});
