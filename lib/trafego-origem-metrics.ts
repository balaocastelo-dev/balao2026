// Quebra do movimento por origem. Uma consulta por tabela, filtro em ts (sem função).

import { turso, isTursoActive } from "@/lib/turso";
import { garantirEsquemaDoTrafego } from "@/lib/trafego-esquema";
import { rotuloDaOrigem, type TipoDeOrigem } from "@/lib/origem";
import {
  filtroDePaginaOpcional,
  filtroDePaginaPublica,
  filtroSargavel,
  janelaDoPeriodo,
  type PeriodoTrafego,
} from "@/lib/trafego";

export type LinhaDeOrigem = {
  tipo: string;
  rotulo: string;
  sessoes: number;
  visitantes: number;
  pageviews: number;
  whatsapp: number;
  taxaWhatsApp: number;
};

export type ResumoDeOrigem = {
  periodo: PeriodoTrafego;
  desde: string;
  ate: string;
  total: { sessoes: number; visitantes: number; pageviews: number; whatsapp: number; telefone: number; email: number };
  origens: LinhaDeOrigem[];
  campanhas: { utmCampaign: string; sessoes: number; whatsapp: number }[];
  paginasDeEntradaAds: { landing: string; sessoes: number }[];
  semOrigem: { pageviews: number };
};

const CACHE_MS = 30_000;
const cache = new Map<string, { ate: number; valor: ResumoDeOrigem }>();

export function limparCacheDaOrigem() {
  cache.clear();
}

function numero(valor: unknown) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function vazio(periodo: PeriodoTrafego, agora: Date): ResumoDeOrigem {
  const janela = periodo === "tudo" ? null : janelaDoPeriodo(periodo, agora);
  return {
    periodo,
    desde: janela ? janela.desde.toISOString() : "",
    ate: (janela ? janela.ate : agora).toISOString(),
    total: { sessoes: 0, visitantes: 0, pageviews: 0, whatsapp: 0, telefone: 0, email: 0 },
    origens: [],
    campanhas: [],
    paginasDeEntradaAds: [],
    semOrigem: { pageviews: 0 },
  };
}

export async function lerOrigem(periodo: PeriodoTrafego, agora = new Date()): Promise<ResumoDeOrigem> {
  const resumo = vazio(periodo, agora);
  if (!isTursoActive()) return resumo;
  const chave = `${periodo}:${Math.floor(agora.getTime() / CACHE_MS)}`;
  const guardado = cache.get(chave);
  if (guardado && guardado.ate > Date.now()) return guardado.valor;

  await garantirEsquemaDoTrafego();
  const janela = periodo === "tudo" ? null : janelaDoPeriodo(periodo, agora);
  const instante = janela ? filtroSargavel("ts", janela.desde, janela.ate, janela.ateExclusivo) : { sql: "ts IS NOT NULL", args: [] as string[] };
  const paginas = filtroDePaginaPublica("page");
  const cliques = filtroDePaginaOpcional("page_path");
  const argsVisita = [...instante.args, ...paginas.args];
  const argsClique = [...instante.args, ...cliques.args];

  const [grupos, totais, semi, camps, landings, was] = await Promise.all([
    turso.execute({
      sql: `SELECT COALESCE(origem, '') AS tipo, SUM(nova_sessao) AS sessoes, COUNT(DISTINCT visitor_id) AS visitantes, COUNT(*) AS pageviews
            FROM site_visits WHERE ${instante.sql} AND ${paginas.sql} GROUP BY origem`,
      args: argsVisita,
    }),
    turso.execute({
      sql: `SELECT SUM(nova_sessao) AS sessoes, COUNT(DISTINCT visitor_id) AS visitantes, COUNT(*) AS pageviews
            FROM site_visits WHERE ${instante.sql} AND ${paginas.sql}`,
      args: argsVisita,
    }),
    turso.execute({
      sql: `SELECT COUNT(*) AS pageviews FROM site_visits
            WHERE ${periodo === "tudo" ? "(ts IS NULL OR origem IS NULL OR origem = '')" : `${instante.sql} AND (origem IS NULL OR origem = '')`}
              AND ${paginas.sql}`,
      args: periodo === "tudo" ? paginas.args : [...instante.args, ...paginas.args],
    }),
    turso.execute({
      sql: `SELECT utm_campaign AS campanha, SUM(nova_sessao) AS sessoes
            FROM site_visits
            WHERE origem = 'google_ads' AND utm_campaign IS NOT NULL AND utm_campaign <> '' AND ${instante.sql} AND ${paginas.sql}
            GROUP BY utm_campaign ORDER BY sessoes DESC LIMIT 8`,
      args: argsVisita,
    }),
    turso.execute({
      sql: `SELECT landing, SUM(nova_sessao) AS sessoes
            FROM site_visits
            WHERE origem = 'google_ads' AND landing IS NOT NULL AND landing <> '' AND ${instante.sql} AND ${paginas.sql}
            GROUP BY landing ORDER BY sessoes DESC LIMIT 10`,
      args: argsVisita,
    }),
    turso.execute({
      sql: `SELECT COALESCE(origem, '') AS tipo, event_name AS evento, COUNT(*) AS n
            FROM site_conversion_events
            WHERE event_name IN ('whatsapp_click', 'phone_click', 'email_click') AND ${instante.sql} AND ${cliques.sql}
            GROUP BY origem, event_name`,
      args: argsClique,
    }),
  ]);

  const whatsappPorTipo = new Map<string, number>();
  for (const linha of was.rows) {
    const tipo = String(linha.tipo || "");
    const n = numero(linha.n);
    if (linha.evento === "whatsapp_click") whatsappPorTipo.set(tipo, (whatsappPorTipo.get(tipo) || 0) + n);
    if (linha.evento === "whatsapp_click") resumo.total.whatsapp += n;
    if (linha.evento === "phone_click") resumo.total.telefone += n;
    if (linha.evento === "email_click") resumo.total.email += n;
  }

  resumo.origens = grupos.rows
    .map((linha) => {
      const tipo = String(linha.tipo || "");
      const sessoes = numero(linha.sessoes);
      const whatsapp = whatsappPorTipo.get(tipo) || 0;
      return {
        tipo: tipo || "sem_origem",
        rotulo: rotuloDaOrigem(tipo || null),
        sessoes,
        visitantes: numero(linha.visitantes),
        pageviews: numero(linha.pageviews),
        whatsapp,
        taxaWhatsApp: sessoes > 0 ? whatsapp / sessoes : 0,
      };
    })
    .filter((linha) => linha.tipo !== "sem_origem")
    .sort((a, b) => b.sessoes - a.sessoes);

  const total = totais.rows[0] || {};
  resumo.total.sessoes = numero(total.sessoes);
  resumo.total.visitantes = numero(total.visitantes);
  resumo.total.pageviews = numero(total.pageviews);
  resumo.semOrigem = { pageviews: numero(semi.rows[0]?.pageviews) };
  resumo.campanhas = camps.rows.map((linha) => ({
    utmCampaign: String(linha.campanha || ""),
    sessoes: numero(linha.sessoes),
    whatsapp: 0,
  }));
  resumo.paginasDeEntradaAds = landings.rows.map((linha) => ({
    landing: String(linha.landing || ""),
    sessoes: numero(linha.sessoes),
  }));

  cache.set(chave, { ate: Date.now() + CACHE_MS, valor: resumo });
  return resumo;
}

export type { TipoDeOrigem };
