import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = path.resolve(__dirname, "../..");

const ler = (relativo: string) => fs.readFileSync(path.join(RAIZ, relativo), "utf8");

describe("notebook Predator Helios 300 vendido", () => {
  it("saiu da home e o bloco fixo não volta com o componente", () => {
    const pagina = ler("app/page.tsx");
    expect(pagina).not.toContain("HomePredatorHeliosDestaque");
    expect(pagina).not.toContain("Helios 300");
    expect(pagina).not.toContain("destaque-predator");
    expect(pagina).toContain("<HomePcGamerRyzen5Destaque />");
    expect(fs.existsSync(path.join(RAIZ, "components/HomePredatorHeliosDestaque.tsx"))).toBe(false);
    expect(fs.existsSync(path.join(RAIZ, "public/images/destaque-predator"))).toBe(false);
  });
});
