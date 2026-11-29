// Leituras do movimento do site. Agrega no MySQL — não traz as linhas
// para a memória. Se a tabela nova ainda não existe, devolve zero e a
// página continua de pé.

import { turso, isTursoActive } from "@/lib/turso";
import { garantirEsquemaDoTrafego, limparGarantiaDoEsquema } from "@/lib/trafego-esquema";
import {
  AVISO_VISITAS_SEM_DATA,
  codigoDoErroSql,
  dataUtcMysql,
  filtroSargavel,
  filtroDePaginaOpcional,
  filtroDePaginaPublica,
  janelaDoPeriodo,
  rotuloDoEvento,
  type AvisosDoTrafego,
  type CliquesPorTipo,
  type PaginaVista,
  type PeriodoTrafego,
  type ResumoDeTrafego,
} from "@/lib/trafego";

const PAUSA_MS = 10 * 60_000;
const pausaAte = new Map<string, number>();

export function limparPausaDasMetricas() {
  pausaAte.clear();
  limparGarantiaDoEsquema();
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

const AVISO_VISITAS = "As visitas ainda não estão no banco.";
const AVISO_CLIQUES = "Os cliques ainda não estão no banco.";
const AVISO_ONLINE = "A presença ao vivo ainda não está no banco.";
const AVISO_LEITURA = "Não foi possível ler esta parte agora.";

async function consultar(chave: string, sql: string, args: unknown[], avisoAusente: string) {
  if (emPausa(chave)) return { rows: [] as Record<string, unknown>[], aviso: avisoAusente };
  try {
    const res = await turso.execute({ sql, args });
    return { rows: res.rows, aviso: null as string | null };
  } catch (erro) {
    const codigo = codigoDoErroSql(erro);
    console.error(`[trafego] falha ao ler ${chave}${codigo ? ` (${codigo})` : ""}`);
    if (tabelaNaoExiste(erro)) pausaAte.set(chave, Date.now() + PAUSA_MS);
    return { rows: [] as Record<string, unknown>[], aviso: tabelaNaoExiste(erro) ? avisoAusente : AVISO_LEITURA };
  }
}

/** Um bloco que estoura não derruba os outros. */
async function emBloco<T>(nome: string, trabalho: () => Promise<T>, vazio: T): Promise<T> {
  try {
    return await trabalho();
  } catch (erro) {
    console.error(`[trafego] bloco ${nome} falhou`);
    return vazio;
  }
}

function numero(valor: unknown) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

const VAZIO = (periodo: PeriodoTrafego, agora: Date): ResumoDeTrafego => {
  const janela = periodo === "tudo" ? null : janelaDoPeriodo(periodo, agora);
  return {
    periodo,
    desde: janela ? janela.desde.toISOString() : "",
    ate: (janela ? janela.ate : agora).toISOString(),
    visitantesUnicos: 0,
    pageviews: 0,
    onlineAgora: 0,
    cliques: 0,
    whatsapp: 0,
    paginas: [],
    cliquesPorTipo: [],
    aviso: null,
    avisos: { resumo: null, online: null, paginas: null, cliques: null },
    avisoHistorico: AVISO_VISITAS_SEM_DATA,
  };
};

export async function lerOnlineAgora(agora = new Date()) {
  if (!isTursoActive()) return { onlineAgora: 0, atualizadoEm: agora.toISOString(), aviso: null as string | null };
  await garantirEsquemaDoTrafego();
  const desde = dataUtcMysql(new Date(agora.getTime() - 120_000));
  const res = await consultar(
    "site_presence",
    "SELECT COUNT(*) AS n FROM site_presence WHERE last_seen >= ?",
    [desde],
    AVISO_ONLINE
  );
  return {
    onlineAgora: numero(res.rows[0]?.n),
    atualizadoEm: agora.toISOString(),
    aviso: res.aviso,
  };
}

export async function lerTrafego(periodo: PeriodoTrafego, agora = new Date()): Promise<ResumoDeTrafego> {
  const resumo = VAZIO(periodo, agora);
  if (!isTursoActive()) {
    resumo.aviso = "O banco da loja não está configurado neste ambiente.";
    return resumo;
  }

  await garantirEsquemaDoTrafego();

  // "Desde o início" não filtra data: a linha antiga tem created_at NULL e
  // some em qualquer >= / <=. Não preenchemos essa data.
  const janela = periodo === "tudo" ? null : janelaDoPeriodo(periodo, agora);
  const instante = janela
    ? filtroSargavel("ts", janela.desde, janela.ate, janela.ateExclusivo)
    : { sql: "1=1", args: [] as string[] };
  const paginasPublicas = filtroDePaginaPublica("page");
  const cliquesPublicos = filtroDePaginaOpcional("page_path");

  const [totais, lista, contagem, grupos, online] = await Promise.all([
    emBloco("resumo", () =>
      consultar(
        "site_visits",
        `SELECT COUNT(*) AS pageviews, COUNT(DISTINCT visitor_id) AS visitantes
         FROM site_visits
         WHERE ${instante.sql} AND ${paginasPublicas.sql}`,
        [...instante.args, ...paginasPublicas.args],
        AVISO_VISITAS
      ),
      { rows: [] as Record<string, unknown>[], aviso: AVISO_LEITURA }
    ),
    emBloco("paginas", () =>
      consultar(
        "site_visits",
        `SELECT page AS path, COUNT(*) AS pageviews, COUNT(DISTINCT visitor_id) AS visitantes
         FROM site_visits
         WHERE ${instante.sql} AND ${paginasPublicas.sql}
         GROUP BY page
         ORDER BY pageviews DESC
         LIMIT 20`,
        [...instante.args, ...paginasPublicas.args],
        AVISO_VISITAS
      ),
      { rows: [] as Record<string, unknown>[], aviso: AVISO_LEITURA }
    ),
    emBloco("cliques", () =>
      consultar(
        "site_conversion_events",
        `SELECT COUNT(*) AS cliques,
                SUM(CASE WHEN event_name = 'whatsapp_click' THEN 1 ELSE 0 END) AS whatsapp
         FROM site_conversion_events
         WHERE ${instante.sql} AND ${cliquesPublicos.sql}`,
        [...instante.args, ...cliquesPublicos.args],
        AVISO_CLIQUES
      ),
      { rows: [] as Record<string, unknown>[], aviso: AVISO_LEITURA }
    ),
    emBloco("cliques", () =>
      consultar(
        "site_conversion_events",
        `SELECT event_name AS tipo, COALESCE(page_path, '') AS pagina, COUNT(*) AS n
         FROM site_conversion_events
         WHERE ${instante.sql} AND ${cliquesPublicos.sql}
         GROUP BY event_name, COALESCE(page_path, '')
         ORDER BY n DESC
         LIMIT 500`,
        [...instante.args, ...cliquesPublicos.args],
        AVISO_CLIQUES
      ),
      { rows: [] as Record<string, unknown>[], aviso: AVISO_LEITURA }
    ),
    emBloco("online", () => lerOnlineAgora(agora), {
      onlineAgora: 0,
      atualizadoEm: agora.toISOString(),
      aviso: AVISO_ONLINE,
    }),
  ]);

  resumo.pageviews = numero(totais.rows[0]?.pageviews);
  resumo.visitantesUnicos = numero(totais.rows[0]?.visitantes);

  resumo.paginas = lista.rows
    .map((linha): PaginaVista => ({
      path: String(linha.path || ""),
      pageviews: numero(linha.pageviews),
      visitantes: numero(linha.visitantes),
    }))
    .filter((linha) => linha.path.startsWith("/"));

  resumo.cliques = numero(contagem.rows[0]?.cliques);
  resumo.whatsapp = numero(contagem.rows[0]?.whatsapp);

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

  resumo.onlineAgora = online.onlineAgora;

  const avisos: AvisosDoTrafego = {
    resumo: totais.aviso,
    paginas: lista.aviso,
    cliques: contagem.aviso || grupos.aviso,
    online: online.aviso,
  };
  resumo.avisos = avisos;
  // Online quebrado não vira aviso da tela inteira: visitas e cliques seguem.
  resumo.aviso = avisos.resumo || avisos.paginas || avisos.cliques || null;
  return resumo;
}
