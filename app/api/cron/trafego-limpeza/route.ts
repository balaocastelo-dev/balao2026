import { NextResponse } from "next/server";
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

async function apagarEmLotes(sql: string, limite: string) {
  let apagados = 0;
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
 * Só tráfego antigo: visitas e cliques com mais de 90 dias, presença parada
 * há mais de 24 horas. Não mexe em pedido, produto nem cliente.
 */
export async function GET(req: Request) {
  if (!(await autorizado(req))) {
    return NextResponse.json({ ok: false, erro: "Não autorizado" }, { status: 401 });
  }
  if (!isTursoActive()) {
    return NextResponse.json({ ok: true, pulado: true });
  }

  const limiteVisita = dataUtcMysql(new Date(Date.now() - 90 * DIA_MS));
  const limitePresenca = dataUtcMysql(new Date(Date.now() - DIA_MS));
  const resultado: Record<string, number | string> = {};

  const passos: Array<{ chave: string; sql: string; limite: string }> = [
    {
      chave: "visitas",
      sql: `DELETE FROM site_visits WHERE created_at IS NOT NULL AND created_at <> '' AND created_at < ? LIMIT ${LOTE}`,
      limite: limiteVisita,
    },
    {
      chave: "cliques",
      sql: `DELETE FROM site_conversion_events WHERE created_at IS NOT NULL AND created_at <> '' AND created_at < ? LIMIT ${LOTE}`,
      limite: limiteVisita,
    },
    {
      chave: "presenca",
      sql: `DELETE FROM site_presence WHERE last_seen < ? LIMIT ${LOTE}`,
      limite: limitePresenca,
    },
  ];

  for (const passo of passos) {
    try {
      resultado[passo.chave] = await apagarEmLotes(passo.sql, passo.limite);
    } catch (erro) {
      if (tabelaNaoExiste(erro)) {
        resultado[passo.chave] = "tabela ainda não existe";
        continue;
      }
      console.error(`[trafego] limpeza de ${passo.chave} falhou`);
      return NextResponse.json({ ok: false, resultado }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true, resultado });
}
