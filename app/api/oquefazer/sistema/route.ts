import { NextResponse } from "next/server";
import { puxarPcsDoSistema } from "@/lib/oquefazer/sistema";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const corpo = (await req.json().catch(() => null)) as { de?: string; ate?: string } | null;
  const de = String(corpo?.de || "");
  const ate = String(corpo?.ate || "");
  const resultado = await puxarPcsDoSistema(de, ate);
  return NextResponse.json(resultado, { status: resultado.ok ? 200 : 503 });
}
