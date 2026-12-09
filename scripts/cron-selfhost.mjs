import { pathToFileURL } from "node:url";

// Agendador dos 4 jobs do vercel.json, para o container de cron.
//
// Chama o próprio site com Authorization: Bearer CRON_SECRET.
// Não manda x-vercel-cron: na Vercel o agendador dela continua valendo;
// aqui a rota só abre com o segredo (ou com a sessão do painel).
//
//   SITE_URL=http://site:3000 CRON_SECRET=... node scripts/cron-selfhost.mjs
//   node scripts/cron-selfhost.mjs --uma-vez   (dispara os 4 agora e sai)

const TAREFAS = [
  { nome: "precos", caminho: "/api/cron/precos", cadaMinutos: 10 },
  { nome: "arena-sistema", caminho: "/api/cron/arena-sistema", cadaMinutos: 5 },
  { nome: "oquefazer", caminho: "/api/cron/oquefazer", cadaMinutos: 15 },
  { nome: "trafego-limpeza", caminho: "/api/cron/trafego-limpeza", horaUtc: 7, minutoUtc: 0 },
];

/** true no minuto em que o crontab do vercel.json dispararia. */
export function deveRodar(tarefa, data) {
  if (typeof tarefa.cadaMinutos === "number") return data.getUTCMinutes() % tarefa.cadaMinutos === 0;
  return data.getUTCHours() === tarefa.horaUtc && data.getUTCMinutes() === (tarefa.minutoUtc ?? 0);
}

export function chaveDoMinuto(data) {
  return data.toISOString().slice(0, 16);
}

function site() {
  return String(process.env.SITE_URL || "http://site:3000").replace(/\/$/, "");
}

export async function disparar(tarefa, opcoes = {}) {
  const buscar = opcoes.buscar || fetch;
  const segredo = opcoes.segredo;
  const base = opcoes.base;
  const url = `${base || site()}${tarefa.caminho}`;
  const resposta = await buscar(url, {
    method: "GET",
    headers: { authorization: `Bearer ${segredo}` },
    signal: AbortSignal.timeout(Number(process.env.CRON_TIMEOUT_MS || 120_000)),
  });
  const texto = await resposta.text();
  let corpo = texto;
  try {
    corpo = JSON.parse(texto);
  } catch {
    corpo = texto.slice(0, 400);
  }
  return { ok: resposta.ok, status: resposta.status, corpo };
}

async function volta(ultimos, opts) {
  const agora = opts.agora ? opts.agora() : new Date();
  const marca = chaveDoMinuto(agora);
  for (const tarefa of TAREFAS) {
    if (ultimos.get(tarefa.nome) === marca) continue;
    if (!deveRodar(tarefa, agora)) continue;
    ultimos.set(tarefa.nome, marca);
    try {
      const r = await disparar(tarefa, opts);
      console.log(`[cron] ${tarefa.nome} ${r.status} ${r.ok ? "ok" : "falhou"}`);
    } catch (e) {
      console.error(`[cron] ${tarefa.nome} erro: ${e.message}`);
    }
  }
}

async function main() {
  const segredo = String(process.env.CRON_SECRET || "");
  if (!segredo) {
    console.error("[cron] defina CRON_SECRET (o mesmo valor do site)");
    process.exit(1);
  }
  const opts = { segredo };
  if (process.argv.includes("--uma-vez")) {
    for (const tarefa of TAREFAS) {
      const r = await disparar(tarefa, opts);
      console.log(`[cron] ${tarefa.nome} ${r.status}`);
    }
    return;
  }
  console.log(`[cron] site ${site()} — ${TAREFAS.map((t) => t.nome).join(", ")}`);
  const ultimos = new Map();
  for (;;) {
    await volta(ultimos, opts);
    await new Promise((r) => setTimeout(r, 20_000));
  }
}

const ehPrincipal =
  !process.execArgv.includes("--test") &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (ehPrincipal) {
  main().catch((e) => {
    console.error("[cron]", e);
    process.exit(1);
  });
}
