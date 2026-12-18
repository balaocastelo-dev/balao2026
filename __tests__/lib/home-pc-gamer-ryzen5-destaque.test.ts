import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = path.resolve(__dirname, "../..");

const ler = (relativo: string) => fs.readFileSync(path.join(RAIZ, relativo), "utf8");

describe("PC Gamer Ryzen 5 5500 + RTX 2060 vendido", () => {
  it("saiu da home e o bloco fixo não volta com o componente", () => {
    const pagina = ler("app/page.tsx");
    expect(pagina).not.toContain("HomePcGamerRyzen5Destaque");
    expect(pagina).not.toContain("Ryzen 5 5500 + RTX 2060");
    expect(pagina).not.toContain("destaque-pc-gamer-ryzen5");
    expect(fs.existsSync(path.join(RAIZ, "components/HomePcGamerRyzen5Destaque.tsx"))).toBe(false);
    expect(fs.existsSync(path.join(RAIZ, "public/images/pc-gamer-gta6"))).toBe(false);
  });

  it("não anuncia a oferta vendida no resumo para as IAs", () => {
    const llms = ler("app/llms.txt/route.ts");
    expect(llms).not.toContain("Oferta destacada — PC Gamer Ryzen 5 5500");
    expect(llms).not.toContain("2999.00 BRL");
    expect(llms).toContain("## Notebooks seminovos");
  });

  it("o lugar do destaque agora é a ROG Strix RTX 3080", () => {
    const pagina = ler("app/page.tsx");
    const card = pagina.indexOf("<HomeRogStrixRtx3080Destaque />");
    const pilares = pagina.indexOf("<HomeTrustPillars />");
    expect(card).toBeGreaterThan(-1);
    expect(pilares).toBeGreaterThan(card);
    expect(pagina.slice(card - 80, card)).toContain("!navegando");
    expect(fs.existsSync(path.join(RAIZ, "components/HomeRogStrixRtx3080Destaque.tsx"))).toBe(true);
  });
});
