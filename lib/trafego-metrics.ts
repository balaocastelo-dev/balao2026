// Leituras do movimento do site. Agrega no MySQL — não traz as linhas
// para a memória. Se a tabela nova ainda não existe, devolve zero e a
// página continua de pé.

import { turso, isTursoActive } from "@/lib/turso";
import {
  dataUtcMysql,
  filtroDePaginaOpcional,
  filtroDePaginaPublica,
  janelaDoPeriodo,
  rotuloDoEvento,
  type CliquesPorTipo,
  type PaginaVista,
  type PeriodoTrafego,
  type ResumoDeTrafego,
} from "@/lib/trafego";

const PAUSA_MS = 10 * 60_000;
const pausaAte = new Map<string, number>();

export function limparPausaDasMetricas() {
  pausaAte.clear();
}

function tabelaNaoExiste(erro: unknown) {
  const codigo = String((erro as { code?: string })?.code || "");
  const mensagem = String((erro as { message?: string })?.message || erro).toLowerCase();
  return (
    codigo === "ER_NO_SUCH_TABLE" ||
    mensagem.includes("doesn't exist") ||
    mensagem.includes("does not exist") ||
    mensagem.includes("no such table")
  );
}

function emPausa(chave: string) {
  return (pausaAte.get(chave) || 0) > Date.now();
}

async function consultar(chave: string, sql: string, args: unknown[]) {
  if (emPausa(chave)) return { rows: [] as Record<string, unknown>[], ausente: true };
  try {
    const res = await turso.execute({ sql, args });
    return { rows: res.rows, ausente: false };
  } catch (erro) {
    console.error(`[trafego] falha ao ler ${chave}`);
    if (tabelaNaoExiste(erro)) pausaAte.set(chave, Date.now() + PAUSA_MS);
    return { rows: [] as Record<string, unknown>[], ausente: tabelaNaoExiste(erro) };
  }
}

function numero(valor: unknown) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

const VAZIO = (periodo: PeriodoTrafego, agora: Date): ResumoDeTrafego => {
  const janela = janelaDoPeriodo(periodo, agora);
  return {
    periodo,
    desde: janela.desde.toISOString(),
    ate: janela.ate.toISOString(),
    visitantesUnicos: 0,
    pageviews: 0,
    onlineAgora: 0,
    cliques: 0,
    whatsapp: 0,
    paginas: [],
    cliquesPorTipo: [],
    aviso: null,
  };
};

export async function lerOnlineAgora(agora = new Date()) {
  if (!isTursoActive()) return { onlineAgora: 0, atualizadoEm: agora.toISOString(), aviso: null as string | null };
  const desde = dataUtcMysql(new Date(agora.getTime() - 60_000));
  const res = await consultar(
    "site_presence",
    "SELECT COUNT(*) AS n FROM site_presence WHERE last_seen >= ?",
    [desde]
  );
  return {
    onlineAgora: numero(res.rows[0]?.n),
    atualizadoEm: agora.toISOString(),
    aviso: res.ausente ? "A presença ao vivo ainda não está no banco." : null,
  };
}

export async function lerTrafego(periodo: PeriodoTrafego, agora = new Date()): Promise<ResumoDeTrafego> {
  const resumo = VAZIO(periodo, agora);
  if (!isTursoActive()) {
    resumo.aviso = "O banco da loja não está configurado neste ambiente.";
    return resumo;
  }

  const janela = janelaDoPeriodo(periodo, agora);
  const de = dataUtcMysql(janela.desde);
  const ate = dataUtcMysql(janela.ate);
  const paginasPublicas = filtroDePaginaPublica("page");
  const cliquesPublicos = filtroDePaginaOpcional("page_path");

  const totais = await consultar(
    "site_visits",
    `SELECT COUNT(*) AS pageviews, COUNT(DISTINCT visitor_id) AS visitantes
     FROM site_visits
     WHERE created_at >= ? AND created_at <= ? AND ${paginasPublicas.sql}`,
    [de, ate, ...paginasPublicas.args]
  );
  resumo.pageviews = numero(totais.rows[0]?.pageviews);
  resumo.visitantesUnicos = numero(totais.rows[0]?.visitantes);

  const lista = await consultar(
    "site_visits",
    `SELECT page AS path, COUNT(*) AS pageviews, COUNT(DISTINCT visitor_id) AS visitantes
     FROM site_visits
     WHERE created_at >= ? AND created_at <= ? AND ${paginasPublicas.sql}
     GROUP BY page
     ORDER BY pageviews DESC
     LIMIT 20`,
    [de, ate, ...paginasPublicas.args]
  );
  resumo.paginas = lista.rows
    .map((linha): PaginaVista => ({
      path: String(linha.path || ""),
      pageviews: numero(linha.pageviews),
      visitantes: numero(linha.visitantes),
    }))
    .filter((linha) => linha.path.startsWith("/"));

  const contagem = await consultar(
    "site_conversion_events",
    `SELECT COUNT(*) AS cliques,
            SUM(CASE WHEN event_name = 'whatsapp_click' THEN 1 ELSE 0 END) AS whatsapp
     FROM site_conversion_events
     WHERE created_at >= ? AND created_at <= ? AND ${cliquesPublicos.sql}`,
    [de, ate, ...cliquesPublicos.args]
  );
  resumo.cliques = numero(contagem.rows[0]?.cliques);
  resumo.whatsapp = numero(contagem.rows[0]?.whatsapp);

  const grupos = await consultar(
    "site_conversion_events",
    `SELECT event_name AS tipo, COALESCE(page_path, '') AS pagina, COUNT(*) AS n
     FROM site_conversion_events
     WHERE created_at >= ? AND created_at <= ? AND ${cliquesPublicos.sql}
     GROUP BY event_name, COALESCE(page_path, '')
     ORDER BY n DESC
     LIMIT 500`,
    [de, ate, ...cliquesPublicos.args]
  );

  const porTipo = new Map<string, { cliques: number; pagina: string | null; maior: number }>();
  for (const linha of grupos.rows) {
    const tipo = String(linha.tipo || "");
    if (!tipo) continue;
    const n = numero(linha.n);
    const pagina = String(linha.pagina || "");
    const atual = porTipo.get(tipo) || { cliques: 0, pagina: null, maior: 0 };
    atual.cliques += n;
    if (pagina.startsWith("/") && n >= atual.maior) {
      atual.pagina = pagina;
      atual.maior = n;
    }
    porTipo.set(tipo, atual);
  }
  resumo.cliquesPorTipo = [...porTipo.entries()]
    .map(
      ([tipo, info]): CliquesPorTipo => ({
        tipo,
        rotulo: rotuloDoEvento(tipo),
        cliques: info.cliques,
        paginaMaisComum: info.pagina,
      })
    )
    .sort((a, b) => b.cliques - a.cliques)
    .slice(0, 20);

  const online = await lerOnlineAgora(agora);
  resumo.onlineAgora = online.onlineAgora;

  if (totais.ausente || contagem.ausente || online.aviso) {
    resumo.aviso = "Parte do movimento ainda não está no banco. A página segue no ar; os números entram depois da migração.";
  }
  return resumo;
}
