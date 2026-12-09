// Envio pela linha da loja.
//
// Se EVOLUTION_URL e EVOLUTION_API_KEY existirem, fala direto com a Evolution.
// Sem isso, usa o caminho que o site já tem: o servidor de WhatsApp da VPS
// (POST /api/enviar), e é ele quem chama a Evolution na rede interna.
// A Evolution em si não fica exposta na internet (whatsapp-server/evo/evolution.js).

import { normalizarWhatsApp } from "@/lib/oquefazer/followup";
import type { PessoaId } from "@/lib/oquefazer/pessoas";

export type ViaDeEnvio = "evolution" | "vps" | "nenhum";

export function viaDeEnvio(): ViaDeEnvio {
  if (process.env.EVOLUTION_URL && process.env.EVOLUTION_API_KEY) return "evolution";
  if (process.env.PAINEL_PASSWORD && process.env.NEXT_PUBLIC_WHATSAPP_PANEL_SERVER_URL) return "vps";
  return "nenhum";
}

export function whatsappDoVendedor(pessoa: PessoaId): string | null {
  const bruto = process.env[`OQUEFAZER_AVISO_${pessoa.toUpperCase()}`] || "";
  return normalizarWhatsApp(bruto);
}

async function enviarPelaEvolution(numero: string, texto: string): Promise<void> {
  const base = String(process.env.EVOLUTION_URL || "").replace(/\/$/, "");
  const chave = String(process.env.EVOLUTION_API_KEY || "");
  const instancia = process.env.EVOLUTION_INSTANCIA || "loja";
  const resposta = await fetch(`${base}/message/sendText/${encodeURIComponent(instancia)}`, {
    method: "POST",
    headers: { apikey: chave, "content-type": "application/json" },
    body: JSON.stringify({ number: numero, text: texto }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!resposta.ok) {
    const corpo = await resposta.text().catch(() => "");
    throw new Error(`A Evolution respondeu ${resposta.status}. ${corpo.slice(0, 160)}`);
  }
}

export async function enviarTextoDaLoja(numero: string, texto: string): Promise<Exclude<ViaDeEnvio, "nenhum">> {
  const via = viaDeEnvio();
  if (via === "nenhum") {
    throw new Error(
      "WhatsApp sem configuração. Faltam EVOLUTION_URL e EVOLUTION_API_KEY, ou o servidor da VPS (NEXT_PUBLIC_WHATSAPP_PANEL_SERVER_URL e PAINEL_PASSWORD)."
    );
  }
  if (via === "evolution") {
    await enviarPelaEvolution(numero, texto);
    return "evolution";
  }
  const { enviarNoWhatsApp } = await import("@/lib/avisos-de-preco/disparo");
  await enviarNoWhatsApp(numero, texto);
  return "vps";
}
