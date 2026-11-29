import { NextResponse } from "next/server";
import { liberarAlterEmTabelaGrande, garantirEsquemaDoTrafego } from "@/lib/trafego-esquema";
import { turso, isTursoActive } from "@/lib/turso";
import { isPainelAuthenticated } from "@/lib/painel-auth";
import { dataUtcMysql } from "@/lib/trafego";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const LOTE = 2_000;
const LOTES = 20;
const DIA_MS = 24 * 60 * 60 * 1000;

async function autorizado(req: Request) {
  if (req.headers.get("x-vercel-cron")) return true;
  if ((req.headers.get("user-agent") || "").toLowerCase().startsWith("vercel-cron/")) return true;
  const segredo = process.env.CRON_SECRET;
  if (segredo && req.headers.get("authorization") === `Bearer ${segredo}`) return true;
  return isPainelAuthenticated();
}

function tabelaNaoExiste(erro: unknown) {
  const mensagem = String((erro as { message?: string })?.message || erro).toLowerCase();
  return mensagem.includes("doesn't exist") || mensagem.includes("does not exist") || mensagem.includes("no such table");
}

async function apagarPresencaParada(limite: string) {
  let apagados = 0;
  const sql = `DELETE FROM site_presence WHERE last_seen < ? LIMIT ${LOTE}`;
  for (let i = 0; i < LOTES; i += 1) {
    const res = await turso.execute({ sql, args: [limite] });
    const n = res.rowsAffected || 0;
    apagados += n;
    if (n < LOTE) break;
  }
  return apagados;
}

/**
 * Uma vez por dia (vercel.json, 7h UTC = 4h em Brasília).
 * Apaga só a presença parada há mais de 24 horas. Visitas e cliques
 * ficam guardados. Não mexe em pedido, produto nem cliente.
 */
export async function GET(req: Request) {
  if (!(await autorizado(req))) {
    return NextResponse.json({ ok: false, erro: "Não autorizado" }, { status: 401 });
  }
  if (!isTursoActive()) {
    return NextResponse.json({ ok: true, pulado: true });
  }

  const limitePresenca = dataUtcMysql(new Date(Date.now() - DIA_MS));
  try {
    liberarAlterEmTabelaGrande();
    await garantirEsquemaDoTrafego();
    const presenca = await apagarPresencaParada(limitePresenca);
    return NextResponse.json({ ok: true, resultado: { presenca } });
  } catch (erro) {
    if (tabelaNaoExiste(erro)) {
      return NextResponse.json({ ok: true, resultado: { presenca: "tabela ainda não existe" } });
    }
    console.error("[trafego] limpeza da presença falhou");
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
