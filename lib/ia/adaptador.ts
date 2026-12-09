// Adaptador único de IA do site.
//
// Com OLLAMA_BASE_URL, o Ollama da rede (RTX 4090) é o principal.
// Uma sondagem curta (OLLAMA_CONNECT_TIMEOUT_MS, padrão 2,5 s) distingue
// "PC desligado" de "modelo pensando". Se a sondagem ou a geração falhar,
// a reserva é o que o site já usava: Gemini (GOOGLE_API_KEY) e Groq
// (GROQ_API_KEY), nesta ordem, só as que tiverem chave.
//
// Sem OLLAMA_BASE_URL o Ollama nem é tentado. `reserva` com um provedor só
// reproduz o comportamento antigo (não troca de Gemini para Groq se o
// Gemini falhar). Quem passa os dois em `reserva` só percorre a lista
// inteira depois que o Ollama falhou.

import { GoogleGenerativeAI } from "@google/generative-ai";

export type ProvedorDeTexto = "ollama" | "google" | "groq";
export type ProvedorDeAudio = "whisper" | "groq";

export interface PedidoDeTexto {
  prompt: string;
  system?: string;
  temperatura?: number;
  maxTokens?: number;
  modeloOllama?: string;
  modeloGoogle?: string;
  modeloGroq?: string;
  /** Ordem da nuvem. Padrão: google, depois groq, pulando quem não tem chave. */
  reserva?: Array<"google" | "groq">;
}

export interface RespostaDeTexto {
  texto: string;
  provedor: ProvedorDeTexto;
  modelo: string;
}

const GROQ_CHAT = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_AUDIO = "https://api.groq.com/openai/v1/audio/transcriptions";

function limpar(valor: string | undefined) {
  return (valor || "").trim();
}

export function urlDoOllama() {
  return limpar(process.env.OLLAMA_BASE_URL).replace(/\/$/, "");
}

export function ollamaConfigurado() {
  return Boolean(urlDoOllama());
}

function temGoogle() {
  return Boolean(limpar(process.env.GOOGLE_API_KEY) || limpar(process.env.NEXT_PUBLIC_GEMINI_API_KEY));
}

function temGroq() {
  return Boolean(limpar(process.env.GROQ_API_KEY));
}

function chaveGoogle() {
  return limpar(process.env.GOOGLE_API_KEY) || limpar(process.env.NEXT_PUBLIC_GEMINI_API_KEY);
}

export function provedorPreferido(): ProvedorDeTexto | null {
  if (ollamaConfigurado()) return "ollama";
  if (temGoogle()) return "google";
  if (temGroq()) return "groq";
  return null;
}

function ms(nome: string, padrao: number) {
  const n = Number(process.env[nome]);
  return Number.isFinite(n) && n > 0 ? n : padrao;
}

function registrar(mensagem: string) {
  console.log(`[ia] ${mensagem}`);
}

function erroDe(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

async function sondar(url: string, tempoMs: number) {
  const resposta = await fetch(url, { method: "GET", signal: AbortSignal.timeout(tempoMs) });
  await resposta.arrayBuffer().catch(() => undefined);
}

async function peloOllama(pedido: PedidoDeTexto): Promise<RespostaDeTexto> {
  const base = urlDoOllama();
  const modelo = pedido.modeloOllama || limpar(process.env.OLLAMA_MODEL) || "qwen3:14b";
  const conexaoMs = ms("OLLAMA_CONNECT_TIMEOUT_MS", 2500);
  try {
    await sondar(`${base}/api/tags`, conexaoMs);
  } catch (e) {
    throw new Error(`timeout de conexão ou PC desligado (${erroDe(e)})`);
  }
  const mensagens = [];
  if (pedido.system) mensagens.push({ role: "system", content: pedido.system });
  mensagens.push({ role: "user", content: pedido.prompt });
  const resposta = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: modelo,
      messages: mensagens,
      stream: false,
      options: {
        temperature: pedido.temperatura ?? 0.4,
        num_predict: pedido.maxTokens ?? 800,
      },
    }),
    signal: AbortSignal.timeout(ms("OLLAMA_TIMEOUT_MS", 45_000)),
  });
  if (!resposta.ok) throw new Error(`Ollama respondeu ${resposta.status}`);
  const json = (await resposta.json()) as { message?: { content?: string } };
  const texto = (json.message?.content || "").trim();
  if (!texto) throw new Error("Ollama devolveu texto vazio");
  return { texto, provedor: "ollama", modelo };
}

async function peloGoogle(pedido: PedidoDeTexto): Promise<RespostaDeTexto> {
  const modelo = pedido.modeloGoogle || limpar(process.env.GEMINI_MODEL) || "gemini-1.5-flash";
  const gen = new GoogleGenerativeAI(chaveGoogle());
  const model = gen.getGenerativeModel({ model: modelo });
  const prompt = pedido.system ? `${pedido.system}\n\n${pedido.prompt}` : pedido.prompt;
  const result = await model.generateContent(prompt);
  const response = await result.response;
  const texto = response.text().trim();
  if (!texto) throw new Error("Gemini devolveu texto vazio");
  return { texto, provedor: "google", modelo };
}

async function pelaGroq(pedido: PedidoDeTexto): Promise<RespostaDeTexto> {
  const modelo = pedido.modeloGroq || limpar(process.env.GROQ_MODEL) || "llama-3.3-70b-versatile";
  const mensagens = [];
  if (pedido.system) mensagens.push({ role: "system", content: pedido.system });
  mensagens.push({ role: "user", content: pedido.prompt });
  const resposta = await fetch(GROQ_CHAT, {
    method: "POST",
    headers: {
      authorization: `Bearer ${limpar(process.env.GROQ_API_KEY)}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: modelo,
      temperature: pedido.temperatura ?? 0.4,
      max_tokens: pedido.maxTokens ?? 800,
      messages: mensagens,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!resposta.ok) throw new Error(`Groq respondeu ${resposta.status}`);
  const json = (await resposta.json()) as { choices?: { message?: { content?: string } }[] };
  const texto = (json.choices?.[0]?.message?.content || "").trim();
  if (!texto) throw new Error("Groq devolveu texto vazio");
  return { texto, provedor: "groq", modelo };
}

const NUVEM: Record<"google" | "groq", (pedido: PedidoDeTexto) => Promise<RespostaDeTexto>> = {
  google: peloGoogle,
  groq: pelaGroq,
};

export async function completarTexto(pedido: PedidoDeTexto): Promise<RespostaDeTexto> {
  let ollamaFalhou = false;
  if (ollamaConfigurado()) {
    try {
      const resposta = await peloOllama(pedido);
      registrar(`provedor=ollama modelo=${resposta.modelo}`);
      return resposta;
    } catch (e) {
      ollamaFalhou = true;
      registrar(`ollama não respondeu (${erroDe(e)}); tentando reserva`);
    }
  }

  const reserva = (pedido.reserva ?? ["google", "groq"]).filter((nome) => (nome === "google" ? temGoogle() : temGroq()));
  let ultimo: Error | null = null;
  for (const nome of reserva) {
    try {
      const resposta = await NUVEM[nome](pedido);
      registrar(`provedor=${nome} modelo=${resposta.modelo}`);
      return resposta;
    } catch (e) {
      ultimo = e instanceof Error ? e : new Error(erroDe(e));
      if (!ollamaFalhou) break;
      registrar(`${nome} falhou (${ultimo.message})`);
    }
  }
  throw ultimo ?? new Error("Nenhum provedor de IA configurado");
}

function urlDoWhisper() {
  const base = limpar(process.env.WHISPER_BASE_URL) || limpar(process.env.TRANSCRICAO_URL);
  if (!base) return "";
  const semBarra = base.replace(/\/$/, "");
  return /\/audio\/transcriptions$/.test(semBarra) ? semBarra : `${semBarra}/v1/audio/transcriptions`;
}

export function temTranscricao() {
  return Boolean(urlDoWhisper() || temGroq());
}

function extensaoDoAudio(tipo: string) {
  const m = tipo.toLowerCase();
  if (m.includes("ogg")) return "ogg";
  if (m.includes("mpeg")) return "mp3";
  if (m.includes("mp4")) return "m4a";
  if (m.includes("webm")) return "webm";
  if (m.includes("wav")) return "wav";
  return "ogg";
}

async function postarAudio(url: string, chave: string, modelo: string, bytes: Buffer, tipo: string, tempoMs: number) {
  const form = new FormData();
  const mime = (tipo || "audio/ogg").split(";")[0];
  form.append("file", new Blob([new Uint8Array(bytes)], { type: mime }), `audio.${extensaoDoAudio(mime)}`);
  form.append("model", modelo);
  form.append("language", "pt");
  form.append("response_format", "json");
  form.append("temperature", "0");
  const resposta = await fetch(url, {
    method: "POST",
    headers: chave ? { authorization: `Bearer ${chave}` } : {},
    body: form,
    signal: AbortSignal.timeout(tempoMs),
  });
  const json = (await resposta.json().catch(() => ({}))) as { text?: string; error?: { message?: string } };
  if (!resposta.ok) throw new Error(json.error?.message || `respondeu ${resposta.status}`);
  const texto = (json.text || "").trim();
  return texto || "(áudio sem fala reconhecível)";
}

export async function transcreverAudio(entrada: {
  bytes: Buffer | ArrayBuffer;
  tipo: string;
}): Promise<{ texto: string; provedor: ProvedorDeAudio; modelo: string }> {
  const bytes = Buffer.isBuffer(entrada.bytes) ? entrada.bytes : Buffer.from(entrada.bytes);
  const whisper = urlDoWhisper();
  if (whisper) {
    const modelo = limpar(process.env.WHISPER_MODEL) || limpar(process.env.TRANSCRICAO_MODELO) || "whisper-1";
    try {
      await sondar(new URL(whisper).origin, ms("OLLAMA_CONNECT_TIMEOUT_MS", 2500));
      const texto = await postarAudio(whisper, limpar(process.env.WHISPER_API_KEY) || limpar(process.env.TRANSCRICAO_CHAVE), modelo, bytes, entrada.tipo, ms("OLLAMA_TIMEOUT_MS", 45_000));
      registrar(`provedor=whisper modelo=${modelo}`);
      return { texto, provedor: "whisper", modelo };
    } catch (e) {
      registrar(`whisper não respondeu (${erroDe(e)}); tentando reserva`);
    }
  }
  if (!temGroq()) throw new Error(whisper ? "Whisper fora e GROQ_API_KEY ausente" : "GROQ_API_KEY não configurada");
  const modelo = limpar(process.env.GROQ_WHISPER_MODEL) || "whisper-large-v3-turbo";
  const texto = await postarAudio(GROQ_AUDIO, limpar(process.env.GROQ_API_KEY), modelo, bytes, entrada.tipo, 45_000);
  registrar(`provedor=groq modelo=${modelo}`);
  return { texto, provedor: "groq", modelo };
}
