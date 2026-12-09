import { NextResponse } from "next/server";
import { bancoLigado, listarFeitas, marcarTarefa } from "@/lib/oquefazer/banco";
import { acharTarefa } from "@/lib/oquefazer/planner";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!bancoLigado()) return NextResponse.json({ feitas: [], banco: false });
  const ids = new URL(req.url).searchParams.get("ids")?.split(",").filter(Boolean).slice(0, 200) ?? [];
  try {
    const feitas = await listarFeitas(ids);
    return NextResponse.json({ feitas: [...feitas], banco: true });
  } catch (erro) {
    return NextResponse.json({ ok: false, erro: (erro as Error).message }, { status: 503 });
  }
}

export async function POST(req: Request) {
  if (!bancoLigado()) {
    return NextResponse.json({ ok: false, erro: "Banco da loja não configurado (MYSQL_*)." }, { status: 503 });
  }
  const corpo = (await req.json().catch(() => null)) as { id?: string; feito?: boolean } | null;
  const id = String(corpo?.id || "");
  const tarefa = acharTarefa(id);
  if (!tarefa) return NextResponse.json({ ok: false, erro: "Tarefa não está no roteiro." }, { status: 400 });
  try {
    await marcarTarefa(id, tarefa.pessoa, tarefa.dia, Boolean(corpo?.feito));
    return NextResponse.json({ ok: true });
  } catch (erro) {
    return NextResponse.json({ ok: false, erro: (erro as Error).message }, { status: 503 });
  }
}
