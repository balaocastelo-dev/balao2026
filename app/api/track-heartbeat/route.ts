import { NextResponse } from "next/server";
import { gravarPresenca } from "@/lib/trafego-gravar";
import { lerCorpoDoRastreio } from "@/lib/trafego";

export const dynamic = "force-dynamic";

const CORPO_MAX = 8_192;

export async function POST(request: Request) {
  try {
    const declarado = Number(request.headers.get("content-length") || 0);
    if (declarado > CORPO_MAX) return new NextResponse(null, { status: 413 });
    const texto = await request.text();
    if (texto.length > CORPO_MAX) return new NextResponse(null, { status: 413 });

    const corpo = lerCorpoDoRastreio(texto) as { visitorId?: unknown; page?: unknown };
    const resultado = await gravarPresenca(request.headers, corpo);
    if (resultado.status === 204) return new NextResponse(null, { status: 204 });
    if (resultado.status === 400) return NextResponse.json({ ok: false }, { status: 400 });
    return NextResponse.json(resultado.body ?? { ok: true });
  } catch (erro) {
    console.error("[trafego] presença rejeitada");
    if (erro instanceof SyntaxError) return NextResponse.json({ ok: false }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
}
