import listaBruta from "@/data/oquefazer/catalogo-pcs.json";

export interface ConfigDoPc {
  processador: string;
  placaMae: string;
  memoria: string;
  armazenamento: string;
  placaVideo: string;
  fonte: string;
  gabinete: string;
}

export interface PcDoCatalogo {
  id: string;
  nome: string;
  categoria: "office" | "gamer" | "b2b" | string;
  config: ConfigDoPc;
  preco: number;
  precoParcelado: string;
  descricao: string;
  imagem: string;
  exemplo: boolean;
  vendas2026: number;
}

const CAMPOS: (keyof ConfigDoPc)[] = ["processador", "placaMae", "memoria", "armazenamento", "placaVideo", "fonte", "gabinete"];

export const ROTULO_CONFIG: Record<keyof ConfigDoPc, string> = {
  processador: "Processador",
  placaMae: "Placa-mãe",
  memoria: "Memória",
  armazenamento: "Armazenamento",
  placaVideo: "Placa de vídeo",
  fonte: "Fonte",
  gabinete: "Gabinete",
};

export const ROTULO_CATEGORIA: Record<string, string> = {
  office: "Office",
  gamer: "Gamer",
  b2b: "Empresa",
};

function texto(valor: unknown, limite = 500): string {
  return typeof valor === "string" ? valor.trim().slice(0, limite) : "";
}

export function carregarCatalogo(): PcDoCatalogo[] {
  const lista = Array.isArray(listaBruta) ? listaBruta : [];
  return lista
    .map((item) => {
      const p = item as Record<string, unknown>;
      const id = texto(p.id, 40);
      const nome = texto(p.nome, 120);
      if (!id || !nome) return null;
      const configBruta = (p.config && typeof p.config === "object" ? p.config : {}) as Record<string, unknown>;
      const config = {} as ConfigDoPc;
      for (const campo of CAMPOS) config[campo] = texto(configBruta[campo], 120);
      const preco = Number(p.preco);
      return {
        id,
        nome,
        categoria: texto(p.categoria, 20) || "office",
        config,
        preco: Number.isFinite(preco) ? preco : 0,
        precoParcelado: texto(p.precoParcelado, 80),
        descricao: texto(p.descricao, 600),
        imagem: texto(p.imagem, 180),
        exemplo: Boolean(p.exemplo),
        vendas2026: Number.isFinite(Number(p.vendas2026)) ? Number(p.vendas2026) : 0,
      };
    })
    .filter((p): p is PcDoCatalogo => Boolean(p));
}

export function urlDaImagem(pc: PcDoCatalogo): string {
  if (!pc.imagem) return "";
  if (pc.imagem.startsWith("/") || pc.imagem.startsWith("http")) return pc.imagem;
  return `/oquefazer/${pc.imagem}`;
}

export function resumoDaConfig(pc: PcDoCatalogo): string {
  return [pc.config.processador, pc.config.memoria, pc.config.armazenamento, pc.config.placaVideo].filter(Boolean).join(" · ");
}

export function catalogoParaOAgente(pcs = carregarCatalogo()): string {
  return pcs
    .map((pc) => `${pc.nome} (${pc.categoria}) — R$ ${pc.preco.toFixed(2).replace(".", ",")} — ${resumoDaConfig(pc)}. ${pc.descricao}`)
    .join("\n");
}
