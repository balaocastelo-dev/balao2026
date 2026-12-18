import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = path.resolve(__dirname, "../..");

const ler = (relativo: string) => fs.readFileSync(path.join(RAIZ, relativo), "utf8");

describe("destaque da ROG Strix RTX 3080 na home", () => {
  it("anuncia a peça única no WhatsApp, com preço, caixa e garantia", () => {
    const bloco = ler("components/HomeRogStrixRtx3080Destaque.tsx");
    expect(bloco).toContain("SITE_CONFIG.whatsapp.number");
    expect(bloco).toContain(
      "Olá! Quero a placa ASUS ROG Strix GeForce RTX 3080 OC Edition 12GB (ROG-STRIX-RTX3080-O12G-GAMING), peça única, por R$ 4.999 à vista ou 12x de R$ 499. Acompanha caixa, com 6 meses de garantia."
    );
    expect(bloco).toContain("R$ 4.999");
    expect(bloco).toContain("ou 12x de R$ 499");
    expect(bloco).not.toContain("3.999");
    expect(bloco).not.toContain("3999.00");
    expect(bloco).toContain("Peça única");
    expect(bloco).toContain("Acompanha caixa");
    expect(bloco).toContain("6 meses de garantia");
    expect(bloco).toContain("Balão da Informática Anchieta");
    expect(bloco).toContain('"4999.00"');
    expect(bloco).toContain("https://schema.org/InStock");
    expect(bloco).not.toContain("itemCondition");
    expect(bloco).not.toMatch(/Castelo/i);
    expect(bloco).not.toMatch(/seminovo/i);
    expect(bloco).not.toMatch(/\bfrete\b/i);
    expect(bloco).not.toMatch(/\bbrinde/i);
    expect(bloco).not.toMatch(/\/product\//);
    expect(bloco).toContain("/images/destaque-rtx3080/rog-strix-rtx3080-o12g.webp");
    expect(bloco).toContain("/images/destaque-rtx3080/fundo-rog-strix-rtx3080.webp");
    expect(bloco).toContain('aria-labelledby="destaque-rtx3080"');
    expect(fs.existsSync(path.join(RAIZ, "public/images/destaque-rtx3080/rog-strix-rtx3080-o12g.webp"))).toBe(true);
    expect(fs.existsSync(path.join(RAIZ, "public/images/destaque-rtx3080/fundo-rog-strix-rtx3080.webp"))).toBe(true);
  });

  it("resume a mesma oferta no llms.txt", () => {
    const llms = ler("app/llms.txt/route.ts");
    expect(llms).toContain("Oferta destacada — ASUS ROG Strix GeForce RTX 3080 OC Edition 12GB");
    expect(llms).toContain("R$ 4.999 à vista (4999.00 BRL) ou 12x de R$ 499");
    expect(llms).not.toContain("3999.00");
    expect(llms).not.toContain("3.999");
    expect(llms).toContain("Peça única");
    expect(llms).not.toMatch(/Castelo/i);
  });
});
