// Texto do follow-up. Com OLLAMA_BASE_URL, o Ollama da rede escreve.
// Sem ele, GOOGLE_API_KEY usa o Gemini; senão GROQ_API_KEY. Sem provedor,
// sai o modelo pronto de lib/oquefazer/followup.ts — a conversa não trava.

import { catalogoParaOAgente } from "@/lib/oquefazer/catalogo";
import { textoDeEntrega, textoDeParada, textoModelo, type Intencao } from "@/lib/oquefazer/followup";
import { nomeDaPessoa, type PessoaId } from "@/lib/oquefazer/pessoas";
import { SITE_CONFIG } from "@/lib/config";
import { completarTexto, provedorPreferido, type ProvedorDeTexto } from "@/lib/ia/adaptador";

export type ProvedorDeIa = ProvedorDeTexto;

export function provedorDeIa(): ProvedorDeIa | null {
  return provedorPreferido();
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

export async function redigirMensagem(pedido: PedidoDeTexto): Promise<{ texto: string; acao: Intencao }> {
  const reserva = { texto: textoModelo(pedido.passo, pedido), acao: "seguir" as Intencao };
  if (!provedorDeIa()) return reserva;
  try {
    const resposta = await completarTexto({
      prompt: promptDe(pedido),
      temperatura: 0.4,
      maxTokens: 400,
      modeloGoogle: process.env.OQUEFAZER_MODELO_GOOGLE || "gemini-1.5-flash",
      modeloGroq: process.env.OQUEFAZER_MODELO_GROQ || "llama-3.3-70b-versatile",
      reserva: ["google", "groq"],
    });
    return interpretar(resposta.texto, pedido);
  } catch (erro) {
    console.warn("[oquefazer] IA indisponível, uso o modelo pronto:", (erro as Error).message);
    return reserva;
  }
}
