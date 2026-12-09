import { NextResponse } from "next/server";
import { abrirLead, integracoes, painel } from "@/lib/oquefazer/motor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const dados = await painel();
    return NextResponse.json(dados, { headers: { "cache-control": "no-store" } });
  } catch (erro) {
    return NextResponse.json({ ok: false, erro: (erro as Error).message, integracoes: integracoes() }, { status: 503 });
  }
}

export async function POST(req: Request) {
  const corpo = (await req.json().catch(() => null)) as {
    nome?: string;
    whatsapp?: string;
    vendedor?: string;
    interesse?: string;
    observacoes?: string;
  } | null;
  if (!corpo) return NextResponse.json({ ok: false, erro: "Pedido vazio." }, { status: 400 });
  const resultado = await abrirLead({
    nome: String(corpo.nome || ""),
    whatsapp: String(corpo.whatsapp || ""),
    vendedor: String(corpo.vendedor || ""),
    interesse: String(corpo.interesse || ""),
    observacoes: String(corpo.observacoes || ""),
  });
  return NextResponse.json(resultado, { status: resultado.ok ? 200 : 400 });
}
