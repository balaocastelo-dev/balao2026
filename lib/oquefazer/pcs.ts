// O que conta como PC vendido quando a venda vem do MEU BLING.
// Notebook, peça avulsa e periférico ficam de fora. O nome do vendedor
// no ERP precisa bater com a equipe do plano (Brendon no sistema vira Brendom aqui).

import { ehPessoa, type PessoaId } from "@/lib/oquefazer/pessoas";

export function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const NAO_E_PC = /notebook|laptop|macbook|iphone|ipad|impressora|monitor|mouse|teclado|headset|fone|roteador|nobreak|estabilizador|ssd\b|hd\b|memoria|placa de video|periferico|fonte\b|gabinete avulso|celular|tablet/;
const E_PC = /\b(computador|desktop)\b|\bpc gamer\b|\bpc office\b|\bpc completo\b|^pc\b|\bpc (gamer|office|completo|i[357]|ryzen)\b/;

export function itemEhPc(nome: string): boolean {
  const t = semAcento(nome || "");
  if (!t) return false;
  if (NAO_E_PC.test(t) && !/\b(computador|desktop)\b|\bpc gamer\b/.test(t)) return false;
  if (/notebook|laptop|macbook/.test(t)) return false;
  return E_PC.test(t);
}

export function pessoaDoNome(nome: string | null | undefined): PessoaId | null {
  const n = semAcento(nome || "");
  if (!n) return null;
  if (n.includes("thiago")) return "thiago";
  if (n.includes("julia")) return "julia";
  if (n.includes("brendom") || n.includes("brendon")) return "brendom";
  if (n.includes("isabella") || n.includes("isabela")) return "isabella";
  if (n.includes("assist")) return "assistencia";
  if (ehPessoa(n.trim())) return n.trim() as PessoaId;
  return null;
}

export interface ItemDeVenda {
  nome: string;
  quantidade: number;
  valor: number;
  total?: number;
}

export function pcsDaVenda(itens: ItemDeVenda[]): { qtd: number; valor: number; nomes: string[] } {
  let qtd = 0;
  let valor = 0;
  const nomes: string[] = [];
  for (const item of itens) {
    if (!itemEhPc(item.nome)) continue;
    const unidades = Number.isFinite(item.quantidade) && item.quantidade > 0 ? item.quantidade : 1;
    const total =
      Number.isFinite(item.total) && (item.total as number) > 0
        ? (item.total as number)
        : (Number.isFinite(item.valor) ? item.valor : 0) * unidades;
    qtd += unidades;
    valor += total;
    nomes.push(item.nome);
  }
  return { qtd, valor: Math.round(valor * 100) / 100, nomes };
}
