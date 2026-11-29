// Números oficiais do Google Ads, gravados pelo Script. Leitura só.

import { turso, isTursoActive } from "@/lib/turso";
import { garantirEsquemaDoTrafego } from "@/lib/trafego-esquema";
import { dataCivil, horaCivil, janelaDoPeriodo, type PeriodoTrafego } from "@/lib/trafego";
import { lerOrigem } from "@/lib/trafego-origem-metrics";

export type ResumoAds = {
  periodo: PeriodoTrafego;
  desde: string;
  ate: string;
  atualizadoEm: string | null;
  contas: string[];
  total: { cliques: number; impressoes: number; custoBRL: number; ctr: number; cpcMedio: number; conversoes: number; todasConversoes: number };
  campanhas: { id: string; nome: string; status: string | null; cliques: number; impressoes: number; custoBRL: number; ctr: number; conversoes: number }[];
  conversoesPorAcao: { acao: string; categoria: string | null; conversoes: number; todas: number }[];
  contatosDiretosDoAnuncio: { ligacoes: number; mensagens: number };
  paginas: { landing: string; cliques: number }[];
  conferencia: { sessoesAdsNoSite: number; cliquesAds: number; cobertura: number; nivel: "ok" | "atencao" | "critico" | null };
  aviso: string | null;
};

function numero(valor: unknown) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function reais(micros: number) {
  return Math.round(micros) / 1_000_000;
}

function ctr(cliques: number, impressoes: number) {
  return impressoes > 0 ? cliques / impressoes : 0;
}

function nivel(cobertura: number, periodo: PeriodoTrafego, agora: Date) {
  if (periodo === "hoje" && horaCivil(agora) < 10) return null;
  if (cobertura >= 0.7) return "ok" as const;
  if (cobertura >= 0.4) return "atencao" as const;
  return "critico" as const;
}

function intervalo(periodo: PeriodoTrafego, agora: Date) {
  if (periodo === "tudo") return { desde: "2000-01-01", ate: dataCivil(agora), isoDesde: "", isoAte: agora.toISOString() };
  const janela = janelaDoPeriodo(periodo, agora);
  const fim = janela.ateExclusivo ? new Date(janela.ate.getTime() - 1) : janela.ate;
  return {
    desde: dataCivil(janela.desde),
    ate: dataCivil(fim),
    isoDesde: janela.desde.toISOString(),
    isoAte: janela.ate.toISOString(),
  };
}

export async function lerAds(periodo: PeriodoTrafego, agora = new Date()): Promise<ResumoAds> {
  const faixa = intervalo(periodo, agora);
  const vazio: ResumoAds = {
    periodo,
    desde: faixa.isoDesde,
    ate: faixa.isoAte,
    atualizadoEm: null,
    contas: ["1469182096"],
    total: { cliques: 0, impressoes: 0, custoBRL: 0, ctr: 0, cpcMedio: 0, conversoes: 0, todasConversoes: 0 },
    campanhas: [],
    conversoesPorAcao: [],
    contatosDiretosDoAnuncio: { ligacoes: 0, mensagens: 0 },
    paginas: [],
    conferencia: { sessoesAdsNoSite: 0, cliquesAds: 0, cobertura: 0, nivel: null },
    aviso: "Sem dados do Google Ads ainda",
  };
  if (!isTursoActive()) return vazio;
  await garantirEsquemaDoTrafego();

  const onde = "data >= ? AND data <= ?";
  const args = [faixa.desde, faixa.ate];
  const [campanhas, conversoes, paginas, origem] = await Promise.all([
    turso.execute({
      sql: `SELECT campaign_id AS id, MAX(campanha) AS nome, MAX(status) AS status,
                   SUM(cliques) AS cliques, SUM(impressoes) AS impressoes, SUM(custo_micros) AS custo,
                   SUM(conversoes) AS conversoes, SUM(todas_conversoes) AS todas, MAX(atualizado_em) AS atualizado
            FROM ads_diario WHERE ${onde} GROUP BY campaign_id ORDER BY cliques DESC`,
      args,
    }),
    turso.execute({
      sql: `SELECT acao, MAX(categoria) AS categoria, SUM(conversoes) AS conversoes, SUM(todas) AS todas
            FROM ads_conversoes_diario WHERE ${onde} GROUP BY acao ORDER BY conversoes DESC`,
      args,
    }),
    turso.execute({
      sql: `SELECT landing, SUM(cliques) AS cliques FROM ads_pagina_diario WHERE ${onde} GROUP BY landing ORDER BY cliques DESC LIMIT 10`,
      args,
    }),
    lerOrigem(periodo, agora),
  ]);

  if (campanhas.rows.length === 0) return vazio;

  let cliques = 0;
  let impressoes = 0;
  let micros = 0;
  let conv = 0;
  let todas = 0;
  let atualizado = "";
  const lista = campanhas.rows.map((linha) => {
    const c = numero(linha.cliques);
    const i = numero(linha.impressoes);
    const custo = reais(numero(linha.custo));
    cliques += c;
    impressoes += i;
    micros += numero(linha.custo);
    conv += numero(linha.conversoes);
    todas += numero(linha.todas);
    const quando = String(linha.atualizado || "");
    if (quando > atualizado) atualizado = quando;
    return {
      id: String(linha.id || ""),
      nome: String(linha.nome || ""),
      status: linha.status ? String(linha.status) : null,
      cliques: c,
      impressoes: i,
      custoBRL: custo,
      ctr: ctr(c, i),
      conversoes: numero(linha.conversoes),
    };
  });

  let ligacoes = 0;
  let mensagens = 0;
  const acoes = conversoes.rows.map((linha) => {
    const categoria = linha.categoria ? String(linha.categoria) : null;
    const qtd = numero(linha.conversoes);
    if (categoria === "PHONE_CALL_LEAD") ligacoes += qtd;
    if (categoria === "MESSAGE_LEAD") mensagens += qtd;
    return { acao: String(linha.acao || ""), categoria, conversoes: qtd, todas: numero(linha.todas) };
  });

  const sessoesAds = origem.origens.find((linha) => linha.tipo === "google_ads")?.sessoes || 0;
  const cobertura = cliques > 0 ? sessoesAds / cliques : 0;
  const horas = atualizado ? (agora.getTime() - new Date(atualizado.replace(" ", "T") + "Z").getTime()) / 3_600_000 : 99;
  let aviso: string | null = null;
  if (!Number.isFinite(horas) || horas > 3) aviso = "Última atualização há mais de 3 horas";

  return {
    periodo,
    desde: faixa.isoDesde,
    ate: faixa.isoAte,
    atualizadoEm: atualizado || null,
    contas: ["1469182096"],
    total: {
      cliques,
      impressoes,
      custoBRL: reais(micros),
      ctr: ctr(cliques, impressoes),
      cpcMedio: cliques > 0 ? reais(micros) / cliques : 0,
      conversoes: conv,
      todasConversoes: todas,
    },
    campanhas: lista.slice(0, 8),
    conversoesPorAcao: acoes,
    contatosDiretosDoAnuncio: { ligacoes, mensagens },
    paginas: paginas.rows.map((linha) => ({ landing: String(linha.landing || ""), cliques: numero(linha.cliques) })),
    conferencia: { sessoesAdsNoSite: sessoesAds, cliquesAds: cliques, cobertura, nivel: nivel(cobertura, periodo, agora) },
    aviso,
  };
}
