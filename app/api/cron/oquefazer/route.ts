import { NextResponse } from "next/server";
import { isPainelAuthenticated } from "@/lib/painel-auth";
import { processarFila } from "@/lib/oquefazer/motor";
import { puxarPcsDoSistema } from "@/lib/oquefazer/sistema";
import { hojeNoFuso, somarDias } from "@/lib/oquefazer/datas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function autorizado(req: Request) {
  if (req.headers.get("x-vercel-cron")) return true;
  if ((req.headers.get("user-agent") || "").toLowerCase().startsWith("vercel-cron/")) return true;
  const segredo = process.env.CRON_SECRET;
  if (segredo && req.headers.get("authorization") === `Bearer ${segredo}`) return true;
  return isPainelAuthenticated();
}

export async function GET(req: Request) {
  if (!(await autorizado(req))) return NextResponse.json({ ok: false, erro: "Não autorizado" }, { status: 401 });
  const fila = await processarFila(8).catch((erro) => ({ olhados: 0, enviados: 0, erro: (erro as Error).message }));
  let sistema: unknown = null;
  const agora = new Date();
  // Uma vez por dia, 9h em São Paulo (12:00 UTC). O cron roda a cada 15 min;
  // só o disparo das 12:00 puxa o MEU BLING, e só ontem e hoje.
  const hoje = hojeNoFuso(agora);
  if (
    agora.getUTCHours() === 12 &&
    agora.getUTCMinutes() < 15 &&
    (process.env.MEU_BLING_CHAVE || "").trim() &&
    hoje >= "2027-01-01" &&
    hoje <= "2027-12-31"
  ) {
    const ontem = somarDias(hoje, -1);
    sistema = await puxarPcsDoSistema(ontem < "2027-01-01" ? hoje : ontem, hoje).catch((erro) => ({
      ok: false,
      motivo: (erro as Error).message,
    }));
  }
  console.log("[cron/oquefazer]", JSON.stringify({ fila, sistema }));
  return NextResponse.json({ ok: true, fila, sistema });
}
