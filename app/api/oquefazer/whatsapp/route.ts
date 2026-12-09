import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { receberWhatsApp } from "@/lib/oquefazer/motor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function autorizado(req: Request): boolean {
  const segredo = process.env.OQUEFAZER_WEBHOOK_SEGREDO || "";
  if (!segredo) return false;
  const enviado = req.headers.get("x-oquefazer-segredo") || "";
  const a = Buffer.from(enviado);
  const b = Buffer.from(segredo);
  if (a.length === 0 || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!process.env.OQUEFAZER_WEBHOOK_SEGREDO) {
    return NextResponse.json({ ok: false, erro: "Falta OQUEFAZER_WEBHOOK_SEGREDO." }, { status: 503 });
  }
  if (!autorizado(req)) return NextResponse.json({ ok: false, erro: "Segredo inválido." }, { status: 401 });
  const corpo = await req.json().catch(() => null);
  try {
    const resultado = await receberWhatsApp(corpo);
    return NextResponse.json(resultado);
  } catch (erro) {
    console.error("[oquefazer/whatsapp]", (erro as Error).message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
