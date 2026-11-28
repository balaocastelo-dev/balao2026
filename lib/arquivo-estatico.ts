import { ARQUIVOS_PUBLICOS } from "./arquivos-publicos.gerado";

/**
 * Arquivos que moram em public/. O conjunto é gerado no build
 * (scripts/gerar-manifesto-publico.mjs). O proxy não lê o disco.
 */
const PUBLICOS = new Set(ARQUIVOS_PUBLICOS);

/**
 * Extensão de arquivo de verdade: imagem, fonte, js, css, mídia, página
 * solta e os formatos que já aparecem em public/. Tem de começar com letra.
 * "6" (o ponto de um slug "15.6") não entra, nem "6-full-hd".
 */
const EXTENSOES_DE_ARQUIVO = new Set([
  "svg",
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "avif",
  "ico",
  "bmp",
  "tif",
  "tiff",
  "woff",
  "woff2",
  "ttf",
  "otf",
  "eot",
  "mp4",
  "webm",
  "mov",
  "mp3",
  "wav",
  "ogg",
  "m4a",
  "aac",
  "flac",
  "avi",
  "mkv",
  "pdf",
  "apk",
  "js",
  "mjs",
  "css",
  "map",
  "html",
  "htm",
  "json",
  "txt",
  "xml",
  "php",
  "webmanifest",
  "glb",
  "gltf",
  "md",
  "pack",
  "wasm",
  "asp",
  "aspx",
  "jsp",
  "cgi",
  "env",
]);

/** Rotas do app cujo endereço tem ponto. Não são arquivo de public/. */
const ROTAS_COM_PONTO = new Set([
  "/robots.txt",
  "/sitemap.xml",
  "/llms.txt",
  "/blog/rss.xml",
  "/blog/feed.xml",
  "/google1b28e73344ff3a8c.html",
]);

/**
 * Caminhos que a Vercel só repassa (rewrite) e que podem ter arquivo com
 * ponto no nome. /sistema é o MEU BLING na VPS. /mybots é o Hub. /3d,
 * /chacara3d e /convite são páginas prontas. /downloads inclui o instalador
 * do Windows, que não está em public/ (é um redirect).
 *
 * /app NÃO está aqui: a isenção vale só no host do soubots.
 */
const PREFIXOS_REPASSADOS = ["/sistema", "/mybots", "/3d", "/chacara3d", "/convite", "/downloads"];

function semBarra(pathname: string) {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.replace(/\/+$/, "");
  return pathname || "/";
}

/** /app e o que vem embaixo. Não pega /apple nem /mybots-app. */
export function caminhoDoApp(pathname: string) {
  const p = semBarra(pathname).toLowerCase();
  return p === "/app" || p.startsWith("/app/");
}

export function ehRepassado(pathname: string, soubots: boolean) {
  const p = semBarra(pathname).toLowerCase();
  if (caminhoDoApp(p)) return soubots;
  return PREFIXOS_REPASSADOS.some((prefixo) => p === prefixo || p.startsWith(`${prefixo}/`));
}

/** No www (e em qualquer host que não seja o soubots) /app não é página. */
export function appForaDoSoubots(pathname: string, soubots: boolean) {
  return caminhoDoApp(pathname) && !soubots;
}

function rotaRealComPonto(pathname: string) {
  const p = semBarra(pathname).toLowerCase();
  if (ROTAS_COM_PONTO.has(p)) return true;
  if (p.startsWith("/sitemap/")) return true;
  return false;
}

/**
 * Extensão conhecida do último segmento, ou null.
 * "particles.min.js" → "js". "notebook-15.6" → null ("6" não começa com letra).
 */
export function extensaoDeArquivo(pathname: string) {
  const ultimo = semBarra(pathname).split("/").pop() || "";
  const ponto = ultimo.lastIndexOf(".");
  if (ponto <= 0) return null;
  const ext = ultimo.slice(ponto + 1).toLowerCase();
  if (!/^[a-z][a-z0-9]*$/.test(ext)) return null;
  if (!EXTENSOES_DE_ARQUIVO.has(ext)) return null;
  return ext;
}

export function arquivoPublico(pathname: string) {
  return PUBLICOS.has(semBarra(pathname));
}

/**
 * true quando o proxy deve responder 404: o último segmento tem extensão
 * conhecida e o caminho não está em public/ nem é rota do app.
 * Slug com ponto numérico (15.6) devolve false.
 */
export function arquivoInexistente(pathname: string, soubots: boolean) {
  if (ehRepassado(pathname, soubots)) return false;
  const p = semBarra(pathname).toLowerCase();
  // /dashboard é a tela de movimento do site. Sem esta isenção, um endereço
  // com ponto embaixo dela (e o próprio caminho, se um dia ganhar extensão)
  // cairia no 404 de arquivo antes da página.
  if (
    p === "/api" ||
    p.startsWith("/api/") ||
    p.startsWith("/_next/") ||
    p === "/painel" ||
    p.startsWith("/painel/") ||
    p === "/dashboard" ||
    p.startsWith("/dashboard/")
  ) {
    return false;
  }
  if (rotaRealComPonto(pathname)) return false;
  if (!extensaoDeArquivo(pathname)) return false;
  if (arquivoPublico(pathname)) return false;
  return true;
}
