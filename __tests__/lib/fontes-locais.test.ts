import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = path.resolve(import.meta.dirname, "../..");

function arquivos(dir: string): string[] {
  const saida: string[] = [];
  for (const nome of readdirSync(dir)) {
    if (nome === "node_modules" || nome === ".next") continue;
    const caminho = path.join(dir, nome);
    if (statSync(caminho).isDirectory()) saida.push(...arquivos(caminho));
    else if (/\.(tsx?|mjs|css)$/.test(nome)) saida.push(caminho);
  }
  return saida;
}

describe("fontes locais", () => {
  it("nenhum arquivo do site pede next/font/google", () => {
    const usos: string[] = [];
    for (const pasta of ["app", "components", "lib"]) {
      for (const arquivo of arquivos(path.join(RAIZ, pasta))) {
        const texto = readFileSync(arquivo, "utf8");
        if (/from ["']next\/font\/google["']/.test(texto)) usos.push(path.relative(RAIZ, arquivo));
      }
    }
    expect(usos).toEqual([]);
  });
});
