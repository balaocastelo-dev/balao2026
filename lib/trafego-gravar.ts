// Escritas do rastreador. Uma conexão só — a do pool que o site já usa
// (lib/turso.ts, connectionLimit 1). Nada aqui abre pool novo.
//
// Heartbeat repetido na mesma instância não chega ao banco. Falha de tabela
// que ainda não existe pausa as tentativas por alguns minutos, para um
// deploy sem migração não gastar a cota de 500 conexões/hora da Hostinger.

import { randomUUID } from "crypto";
import { turso, isTursoActive } from "@/lib/turso";
import { garantirEsquemaDoTrafego, limparGarantiaDoEsquema } from "@/lib/trafego-esquema";
import { aparelhoDoUserAgent, origemParaGravar, sessaoValida } from "@/lib/origem";
import {
  codigoDoErroSql,
  dataUtcMysql,
  destinoPublico,
  ehBot,
  ehPrefetch,
  ehRotaInterna,
  eventoPermitido,
  metadataPublica,
  normalizarCaminho,
  textoPublico,
  visitanteValido,
} from "@/lib/trafego";

const PAUSA_MS = 10 * 60_000;
const HEARTBEAT_MS = 50_000;
const VISITA_IGUAL_MS = 2_000;
const TETO_DO_MAPA = 8_000;

const pausaAte = new Map<string, number>();
const vistoEm = new Map<string, number>();
const contagem = new Map<string, { n: number; desde: number }>();

export function limparEstadoDoTrafego() {
  pausaAte.clear();
  vistoEm.clear();
  contagem.clear();
  limparGarantiaDoEsquema();
}

function agoraMs() {
  return Date.now();
}

function bancoEmPausa(chave: string) {
  return (pausaAte.get(chave) || 0) > agoraMs();
}

function pausarBanco(chave: string) {
  pausaAte.set(chave, agoraMs() + PAUSA_MS);
}

function lembrar(chave: string) {
  if (vistoEm.size > TETO_DO_MAPA) vistoEm.clear();
  vistoEm.set(chave, agoraMs());
}

function vistoHaPouco(chave: string, janelaMs: number) {
  const quando = vistoEm.get(chave);
  return typeof quando === "number" && agoraMs() - quando < janelaMs;
}

function estourouLimite(chave: string, max: number, janelaMs: number) {
  if (contagem.size > TETO_DO_MAPA) contagem.clear();
  const agora = agoraMs();
  const atual = contagem.get(chave);
  if (!atual || agora - atual.desde > janelaMs) {
    contagem.set(chave, { n: 1, desde: agora });
    return false;
  }
  atual.n += 1;
  return atual.n > max;
}

function tabelaNaoExiste(erro: unknown) {
  const codigo = String((erro as { code?: string })?.code || "");
  const mensagem = String((erro as { message?: string })?.message || erro).toLowerCase();
  return (
    codigo === "ER_NO_SUCH_TABLE" ||
    mensagem.includes("doesn't exist") ||
    mensagem.includes("does not exist") ||
    mensagem.includes("no such table") ||
    mensagem.includes("unknown table")
  );
}

function pedidoIgnorado(headers: { get(nome: string): string | null }) {
  if (ehBot(headers.get("user-agent"))) return true;
  if (ehPrefetch(headers)) return true;
  return false;
}

function colunaAusente(erro: unknown) {
  const codigo = String((erro as { code?: string })?.code || "");
  const errno = Number((erro as { errno?: number })?.errno);
  return codigo === "ER_BAD_FIELD_ERROR" || errno === 1054;
}

async function executar(chave: string, sql: string, args: unknown[]) {
  if (!isTursoActive() || bancoEmPausa(chave)) return false;
  try {
    await turso.execute({ sql, args });
    return true;
  } catch (erro) {
    if (colunaAusente(erro)) throw erro;
    const codigo = codigoDoErroSql(erro);
    console.error(`[trafego] falha ao gravar ${chave}${codigo ? ` (${codigo})` : ""}`);
    if (tabelaNaoExiste(erro)) pausarBanco(chave);
    return false;
  }
}

export async function gravarVisita(
  headers: { get(nome: string): string | null },
  corpo: { page?: unknown; visitorId?: unknown; sessionId?: unknown; novaSessao?: unknown; origem?: unknown }
) {
  if (!isTursoActive()) return { status: 204 as const };
  if (pedidoIgnorado(headers)) return { status: 204 as const };

  const visitorId = visitanteValido(corpo.visitorId);
  const page = normalizarCaminho(corpo.page);
  if (!visitorId || !page) return { status: 400 as const };
  if (ehRotaInterna(page)) return { status: 204 as const };

  const chave = `visita:${visitorId}:${page}`;
  if (vistoHaPouco(chave, VISITA_IGUAL_MS) || bancoEmPausa("site_visits") || estourouLimite(`visitas:${visitorId}`, 30, 60_000)) {
    return { status: 200 as const, body: { success: true } };
  }
  lembrar(chave);
  await garantirEsquemaDoTrafego();

  const agora = dataUtcMysql();
  const origem = origemParaGravar(corpo.origem);
  const sessionId = sessaoValida(corpo.sessionId);
  const nova = corpo.novaSessao === 1 || corpo.novaSessao === true ? 1 : 0;
  const id = randomUUID();
  try {
    await executar(
      "site_visits",
      `INSERT INTO site_visits (
         id, page, visitor_id, created_at, ts, session_id, nova_sessao, origem, origem_detalhe,
         utm_source, utm_medium, utm_campaign, utm_term, utm_content, gclid, click_id_tipo, landing, aparelho
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        page,
        visitorId,
        agora,
        agora,
        sessionId,
        nova,
        origem.tipo,
        origem.detalhe,
        origem.utmSource,
        origem.utmMedium,
        origem.utmCampaign,
        origem.utmTerm,
        origem.utmContent,
        origem.gclid,
        origem.clickIdTipo,
        origem.landing || page,
        aparelhoDoUserAgent(headers.get("user-agent")),
      ]
    );
  } catch (erro) {
    if (!colunaAusente(erro)) throw erro;
    await executar("site_visits", "INSERT INTO site_visits (id, page, visitor_id, created_at) VALUES (?, ?, ?, ?)", [
      id,
      page,
      visitorId,
      agora,
    ]);
  }
  return { status: 200 as const, body: { success: true } };
}

export async function gravarEvento(
  headers: { get(nome: string): string | null },
  corpo: { event?: unknown; payload?: unknown }
) {
  if (!isTursoActive()) return { status: 204 as const };
  if (pedidoIgnorado(headers)) return { status: 204 as const };

  const event = typeof corpo.event === "string" ? corpo.event : "";
  if (!eventoPermitido(event)) return { status: 400 as const, body: { success: false } };

  const payload =
    corpo.payload && typeof corpo.payload === "object" ? (corpo.payload as Record<string, unknown>) : {};
  const visitorId = visitanteValido(payload.visitor_id);
  if (!visitorId) return { status: 400 as const, body: { success: false } };

  const page = normalizarCaminho(payload.page_path);
  if (page && ehRotaInterna(page)) return { status: 204 as const };
  if (bancoEmPausa("site_conversion_events") || estourouLimite(`eventos:${visitorId}`, 40, 60_000)) {
    return { status: 200 as const, body: { success: true } };
  }

  const chave = `evento:${visitorId}:${event}:${page || ""}:${textoPublico(payload.label, 40) || ""}`;
  if (vistoHaPouco(chave, 400)) return { status: 200 as const, body: { success: true } };
  lembrar(chave);

  const reservadas = new Set([
    "event_category",
    "channel",
    "page_path",
    "page_query",
    "source",
    "label",
    "city",
    "service",
    "product_name",
    "destination",
    "visitor_id",
    "value",
    "session_id",
    "origem",
    "utm_campaign",
    "click_id_tipo",
  ]);
  const extras = Object.fromEntries(Object.entries(payload).filter(([chaveExtra]) => !reservadas.has(chaveExtra)));
  const origem = origemParaGravar(payload.origem);
  const sessionId = sessaoValida(payload.session_id);
  const agora = dataUtcMysql();
  const id = randomUUID();
  const base = [
    id,
    agora,
    event,
    textoPublico(payload.event_category, 40),
    textoPublico(payload.channel, 40),
    page,
    textoPublico(payload.page_query, 200),
    textoPublico(payload.source, 80),
    textoPublico(payload.label, 120),
    textoPublico(payload.city, 80),
    textoPublico(payload.service, 80),
    textoPublico(payload.product_name, 120),
    destinoPublico(payload.destination),
    visitorId,
    metadataPublica(extras),
  ];
  await garantirEsquemaDoTrafego();
  try {
    await executar(
      "site_conversion_events",
      `INSERT INTO site_conversion_events
        (id, created_at, event_name, event_category, channel, page_path, page_query, source, label, city, service, product_name, destination, visitor_id, metadata, ts, session_id, origem, utm_campaign, click_id_tipo)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...base, agora, sessionId, origem.tipo, origem.utmCampaign, origem.clickIdTipo]
    );
  } catch (erro) {
    if (!colunaAusente(erro)) throw erro;
    await executar(
      "site_conversion_events",
      `INSERT INTO site_conversion_events
        (id, created_at, event_name, event_category, channel, page_path, page_query, source, label, city, service, product_name, destination, visitor_id, metadata)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      base
    );
  }
  return { status: 200 as const, body: { success: true } };
}

export async function gravarPresenca(
  headers: { get(nome: string): string | null },
  corpo: { visitorId?: unknown; page?: unknown }
) {
  if (!isTursoActive()) return { status: 204 as const };
  if (pedidoIgnorado(headers)) return { status: 204 as const };

  const visitorId = visitanteValido(corpo.visitorId);
  const page = normalizarCaminho(corpo.page);
  if (!visitorId || !page) return { status: 400 as const };
  if (ehRotaInterna(page)) return { status: 204 as const };

  const chave = `pulso:${visitorId}`;
  if (vistoHaPouco(chave, HEARTBEAT_MS) || bancoEmPausa("site_presence")) {
    return { status: 200 as const, body: { ok: true } };
  }
  lembrar(chave);
  await garantirEsquemaDoTrafego();

  await executar(
    "site_presence",
    `INSERT INTO site_presence (visitor_id, last_seen, page)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE last_seen = VALUES(last_seen), page = VALUES(page)`,
    [visitorId, dataUtcMysql(), page]
  );
  return { status: 200 as const, body: { ok: true } };
}
