import { NextResponse } from "next/server";
import { isPainelAuthenticated } from "@/lib/painel-auth";
import { lerOnlineAgora } from "@/lib/trafego-metrics";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isPainelAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  try {
    const online = await lerOnlineAgora();
    return NextResponse.json(online);
  } catch {
    console.error("[trafego] online indisponível");
    return NextResponse.json({
      onlineAgora: 0,
      atualizadoEm: new Date().toISOString(),
      aviso: "Não foi possível ler quem está online agora.",
    });
  }
}
