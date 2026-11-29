// Garante o esquema do movimento do site na própria instância da Vercel.
// O MySQL de produção só aceita conexão vinda de lá, então o script
// scripts/migrar-trafego-site.mjs não consegue rodar de fora.
//
// Uma vez por instância, na primeira gravação de pulso ou na primeira
// leitura do dashboard. Chamadas simultâneas compartilham a mesma
// promessa. Usa o pool que o site já tem (lib/turso.ts, 1 conexão):
// nada aqui abre conexão nova.
//
// Ordem fixa: site_presence e o índice dela primeiro. As colunas novas
// (ts e origem) entram com ADD COLUMN, nunca mudando o tipo de created_at.
// Os índices novos são em ts (DATETIME), não em created_at (texto): índice
// inteiro em texto utf8mb4 estoura 3072 bytes (ER_TOO_LONG_KEY). Cada
// índice tem try/catch próprio. Uma falha não marca o esquema inteiro
// como falho e não impede a leitura. A falha volta depois de alguns minutos.
//
// Só acrescenta. Não apaga linha e não altera dado antigo.

import { ehErroDeCota, isTursoActive, turso } from "@/lib/turso";

/** Igual ao CREATE TABLE do script manual. */
export const SQL_CRIAR_PRESENCA = `CREATE TABLE IF NOT EXISTS site_presence (
  visitor_id VARCHAR(64) NOT NULL PRIMARY KEY,
  last_seen DATETIME(3) NOT NULL,
  page VARCHAR(512) NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY idx_site_presence_last_seen (last_seen)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`;

export const SQL_INDICE_PRESENCA =
  "CREATE INDEX idx_site_presence_last_seen ON site_presence (last_seen)";

/** Quanto esperar antes de repetir um passo que falhou. */
export const ESPERA_PARA_TENTAR_O_ESQUEMA_MS = 5 * 60_000;

/** Acima disto, ADD COLUMN fica para o cron das 4h, não para a primeira visita. */
export const TETO_DE_LINHAS_PARA_ALTER = 2_000_000;

export const SQL_ADS_DIARIO = `CREATE TABLE IF NOT EXISTS ads_diario (
  customer_id VARCHAR(12) NOT NULL,
  campaign_id VARCHAR(20) NOT NULL,
  data DATE NOT NULL,
  campanha VARCHAR(160) NOT NULL,
  status VARCHAR(16) NULL,
  canal VARCHAR(24) NULL,
  cliques INT NOT NULL DEFAULT 0,
  impressoes INT NOT NULL DEFAULT 0,
  custo_micros BIGINT NOT NULL DEFAULT 0,
  conversoes DECIMAL(12,2) NOT NULL DEFAULT 0,
  todas_conversoes DECIMAL(12,2) NOT NULL DEFAULT 0,
  atualizado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (customer_id, campaign_id, data),
  KEY idx_ads_data (data)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`;

export const SQL_ADS_CONVERSOES = `CREATE TABLE IF NOT EXISTS ads_conversoes_diario (
  customer_id VARCHAR(12) NOT NULL,
  data DATE NOT NULL,
  acao VARCHAR(120) NOT NULL,
  categoria VARCHAR(40) NULL,
  conversoes DECIMAL(12,2) NOT NULL DEFAULT 0,
  todas DECIMAL(12,2) NOT NULL DEFAULT 0,
  atualizado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (customer_id, data, acao)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`;

export const SQL_ADS_PAGINAS = `CREATE TABLE IF NOT EXISTS ads_pagina_diario (
  customer_id VARCHAR(12) NOT NULL,
  data DATE NOT NULL,
  landing VARCHAR(300) NOT NULL,
  cliques INT NOT NULL DEFAULT 0,
  impressoes INT NOT NULL DEFAULT 0,
  atualizado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (customer_id, data, landing(191))
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`;

type ColunaNova = { tabela: "site_visits" | "site_conversion_events"; nome: string; definicao: string };

export const COLUNAS_NOVAS: readonly ColunaNova[] = [
  { tabela: "site_visits", nome: "ts", definicao: "DATETIME(3) NULL" },
  { tabela: "site_visits", nome: "session_id", definicao: "VARCHAR(40) NULL" },
  { tabela: "site_visits", nome: "nova_sessao", definicao: "TINYINT(1) NOT NULL DEFAULT 0" },
  { tabela: "site_visits", nome: "origem", definicao: "VARCHAR(24) NULL" },
  { tabela: "site_visits", nome: "origem_detalhe", definicao: "VARCHAR(120) NULL" },
  { tabela: "site_visits", nome: "utm_source", definicao: "VARCHAR(80) NULL" },
  { tabela: "site_visits", nome: "utm_medium", definicao: "VARCHAR(80) NULL" },
  { tabela: "site_visits", nome: "utm_campaign", definicao: "VARCHAR(80) NULL" },
  { tabela: "site_visits", nome: "utm_term", definicao: "VARCHAR(120) NULL" },
  { tabela: "site_visits", nome: "utm_content", definicao: "VARCHAR(80) NULL" },
  { tabela: "site_visits", nome: "gclid", definicao: "VARCHAR(120) NULL" },
  { tabela: "site_visits", nome: "click_id_tipo", definicao: "VARCHAR(8) NULL" },
  { tabela: "site_visits", nome: "landing", definicao: "VARCHAR(512) NULL" },
  { tabela: "site_visits", nome: "aparelho", definicao: "VARCHAR(8) NULL" },
  { tabela: "site_conversion_events", nome: "ts", definicao: "DATETIME(3) NULL" },
  { tabela: "site_conversion_events", nome: "session_id", definicao: "VARCHAR(40) NULL" },
  { tabela: "site_conversion_events", nome: "origem", definicao: "VARCHAR(24) NULL" },
  { tabela: "site_conversion_events", nome: "utm_campaign", definicao: "VARCHAR(80) NULL" },
  { tabela: "site_conversion_events", nome: "click_id_tipo", definicao: "VARCHAR(8) NULL" },
];

type IndiceHistorico = {
  tabela: "site_visits" | "site_conversion_events";
  nome: string;
  sql: string;
  colunaData?: "ts";
};

/** Índices em ts. Nada em created_at: a coluna ainda é texto e a chave inteira não cabe. */
export const INDICES_DO_HISTORICO: readonly IndiceHistorico[] = [
  { tabela: "site_visits", nome: "idx_site_visits_ts", sql: "CREATE INDEX idx_site_visits_ts ON site_visits (ts)", colunaData: "ts" },
  {
    tabela: "site_visits",
    nome: "idx_site_visits_origem_ts",
    sql: "CREATE INDEX idx_site_visits_origem_ts ON site_visits (origem, ts)",
    colunaData: "ts",
  },
  { tabela: "site_visits", nome: "idx_site_visits_session", sql: "CREATE INDEX idx_site_visits_session ON site_visits (session_id)" },
  {
    tabela: "site_visits",
    nome: "idx_site_visits_visitor_ts",
    sql: "CREATE INDEX idx_site_visits_visitor_ts ON site_visits (visitor_id(64), ts)",
    colunaData: "ts",
  },
  {
    tabela: "site_conversion_events",
    nome: "idx_site_conversion_ts",
    sql: "CREATE INDEX idx_site_conversion_ts ON site_conversion_events (ts)",
    colunaData: "ts",
  },
  {
    tabela: "site_conversion_events",
    nome: "idx_site_conversion_event_ts",
    sql: "CREATE INDEX idx_site_conversion_event_ts ON site_conversion_events (event_name(64), ts)",
    colunaData: "ts",
  },
  {
    tabela: "site_conversion_events",
    nome: "idx_site_conversion_origem_ts",
    sql: "CREATE INDEX idx_site_conversion_origem_ts ON site_conversion_events (origem, ts)",
    colunaData: "ts",
  },
];

const TABELAS = ["site_presence", "site_visits", "site_conversion_events"] as const;

/**
 * null = esta tentativa ficou pronta, não repetir.
 * 0 = repetir na próxima chamada (cota: o pool já segura a conexão).
 * > 0 = repetir só depois desse instante.
 * Infinity = tentativa ainda em andamento.
 */
type Memoria = { promessa: Promise<void>; repetirEm: number | null };

let memoria: Memoria | null = null;

export function limparGarantiaDoEsquema() {
  memoria = null;
}

function lerCampo(linha: Record<string, unknown>, nome: string) {
  const direto = linha[nome];
  if (typeof direto === "string" && direto) return direto;
  if (typeof direto === "number") return String(direto);
  const chave = Object.keys(linha).find((k) => k.toLowerCase() === nome.toLowerCase());
  const valor = chave ? linha[chave] : "";
  return typeof valor === "string" || typeof valor === "number" ? String(valor) : "";
}

/** Mensagem de log sem senha, URL de conexão nem identified by. */
export function detalheSeguro(erro: unknown) {
  const codigo = String((erro as { code?: string })?.code || "");
  const errno = (erro as { errno?: number })?.errno;
  let mensagem = String((erro as { message?: string })?.message || erro || "");
  mensagem = mensagem
    .replace(/(password\s*[:=]\s*)\S+/gi, "$1***")
    .replace(/(identified by\s+)(['"]).*?\2/gi, "$1$2***$2")
    .replace(/mysql:\/\/\S+/gi, "mysql://***");
  const prefixo = [codigo, typeof errno === "number" ? String(errno) : ""].filter(Boolean).join("/");
  return `${prefixo ? `(${prefixo}) ` : ""}${mensagem}`.slice(0, 400);
}

function registrarPresenca(erro: unknown) {
  console.error(`[trafego] não consegui criar site_presence: ${detalheSeguro(erro)}`);
}

function registrarIndice(nome: string, erro: unknown) {
  console.warn(
    `[trafego] índice ${nome} não foi criado: ${detalheSeguro(erro)}. A presença e a leitura seguem.`
  );
}

type Modo = "pronto" | "cota" | "de novo";

function pior(atual: Modo, proximo: Modo): Modo {
  if (atual === "cota" || proximo === "cota") return "cota";
  if (atual === "de novo" || proximo === "de novo") return "de novo";
  return "pronto";
}

function indiceDuplicado(erro: unknown) {
  const codigo = String((erro as { code?: string })?.code || "");
  const errno = Number((erro as { errno?: number })?.errno);
  const mensagem = String((erro as { message?: string })?.message || "").toLowerCase();
  return codigo === "ER_DUP_KEYNAME" || errno === 1061 || mensagem.includes("duplicate key name");
}

function chaveLongaDemais(erro: unknown) {
  const codigo = String((erro as { code?: string })?.code || "");
  const errno = Number((erro as { errno?: number })?.errno);
  const mensagem = String((erro as { message?: string })?.message || "").toLowerCase();
  return (
    codigo === "ER_TOO_LONG_KEY" ||
    errno === 1071 ||
    codigo === "ER_BLOB_KEY_WITHOUT_LENGTH" ||
    errno === 1170 ||
    mensagem.includes("specified key was too long") ||
    mensagem.includes("without a key length")
  );
}

function modoDoErro(erro: unknown): Modo {
  if (ehErroDeCota(erro)) return "cota";
  return "de novo";
}

function ehDataOuHora(tipo: string) {
  const normal = tipo.trim().toLowerCase();
  return normal === "datetime" || normal === "timestamp";
}

async function tabelasPresentes() {
  const res = await turso.execute({
    sql: `SELECT TABLE_NAME AS nome
          FROM INFORMATION_SCHEMA.TABLES
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME IN (?, ?, ?)`,
    args: [...TABELAS],
  });
  return new Set(res.rows.map((linha) => lerCampo(linha, "nome").toLowerCase()).filter(Boolean));
}

async function indicesPresentes() {
  const res = await turso.execute({
    sql: `SELECT TABLE_NAME AS tabela, INDEX_NAME AS indice
          FROM INFORMATION_SCHEMA.STATISTICS
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME IN (?, ?, ?)`,
    args: [...TABELAS],
  });
  const presentes = new Set<string>();
  for (const linha of res.rows) {
    const tabela = lerCampo(linha, "tabela").toLowerCase();
    const indice = lerCampo(linha, "indice").toLowerCase();
    if (tabela && indice) presentes.add(`${tabela}.${indice}`);
  }
  return presentes;
}

let forcarAlterGrande = false;

/** O cron das 4h pode acrescentar coluna mesmo em tabela grande. */
export function liberarAlterEmTabelaGrande() {
  forcarAlterGrande = true;
  memoria = null;
}

async function tiposDasColunas() {
  const res = await turso.execute({
    sql: `SELECT TABLE_NAME AS tabela, COLUMN_NAME AS coluna, DATA_TYPE AS tipo
          FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME IN (?, ?)`,
    args: ["site_visits", "site_conversion_events"],
  });
  const tipos = new Map<string, string>();
  for (const linha of res.rows) {
    const tabela = lerCampo(linha, "tabela").toLowerCase();
    const coluna = lerCampo(linha, "coluna").toLowerCase();
    const tipo = lerCampo(linha, "tipo").toLowerCase();
    if (tabela && coluna && tipo) tipos.set(`${tabela}.${coluna}`, tipo);
  }
  return tipos;
}

async function linhasEstimadas() {
  const res = await turso.execute({
    sql: `SELECT TABLE_NAME AS tabela, TABLE_ROWS AS linhas
          FROM INFORMATION_SCHEMA.TABLES
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME IN (?, ?)`,
    args: ["site_visits", "site_conversion_events"],
  });
  let maior = 0;
  for (const linha of res.rows) {
    const n = Number(lerCampo(linha, "linhas") || 0);
    if (Number.isFinite(n) && n > maior) maior = n;
  }
  return maior;
}

async function passoDasTabelasAds(): Promise<Modo> {
  let modo: Modo = "pronto";
  for (const sql of [SQL_ADS_DIARIO, SQL_ADS_CONVERSOES, SQL_ADS_PAGINAS]) {
    try {
      await turso.execute(sql);
    } catch (erro) {
      console.warn(`[trafego] tabela do Ads não foi criada: ${detalheSeguro(erro)}. A leitura segue.`);
      modo = pior(modo, modoDoErro(erro));
      if (modo === "cota") return modo;
    }
  }
  return modo;
}

async function passoDasColunas(): Promise<{ modo: Modo; tipos: Map<string, string> | null }> {
  let tipos: Map<string, string> | null = null;
  try {
    tipos = await tiposDasColunas();
  } catch (erro) {
    console.warn(`[trafego] não consegui ler as colunas do histórico: ${detalheSeguro(erro)}. A leitura segue.`);
    return { modo: modoDoErro(erro), tipos: null };
  }

  const faltam = COLUNAS_NOVAS.filter((coluna) => !tipos?.has(`${coluna.tabela}.${coluna.nome}`));
  if (faltam.length === 0) return { modo: "pronto", tipos };

  let linhas = 0;
  try {
    linhas = await linhasEstimadas();
  } catch (erro) {
    if (ehErroDeCota(erro)) return { modo: "cota", tipos };
  }
  if (linhas > TETO_DE_LINHAS_PARA_ALTER && !forcarAlterGrande) {
    console.info(
      `[trafego] histórico com cerca de ${linhas} linhas; colunas novas ficam para o cron das 4h. A leitura segue.`
    );
    return { modo: "de novo", tipos };
  }

  let modo: Modo = "pronto";
  for (const coluna of faltam) {
    try {
      await turso.execute(`ALTER TABLE ${coluna.tabela} ADD COLUMN ${coluna.nome} ${coluna.definicao}`);
      if (coluna.nome === "ts") tipos?.set(`${coluna.tabela}.ts`, "datetime");
      else tipos?.set(`${coluna.tabela}.${coluna.nome}`, "varchar");
    } catch (erro) {
      const mensagem = String((erro as { message?: string })?.message || "").toLowerCase();
      if (mensagem.includes("duplicate column")) {
        tipos?.set(`${coluna.tabela}.${coluna.nome}`, coluna.nome === "ts" ? "datetime" : "varchar");
        continue;
      }
      console.warn(`[trafego] coluna ${coluna.tabela}.${coluna.nome} não foi acrescentada: ${detalheSeguro(erro)}. A leitura segue.`);
      modo = pior(modo, modoDoErro(erro));
      if (modo === "cota") return { modo, tipos };
    }
  }
  return { modo, tipos };
}

/**
 * site_presence e o índice dela. Não consulta nem cria índice de
 * site_visits / site_conversion_events. Falha daqui não impede o histórico,
 * salvo cota: aí o pool já está em pausa e insistir só gasta tentativa.
 */
async function passoDaPresenca(): Promise<Modo> {
  try {
    await turso.execute(SQL_CRIAR_PRESENCA);
  } catch (erro) {
    registrarPresenca(erro);
    return modoDoErro(erro);
  }

  try {
    const indices = await indicesPresentes();
    if (indices.has("site_presence.idx_site_presence_last_seen")) return "pronto";
    const tabelas = await tabelasPresentes();
    if (!tabelas.has("site_presence")) {
      console.warn("[trafego] site_presence não apareceu depois do CREATE; o índice dela fica para a próxima tentativa");
      return "de novo";
    }
    await turso.execute(SQL_INDICE_PRESENCA);
    return "pronto";
  } catch (erro) {
    if (indiceDuplicado(erro)) return "pronto";
    registrarIndice("idx_site_presence_last_seen", erro);
    return modoDoErro(erro);
  }
}

/** null = índice ficou pronto (criado ou já existia). */
async function executarIndice(sql: string): Promise<unknown | null> {
  try {
    await turso.execute(sql);
    return null;
  } catch (erro) {
    if (indiceDuplicado(erro)) return null;
    return erro;
  }
}

/**
 * Um índice em ts. Se ts não for DATETIME/TIMESTAMP, o índice é pulado
 * (não criamos índice em texto). ER_TOO_LONG_KEY não derruba o resto.
 */
async function passoDeIndiceHistorico(
  indice: IndiceHistorico,
  contexto: {
    tabelas: Set<string> | null;
    indices: Set<string> | null;
    tipos: Map<string, string> | null;
    avisadas: Set<string>;
  }
): Promise<Modo> {
  if (contexto.tabelas && !contexto.tabelas.has(indice.tabela)) {
    if (!contexto.avisadas.has(indice.tabela)) {
      contexto.avisadas.add(indice.tabela);
      console.warn(`[trafego] ${indice.tabela} não está no banco; os índices dessa tabela não foram criados`);
    }
    return "pronto";
  }
  if (contexto.indices?.has(`${indice.tabela}.${indice.nome}`)) return "pronto";

  if (indice.colunaData) {
    const tipo = contexto.tipos?.get(`${indice.tabela}.${indice.colunaData}`) || "";
    if (!tipo || !ehDataOuHora(tipo)) {
      if (!contexto.avisadas.has(`sem-ts:${indice.tabela}`)) {
        contexto.avisadas.add(`sem-ts:${indice.tabela}`);
        console.info(
          `[trafego] ${indice.tabela}.ts ainda não é data (${tipo || "ausente"}); índice ${indice.nome} fica para a próxima. A leitura segue.`
        );
      }
      return tipo ? "pronto" : "de novo";
    }
  }

  const erro = await executarIndice(indice.sql);
  if (!erro) return "pronto";
  if (chaveLongaDemais(erro)) {
    registrarIndice(indice.nome, erro);
    return "de novo";
  }
  registrarIndice(indice.nome, erro);
  return modoDoErro(erro);
}

async function passosDoHistorico(tipos: Map<string, string> | null): Promise<Modo> {
  let tabelas: Set<string> | null = null;
  let indices: Set<string> | null = null;
  let modo: Modo = "pronto";
  try {
    tabelas = await tabelasPresentes();
    indices = await indicesPresentes();
  } catch (erro) {
    console.warn(`[trafego] não consegui ler os índices do histórico: ${detalheSeguro(erro)}. A leitura segue.`);
    modo = modoDoErro(erro);
    if (modo === "cota") return modo;
  }

  const avisadas = new Set<string>();
  for (const indice of INDICES_DO_HISTORICO) {
    try {
      const resultado = await passoDeIndiceHistorico(indice, { tabelas, indices, tipos, avisadas });
      modo = pior(modo, resultado);
      if (resultado === "cota") return modo;
    } catch (erro) {
      registrarIndice(indice.nome, erro);
      modo = pior(modo, modoDoErro(erro));
      if (ehErroDeCota(erro)) return "cota";
    }
  }
  return modo;
}

/**
 * Presença primeiro. Colunas e índices do histórico vêm depois e não
 * desfazem a presença. "de novo" espera alguns minutos.
 */
async function aplicarEsquema(): Promise<Modo> {
  const presenca = await passoDaPresenca();
  if (presenca === "cota") return presenca;
  const ads = await passoDasTabelasAds();
  if (ads === "cota") return ads;
  const colunas = await passoDasColunas();
  if (colunas.modo === "cota") return "cota";
  const historico = await passosDoHistorico(colunas.tipos);
  return pior(pior(presenca, ads), pior(colunas.modo, historico));
}

function agendar(promessa: Promise<void>, repetirEm: number | null) {
  if (memoria?.promessa === promessa) memoria.repetirEm = repetirEm;
}

/** Roda no máximo uma preparação por vez. Falha expira; sucesso fica. */
export function garantirEsquemaDoTrafego(): Promise<void> {
  if (!isTursoActive()) return Promise.resolve();
  const agora = Date.now();
  if (memoria && (memoria.repetirEm === null || memoria.repetirEm > agora)) {
    return memoria.promessa;
  }

  const promessa = aplicarEsquema()
    .then((modo) => {
      if (modo === "cota") agendar(promessa, 0);
      else if (modo === "de novo") agendar(promessa, Date.now() + ESPERA_PARA_TENTAR_O_ESQUEMA_MS);
      else agendar(promessa, null);
    })
    .catch((erro) => {
      registrarPresenca(erro);
      agendar(promessa, Date.now() + ESPERA_PARA_TENTAR_O_ESQUEMA_MS);
    });

  memoria = { promessa, repetirEm: Number.POSITIVE_INFINITY };
  return promessa;
}
