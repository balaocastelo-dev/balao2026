// Migração aditiva do movimento do site.
// Não apaga tabela e não apaga linha.
//
// A tabela site_presence e os índices também são criados pelo próprio site,
// na primeira gravação de pulso ou leitura do dashboard (lib/trafego-esquema.ts).
// O MySQL de produção só aceita conexão a partir da Vercel, então este script
// não roda de uma máquina de fora. Ele continua sendo o único lugar que
// converte created_at para DATETIME(3). O site não faz esse ALTER.
//
// Enquanto a coluna for texto, o site cria o índice com prefixo
// created_at(32), no mesmo nome. Este script não remove índice. Se esse
// prefixo já existir, a mudança de tipo é pulada: o índice com prefixo
// impede a conversão, e daqui não sai comando que apague índice.
//
// Rode uma vez, numa máquina que já fale com o MySQL da loja:
//
//   node --env-file=.env.local scripts/migrar-trafego-site.mjs --conferir
//   node --env-file=.env.local scripts/migrar-trafego-site.mjs
//
// --conferir só diz o que faria. Sem as variáveis MYSQL_*, o script para
// antes de abrir conexão. A senha não é impressa.

import mysql from "mysql2/promise";

const conferir = process.argv.includes("--conferir");

function exigir(nome) {
  const valor = process.env[nome];
  if (!valor) {
    console.error(`Falta ${nome}. Use as mesmas variáveis MYSQL_* do site (node --env-file=.env.local).`);
    process.exit(1);
  }
  return valor;
}

const host = exigir("MYSQL_HOST");
const user = exigir("MYSQL_USER");
const password = exigir("MYSQL_PASSWORD");
const database = exigir("MYSQL_DATABASE");
const port = Number(process.env.MYSQL_PORT || 3306);

const INDICES = [
  ["site_visits", "idx_site_visits_created_at", "CREATE INDEX idx_site_visits_created_at ON site_visits (created_at)"],
  ["site_visits", "idx_site_visits_visitor_created", "CREATE INDEX idx_site_visits_visitor_created ON site_visits (visitor_id(64), created_at)"],
  ["site_visits", "idx_site_visits_page_created", "CREATE INDEX idx_site_visits_page_created ON site_visits (page(191), created_at)"],
  ["site_conversion_events", "idx_site_conversion_created", "CREATE INDEX idx_site_conversion_created ON site_conversion_events (created_at)"],
  ["site_conversion_events", "idx_site_conversion_event_created", "CREATE INDEX idx_site_conversion_event_created ON site_conversion_events (event_name(64), created_at)"],
  ["site_conversion_events", "idx_site_conversion_visitor", "CREATE INDEX idx_site_conversion_visitor ON site_conversion_events (visitor_id(64), created_at)"],
];

const conn = await mysql.createConnection({
  host,
  port,
  user,
  password,
  database,
  charset: "utf8mb4_unicode_ci",
  dateStrings: true,
});

async function tabelaExiste(nome) {
  const [linhas] = await conn.query(
    "SELECT 1 AS ok FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1",
    [nome]
  );
  return linhas.length > 0;
}

async function tipoDaColuna(tabela, coluna) {
  const [linhas] = await conn.query(
    "SELECT DATA_TYPE AS tipo FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1",
    [tabela, coluna]
  );
  return linhas[0]?.tipo ? String(linhas[0].tipo).toLowerCase() : null;
}

async function indiceExiste(tabela, nome) {
  const [linhas] = await conn.query(
    "SELECT 1 AS ok FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1",
    [tabela, nome]
  );
  return linhas.length > 0;
}

async function indiceComPrefixoEm(tabela, coluna) {
  const [linhas] = await conn.query(
    `SELECT INDEX_NAME AS nome
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?
       AND SUB_PART IS NOT NULL
     LIMIT 1`,
    [tabela, coluna]
  );
  return linhas[0]?.nome ? String(linhas[0].nome) : null;
}

async function passo(descricao, sql) {
  if (conferir) {
    console.log(`[conferir] ${descricao}`);
    return;
  }
  await conn.query(sql);
  console.log(`[ok] ${descricao}`);
}

try {
  if (!(await tabelaExiste("site_presence"))) {
    await passo(
      "criar site_presence",
      `CREATE TABLE IF NOT EXISTS site_presence (
        visitor_id VARCHAR(64) NOT NULL PRIMARY KEY,
        last_seen DATETIME(3) NOT NULL,
        page VARCHAR(512) NULL,
        updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        KEY idx_site_presence_last_seen (last_seen)
      ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } else {
    console.log("[ok] site_presence já existe");
  }

  for (const tabela of ["site_visits", "site_conversion_events"]) {
    if (!(await tabelaExiste(tabela))) {
      console.log(`[aviso] ${tabela} não existe neste banco. A página abre mesmo assim, com os números zerados.`);
      continue;
    }
    const tipo = await tipoDaColuna(tabela, "created_at");
    if (!tipo) {
      console.log(`[aviso] ${tabela}.created_at não existe; nada foi alterado nessa tabela`);
      continue;
    }
    const indicePrefixado = tipo === "datetime" || tipo === "timestamp" ? null : await indiceComPrefixoEm(tabela, "created_at");
    if (tipo === "datetime" || tipo === "timestamp") {
      console.log(`[ok] ${tabela}.created_at já é ${tipo}`);
    } else if (indicePrefixado) {
      console.log(
        `[aviso] ${tabela}.created_at ainda é ${tipo} e já tem o índice ${indicePrefixado} com prefixo. O tipo não foi mudado: este script não remove índice.`
      );
    } else {
      await passo(
        `preencher ${tabela}.created_at vazio com 2000-01-01 (não conta como visita de hoje)`,
        `UPDATE ${tabela}
         SET created_at = '2000-01-01 00:00:00.000'
         WHERE created_at IS NULL OR TRIM(created_at) = ''`
      );
      await passo(
        `normalizar data ISO em ${tabela}.created_at`,
        `UPDATE ${tabela}
         SET created_at = REPLACE(REPLACE(SUBSTRING(created_at, 1, 23), 'T', ' '), 'Z', '')
         WHERE created_at LIKE '%T%'`
      );
      await passo(
        `alterar ${tabela}.created_at para DATETIME(3)`,
        `ALTER TABLE ${tabela} MODIFY created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)`
      );
    }
  }

  for (const [tabela, nome, sql] of INDICES) {
    if (!(await tabelaExiste(tabela))) continue;
    if (await indiceExiste(tabela, nome)) {
      console.log(`[ok] índice ${nome} já existe`);
      continue;
    }
    await passo(`criar índice ${nome}`, sql);
  }

  console.log(conferir ? "Conferência encerrada. Nada foi gravado." : "Migração do movimento do site encerrada.");
} finally {
  await conn.end();
}
