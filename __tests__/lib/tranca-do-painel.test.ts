// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createHash } from "crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";

// A tranca do administrativo (proxy.ts). O que precisa continuar verdade:
// sem a senha do painel ninguém abre uma área de dentro dele nem lê pedido de
// cliente — e a loja continua aberta para quem compra.

const SENHA = "senha-de-teste-do-painel";
const COOKIE = "balao_painel_session";

function tokenDe(senha: string) {
  return createHash("sha256").update(`${senha}:balao-painel`).digest("hex");
}

async function passar(
  caminho: string,
  opcoes: { metodo?: string; cookie?: string; cookieBalcao?: string; origem?: string } = {}
) {
  const { proxy } = await import("@/proxy");
  const headers = new Headers();
  const cookies: string[] = [];
  if (opcoes.cookie) cookies.push(`${COOKIE}=${opcoes.cookie}`);
  if (opcoes.cookieBalcao) cookies.push(`controle_admin_auth=${opcoes.cookieBalcao}`);
  if (cookies.length) headers.set("cookie", cookies.join("; "));
  const request = new NextRequest(new URL(caminho, opcoes.origem || "https://www.balao.info"), {
    method: opcoes.metodo || "GET",
    headers,
  });
  return proxy(request);
}

/** O proxy "deixa passar" devolvendo uma resposta marcada para seguir adiante. */
function seguiu(resposta: Response) {
  return resposta.headers.get("x-middleware-next") === "1";
}

const original = process.env.PAINEL_PASSWORD;

describe("tranca do painel", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.PAINEL_PASSWORD = SENHA;
    delete process.env.ADMIN_API_TOKEN;
  });

  afterEach(() => {
    if (original === undefined) delete process.env.PAINEL_PASSWORD;
    else process.env.PAINEL_PASSWORD = original;
  });

  it("a entrada (/painel) abre para todos — é ela que mostra a tela de senha", async () => {
    expect(seguiu(await passar("/painel"))).toBe(true);
  });

  it("área de dentro, sem senha, vai para a entrada lembrando para onde voltar", async () => {
    for (const area of ["/painel/produtos", "/painel/crm", "/painel/arena", "/painel/usuarios"]) {
      const r = await passar(area);
      expect(r.status, area).toBe(307);
      const destino = new URL(r.headers.get("location") || "");
      expect(destino.pathname).toBe("/painel");
      expect(destino.searchParams.get("voltar")).toBe(area);
    }
  });

  it("guarda também a consulta do endereço pedido", async () => {
    const r = await passar("/painel/clientes?segmento=notebook");
    const destino = new URL(r.headers.get("location") || "");
    expect(destino.searchParams.get("voltar")).toBe("/painel/clientes?segmento=notebook");
  });

  it("área de dentro, com a senha, abre", async () => {
    expect(seguiu(await passar("/painel/produtos", { cookie: tokenDe(SENHA) }))).toBe(true);
    expect(seguiu(await passar("/painel/crm", { cookie: tokenDe(SENHA) }))).toBe(true);
  });

  it("cookie de outra senha não abre", async () => {
    const r = await passar("/painel/produtos", { cookie: tokenDe("outra-senha") });
    expect(r.status).toBe(307);
  });

  it("sem senha configurada na hospedagem, nem o cookie certo abre", async () => {
    delete process.env.PAINEL_PASSWORD;
    const r = await passar("/painel/produtos", { cookie: tokenDe("") });
    expect(r.status).toBe(307);
  });

  it("a senha do dia do balcão não abre o painel", async () => {
    const r = await passar("/painel/pedidos", { cookieBalcao: "5667600910102026" });
    expect(r.status).toBe(307);
  });

  it("a lista de pedidos (dados de cliente) só sai com a senha", async () => {
    expect((await passar("/api/orders")).status).toBe(401);
    expect((await passar("/api/orders/")).status).toBe(401);
    expect(seguiu(await passar("/api/orders", { cookie: tokenDe(SENHA) }))).toBe(true);
  });

  it("mudar ou apagar pedido só com a senha", async () => {
    expect((await passar("/api/orders/abc123", { metodo: "PATCH" })).status).toBe(401);
    expect((await passar("/api/orders/abc123", { metodo: "DELETE" })).status).toBe(401);
    expect(
      seguiu(await passar("/api/orders/abc123", { metodo: "PATCH", cookie: tokenDe(SENHA) }))
    ).toBe(true);
  });

  it("a página de obrigado continua consultando o pedido sem senha", async () => {
    expect(seguiu(await passar("/api/orders/status?orderId=abc123"))).toBe(true);
  });

  it("os números de faturamento e o movimento do site só saem com a senha", async () => {
    for (const caminho of ["/api/dashboard/metrics", "/api/dashboard/trafego", "/api/dashboard/online"]) {
      expect((await passar(caminho)).status, caminho).toBe(401);
      expect(seguiu(await passar(caminho, { cookie: tokenDe(SENHA) })), caminho).toBe(true);
    }
  });

  it("a página /dashboard não cai no 404 de arquivo inexistente", async () => {
    expect(seguiu(await passar("/dashboard"))).toBe(true);
    expect(seguiu(await passar("/dashboard/"))).toBe(true);
    expect(seguiu(await passar("/dashboard/relatorio.json"))).toBe(true);
  });

  it("a loja continua aberta: catálogo, busca, carrinho e compra não pedem senha", async () => {
    for (const caminho of ["/", "/api/products", "/api/categories", "/api/search?q=ssd", "/cart", "/arena"]) {
      expect(seguiu(await passar(caminho)), caminho).toBe(true);
    }
    expect(seguiu(await passar("/api/checkout", { metodo: "POST" }))).toBe(true);
    expect(seguiu(await passar("/api/coupons/validate", { metodo: "POST" }))).toBe(true);
  });

  it("seminovos: o cliente manda o pedido sem senha; cadastro e foto só com a senha", async () => {
    expect(seguiu(await passar("/api/seminovos/lead", { metodo: "POST" }))).toBe(true);
    expect(seguiu(await passar("/api/seminovos"))).toBe(true);
    expect((await passar("/api/seminovos", { metodo: "POST" })).status).toBe(401);
    expect((await passar("/api/seminovos/foto", { metodo: "POST" })).status).toBe(401);
    expect(seguiu(await passar("/api/seminovos/foto", { metodo: "POST", cookie: tokenDe(SENHA) }))).toBe(true);
  });

  // A regra principal do matcher pula o que termina em .png/.jpg — e pulava
  // junto qualquer chamada de API com esse final. API e painel passam sempre.
  it("API e painel passam pela tranca mesmo com final de arquivo de imagem", async () => {
    const { config } = await import("@/proxy");
    expect(config.matcher).toContain("/api/:path*");
    expect(config.matcher).toContain("/painel/:path*");
    expect((await passar("/api/products/qualquer.png", { metodo: "DELETE" })).status).toBe(401);
    expect((await passar("/painel/produtos.png")).status).toBe(307);
    // MEU BLING, Hub e páginas prontas: o .js/.css/.webmanifest segue para o rewrite.
    // /app no www não entra: a isenção é só no host do soubots.
    for (const caminho of [
      "/sistema/assets/index-C00Ho9ho.js",
      "/sistema/assets/index-CUz4bmgM.css",
      "/sistema/manifest.webmanifest",
      "/sistema/api/v1/saude",
      "/mybots/assets/app.js",
      "/3d/engine.91f7523ff7.js",
    ]) {
      expect(seguiu(await passar(caminho)), caminho).toBe(true);
    }
    expect((await passar("/app/assets/app.js")).headers.get("x-middleware-rewrite")).toContain("/404/pagina");
    expect(
      seguiu(await passar("/app/assets/app.js", { origem: "https://www.soubots.com" }))
    ).toBe(true);
    const falso = await passar("/index.html");
    expect(falso.headers.get("x-middleware-rewrite")).toContain("/404/pagina");
  });

  it("arquivo que existe em public/ passa; o que não existe, com extensão conhecida, dá 404", async () => {
    const { config } = await import("@/proxy");
    const regra = String(config.matcher[0]);
    // O matcher não pula mais .png/.mp4. Se pulasse, /icon.png voltaria 200 em HTML.
    expect(regra).not.toMatch(/png\|jpg/);
    expect(regra).not.toContain("sistema");
    for (const ext of ["mp4", "webm", "svg", "png", "js", "html"]) {
      expect((await passar(`/midia/arquivo.${ext}`)).headers.get("x-middleware-rewrite"), ext).toContain(
        "/404/pagina"
      );
    }
    expect(seguiu(await passar("/banner-home.mp4"))).toBe(true);
    expect(seguiu(await passar("/banner-home-poster.jpg"))).toBe(true);
    expect(seguiu(await passar("/video_avatar_campanha.mp4"))).toBe(true);
    expect(seguiu(await passar("/overclock/videos/comercial-1-r169-por-dia.mp4"))).toBe(true);
    expect(seguiu(await passar("/captura-fornecedor.js"))).toBe(true);
    expect((await passar("/manifest.json")).headers.get("x-middleware-rewrite")).toContain("/404/pagina");
    // /sistema segue excluído pelo prefixo, não pela extensão.
    expect(seguiu(await passar("/sistema/assets/x.js"))).toBe(true);
    for (const caminho of ["/inexistente.html", "/inexistente.json", "/inexistente.txt", "/wp-login.php", "/icon.png"]) {
      expect((await passar(caminho)).headers.get("x-middleware-rewrite"), caminho).toContain("/404/pagina");
    }

    const raiz = path.resolve(__dirname, "../..");
    const hero = fs.readFileSync(path.join(raiz, "components/HomeHeroFullWidth.tsx"), "utf8");
    expect(hero).toContain('poster="/banner-home-poster.jpg"');
    expect(hero).toContain('aspectRatio: "3840 / 1548"');
    expect(hero).toContain("min-h-32");
    const poster = path.join(raiz, "public/banner-home-poster.jpg");
    expect(fs.existsSync(poster)).toBe(true);
    expect(fs.statSync(poster).size).toBeGreaterThan(1000);
  });

  it("alterar o catálogo continua pedindo a senha", async () => {
    expect((await passar("/api/products", { metodo: "POST" })).status).toBe(401);
    expect(seguiu(await passar("/api/products", { metodo: "POST", cookie: tokenDe(SENHA) }))).toBe(true);
  });
});
