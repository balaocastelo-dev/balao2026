// Texto que o quiz abre no WhatsApp. Só entra o que a pessoa respondeu
// e, quando houver, o produto e o preço que estão no catálogo.

import { SITE_CONFIG } from "@/lib/config";
import { comOrigem } from "@/lib/whatsapp/origem";
import { rotuloDaResposta, type RespostasDoQuiz } from "./fluxo";
import type { Recomendacao } from "./recomendar";

const SITE = "https://www.balao.info";

export function textoDoWhatsApp(r: RespostasDoQuiz, rec: Recomendacao): string {
  const linhas = ["Olá! Fiz o quiz Qual PC é ideal pra você? no site da Balão da Informática.", ""];
  if (r.nome) linhas.push(`Meu nome: ${r.nome}`, "");
  linhas.push(
    `Uso: ${rotuloDaResposta(r.uso)}`,
    `Formato: ${rotuloDaResposta(r.formato)}`,
    `Detalhe: ${rotuloDaResposta(r.detalhe)}`,
    `Investimento: ${rotuloDaResposta(r.faixa)}`,
    `Periféricos: ${rotuloDaResposta(r.perifericos)}`,
    `Prazo: ${rotuloDaResposta(r.prazo)}`,
    `Onde: ${rotuloDaResposta(r.onde)}`,
    `Pagamento: ${rotuloDaResposta(r.pagamento)}`,
    "",
    `Recomendação: ${rec.titulo}`
  );

  if (rec.produto && rec.preco) {
    linhas.push(`Preço no site agora: ${rec.preco}`);
    if (rec.foraDaFaixa) linhas.push("Essa opção está fora da faixa que marquei. Quero a mais próxima.");
    const caminho = rec.produto.href.startsWith("http") ? rec.produto.href : `${SITE}${rec.produto.href}`;
    linhas.push(`Página: ${caminho}`);
    if (rec.produto.nome && rec.produto.nome !== rec.titulo) linhas.push(`Nome no catálogo: ${rec.produto.nome}`);
  } else {
    linhas.push("Sem preço fechado no site — quero a configuração com o estoque de hoje.");
    for (const ponto of rec.pontos) linhas.push(`- ${ponto}`);
  }

  linhas.push("");
  linhas.push(
    r.onde === "campinas"
      ? "Pode confirmar estoque, valor final e se dá para retirar no Cambuí?"
      : "Pode confirmar estoque, valor final e o envio para a minha cidade?"
  );
  return linhas.join("\n");
}

export function linkDoWhatsApp(texto: string): string {
  const base = `https://wa.me/${SITE_CONFIG.whatsapp.number}?text=${encodeURIComponent(texto)}`;
  return comOrigem(base, "Quiz de PC");
}
