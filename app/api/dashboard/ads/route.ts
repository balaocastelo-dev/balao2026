import { NextResponse } from "next/server";
import { isPainelAuthenticated } from "@/lib/painel-auth";
import { lerAds } from "@/lib/ads-metrics";
import { periodoValido } from "@/lib/trafego";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await isPainelAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  try {
    const periodo = periodoValido(new URL(request.url).searchParams.get("periodo"));
    return NextResponse.json(await lerAds(periodo));
  } catch {
    console.error("[trafego] ads indisponível");
    return NextResponse.json({ error: "Não foi possível ler o Google Ads agora." }, { status: 500 });
  }
}
