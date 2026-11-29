import localFont from "next/font/local";

/**
 * Famílias que antes vinham de `next/font/google`. O build da Vercel baixa o
 * CSS do Google na hora e o Turbopack quebra quando uma família chega em
 * vários arquivos ("next/font/google queries have exactly one entry"). Aqui
 * o recorte latino já está no repositório, então o build não fala com o
 * Google. Licenças OFL em `lib/fontes/OFL-*.txt`.
 */

export const bangers = localFont({
  src: "./bangers-latin.woff2",
  weight: "400",
  display: "swap",
  variable: "--font-bangers",
});

export const barlowCondensada = localFont({
  src: [
    { path: "./barlow-condensed-italic-latin-600.woff2", weight: "600", style: "italic" },
    { path: "./barlow-condensed-italic-latin-700.woff2", weight: "700", style: "italic" },
    { path: "./barlow-condensed-italic-latin-800.woff2", weight: "800", style: "italic" },
  ],
  display: "swap",
});

export const sora = localFont({
  src: "./sora-latin.woff2",
  weight: "100 800",
  display: "swap",
  variable: "--font-sdi-display",
});

export const jakarta = localFont({
  src: "./plus-jakarta-sans-latin.woff2",
  weight: "200 800",
  display: "swap",
  variable: "--font-sdi-body",
});

export const archivoPremium = localFont({
  src: "./archivo-latin.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-archivo",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});

export const archivoBlog = localFont({
  src: "./archivo-latin.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-blog-titulo",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});

export const archivoOverclock = localFont({
  src: "./archivo-latin.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--fonte-oc-titulo",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});

export const lexend = localFont({
  src: "./lexend-latin.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--fonte-oc-texto",
});

export const sourceSerif = localFont({
  src: [
    { path: "./source-serif-4-latin.woff2", weight: "200 900", style: "normal" },
    { path: "./source-serif-4-latin-italic.woff2", weight: "200 900", style: "italic" },
  ],
  display: "swap",
  variable: "--font-blog-texto",
});
