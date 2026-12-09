// Regras do follow-up, sem banco e sem rede: dá para testar o que o agente
// pode e o que ele não pode fazer antes de falar com o WhatsApp.

import { SITE_CONFIG } from "@/lib/config";
import {
  INTERVALO_CURTO_MS,
  type Intencao,
} from "@/lib/oquefazer/regras";
import { nomeDaPessoa, type PessoaId } from "@/lib/oquefazer/pessoas";
import {
  agoraUtcSql,
  dataDeSqlUtc,
  dentroDoHorarioComercial,
  partesNoFuso,
  proximoHorarioComercial,
  somarDias,
  instanteNoFuso,
} from "@/lib/oquefazer/datas";

export const MAX_FOLLOWUPS = 6;
/** Dia 0, 1, 3, 6, 10 e 15 a partir da primeira mensagem da sequência. */
export const INTERVALOS_DIAS = [0, 1, 3, 6, 10, 15] as const;

export { type Intencao };

const SEM_ACENTO = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function pedidoDeParar(texto: string): boolean {
  if (/^(parar|pare|stop|sair|cancela|cancelar|descadastrar|remover)$/.test(texto)) return true;
  if (/para de (mandar|enviar|chamar|me )/.test(texto)) return true;
  if (/nao me (chame|chama|manda|mande|contate|contata|liga|ligue)/.test(texto)) return true;
  if (/nao (quero|quis) (mais )?(receber|mensagem|mensagens|contato|saber)/.test(texto)) return true;
  if (/^(nao quero|nao quero nada|nao quero mais|nao tenho interesse|sem interesse)$/.test(texto)) return true;
  if (/me (remove|remova|tira|tire)/.test(texto)) return true;
  if (/nao (entra|entre) em contato/.test(texto)) return true;
  if (/descadastr/.test(texto)) return true;
  if (/pode parar/.test(texto)) return true;
  return false;
}

function pedidoDeHumano(texto: string): boolean {
  if (/falar com (uma |um )?(pessoa|gente|humano|atendente|vendedor)/.test(texto)) return true;
  if (/quero (uma |um )?(pessoa|gente|humano|atendente|vendedor)/.test(texto)) return true;
  if (/atendimento humano/.test(texto)) return true;
  if (/\bhumano\b/.test(texto)) return true;
  if (/me (liga|ligue)/.test(texto)) return true;
  if (/passa (pra|para) (uma |um )?(pessoa|vendedor|atendente)/.test(texto)) return true;
  return false;
}

function pedidoDeFechar(texto: string): boolean {
  if (/quero (fechar|comprar|levar|reservar)/.test(texto)) return true;
  if (/pode (fechar|reservar|separar|emitir)/.test(texto)) return true;
  if (/vou (levar|fechar|comprar)/.test(texto)) return true;
  if (/fecha (pra|para) mim/.test(texto)) return true;
  if (/bora fechar/.test(texto)) return true;
  if (/manda (o |a )?(pix|link|boleto)/.test(texto)) return true;
  if (/pode mandar o (pix|link)/.test(texto)) return true;
  if (/quero esse|quero essa|quero este|quero esta/.test(texto)) return true;
  return false;
}

/** Parar vem antes de tudo. "Não quero gastar muito" continua a conversa. */
export function intencaoDoCliente(texto: string): Intencao {
  const limpo = SEM_ACENTO(texto || "");
  if (!limpo) return "seguir";
  if (pedidoDeParar(limpo)) return "parar";
  if (pedidoDeHumano(limpo)) return "humano";
  if (pedidoDeFechar(limpo)) return "fechar";
  return "seguir";
}

export function normalizarWhatsApp(entrada: string): string | null {
  let digitos = String(entrada || "").replace(/\D/g, "");
  if (digitos.startsWith("00")) digitos = digitos.slice(2);
  if (digitos.startsWith("0")) digitos = digitos.replace(/^0+/, "");
  if (digitos.length === 10 || digitos.length === 11) digitos = `55${digitos}`;
  if (!digitos.startsWith("55") || digitos.length < 12 || digitos.length > 13) return null;
  return digitos;
}

export function mesmosNumeros(a: string, b: string): boolean {
  const da = a.replace(/\D/g, "");
  const db = b.replace(/\D/g, "");
  if (!da || !db) return false;
  const na = da.length > 11 ? da.slice(-11) : da;
  const nb = db.length > 11 ? db.slice(-11) : db;
  return na === nb;
}

export interface MensagemRecebida {
  de: string;
  texto: string;
  id: string;
  nome: string;
}

function textoDaEvolution(message: Record<string, unknown> | undefined): string {
  if (!message) return "";
  if (typeof message.conversation === "string") return message.conversation;
  const ext = message.extendedTextMessage as { text?: string } | undefined;
  if (ext?.text) return ext.text;
  for (const tipo of ["imageMessage", "videoMessage", "documentMessage"]) {
    const bloco = message[tipo] as { caption?: string } | undefined;
    if (bloco?.caption) return bloco.caption;
  }
  if (message.audioMessage) return "🎤 Áudio";
  return "";
}

function deUmRegistro(registro: Record<string, unknown>): MensagemRecebida | null {
  const chave = (registro.key || {}) as { remoteJid?: string; fromMe?: boolean; id?: string };
  if (chave.fromMe) return null;
  const jid = String(chave.remoteJid || "");
  if (!jid || jid.endsWith("@g.us") || jid === "status@broadcast") return null;
  const de = normalizarWhatsApp(jid.split("@")[0].split(":")[0]);
  if (!de) return null;
  const message = (registro.message || {}) as Record<string, unknown>;
  const texto = textoDaEvolution(message).trim();
  if (!texto) return null;
  return {
    de,
    texto: texto.slice(0, 4000),
    id: String(chave.id || "").slice(0, 80),
    nome: String(registro.pushName || "").slice(0, 120),
  };
}

/** Aceita o aviso simples do servidor da loja e o corpo da Evolution (messages.upsert). */
export function lerMensagemRecebida(corpo: unknown): MensagemRecebida | null {
  if (!corpo || typeof corpo !== "object") return null;
  const bruto = corpo as Record<string, unknown>;
  if (bruto.evento === "mensagem" || (bruto.de && bruto.texto && !bruto.event)) {
    const de = normalizarWhatsApp(String(bruto.de || ""));
    const texto = String(bruto.texto || "").trim();
    if (!de || !texto) return null;
    return {
      de,
      texto: texto.slice(0, 4000),
      id: String(bruto.id || "").slice(0, 80),
      nome: String(bruto.nome || "").slice(0, 120),
    };
  }
  const evento = String(bruto.event || "").toLowerCase().replace(/_/g, ".");
  if (evento && evento !== "messages.upsert" && evento !== "send.message") return null;
  const data = bruto.data ?? bruto;
  if (Array.isArray(data)) {
    for (const item of data) {
      if (item && typeof item === "object") {
        const lida = deUmRegistro(item as Record<string, unknown>);
        if (lida) return lida;
      }
    }
    return null;
  }
  if (data && typeof data === "object") {
    const bloco = data as Record<string, unknown>;
    if (Array.isArray(bloco.messages)) {
      for (const item of bloco.messages) {
        if (item && typeof item === "object") {
          const lida = deUmRegistro(item as Record<string, unknown>);
          if (lida) return lida;
        }
      }
      return null;
    }
    if (bloco.key) return deUmRegistro(bloco);
  }
  return null;
}

export function instanteDoPasso(ancora: Date, indice: number): Date {
  const passo = Math.max(0, Math.min(MAX_FOLLOWUPS - 1, indice));
  if (passo === 0) return proximoHorarioComercial(ancora);
  const partes = partesNoFuso(ancora);
  const iso = somarDias(partes.iso, INTERVALOS_DIAS[passo]);
  const bruto = instanteNoFuso(iso, partes.hora, partes.minuto);
  return proximoHorarioComercial(bruto);
}

export function proximoDepoisDeEnviar(ancora: Date, enviados: number, agora = new Date()): Date | null {
  if (enviados >= MAX_FOLLOWUPS) return null;
  const previsto = instanteDoPasso(ancora, enviados);
  if (previsto.getTime() <= agora.getTime()) return proximoHorarioComercial(new Date(agora.getTime() + 60_000));
  return previsto;
}

export function textoModelo(passo: number, lead: { nome: string; vendedor: PessoaId; interesse: string }): string {
  const primeiro = lead.nome.trim().split(/\s+/)[0] || "olá";
  const quem = nomeDaPessoa(lead.vendedor);
  const loja = SITE_CONFIG.companyName;
  const fone = SITE_CONFIG.whatsapp.display;
  const interesse = lead.interesse.trim() || "um computador";
  const modelos = [
    `Oi, ${primeiro}! Aqui é ${quem}, da ${loja}. Vi que você quer ${interesse}. Posso te ajudar a escolher o PC certo?`,
    `Oi, ${primeiro}, passando para não te deixar sem resposta. Quer que eu separe uma opção de ${interesse}?`,
    `${primeiro}, montei um caminho curto para ${interesse}. Se quiser, te mando a configuração e o valor por aqui.`,
    `Oi, ${primeiro}. Ainda faz sentido olhar ${interesse} esta semana? É só responder esta mensagem.`,
    `${primeiro}, sigo por aqui na ${loja}. Se o momento não for agora, me diz que eu paro.`,
    `${primeiro}, esta é minha última mensagem sobre ${interesse}. Quando quiser retomar, a ${loja} atende no ${fone}.`,
  ];
  return modelos[Math.max(0, Math.min(modelos.length - 1, passo))];
}

export function textoDeParada(nome: string): string {
  const primeiro = nome.trim().split(/\s+/)[0] || "combinado";
  return `${primeiro}, combinado. Não envio mais mensagens. Quando quiser, a ${SITE_CONFIG.companyName} está na ${SITE_CONFIG.addressShort}. WhatsApp ${SITE_CONFIG.whatsapp.display}.`;
}

export function textoDeEntrega(nome: string, vendedor: PessoaId): string {
  const primeiro = nome.trim().split(/\s+/)[0] || "olá";
  return `Perfeito, ${primeiro}. Vou chamar ${nomeDaPessoa(vendedor)} para seguir com você pessoalmente. Se preferir, chame no ${SITE_CONFIG.whatsapp.display}.`;
}

export function textoParaOVendedor(lead: { nome: string; whatsapp: string; interesse: string }, motivo: "fechar" | "humano"): string {
  const porque = motivo === "fechar" ? "quer fechar" : "pediu para falar com uma pessoa";
  return `${lead.nome} (${lead.whatsapp}) ${porque}. Interesse: ${lead.interesse || "não informado"}. Veja em https://www.balao.info/oquefazer/followup`;
}

export function deveEnviarAgora(agora = new Date()): boolean {
  return dentroDoHorarioComercial(agora);
}

export function sqlDoProximo(data: Date | null): string | null {
  return data ? agoraUtcSql(data) : null;
}

export function atrasoCurto(agora = new Date()): Date {
  return new Date(agora.getTime() + INTERVALO_CURTO_MS);
}

export function lerDataSql(valor: unknown): Date | null {
  if (typeof valor !== "string" || !valor) return null;
  const data = dataDeSqlUtc(valor.slice(0, 19));
  return Number.isNaN(data.getTime()) ? null : data;
}
