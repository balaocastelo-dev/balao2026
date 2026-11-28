// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { caminhoDoApp } from "@/lib/arquivo-estatico";
import { ARQUIVOS_PUBLICOS } from "@/lib/arquivos-publicos.gerado";

const RAIZ = path.resolve(__dirname, "../..");
const PUBLICOS = new Set(ARQUIVOS_PUBLICOS);

async function passar(caminho: string, origem = "https://www.balao.info") {
  const { proxy } = await import("@/proxy");
  return proxy(new NextRequest(new URL(caminho, origem)));
}

function seguiu(resposta: Response) {
  return resposta.headers.get("x-middleware-next") === "1";
}

function foi404(resposta: Response) {
  return (resposta.headers.get("x-middleware-rewrite") || "").includes("/404/pagina");
}

describe("404 de arquivo com manifesto de public/", () => {
  it("o manifesto lista cada arquivo de public/ e nada além disso", () => {
    const noDisco = new Set<string>();
    const visitar = (dir: string) => {
      for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
        const absoluto = path.join(dir, entrada.name);
        if (entrada.isDirectory()) visitar(absoluto);
        else if (entrada.isFile()) {
          const rel = path.relative(path.join(RAIZ, "public"), absoluto).split(path.sep).join("/");
          noDisco.add(`/${rel}`);
        }
      }
    };
    visitar(path.join(RAIZ, "public"));
    expect(PUBLICOS).toEqual(noDisco);
    expect(PUBLICOS.has("/banner-home.mp4")).toBe(true);
    expect(PUBLICOS.has("/banner-home-poster.jpg")).toBe(true);
    expect(PUBLICOS.has("/captura-fornecedor.js")).toBe(true);
    expect(PUBLICOS.has("/icon.png")).toBe(false);
    expect(PUBLICOS.has("/favicon.svg")).toBe(false);
  });

  it("1) os feeds do blog passam — são rotas, anunciadas no head", async () => {
    expect(seguiu(await passar("/blog/rss.xml"))).toBe(true);
    expect(seguiu(await passar("/blog/feed.xml"))).toBe(true);
    const layout = fs.readFileSync(path.join(RAIZ, "app/blog/layout.tsx"), "utf8");
    const pagina = fs.readFileSync(path.join(RAIZ, "app/blog/page.tsx"), "utf8");
    expect(layout).toContain('"/blog/rss.xml"');
    expect(pagina).toContain('"/blog/rss.xml"');
  });

  it("2) o bookmarklet do painel de preços carrega /captura-fornecedor.js", async () => {
    expect(seguiu(await passar("/captura-fornecedor.js"))).toBe(true);
    const favorito = fs.readFileSync(path.join(RAIZ, "components/painel/FavoritoDoBalao.tsx"), "utf8");
    expect(favorito).toContain("https://www.balao.info/captura-fornecedor.js");
  });

  it("3) particles.min.js das páginas de software está no manifesto, no caminho do <base>", async () => {
    const paginas = [
      ["public/softwares/index.html", "/softwares/particles.min.js"],
      ["public/softwares/ura/index.html", "/softwares/ura/particles.min.js"],
      ["public/softwares/geradordevideo/index.html", "/softwares/geradordevideo/particles.min.js"],
      ["public/software/filaclinica/index.html", "/software/filaclinica/particles.min.js"],
      ["public/software/sistemadefila/index.html", "/software/sistemadefila/particles.min.js"],
    ] as const;
    for (const [html, script] of paginas) {
      const texto = fs.readFileSync(path.join(RAIZ, html), "utf8");
      expect(texto, html).toContain('src="particles.min.js"');
      expect(texto, html).toContain("<base href=");
      expect(PUBLICOS.has(script), script).toBe(true);
      expect(seguiu(await passar(script)), script).toBe(true);
    }
  });

  it("4) mídia que não existe dá 404, em vez de 200 com HTML", async () => {
    expect(foi404(await passar("/icon.png"))).toBe(true);
    expect(foi404(await passar("/favicon.svg"))).toBe(true);
    expect(foi404(await passar("/inexistente.html"))).toBe(true);
    const { config } = await import("@/proxy");
    const regra = String(config.matcher[0]);
    expect(regra).not.toMatch(/\\.(?:svg|png)/);
  });

  it("5) slug de produto com 15.6 passa — o ponto numérico não é extensão", async () => {
    const db = fs.readFileSync(path.join(RAIZ, "lib/db.ts"), "utf8");
    const linhas = db.split("\n");
    const fallbackSalvar = linhas[408] ?? "";
    const fallbackCriar = linhas[478] ?? "";
    expect(fallbackSalvar).toContain(".replace(/\\s+/g, '-')");
    expect(fallbackCriar).toContain(".replace(/\\s+/g, '-')");
    expect(fallbackSalvar).not.toMatch(/replace\([^)]*\\\./);
    expect(fallbackCriar).not.toMatch(/replace\([^)]*\\\./);
    const slug = "Notebook Tela 15.6 Full HD".toLowerCase().replace(/\s+/g, "-");
    expect(slug).toBe("notebook-tela-15.6-full-hd");
    expect(seguiu(await passar(`/product/${slug}`))).toBe(true);
    expect(seguiu(await passar("/product/notebook-gamer-loq-15.6-rtx-4060"))).toBe(true);
  });

  it("6) /app só passa no host do soubots; no www é 404 de verdade", async () => {
    expect(foi404(await passar("/app"))).toBe(true);
    expect(foi404(await passar("/app/"))).toBe(true);
    expect(foi404(await passar("/app/assets/app.js"))).toBe(true);
    expect(caminhoDoApp("/apple")).toBe(false);
    expect(caminhoDoApp("/mybots-app")).toBe(false);
    expect(caminhoDoApp("/app")).toBe(true);
    expect(seguiu(await passar("/iphone"))).toBe(true);
    expect(seguiu(await passar("/mybots-app"))).toBe(true);
    for (const origem of ["https://www.soubots.com", "https://soubots.com"]) {
      expect(seguiu(await passar("/app", origem)), origem).toBe(true);
      expect(seguiu(await passar("/app/assets/app.js", origem)), origem).toBe(true);
    }
  });

  it("banner, pôster, sitemap, robots e a saúde do /sistema passam", async () => {
    expect(seguiu(await passar("/banner-home.mp4"))).toBe(true);
    expect(seguiu(await passar("/banner-home-poster.jpg"))).toBe(true);
    expect(seguiu(await passar("/robots.txt"))).toBe(true);
    expect(seguiu(await passar("/llms.txt"))).toBe(true);
    expect(seguiu(await passar("/sitemap/0.xml"))).toBe(true);
    expect(seguiu(await passar("/sistema/api/v1/saude"))).toBe(true);
    expect(seguiu(await passar("/sistema/assets/app.js"))).toBe(true);
    expect(seguiu(await passar("/downloads/MyBots-Setup.exe"))).toBe(true);
    const sitemap = await passar("/sitemap.xml");
    expect(sitemap.headers.get("x-middleware-rewrite") || "").toContain("/indice-do-sitemap");
    expect(foi404(sitemap)).toBe(false);
  });
});
