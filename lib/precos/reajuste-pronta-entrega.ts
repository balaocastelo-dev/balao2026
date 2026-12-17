// ============================================================
// Reajuste de 66% nos produtos de pronta entrega (fornecedores locais).
//
// Pedido do Thiago em 17/12/2026: "Todo produto que tiver pronta entrega que
// são do nosso fornecedores locais ... sofreram reajuste de 66%".
//
// Vale para toda fonte marcada como fornecedor local (fontes_preco.pronta_entrega
// = 1, que é o que põe o selo "Pronta entrega" no produto): Robson Atacado,
// TOB Distribuição, TechSupri e Domarkim. Entra DEPOIS da margem e da faixa de
// preço, então toda releitura da fonte e todo recálculo de margem mantêm o
// reajuste (ele não se perde nem se aplica duas vezes, porque o preço é sempre
// recalculado a partir do preço de origem).
// ============================================================

import { arredondar, formatarNumero, PARCELAS_DA_LOJA, type PrecoDeVenda } from "./calculo";

export const FATOR_REAJUSTE_PRONTA_ENTREGA = 1.66;

export function aplicarReajusteProntaEntrega(venda: PrecoDeVenda, prontaEntrega: boolean | undefined): PrecoDeVenda {
  if (!prontaEntrega || !(venda.pix > 0)) return venda;
  const pix = arredondar(venda.pix * FATOR_REAJUSTE_PRONTA_ENTREGA);
  const cartao = Math.max(pix, arredondar((venda.cartao > 0 ? venda.cartao : venda.pix) * FATOR_REAJUSTE_PRONTA_ENTREGA));
  const parcelas = Number(venda.installment.match(/^(\d+)x/)?.[1]) || PARCELAS_DA_LOJA;
  const desconto = cartao > 0 ? Math.round((1 - pix / cartao) * 100) : 0;
  return {
    pix,
    cartao,
    price: formatarNumero(pix),
    price_card: `R$ ${formatarNumero(cartao)}`,
    installment: `${parcelas}x de R$ ${formatarNumero(arredondar(cartao / parcelas))}`,
    discount_pix: `${Math.max(0, desconto)}%`,
  };
}
