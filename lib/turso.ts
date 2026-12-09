import { createPool, Pool, PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise';

// ============================================================
// Adaptador de banco para a loja.
// Antes: Turso (LibSQL/SQLite). Agora: MariaDB/MySQL na
// Hostinger — mantida a MESMA interface (execute/batch/
// transaction) para que lib/db.ts e as rotas continuem
// funcionando sem mudanças de chamada.
//
// Config via env: MYSQL_HOST, MYSQL_PORT, MYSQL_USER,
// MYSQL_PASSWORD, MYSQL_DATABASE
// ============================================================

export interface QueryResult {
  rows: Record<string, unknown>[];
  columns: string[];
  rowsAffected: number;
  lastInsertRowid: number | undefined;
}

interface StatementInput {
  sql: string;
  args?: unknown[];
}

export interface DbClient {
  execute(input: StatementInput | string): Promise<QueryResult>;
  batch(stmts: StatementInput[], mode?: string): Promise<QueryResult[]>;
  transaction(input?: unknown): Promise<any>;
  close(): Promise<void>;
  closed: boolean;
  protocol: string;
}

// Resolve o modo "inativo": tudo vira execução vazia (o app trata
// `isTursoActive() === false` devolvendo listas vazias nas páginas).
function makeStub(): DbClient {
  const empty = async (): Promise<QueryResult> => ({ rows: [], columns: [], rowsAffected: 0, lastInsertRowid: undefined });
  return {
    execute: empty,
    batch: async () => [] as QueryResult[],
    transaction: async () => ({}),
    close: async () => {},
    closed: false,
    protocol: 'http',
  };
}

export function isTursoActive(): boolean {
  const host = process.env.MYSQL_HOST;
  const database = process.env.MYSQL_DATABASE;
  const user = process.env.MYSQL_USER;
  const password = process.env.MYSQL_PASSWORD;
  return Boolean(host && database && user && password);
}

/** Quanto tempo a conexão parada fica aberta (ver getConfig). */
export const IDLE_MS = 5 * 60_000;

/** Quantas conexões esta instância já abriu (aparece no log "[db] conexão nova"). */
let conexoesAbertas = 0;
const instancia = Math.random().toString(36).slice(2, 8);

function getConfig() {
  return {
    host: process.env.MYSQL_HOST || '',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || '',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || '',
    waitForConnections: true,
    // O plano da Hostinger limita o usuário a 500 conexões POR HORA. Na
    // Vercel, cada instância serverless cria o próprio pool — com 10
    // conexões cada, bastavam ~50 instâncias frias para estourar a cota, e aí
    // o banco recusa tudo até a hora virar. Era o que fazia o catálogo sumir
    // "só às vezes". Cada instância atende uma requisição por vez, então 2
    // conexões dão conta.
    // 1 conexão por instância (26/10). Medido com o log "[db] conexão nova":
    // quando a instância fica ~40 s sem visita, a conexão parada é fechada em
    // silêncio e a próxima visita abre outra; com limite 2, abriam DUAS (as
    // páginas fazem consultas em paralelo). Com 1, as consultas da mesma
    // página entram em fila na mesma conexão — milissegundos a mais — e a
    // cota gasta cai à metade. ATENÇÃO: dentro de turso.transaction(), use só
    // tx.execute; turso.execute lá dentro esperaria a própria transação.
    // 1 na Vercel (cada instância serverless abre o próprio pool; a cota da
    // Hostinger conta conexões por hora). No servidor próprio, um processo
    // só atende o site inteiro: MYSQL_CONNECTION_LIMIT=10 (ou mais).
    connectionLimit: Number(process.env.MYSQL_CONNECTION_LIMIT || 1),
    // A cota da Hostinger conta CONEXÕES ABERTAS por hora, não consultas.
    // Até 25/10 a conexão parada era destruída em 20 s (idleTimeout: 20_000
    // com maxIdle < connectionLimit faz o mysql2 fechar até a única conexão
    // livre) — cada visita que chegava 20 s depois da anterior abria conexão
    // nova, e uma instância sozinha chegava a ~120 conexões/hora. Agora a
    // conexão fica viva até 5 min parada: uma instância com movimento usa
    // poucas conexões por hora. Se o banco derrubar a conexão antes disso,
    // execute() tenta de novo uma vez quando é seguro (deveTentarDeNovo).
    idleTimeout: IDLE_MS,
    // maxIdle SEMPRE igual a connectionLimit. Medido em 25/10 pelo log "[db] conexão
    // nova": com maxIdle 1 e limite 2, a página abria 2 conexões em paralelo
    // (consultas em Promise.all), devolvia as 2, e a limpeza do mysql2 (que só
    // roda quando maxIdle < connectionLimit) destruía uma em ~1 s. Na visita
    // seguinte abria outra: ~1 conexão nova por visita, ~700/hora. Guardando as
    // 2, a limpeza nem é criada e a instância reaproveita as mesmas conexões.
    maxIdle: Number(process.env.MYSQL_CONNECTION_LIMIT || 1),
    enableKeepAlive: true,
    keepAliveInitialDelay: 30_000,
    queueLimit: 0,
    charset: 'utf8mb4_unicode_ci',
    dateStrings: true,
  };
}

let _pool: Pool | null = null;
let _poolSignature: string | null = null;

function getPool(): Pool {
  const cfg = getConfig();
  const signature = [cfg.host, cfg.port, cfg.user, cfg.database].join('|');
  if (!_pool || _poolSignature !== signature) {
    try {
      _pool = createPool(cfg);
      _poolSignature = signature;
      // Uma linha por conexão aberta, para medir a cota pelos logs da Vercel
      // (procure "[db] conexão nova"); não toca no banco.
      _pool.on('connection', () => {
        conexoesAbertas += 1;
        console.log(
          `[db] conexão nova (instância ${instancia}, ${conexoesAbertas}ª desta instância, região ${process.env.VERCEL_REGION || 'self-host'})`
        );
      });
    } catch (error) {
      console.error('[db] Erro ao inicializar pool MySQL:', error);
      throw error;
    }
  }
  return _pool;
}

// Normaliza parâmetros: LibSQL aceitava `undefined` e objetos; o MySQL
// precisa de null/valores planos — objetos viram JSON, boolean vira 0/1.
function toParams(args?: unknown[]): any[] {
  return (args ?? []).map((a) => {
    if (a === null || a === undefined) return null;
    if (typeof a === 'boolean') return a ? 1 : 0;
    if (typeof a === 'bigint') return Number(a);
    if (typeof a === 'object') {
      if (typeof (a as Date).toISOString === 'function') return (a as Date).toISOString();
      try {
        return JSON.stringify(a);
      } catch {
        return null;
      }
    }
    return a;
  });
}

function toResult(result: any, fields?: any[]): QueryResult {
  if (Array.isArray(result)) {
    const rows = (result as RowDataPacket[]).map((r) => ({ ...r } as Record<string, unknown>));
    return {
      rows,
      columns: fields?.map((f) => f.name) ?? (rows[0] ? Object.keys(rows[0]) : []),
      rowsAffected: rows.length,
      lastInsertRowid: undefined,
    };
  }
  const header = result as ResultSetHeader;
  return {
    rows: [],
    columns: [],
    rowsAffected: header.affectedRows ?? 0,
    lastInsertRowid: header.insertId !== undefined && header.insertId > 0 ? Number(header.insertId) : undefined,
  };
}

async function runQuery(poolOrConn: Pool | PoolConnection, input: StatementInput | string): Promise<QueryResult> {
  const { sql, args } = typeof input === 'string' ? { sql: input, args: [] as unknown[] } : input;
  const [result, fields] = await poolOrConn.query({ sql, values: toParams(args) });
  return toResult(result, fields as any[]);
}

const PAUSA_APOS_COTA_MS = 3 * 60_000;
let cotaEstouradaEm = 0;

export function ehErroDeCota(erro: unknown) {
  const texto = String((erro as Error)?.message || erro || "");
  return texto.includes("max_connections_per_hour") || texto.includes("max_user_connections");
}

const ERROS_DE_CONEXAO_CAIDA = ["PROTOCOL_CONNECTION_LOST", "ECONNRESET", "EPIPE"];

/**
 * Vale tentar a consulta de novo numa conexão nova?
 * - "closed state": a conexão já estava morta e nada foi enviado → sempre seguro;
 * - conexão caída (reset/lost): só para leitura (SELECT/SHOW), porque numa
 *   gravação não dá para saber se o banco chegou a aplicar.
 */
export function deveTentarDeNovo(erro: unknown, sql: string): boolean {
  const e = erro as { code?: string; message?: string } | null;
  const msg = String(e?.message || "");
  if (ehErroDeCota(erro)) return false;
  if (/closed state/i.test(msg)) return true;
  if (!ERROS_DE_CONEXAO_CAIDA.includes(String(e?.code || "")) && !/Connection lost/i.test(msg)) return false;
  return /^\s*(select|show|with)\b/i.test(String(sql || ""));
}

/** Se o banco está em pausa por ter recusado conexão há pouco. */
export function bancoEmPausa() {
  return cotaEstouradaEm > 0 && Date.now() - cotaEstouradaEm < PAUSA_APOS_COTA_MS;
}

async function execute(input: StatementInput | string): Promise<QueryResult> {
  if (bancoEmPausa()) {
    throw new Error(
      "max_connections_per_hour: banco em pausa após recusar conexão; servindo a cópia."
    );
  }

  try {
    try {
      return await runQuery(getPool(), input);
    } catch (primeiro) {
      // Conexão parada que o banco já tinha derrubado: tenta uma vez numa nova.
      if (!deveTentarDeNovo(primeiro, typeof input === 'string' ? input : input.sql)) throw primeiro;
      console.warn('[db] conexão parada tinha caído; tentando de novo:', (primeiro as Error)?.message);
      return await runQuery(getPool(), input);
    }
  } catch (erro) {
    if (ehErroDeCota(erro)) {
      if (!bancoEmPausa()) {
        console.warn(
          `[db] Cota de conexões estourada. Pausando o banco por ${PAUSA_APOS_COTA_MS / 60000} min ` +
            "para não gastar mais tentativas — o site segue com a cópia da VPS/backup."
        );
      }
      cotaEstouradaEm = Date.now();
    }
    throw erro;
  }
}

async function batch(stmts: StatementInput[], mode?: string): Promise<QueryResult[]> {
  const pool = getPool();
  const results: QueryResult[] = [];
  const useTransaction = mode === 'write';
  const conn = useTransaction ? await pool.getConnection() : null;
  try {
    if (conn) await conn.beginTransaction();
    for (const stmt of stmts) {
      results.push(conn ? await runQuery(conn, stmt) : await runQuery(pool, stmt));
    }
    if (conn) await conn.commit();
  } catch (e) {
    if (conn) await conn.rollback().catch(() => {});
    throw e;
  } finally {
    if (conn) conn.release();
  }
  return results;
}

interface Tx {
  execute(input: StatementInput | string): Promise<QueryResult>;
  batch(stmts: StatementInput[], mode?: string): Promise<QueryResult[]>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
}

async function transaction(input?: unknown): Promise<any> {
  const pool = getPool();
  const conn = await pool.getConnection();

  // Forma com handler: transaction(async (tx) => { ... })
  if (typeof input === 'function') {
    const handler = input as (tx: Tx) => any;
    const tx: Tx = {
      execute: (s) => runQuery(conn, s),
      batch: async (stmts, mode) => {
        for (const stmt of stmts) await runQuery(conn, stmt);
        return [];
      },
      commit: async () => conn.commit(),
      rollback: async () => conn.rollback(),
    };
    try {
      await conn.beginTransaction();
      const result = await handler(tx);
      await conn.commit();
      conn.release();
      return result;
    } catch (e) {
      await conn.rollback().catch(() => {});
      conn.release();
      throw e;
    }
  }

  // Forma com modo: transaction("write") retorna um objeto com execute/batch
  await conn.beginTransaction();
  return {
    execute: (s: StatementInput | string) => runQuery(conn, s),
    batch: async (stmts: StatementInput[]) => {
      for (const stmt of stmts) await runQuery(conn, stmt);
      return [];
    },
    commit: async () => { try { await conn.commit(); } finally { conn.release(); } },
    rollback: async () => { try { await conn.rollback(); } finally { conn.release(); } },
  };
}

export function getTursoClient(): DbClient {
  if (!isTursoActive()) {
    if (process.env.NODE_ENV !== 'production' && typeof window === 'undefined') {
      console.warn('[db] MYSQL_* ausentes — usando cliente inativo.');
    }
    return makeStub();
  }
  return {
    execute,
    batch,
    transaction,
    close: async () => { if (_pool) { await _pool.end(); _pool = null; } },
    closed: false,
    protocol: 'mysql',
  };
}

// Proxy mantém a fatia: `turso.execute(...)` resolve o cliente a cada
// chamada (permite trocar config via env sem recriar imports).
export const turso: DbClient = new Proxy({} as DbClient, {
  get(_target, prop) {
    const client = getTursoClient();
    const value = (client as any)[prop];
    if (typeof value === 'function') {
      return value.bind(client);
    }
    return value;
  },
});

export default turso;