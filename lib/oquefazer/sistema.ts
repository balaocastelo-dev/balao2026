// PCs vendidos no MEU BLING (/sistema) entram no placar.
// A lista de vendas não traz os itens: cada venda nova pede o detalhe,
// no máximo 20 por chamada, para não estourar a cota do MySQL nem o ERP.
// Sem MEU_BLING_CHAVE o placar fica só com o lançamento manual.

import { chamarSistema, SemAcessoAoSistema, type VendaDoSistema } from "@/lib/pdv/sistema";
import { lerVendasDoSistema, type VendaDaLista } from "@/lib/arena/sistema";
import { inserirVenda, sistemasJaGravados } from "@/lib/oquefazer/banco";
import { ehData } from "@/lib/oquefazer/datas";
import { pcsDaVenda, pessoaDoNome } from "@/lib/oquefazer/pcs";

export const DETALHES_POR_CHAMADA = 20;

export interface ResultadoDaPuxada {
  ok: boolean;
  motivo: string | null;
  lidas: number;
  gravadas: number;
  semPessoa: number;
  semPc: number;
  faltam: number;
  erros: number;
  modo: string | null;
}

export function chaveDoSistema(): boolean {
  return Boolean((process.env.MEU_BLING_CHAVE || "").trim());
}

function diasEntre(de: string, ate: string): number {
  const a = Date.parse(`${de}T00:00:00Z`);
  const b = Date.parse(`${ate}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export async function puxarPcsDoSistema(de: string, ate: string): Promise<ResultadoDaPuxada> {
  const vazio = (motivo: string): ResultadoDaPuxada => ({
    ok: false,
    motivo,
    lidas: 0,
    gravadas: 0,
    semPessoa: 0,
    semPc: 0,
    faltam: 0,
    erros: 0,
    modo: null,
  });
  if (!chaveDoSistema()) {
    return vazio("Falta MEU_BLING_CHAVE na Vercel. O placar aceita lançamento manual.");
  }
  if (!ehData(de) || !ehData(ate) || de > ate || diasEntre(de, ate) > 31) {
    return vazio("Período inválido. Peça no máximo um mês por vez.");
  }
  let leitura;
  try {
    leitura = await lerVendasDoSistema(de, ate, { limiteMs: 20_000 });
  } catch (erro) {
    const msg = erro instanceof SemAcessoAoSistema ? erro.message : "O MEU BLING não respondeu.";
    return vazio(msg);
  }
  const abertas = leitura.vendas.filter((v) => !v.cancelada && !(v.situacao && v.situacao.cancelamento));
  const ids = abertas.map((v) => String(v.id));
  const ja = await sistemasJaGravados(ids);
  const novas = abertas.filter((v) => !ja.has(String(v.id)));
  const lote = novas.slice(0, DETALHES_POR_CHAMADA);
  let gravadas = 0;
  let semPessoa = 0;
  let semPc = 0;
  let erros = 0;
  for (const venda of lote) {
    const conta = await contabilizar(venda);
    if (conta === "pessoa") semPessoa += 1;
    else if (conta === "pc") semPc += 1;
    else if (conta === "gravada") gravadas += 1;
    else erros += 1;
  }
  return {
    ok: true,
    motivo: leitura.completo ? null : "A leitura do período parou no meio. Chame de novo para continuar.",
    lidas: abertas.length,
    gravadas,
    semPessoa,
    semPc,
    faltam: Math.max(0, novas.length - lote.length),
    erros,
    modo: leitura.modo,
  };
}

async function contabilizar(venda: VendaDaLista): Promise<"gravada" | "pessoa" | "pc" | "erro"> {
  const pessoa = pessoaDoNome(venda.vendedor?.nome);
  if (!pessoa) return "pessoa";
  let detalhe: VendaDoSistema | null = null;
  try {
    detalhe = await chamarSistema<{ venda?: VendaDoSistema }>("GET", `/vendas/${venda.id}`).then((r) => r.venda ?? null);
  } catch {
    return "erro";
  }
  const pcs = pcsDaVenda(
    (detalhe?.itens || []).map((item) => ({
      nome: item.nome,
      quantidade: item.quantidade,
      valor: item.valor,
      total: item.total,
    }))
  );
  if (pcs.qtd <= 0) return "pc";
  const dia = (venda.data || detalhe?.data || "").slice(0, 10);
  if (!ehData(dia)) return "erro";
  const r = await inserirVenda({
    pessoa,
    dia,
    qtd: Math.round(pcs.qtd),
    valor: pcs.valor,
    origem: "sistema",
    sistemaId: String(venda.id),
    item: pcs.nomes.join(", "),
  });
  return r === "gravada" || r === "duplicada" ? "gravada" : "erro";
}
