import { NextResponse } from "next/server";
import { isPainelAuthenticated } from "@/lib/painel-auth";
import { lerTrafego } from "@/lib/trafego-metrics";
import { periodoValido } from "@/lib/trafego";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await isPainelAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  try {
    const periodo = periodoValido(new URL(request.url).searchParams.get("periodo"));
    const resumo = await lerTrafego(periodo);
    return NextResponse.json(resumo);
  } catch {
    console.error("[trafego] resumo indisponível");
    return NextResponse.json({ error: "Não foi possível ler o movimento agora." }, { status: 500 });
  }
}
