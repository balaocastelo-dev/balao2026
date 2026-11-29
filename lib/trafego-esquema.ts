// Garante o esquema do movimento do site na própria instância da Vercel.
// O MySQL de produção só aceita conexão vinda de lá, então o script
// scripts/migrar-trafego-site.mjs não consegue rodar de fora.
//
// Uma vez por instância, na primeira gravação de pulso ou na primeira
// leitura do dashboard. Chamadas simultâneas compartilham a mesma
// promessa. Usa o pool que o site já tem (lib/turso.ts, 1 conexão):
// nada aqui abre conexão nova.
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

/** Índices do script, mais o da presença (também criado junto com a tabela). */
export const INDICES_DO_MOVIMENTO = [
  ["site_presence", "idx_site_presence_last_seen", "CREATE INDEX idx_site_presence_last_seen ON site_presence (last_seen)"],
  ["site_visits", "idx_site_visits_created_at", "CREATE INDEX idx_site_visits_created_at ON site_visits (created_at)"],
  ["site_visits", "idx_site_visits_visitor_created", "CREATE INDEX idx_site_visits_visitor_created ON site_visits (visitor_id(64), created_at)"],
  ["site_visits", "idx_site_visits_page_created", "CREATE INDEX idx_site_visits_page_created ON site_visits (page(191), created_at)"],
  ["site_conversion_events", "idx_site_conversion_created", "CREATE INDEX idx_site_conversion_created ON site_conversion_events (created_at)"],
  ["site_conversion_events", "idx_site_conversion_event_created", "CREATE INDEX idx_site_conversion_event_created ON site_conversion_events (event_name(64), created_at)"],
  ["site_conversion_events", "idx_site_conversion_visitor", "CREATE INDEX idx_site_conversion_visitor ON site_conversion_events (visitor_id(64), created_at)"],
] as const;

const TABELAS = ["site_presence", "site_visits", "site_conversion_events"] as const;

let garantia: Promise<void> | null = null;

export function limparGarantiaDoEsquema() {
  garantia = null;
}

function lerCampo(linha: Record<string, unknown>, nome: string) {
  const direto = linha[nome];
  if (typeof direto === "string" && direto) return direto;
  const chave = Object.keys(linha).find((k) => k.toLowerCase() === nome.toLowerCase());
  const valor = chave ? linha[chave] : "";
  return typeof valor === "string" ? valor : "";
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

function registrar(erro: unknown) {
  console.error(`[trafego] não consegui preparar o esquema do movimento: ${detalheSeguro(erro)}`);
}

function semPermissao(erro: unknown) {
  const codigo = String((erro as { code?: string })?.code || "");
  const errno = Number((erro as { errno?: number })?.errno);
  const mensagem = String((erro as { message?: string })?.message || "").toLowerCase();
  return (
    codigo === "ER_TABLEACCESS_DENIED_ERROR" ||
    codigo === "ER_DBACCESS_DENIED_ERROR" ||
    codigo === "ER_SPECIFIC_ACCESS_DENIED_ERROR" ||
    codigo === "ER_ACCESS_DENIED_ERROR" ||
    errno === 1142 ||
    errno === 1044 ||
    errno === 1227 ||
    errno === 1045 ||
    mensagem.includes("command denied") ||
    mensagem.includes("access denied")
  );
}

function indiceDuplicado(erro: unknown) {
  const codigo = String((erro as { code?: string })?.code || "");
  const errno = Number((erro as { errno?: number })?.errno);
  const mensagem = String((erro as { message?: string })?.message || "").toLowerCase();
  return codigo === "ER_DUP_KEYNAME" || errno === 1061 || mensagem.includes("duplicate key name");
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

/**
 * Prepara a tabela e os índices.
 * Devolve true só quando a cota de conexões estourou: aí a próxima
 * chamada tenta de novo, sem abrir conexão enquanto o pool estiver em pausa.
 * Falta de permissão e qualquer outra falha ficam memorizadas: a instância
 * não insiste, e a leitura segue zerada com o aviso que já existia.
 */
async function aplicarEsquema(): Promise<boolean> {
  try {
    await turso.execute(SQL_CRIAR_PRESENCA);
  } catch (erro) {
    registrar(erro);
    return ehErroDeCota(erro);
  }

  let tabelas: Set<string>;
  let indices: Set<string>;
  try {
    tabelas = await tabelasPresentes();
    indices = await indicesPresentes();
  } catch (erro) {
    registrar(erro);
    return ehErroDeCota(erro);
  }

  const avisadas = new Set<string>();
  for (const [tabela, nome, sql] of INDICES_DO_MOVIMENTO) {
    if (!tabelas.has(tabela)) {
      if (!avisadas.has(tabela)) {
        avisadas.add(tabela);
        console.warn(`[trafego] ${tabela} não está no banco; os índices dessa tabela não foram criados`);
      }
      continue;
    }
    if (indices.has(`${tabela}.${nome}`)) continue;
    try {
      await turso.execute(sql);
    } catch (erro) {
      if (indiceDuplicado(erro)) continue;
      registrar(erro);
      if (ehErroDeCota(erro)) return true;
      if (semPermissao(erro)) return false;
    }
  }
  return false;
}

/** Roda no máximo uma preparação por instância. Corrida: todos esperam a mesma promessa. */
export function garantirEsquemaDoTrafego(): Promise<void> {
  if (!isTursoActive()) return Promise.resolve();
  if (!garantia) {
    garantia = aplicarEsquema()
      .then((tentarDeNovo) => {
        if (tentarDeNovo) garantia = null;
      })
      .catch((erro) => {
        registrar(erro);
        // Falha inesperada não fica presa: a próxima leitura tenta de novo.
        // Falta de permissão já foi engolida dentro de aplicarEsquema.
        garantia = null;
      });
  }
  return garantia;
}
