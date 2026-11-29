import { NextResponse } from "next/server";
import { isPainelAuthenticated } from "@/lib/painel-auth";
import { lerOrigem } from "@/lib/trafego-origem-metrics";
import { periodoValido } from "@/lib/trafego";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await isPainelAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  try {
    const periodo = periodoValido(new URL(request.url).searchParams.get("periodo"));
    return NextResponse.json(await lerOrigem(periodo));
  } catch {
    console.error("[trafego] origem indisponível");
    return NextResponse.json({ error: "Não foi possível ler a origem agora." }, { status: 500 });
  }
}
