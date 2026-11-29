import type { FormatoDoArtigo } from "./tipos";

/**
 * Os cinco horários da rotina diária, na ordem em que aparecem no site.
 * Campinas não tem horário de verão desde 2019: a hora é sempre -03:00.
 *
 * O tipo sai do artigo: `formato` "brasil" ou "highend", categoria
 * `noticias`, `formato` "dica", e o resto é o artigo principal. A tarefa
 * noturna declara o slot com `--tipo`, para não ocupar o horário de outra.
 */
export const TIPOS_DA_ROTINA = ["principal", "brasil", "noticia", "highend", "dica"] as const;

export type TipoDaRotina = (typeof TIPOS_DA_ROTINA)[number];

export type SlotDaRotina = {
  /** Hora em que o artigo aparece, no fuso de Campinas. */
  hora: string;
  /** Nome que o comando `preparar` mostra. */
  nome: string;
};

export const ROTINA: Record<TipoDaRotina, SlotDaRotina> = {
  principal: { hora: "06:00", nome: "artigo principal (manhã)" },
  brasil: { hora: "09:00", nome: "envio para todo o Brasil (manhã)" },
  noticia: { hora: "12:00", nome: "notícia (meio-dia)" },
  highend: { hora: "15:00", nome: "alto desempenho (tarde)" },
  dica: { hora: "18:00", nome: "dica (fim da tarde)" },
};

/** O que o cartão mostra depois do tempo de leitura. */
export const ROTULO_DO_FORMATO: Record<FormatoDoArtigo, string> = {
  dica: "Dica rápida",
  brasil: "Todo o Brasil",
  highend: "Alto desempenho",
};

export function ehTipoDaRotina(valor: string): valor is TipoDaRotina {
  return Object.prototype.hasOwnProperty.call(ROTINA, valor);
}

export function tipoDaRotina(artigo: { categoria?: unknown; formato?: unknown }): TipoDaRotina {
  if (artigo.formato === "brasil") return "brasil";
  if (artigo.formato === "highend") return "highend";
  if (artigo.categoria === "noticias") return "noticia";
  if (artigo.formato === "dica") return "dica";
  return "principal";
}

/**
 * A tarefa noturna declara o slot com `--tipo`. Em brasil e highend o
 * formato entra no artigo quando o arquivo ainda não trouxe; nos outros
 * tipos o comando só confere se o artigo é mesmo daquele slot.
 */
export function aplicarTipoPedido(
  bruto: { formato?: unknown; categoria?: unknown },
  pedido: string,
): { ok: true } | { ok: false; erro: string } {
  if (!ehTipoDaRotina(pedido)) {
    return { ok: false, erro: `Tipo desconhecido "${pedido}". Use: ${TIPOS_DA_ROTINA.join(", ")}.` };
  }
  if (pedido === "brasil" || pedido === "highend") {
    if (bruto.formato !== undefined && bruto.formato !== pedido) {
      return {
        ok: false,
        erro: `O artigo diz formato "${String(bruto.formato)}", mas a tarefa pediu --tipo ${pedido}.`,
      };
    }
    bruto.formato = pedido;
    return { ok: true };
  }
  const atual = tipoDaRotina(bruto);
  if (atual !== pedido) {
    return { ok: false, erro: `Este artigo é do tipo ${atual}, mas a tarefa pediu --tipo ${pedido}.` };
  }
  return { ok: true };
}
