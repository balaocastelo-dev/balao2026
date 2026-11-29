// Garante o esquema do movimento do site na própria instância da Vercel.
// O MySQL de produção só aceita conexão vinda de lá, então o script
// scripts/migrar-trafego-site.mjs não consegue rodar de fora.
//
// Uma vez por instância, na primeira gravação de pulso ou na primeira
// leitura do dashboard. Chamadas simultâneas compartilham a mesma
// promessa. Usa o pool que o site já tem (lib/turso.ts, 1 conexão):
// nada aqui abre conexão nova.
//
// Ordem fixa: site_presence e o índice dela primeiro, num passo que não
// olha os índices do histórico. Cada índice de site_visits e
// site_conversion_events é um passo com try/catch próprio. Se created_at
// ainda não for DATETIME/TIMESTAMP, o índice usa prefixo de 32 caracteres
// — a coluna em produção é texto utf8mb4, e o índice inteiro estoura o
// limite de 3072 bytes (ER_TOO_LONG_KEY). Um índice que falha não marca o
// esquema inteiro como falho e não impede a leitura. A falha volta a ser
// tentada depois de alguns minutos; não fica memorizada para sempre.
//
// Só acrescenta: CREATE TABLE IF NOT EXISTS e CREATE INDEX do que o
// information_schema ainda não lista. Não muda created_at para
// DATETIME(3) — isso continua só no script manual. O código já lê a
// coluna texto. Não apaga linha e não altera dado.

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

/**
 * Prefixo curto o bastante para utf8mb4 (32 × 4 = 128 bytes) e longo o
 * bastante para o texto `YYYY-MM-DD HH:MM:SS.mmm` que o site grava.
 */
export const PREFIXO_DE_TEXTO = 32;

/** Quanto esperar antes de repetir um passo que falhou. */
export const ESPERA_PARA_TENTAR_O_ESQUEMA_MS = 5 * 60_000;

type IndiceHistorico = {
  tabela: "site_visits" | "site_conversion_events";
  nome: string;
  /** Coluna já é DATETIME/TIMESTAMP: índice inteiro, igual ao script manual. */
  sqlData: string;
  /** Coluna ainda é texto: prefixo, para a chave caber em 3072 bytes. */
  sqlTexto: string;
};

export const INDICES_DO_HISTORICO: readonly IndiceHistorico[] = [
  {
    tabela: "site_visits",
    nome: "idx_site_visits_created_at",
    sqlData: "CREATE INDEX idx_site_visits_created_at ON site_visits (created_at)",
    sqlTexto: "CREATE INDEX idx_site_visits_created_at ON site_visits (created_at(32))",
  },
  {
    tabela: "site_visits",
    nome: "idx_site_visits_visitor_created",
    sqlData: "CREATE INDEX idx_site_visits_visitor_created ON site_visits (visitor_id(64), created_at)",
    sqlTexto: "CREATE INDEX idx_site_visits_visitor_created ON site_visits (visitor_id(64), created_at(32))",
  },
  {
    tabela: "site_visits",
    nome: "idx_site_visits_page_created",
    sqlData: "CREATE INDEX idx_site_visits_page_created ON site_visits (page(191), created_at)",
    sqlTexto: "CREATE INDEX idx_site_visits_page_created ON site_visits (page(191), created_at(32))",
  },
  {
    tabela: "site_conversion_events",
    nome: "idx_site_conversion_created",
    sqlData: "CREATE INDEX idx_site_conversion_created ON site_conversion_events (created_at)",
    sqlTexto: "CREATE INDEX idx_site_conversion_created ON site_conversion_events (created_at(32))",
  },
  {
    tabela: "site_conversion_events",
    nome: "idx_site_conversion_event_created",
    sqlData: "CREATE INDEX idx_site_conversion_event_created ON site_conversion_events (event_name(64), created_at)",
    sqlTexto: "CREATE INDEX idx_site_conversion_event_created ON site_conversion_events (event_name(64), created_at(32))",
  },
  {
    tabela: "site_conversion_events",
    nome: "idx_site_conversion_visitor",
    sqlData: "CREATE INDEX idx_site_conversion_visitor ON site_conversion_events (visitor_id(64), created_at)",
    sqlTexto: "CREATE INDEX idx_site_conversion_visitor ON site_conversion_events (visitor_id(64), created_at(32))",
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

async function tiposDeCreatedAt() {
  const res = await turso.execute({
    sql: `SELECT TABLE_NAME AS tabela, DATA_TYPE AS tipo
          FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE()
            AND COLUMN_NAME = 'created_at'
            AND TABLE_NAME IN (?, ?)`,
    args: ["site_visits", "site_conversion_events"],
  });
  const tipos = new Map<string, string>();
  for (const linha of res.rows) {
    const tabela = lerCampo(linha, "tabela").toLowerCase();
    const tipo = lerCampo(linha, "tipo").toLowerCase();
    if (tabela && tipo) tipos.set(`${tabela}.created_at`, tipo);
  }
  return tipos;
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
 * Um índice do histórico. A consulta da coluna acontece antes do CREATE.
 * Coluna que não é DATETIME/TIMESTAMP ganha prefixo. Se a chave inteira
 * não couber (ER_TOO_LONG_KEY), tenta o prefixo uma vez. Falhando, segue
 * para o próximo: este passo não marca o esquema inteiro como falho.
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

  const tipo = contexto.tipos?.get(`${indice.tabela}.created_at`) || "";
  if (contexto.tipos && !tipo) {
    if (!contexto.avisadas.has(`sem-coluna:${indice.tabela}`)) {
      contexto.avisadas.add(`sem-coluna:${indice.tabela}`);
      console.info(
        `[trafego] ${indice.tabela}.created_at não está no banco; os índices dessa coluna não foram criados. A leitura segue.`
      );
    }
    return "pronto";
  }

  const temporal = Boolean(tipo) && ehDataOuHora(tipo);
  const sql = temporal ? indice.sqlData : indice.sqlTexto;
  if (!temporal && !contexto.avisadas.has(`prefixo:${indice.tabela}`)) {
    contexto.avisadas.add(`prefixo:${indice.tabela}`);
    console.info(
      `[trafego] ${indice.tabela}.created_at é ${tipo || "desconhecido"}; os índices dessa coluna usam prefixo de ${PREFIXO_DE_TEXTO}`
    );
  }

  let erro = await executarIndice(sql);
  if (!erro) return "pronto";
  if (ehErroDeCota(erro)) {
    registrarIndice(indice.nome, erro);
    return "cota";
  }

  // Tipo veio como data, mas a chave inteira não coube. O prefixo ainda pode.
  if (chaveLongaDemais(erro) && sql !== indice.sqlTexto) {
    console.info(
      `[trafego] índice ${indice.nome} não coube inteiro (${detalheSeguro(erro)}); tentando prefixo de ${PREFIXO_DE_TEXTO}`
    );
    erro = await executarIndice(indice.sqlTexto);
    if (!erro) return "pronto";
    if (ehErroDeCota(erro)) {
      registrarIndice(indice.nome, erro);
      return "cota";
    }
  }

  registrarIndice(indice.nome, erro);
  return "de novo";
}

/**
 * Índices do histórico, cada um isolado. Uma falha não interrompe os
 * outros e não volta atrás na presença, que já rodou.
 */
async function passosDoHistorico(): Promise<Modo> {
  let tabelas: Set<string> | null = null;
  let indices: Set<string> | null = null;
  let tipos: Map<string, string> | null = null;
  let modo: Modo = "pronto";

  try {
    tabelas = await tabelasPresentes();
    indices = await indicesPresentes();
    tipos = await tiposDeCreatedAt();
  } catch (erro) {
    console.warn(`[trafego] não consegui ler as colunas do histórico: ${detalheSeguro(erro)}. A leitura segue.`);
    modo = modoDoErro(erro);
    if (modo === "cota") return modo;
    // Sem o tipo, o prefixo é o que cabe na coluna texto de produção.
    tipos = null;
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
 * Presença primeiro. O histórico vem depois e não consegue cancelar o que
 * a presença já fez. Devolve "cota" para repetir na hora (o pool pausa a
 * conexão), "de novo" para repetir depois de alguns minutos, "pronto"
 * quando não há o que refazer.
 */
async function aplicarEsquema(): Promise<Modo> {
  const presenca = await passoDaPresenca();
  if (presenca === "cota") return presenca;
  const historico = await passosDoHistorico();
  return pior(presenca, historico);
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
