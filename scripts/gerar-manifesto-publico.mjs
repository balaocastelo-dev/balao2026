// Monta a lista de arquivos de public/ para o proxy.
// O proxy não roda no Node e não lê o disco. O next.config chama este
// script no build (e no dev) e grava lib/arquivos-publicos.gerado.ts.
// Só reescreve o arquivo quando a lista muda, para não disparar rebuild.

import fs from "node:fs";
import path from "node:path";

const raiz = process.cwd();
const publico = path.join(raiz, "public");
const destino = path.join(raiz, "lib", "arquivos-publicos.gerado.ts");

function listar(dir) {
  const saida = [];
  for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
    const absoluto = path.join(dir, entrada.name);
    if (entrada.isDirectory()) {
      saida.push(...listar(absoluto));
      continue;
    }
    let arquivo = entrada.isFile();
    if (!arquivo && !entrada.isDirectory()) {
      const st = fs.statSync(absoluto);
      if (st.isDirectory()) {
        saida.push(...listar(absoluto));
        continue;
      }
      arquivo = st.isFile();
    }
    if (!arquivo) continue;
    const rel = path.relative(publico, absoluto).split(path.sep).join("/");
    saida.push(`/${rel}`);
  }
  return saida;
}

const arquivos = listar(publico).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
const linhas = arquivos.map((item) => `  ${JSON.stringify(item)},`).join("\n");
const corpo = `// Gerado por scripts/gerar-manifesto-publico.mjs. Não edite à mão.
// Lista dos arquivos de public/, para o proxy decidir o 404 sem ler o disco.

export const ARQUIVOS_PUBLICOS: readonly string[] = [
${linhas}
];
`;

if (!fs.existsSync(destino) || fs.readFileSync(destino, "utf8") !== corpo) {
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, corpo);
}
