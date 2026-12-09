// Constantes pequenas, sem importar o resto, para o follow-up e os testes
// não puxarem o site inteiro à toa.

export type Intencao = "seguir" | "parar" | "fechar" | "humano";

/** Quando o envio falha, tenta de novo neste prazo (o cron roda a cada 15 min). */
export const INTERVALO_CURTO_MS = 15 * 60_000;

export const STATUS = [
  "ativo",
  "respondeu",
  "quer_fechar",
  "vendido",
  "perdido",
  "parado",
  "nao_contatar",
] as const;

export type StatusLead = (typeof STATUS)[number];

export const ROTULO_STATUS: Record<StatusLead, string> = {
  ativo: "Ativo",
  respondeu: "Respondeu",
  quer_fechar: "Quer fechar",
  vendido: "Vendido",
  perdido: "Perdido",
  parado: "Parado",
  nao_contatar: "Não contatar",
};
