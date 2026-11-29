import { NextResponse } from "next/server";
import { CORPO_MAX, gravarPacoteAds, lerPacoteAds, tokenConfere } from "@/lib/ads-ingest";

export const dynamic = "force-dynamic";

function tokenDoPedido(request: Request) {
  const cabecalho = request.headers.get("authorization") || "";
  const prefixo = "bearer ";
  if (!cabecalho.toLowerCase().startsWith(prefixo)) return "";
  return cabecalho.slice(prefixo.length).trim();
}

export async function POST(request: Request) {
  const declarado = Number(request.headers.get("content-length") || 0);
  if (declarado > CORPO_MAX) return NextResponse.json({ ok: false }, { status: 413 });

  const esperado = process.env.ADS_INGEST_TOKEN?.trim() || "";
  if (!esperado) return NextResponse.json({ ok: false, erro: "Ingestão não configurada" }, { status: 503 });

  const recebido = tokenDoPedido(request);
  if (!recebido || !tokenConfere(recebido, esperado)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  try {
    const texto = await request.text();
    if (texto.length > CORPO_MAX) return NextResponse.json({ ok: false }, { status: 413 });
    const lido = lerPacoteAds(JSON.parse(texto));
    if (!lido.ok) return NextResponse.json({ ok: false, erro: lido.erro }, { status: 400 });
    const linhas = await gravarPacoteAds(lido.pacote);
    return NextResponse.json({ ok: true, linhas });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
