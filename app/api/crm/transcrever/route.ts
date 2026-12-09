import { NextResponse } from "next/server";
import { ticketDaSessao, urlDoServidorWhatsApp } from "@/lib/whatsapp-ticket";
import { temTranscricao, transcreverAudio } from "@/lib/ia/adaptador";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Áudio do WhatsApp -> texto. Whisper local (WHISPER_BASE_URL) primeiro;
// a Groq fica de reserva. Sem os dois, a rota avisa.
//
// O painel pede a transcrição de uma mensagem pelo id; esta rota baixa o
// áudio do servidor da loja (com o ingresso de quem pediu), manda para a
// Groq e devolve o texto. Quem guarda o resultado é o servidor da VPS, para
// o mesmo áudio não ser transcrito duas vezes.
const LIMITE_BYTES = 24 * 1024 * 1024; // a Groq aceita até 25 MB

export async function POST(request: Request) {
  const sessao = await ticketDaSessao();
  if (!sessao) return NextResponse.json({ ok: false, erro: "Entre no painel primeiro." }, { status: 401 });

  if (!temTranscricao()) {
    return NextResponse.json({ ok: false, erro: "Nenhum transcritor configurado (WHISPER_BASE_URL ou GROQ_API_KEY)." }, { status: 500 });
  }

  const corpo = await request.json().catch(() => null);
  const id = String(corpo?.id || "").trim();
  if (!id || !/^[A-Za-z0-9_-]{6,80}$/.test(id)) {
    return NextResponse.json({ ok: false, erro: "Mensagem inválida." }, { status: 400 });
  }

  try {
    const audio = await fetch(`${urlDoServidorWhatsApp()}/midia/${encodeURIComponent(id)}`, {
      headers: { authorization: `Bearer ${sessao.ticket}` },
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });
    if (!audio.ok) throw new Error(`não consegui baixar o áudio (${audio.status})`);

    const tipo = audio.headers.get("content-type") || "audio/ogg";
    if (!tipo.startsWith("audio/") && !tipo.startsWith("video/")) throw new Error("esta mensagem não é áudio");
    const bytes = await audio.arrayBuffer();
    if (bytes.byteLength > LIMITE_BYTES) throw new Error("áudio grande demais para transcrever (máx. 24 MB)");

    const { texto, provedor } = await transcreverAudio({ bytes, tipo });
    return NextResponse.json({ ok: true, texto, provedor });
  } catch (erro) {
    return NextResponse.json({ ok: false, erro: (erro as Error).message }, { status: 502 });
  }
}
