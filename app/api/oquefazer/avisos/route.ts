import { NextResponse } from "next/server";
import { dispensarAviso } from "@/lib/oquefazer/motor";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const corpo = (await req.json().catch(() => null)) as { id?: number } | null;
  const id = Number(corpo?.id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ ok: false, erro: "Aviso inválido." }, { status: 400 });
  try {
    await dispensarAviso(id);
    return NextResponse.json({ ok: true });
  } catch (erro) {
    return NextResponse.json({ ok: false, erro: (erro as Error).message }, { status: 503 });
  }
}
