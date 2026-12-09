// Arquivo da gaveta local (ou do Blob, pela mesma leitura). Só fotos:
// documento JSON da Arena não passa por aqui.

import { NextResponse } from "next/server";
import { lerBytes } from "@/lib/armazenamento";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ caminho: string[] }> }) {
  const { caminho } = await ctx.params;
  const chave = (caminho || []).map((p) => decodeURIComponent(p)).join("/");
  if (!/^fotos\/[a-z0-9][a-z0-9._-]{0,160}\.(jpe?g|png|webp|gif)$/i.test(chave)) {
    return new NextResponse(null, { status: 404 });
  }
  try {
    const arq = await lerBytes(chave);
    if (!arq) return new NextResponse(null, { status: 404 });
    return new NextResponse(new Uint8Array(arq.corpo), {
      headers: {
        "Content-Type": arq.tipo || "application/octet-stream",
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
