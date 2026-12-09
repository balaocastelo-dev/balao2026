// Texto do follow-up. Com GOOGLE_API_KEY usa o Gemini que o site já usa.
// Sem ela, tenta a Groq (GROQ_API_KEY). Sem as duas, sai o modelo pronto
// de lib/oquefazer/followup.ts — a conversa não trava por falta de chave.

import { GoogleGenerativeAI } from "@google/generative-ai";
import { catalogoParaOAgente } from "@/lib/oquefazer/catalogo";
import { textoDeEntrega, textoDeParada, textoModelo, type Intencao } from "@/lib/oquefazer/followup";
import { nomeDaPessoa, type PessoaId } from "@/lib/oquefazer/pessoas";
import { SITE_CONFIG } from "@/lib/config";

export type ProvedorDeIa = "google" | "groq";

export function provedorDeIa(): ProvedorDeIa | null {
  if (process.env.GOOGLE_API_KEY) return "google";
  if (process.env.GROQ_API_KEY) return "groq";
  return null;
}

export interface PedidoDeTexto {
  passo: number;
  nome: string;
  vendedor: PessoaId;
  interesse: string;
  observacoes: string;
  historico: { direcao: string; texto: string }[];
  /** followup = cliente ainda não respondeu esta sequência. resposta = ele acabou de escrever. */
  modo: "followup" | "resposta";
}

function promptDe(pedido: PedidoDeTexto): string {
  const historico = pedido.historico
    .slice(-12)
    .map((m) => `${m.direcao === "entrada" ? "Cliente" : "Loja"}: ${m.texto}`)
    .join("\n");
  return [
    `Você escreve WhatsApp da ${SITE_CONFIG.companyName}, loja em ${SITE_CONFIG.addressShort}.`,
    `Quem assina é ${nomeDaPessoa(pedido.vendedor)}. Número da loja: ${SITE_CONFIG.whatsapp.display}.`,
    "Regras:",
    "- Português do Brasil, curto, como mensagem de WhatsApp (até 500 caracteres).",
    "- Não invente estoque, prazo ou desconto. Preço só se estiver no catálogo abaixo.",
    "- Não fale de outra loja e não use outro nome comercial.",
    "- Se o cliente pedir para parar, sair ou não querer mais contato, responda só a palavra PARAR.",
    "- Se pedir uma pessoa, atendente ou humano, responda só a palavra HUMANO.",
    "- Se disser que quer fechar, comprar, reservar ou mandar Pix, responda só a palavra FECHAR.",
    pedido.modo === "followup"
      ? `O cliente não respondeu. Esta é a mensagem ${pedido.passo + 1} de 6. Não repita o texto anterior.`
      : "O cliente acabou de escrever. Responda usando o catálogo e o que ele pediu.",
    `Cliente: ${pedido.nome}`,
    `Interesse: ${pedido.interesse || "não informado"}`,
    `Observações do vendedor: ${pedido.observacoes || "nenhuma"}`,
    "Catálogo:",
    catalogoParaOAgente() || "(catálogo vazio)",
    "Conversa:",
    historico || "(ainda não há mensagens)",
    "Responda só o texto da mensagem, sem aspas e sem explicação.",
  ].join("\n");
}

function interpretar(bruto: string, pedido: PedidoDeTexto): { texto: string; acao: Intencao } {
  const limpo = bruto.replace(/```/g, "").trim();
  if (/^PARAR\b/i.test(limpo)) return { texto: textoDeParada(pedido.nome), acao: "parar" };
  if (/^HUMANO\b/i.test(limpo)) return { texto: textoDeEntrega(pedido.nome, pedido.vendedor), acao: "humano" };
  if (/^FECHAR\b/i.test(limpo)) return { texto: textoDeEntrega(pedido.nome, pedido.vendedor), acao: "fechar" };
  const texto = limpo.replace(/^["']|["']$/g, "").trim().slice(0, 800);
  if (!texto || /castelo/i.test(texto)) return { texto: textoModelo(pedido.passo, pedido), acao: "seguir" };
  return { texto, acao: "seguir" };
}

async function peloGoogle(prompt: string): Promise<string> {
  const gen = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY || "");
  const modelo = gen.getGenerativeModel({ model: process.env.OQUEFAZER_MODELO_GOOGLE || "gemini-1.5-flash" });
  const resposta = await modelo.generateContent(prompt);
  return resposta.response.text();
}

async function pelaGroq(prompt: string): Promise<string> {
  const resposta = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OQUEFAZER_MODELO_GROQ || "llama-3.3-70b-versatile",
      temperature: 0.4,
      max_tokens: 400,
      messages: [{ role: "user", content: prompt }],
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!resposta.ok) throw new Error(`Groq respondeu ${resposta.status}`);
  const json = (await resposta.json()) as { choices?: { message?: { content?: string } }[] };
  return json.choices?.[0]?.message?.content || "";
}

export async function redigirMensagem(pedido: PedidoDeTexto): Promise<{ texto: string; acao: Intencao }> {
  const reserva = { texto: textoModelo(pedido.passo, pedido), acao: "seguir" as Intencao };
  const provedor = provedorDeIa();
  if (!provedor) return reserva;
  try {
    const bruto = provedor === "google" ? await peloGoogle(promptDe(pedido)) : await pelaGroq(promptDe(pedido));
    return interpretar(bruto, pedido);
  } catch (erro) {
    console.warn("[oquefazer] IA indisponível, uso o modelo pronto:", (erro as Error).message);
    return reserva;
  }
}
