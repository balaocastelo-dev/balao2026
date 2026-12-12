// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { slugReservado } from "@/lib/vendedor-slug";
import { PARCELA_FORMATADA, PRECO_A_VISTA_FORMATADO } from "@/app/kit-gamer/dados";

const raiz = path.resolve(__dirname, "../..");

function ler(rel: string) {
  return fs.readFileSync(path.join(raiz, rel), "utf8");
}

describe("landing /kit-gamer", () => {
  const pagina = ler("app/kit-gamer/page.tsx");
  const landing = ler("app/kit-gamer/KitGamerLanding.tsx");
  const dados = ler("app/kit-gamer/dados.ts");
  const tudo = `${pagina}\n${landing}\n${dados}`;

  it("reserva o endereço para a página abrir com 200, e não cair no 404 de vendedor", async () => {
    expect(slugReservado("kit-gamer")).toBe(true);
    const { proxy } = await import("@/proxy");
    const resposta = await proxy(new NextRequest(new URL("https://www.balao.info/kit-gamer")));
    expect(resposta.headers.get("x-middleware-next")).toBe("1");
    expect(resposta.headers.get("x-middleware-rewrite") || "").not.toContain("/404/pagina");
  });

  it("trava preço, WhatsApp, trial e não escreve Castelo", () => {
    expect(dados).toContain(
      "https://wa.me/5519987510267?text=Ol%C3%A1!%20Vi%20a%20oferta%20do%20Kit%20Gamer%20Completo%20por%20R%24%201.999%20e%20quero%20garantir%20o%20meu%20hoje!"
    );
    expect(PRECO_A_VISTA_FORMATADO).toBe("R$ 1.999,00");
    expect(PARCELA_FORMATADA).toBe("R$ 199,00");
    expect(tudo).toContain("PRECO_A_VISTA_FORMATADO");
    expect(tudo).toContain("PARCELA_FORMATADA");
    expect(tudo).toContain("sem juros");
    expect(tudo).toContain("versão trial");
    expect(tudo).toContain("(19) 3255-1661");
    expect(tudo).toContain("(19) 98751-0267");
    expect(tudo).toContain("Av. Anchieta, 789");
    expect(tudo).toContain('target="_blank"');
    expect(tudo).toContain('rel="noopener noreferrer"');
    expect(tudo.toLowerCase()).not.toContain("castelo");
    expect(ler("components/LayoutWrapper.tsx")).toContain('"/kit-gamer"');
    expect(ler("app/sitemap.ts")).toContain("'/kit-gamer'");
  });

  it("mostra os quatro vídeos reais, a entrega de hoje e as redes oficiais", () => {
    for (const arquivo of [
      "public/kit-gamer/videos/enzo.mp4",
      "public/kit-gamer/videos/enzo-poster.jpg",
      "public/kit-gamer/videos/cliente.mp4",
      "public/kit-gamer/videos/cliente-poster.jpg",
      "public/kit-gamer/videos/tour.mp4",
      "public/kit-gamer/videos/tour-poster.jpg",
      "public/kit-gamer/videos/vitrine.mp4",
      "public/kit-gamer/videos/vitrine-poster.jpg",
      "public/images/kit-gamer/hero.webp",
      "public/images/kit-gamer/hero-og.jpg",
    ]) {
      expect(fs.existsSync(path.join(raiz, arquivo)), arquivo).toBe(true);
    }
    expect(landing).toContain("enzo.mp4");
    expect(landing).toContain("cliente.mp4");
    expect(landing).toContain("tour.mp4");
    expect(landing).toContain("vitrine.mp4");
    expect(dados).toContain('VIDEOS_DIR = "/kit-gamer/videos"');
    expect(landing).toContain("playsInline");
    expect(landing).toContain('preload="none"');
    expect(landing).toContain("Quero um PC assim no WhatsApp");
    expect(dados).toContain("https://www.instagram.com/balaoanchieta/");
    expect(dados).toContain("https://www.youtube.com/@balaodainformatica_anchieta");
    expect(dados).toContain("https://g.page/r/CRDiroCe65RREAE/review");
    expect(landing).toContain("pague na entrega");
    expect(landing).toContain("Retire hoje na loja");
    expect(landing).toContain("Pronta entrega em estoque");
  });
});
