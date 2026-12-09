import { NextResponse } from "next/server";
import { agir, conversa } from "@/lib/oquefazer/motor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  try {
    const dados = await conversa(id);
    if (!dados) return NextResponse.json({ ok: false, erro: "Lead não encontrado." }, { status: 404 });
    return NextResponse.json(dados, { headers: { "cache-control": "no-store" } });
  } catch (erro) {
    return NextResponse.json({ ok: false, erro: (erro as Error).message }, { status: 503 });
  }
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const corpo = (await req.json().catch(() => null)) as { acao?: string; qtd?: number; valor?: number; dia?: string } | null;
  const acao = corpo?.acao;
  if (acao !== "pausar" && acao !== "retomar" && acao !== "vendido" && acao !== "perdido") {
    return NextResponse.json({ ok: false, erro: "Ação inválida." }, { status: 400 });
  }
  const resultado = await agir(id, acao, { qtd: corpo?.qtd, valor: corpo?.valor, dia: corpo?.dia });
  return NextResponse.json(resultado, { status: resultado.ok ? 200 : 400 });
}
