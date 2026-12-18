import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = path.resolve(__dirname, "../..");

const ler = (relativo: string) => fs.readFileSync(path.join(RAIZ, relativo), "utf8");

describe("destaque do Desktop Gamer Supreme na home", () => {
  it("repete o cartaz no WhatsApp, no preço e na garantia", () => {
    const bloco = ler("components/HomeDesktopGamerSupremeDestaque.tsx");
    expect(bloco).toContain("SITE_CONFIG.whatsapp.number");
    expect(bloco).toContain("Intel Core i7-10700K");
    expect(bloco).toContain("16GB DDR4");
    expect(bloco).toContain("SSD 128GB NVMe");
    expect(bloco).toContain("Water cooler 360mm");
    expect(bloco).toContain("GeForce GTX 1650 4GB");
    expect(bloco).toContain("Windows 11 trial e Office 2019 trial");
    expect(bloco).toContain("R$ 4.999");
    expect(bloco).toContain("ou 12x de R$ 499 sem juros");
    expect(bloco).toContain("Deixe seu setup completo");
    expect(bloco).toContain("R$ 999 a mais");
    expect(bloco).toContain("Garantia de 1 ano contra defeitos");
    expect(bloco).toContain("Produto revisado e com garantia");
    expect(bloco).toContain("Ideal para games e entretenimento");
    expect(bloco).toContain("Ótimo para estudos e trabalho");
    expect(bloco).toContain("Balão da Informática Anchieta");
    expect(bloco).toContain('"4999.00"');
    expect(bloco).toContain("https://schema.org/InStock");
    expect(bloco).not.toMatch(/Castelo/i);
    expect(bloco).not.toMatch(/\/product\//);
    expect(bloco).toContain("/images/destaque-desktop-supreme/gabinete-aquario.webp");
    expect(bloco).toContain("/images/destaque-desktop-supreme/fundo-aquario.webp");
    expect(bloco).toContain('aria-labelledby="destaque-desktop-supreme"');
    expect(fs.existsSync(path.join(RAIZ, "public/images/destaque-desktop-supreme/gabinete-aquario.webp"))).toBe(true);
    expect(fs.existsSync(path.join(RAIZ, "public/images/destaque-desktop-supreme/fundo-aquario.webp"))).toBe(true);
  });

  it("entra no resumo para as IAs junto com a placa", () => {
    const llms = ler("app/llms.txt/route.ts");
    expect(llms).toContain("Oferta destacada — Desktop Gamer Supreme");
    expect(llms).toContain("4999.00 BRL");
    expect(llms).toContain("Oferta destacada — ASUS ROG Strix GeForce RTX 3080 OC Edition 12GB");
    expect(llms.indexOf("Desktop Gamer Supreme")).toBeGreaterThan(llms.indexOf("RTX 3080 OC Edition 12GB"));
    expect(llms).not.toMatch(/Castelo/i);
  });
});
