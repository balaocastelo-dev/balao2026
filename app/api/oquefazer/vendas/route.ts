import { NextResponse } from "next/server";
import { apagarVendaManual, bancoLigado, inserirVenda, listarVendas } from "@/lib/oquefazer/banco";
import { dentroDoPlano, ehData } from "@/lib/oquefazer/datas";
import { ehPessoa } from "@/lib/oquefazer/pessoas";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!bancoLigado()) return NextResponse.json({ vendas: [], banco: false });
  const url = new URL(req.url);
  const de = url.searchParams.get("de") || "2027-01-01";
  const ate = url.searchParams.get("ate") || "2027-12-31";
  if (!ehData(de) || !ehData(ate)) return NextResponse.json({ ok: false, erro: "Data inválida." }, { status: 400 });
  try {
    return NextResponse.json({ vendas: await listarVendas(de, ate), banco: true });
  } catch (erro) {
    return NextResponse.json({ ok: false, erro: (erro as Error).message }, { status: 503 });
  }
}

export async function POST(req: Request) {
  if (!bancoLigado()) {
    return NextResponse.json({ ok: false, erro: "Banco da loja não configurado (MYSQL_*)." }, { status: 503 });
  }
  const corpo = (await req.json().catch(() => null)) as { pessoa?: string; dia?: string; qtd?: number; valor?: number } | null;
  const pessoa = String(corpo?.pessoa || "");
  const dia = String(corpo?.dia || "");
  const qtd = Number(corpo?.qtd);
  const valor = Number(corpo?.valor);
  if (!ehPessoa(pessoa)) return NextResponse.json({ ok: false, erro: "Escolha a pessoa." }, { status: 400 });
  if (!dentroDoPlano(dia)) return NextResponse.json({ ok: false, erro: "A data precisa estar em 2027." }, { status: 400 });
  if (!Number.isInteger(qtd) || qtd < 1 || qtd > 99) return NextResponse.json({ ok: false, erro: "Quantidade de 1 a 99." }, { status: 400 });
  if (!Number.isFinite(valor) || valor < 0 || valor > 10_000_000) return NextResponse.json({ ok: false, erro: "Valor inválido." }, { status: 400 });
  try {
    await inserirVenda({ pessoa, dia, qtd, valor, origem: "manual" });
    return NextResponse.json({ ok: true });
  } catch (erro) {
    return NextResponse.json({ ok: false, erro: (erro as Error).message }, { status: 503 });
  }
}

export async function DELETE(req: Request) {
  if (!bancoLigado()) return NextResponse.json({ ok: false, erro: "Banco da loja não configurado (MYSQL_*)." }, { status: 503 });
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ ok: false, erro: "Venda inválida." }, { status: 400 });
  try {
    const apagou = await apagarVendaManual(id);
    if (!apagou) return NextResponse.json({ ok: false, erro: "Só dá para apagar lançamento manual." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (erro) {
    return NextResponse.json({ ok: false, erro: (erro as Error).message }, { status: 503 });
  }
}
