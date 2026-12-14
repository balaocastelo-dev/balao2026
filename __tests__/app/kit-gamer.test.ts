// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { slugReservado } from "@/lib/vendedor-slug";
import { linkDoModelo, MODELOS, PARCELA_FORMATADA, PRECO_A_VISTA_FORMATADO, reais } from "@/app/kit-gamer/dados";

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

  it("mostra os quatro vídeos reais, as fotos da loja e as redes oficiais", () => {
    for (const arquivo of [
      "public/kit-gamer/videos/enzo.mp4",
      "public/kit-gamer/videos/enzo-poster.jpg",
      "public/kit-gamer/videos/cliente.mp4",
      "public/kit-gamer/videos/cliente-poster.jpg",
      "public/kit-gamer/videos/tour.mp4",
      "public/kit-gamer/videos/tour-poster.jpg",
      "public/kit-gamer/videos/vitrine.mp4",
      "public/kit-gamer/videos/vitrine-poster.jpg",
      "public/images/kit-gamer/real/hero.jpg",
      "public/images/kit-gamer/real/zyon.jpg",
      "public/images/kit-gamer/real/noel.jpg",
      "public/images/kit-gamer/real/flash.jpg",
      "public/images/kit-gamer/real/kayn.jpg",
      "public/images/kit-gamer/real/saturno.jpg",
      "public/images/kit-gamer/real/yone.jpg",
      "public/images/kit-gamer/real/office-i5.jpg",
      "public/images/kit-gamer/real/office-i5-6a.jpg",
    ]) {
      expect(fs.existsSync(path.join(raiz, arquivo)), arquivo).toBe(true);
    }
    expect(landing).toContain("/images/kit-gamer/real/hero.jpg");
    expect(landing).toContain("/logo.png");
    expect(landing).not.toContain("hero.webp");
    expect(landing).not.toContain("hero-og");
    expect(landing).not.toContain("hero-kit-gamer");
    expect(pagina).toContain("/images/kit-gamer/real/hero.jpg");
    expect(pagina).not.toContain("hero-og.jpg");
    expect(landing).toContain("enzo.mp4");
    expect(landing).toContain("cliente.mp4");
    expect(landing).toContain("tour.mp4");
    expect(landing).toContain("vitrine.mp4");
    expect(dados).toContain('VIDEOS_DIR = "/kit-gamer/videos"');
    expect(landing).toContain("playsInline");
    expect(landing).toContain('preload="none"');
    expect(landing).toContain("Falar com a loja no WhatsApp");
    expect(landing).toContain("Quero o meu no WhatsApp");
    expect(landing).toContain("Chamar no WhatsApp");
    expect(dados).toContain("https://www.instagram.com/balaoanchieta/");
    expect(dados).toContain("https://www.youtube.com/@balaodainformatica_anchieta");
    expect(dados).toContain("https://g.page/r/CRDiroCe65RREAE/review");
    expect(landing).toContain("Retire hoje ou receba no mesmo dia em Campinas");
    expect(landing).toContain("bg-white");
    expect(landing).not.toContain("#05060c");
  });

  it("trava os 8 modelos à pronta entrega, sem inventar peça", () => {
    expect(MODELOS).toHaveLength(8);
    expect(MODELOS.filter((m) => m.grupo === "gamer")).toHaveLength(6);
    expect(MODELOS.filter((m) => m.grupo === "office")).toHaveLength(2);

    const porId = Object.fromEntries(MODELOS.map((m) => [m.id, m]));
    expect(reais(porId.zyon.aVista)).toBe("R$ 1.999,00");
    expect(porId.zyon.parcela).toBe(199);
    expect(porId.zyon.setup?.valor).toBe(999);
    expect(porId.zyon.specs.join(" ")).toContain("GT 730 4GB");
    expect(porId.zyon.specs.join(" ")).toContain("Office 2019");

    expect(reais(porId.noel.aVista)).toBe("R$ 2.199,00");
    expect(porId.noel.specs.join(" ").toLowerCase()).not.toContain("placa de vídeo");
    expect(reais(porId.flash.aVista)).toBe("R$ 2.499,00");
    expect(porId.flash.setup?.valor).toBe(999);
    expect(porId.flash.setup?.itens).toContain("Monitor LED 24\"");
    expect(porId.flash.specs.join(" ")).toContain("Intel Core i3 9100F");
    expect(porId.flash.specs.join(" ")).toContain("16GB DDR4");
    expect(porId.flash.specs.join(" ")).toContain("SSD SATA 240GB");
    expect(porId.flash.specs.join(" ")).toContain("GTX 1650 4GB");
    expect(reais(porId.kayn.aVista)).toBe("R$ 3.299,00");
    expect(porId.kayn.specs.join(" ")).toContain("GTX 1050 Ti");
    expect(reais(porId.saturno.aVista)).toBe("R$ 3.499,00");
    expect(porId.saturno.specs.join(" ")).toContain("RX 550");
    expect(reais(porId.yone.aVista)).toBe("R$ 3.999,00");
    expect(porId.yone.parcela).toBe(399);
    expect(porId.yone.specs.join(" ").toLowerCase()).not.toContain("placa de vídeo");

    expect(reais(porId["office-i5"].aVista)).toBe("R$ 2.399,00");
    expect(porId["office-i5"].parcela).toBe(239);
    expect(porId["office-i5"].nota).toContain("12 meses de garantia");
    expect(porId["office-i5-6a"].aVista).toBe(2999);
    expect(porId["office-i5-6a"].specs.join(" ")).toContain("Fonte 200W");
    expect(porId["office-i5-6a"].nome).toContain("i5 6ª geração");
    expect(porId["office-i5-6a"].specs.join(" ")).toContain("16GB DDR4");
    expect(porId["office-i5-6a"].specs.join(" ")).toContain("SSD 240GB");
    expect(porId["office-i5"].setup).toBeUndefined();

    const link = linkDoModelo(porId.zyon.nome, porId.zyon.aVista, porId.zyon.parcela);
    const texto = decodeURIComponent(link.split("text=")[1]);
    expect(link.startsWith("https://wa.me/5519987510267?text=")).toBe(true);
    expect(texto).toContain("Desktop Gamer ZYON");
    expect(texto).toContain("R$ 1.999,00");
    expect(landing).toContain("Modelos à pronta entrega");
    expect(landing).toContain("Montados e testados na nossa loja.");
    expect(landing).toContain("PCs Gamer (${nGamer})");
    expect(landing).toContain("Office (${nOffice})");
    expect(landing).toContain("Todos (${MODELOS.length})");
    expect(landing).toContain("modelo.fotos");
    expect(landing).toContain("fotos reais");
    expect(dados).toContain("/images/kit-gamer/real/zyon.jpg");
    expect(dados).toContain("/images/kit-gamer/real/office-i5-6a.jpg");
    for (const modelo of MODELOS) {
      expect(modelo.fotos.length, modelo.id).toBeGreaterThanOrEqual(3);
      expect(modelo.fotos.length, modelo.id).toBeLessThanOrEqual(5);
      for (const foto of modelo.fotos) {
        expect(fs.existsSync(path.join(raiz, "public", foto)), foto).toBe(true);
      }
    }
    expect(landing).toContain("aspect-square");
  });
});
