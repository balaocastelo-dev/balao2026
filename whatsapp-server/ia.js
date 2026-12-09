// Adaptador de texto do whatsapp-server.
//
// Ollama (OLLAMA_BASE_URL, modelo OLLAMA_MODEL) é o principal quando a
// variável existe. A sondagem usa OLLAMA_CONNECT_TIMEOUT_MS (padrão 2,5 s):
// PC desligado cai na hora para Groq e, se essa também falhar, para o Gemini.
// Sem OLLAMA_BASE_URL, só a nuvem que tiver chave — e a primeira que falhar
// encerra, como o site fazia antes de existir reserva.
//
// Áudio não passa por aqui. Ollama não transcreve. O Whisper local é
// WHISPER_BASE_URL (ou TRANSCRICAO_URL) em transcricao.js; a Groq é a reserva.

const GROQ_CHAT = "https://api.groq.com/openai/v1/chat/completions";

function limpar(v) {
  return String(v || "").trim();
}

function urlDoOllama() {
  return limpar(process.env.OLLAMA_BASE_URL).replace(/\/$/, "");
}

function temGoogle() {
  return Boolean(limpar(process.env.GOOGLE_API_KEY));
}

function temGroq() {
  return Boolean(limpar(process.env.GROQ_API_KEY));
}

function ms(nome, padrao) {
  const n = Number(process.env[nome]);
  return Number.isFinite(n) && n > 0 ? n : padrao;
}

function registrar(mensagem) {
  console.log(`[ia] ${mensagem}`);
}

function provedorPreferido() {
  if (urlDoOllama()) return "ollama";
  if (temGoogle()) return "google";
  if (temGroq()) return "groq";
  return null;
}

function descrever() {
  const p = provedorPreferido();
  if (p === "ollama") return `ollama ${urlDoOllama()} modelo ${limpar(process.env.OLLAMA_MODEL) || "qwen3:14b"} (Groq/Gemini de reserva)`;
  if (p) return `${p} (sem OLLAMA_BASE_URL)`;
  return "nenhum provedor de texto";
}

async function sondar(url, tempoMs, buscar) {
  const resposta = await buscar(url, { method: "GET", signal: AbortSignal.timeout(tempoMs) });
  if (resposta.arrayBuffer) await resposta.arrayBuffer().catch(() => undefined);
  else if (resposta.text) await resposta.text().catch(() => undefined);
}

async function peloOllama(pedido, buscar) {
  const base = urlDoOllama();
  const modelo = pedido.modeloOllama || limpar(process.env.OLLAMA_MODEL) || "qwen3:14b";
  try {
    await sondar(`${base}/api/tags`, ms("OLLAMA_CONNECT_TIMEOUT_MS", 2500), buscar);
  } catch (e) {
    throw new Error(`timeout de conexão ou PC desligado (${e.message})`);
  }
  const mensagens = [];
  if (pedido.system) mensagens.push({ role: "system", content: pedido.system });
  mensagens.push({ role: "user", content: pedido.prompt });
  const resposta = await buscar(`${base}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: modelo,
      messages: mensagens,
      stream: false,
      options: { temperature: pedido.temperatura ?? 0.4, num_predict: pedido.maxTokens ?? 800 },
    }),
    signal: AbortSignal.timeout(ms("OLLAMA_TIMEOUT_MS", 45_000)),
  });
  if (!resposta.ok) throw new Error(`Ollama respondeu ${resposta.status}`);
  const json = await resposta.json();
  const texto = String(json?.message?.content || "").trim();
  if (!texto) throw new Error("Ollama devolveu texto vazio");
  return { texto, provedor: "ollama", modelo };
}

async function peloGoogle(pedido, buscar) {
  const modelo = pedido.modeloGoogle || limpar(process.env.GEMINI_MODEL) || "gemini-1.5-flash";
  const prompt = pedido.system ? `${pedido.system}\n\n${pedido.prompt}` : pedido.prompt;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${limpar(process.env.GOOGLE_API_KEY)}`;
  const resposta = await buscar(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: pedido.temperatura ?? 0.4, maxOutputTokens: pedido.maxTokens ?? 800 },
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!resposta.ok) throw new Error(`Gemini respondeu ${resposta.status}`);
  const json = await resposta.json();
  const texto = String(json?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "").trim();
  if (!texto) throw new Error("Gemini devolveu texto vazio");
  return { texto, provedor: "google", modelo };
}

async function pelaGroq(pedido, buscar) {
  const modelo = pedido.modeloGroq || limpar(process.env.GROQ_MODEL) || "llama-3.3-70b-versatile";
  const mensagens = [];
  if (pedido.system) mensagens.push({ role: "system", content: pedido.system });
  mensagens.push({ role: "user", content: pedido.prompt });
  const resposta = await buscar(GROQ_CHAT, {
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
  const json = await resposta.json();
  const texto = String(json?.choices?.[0]?.message?.content || "").trim();
  if (!texto) throw new Error("Groq devolveu texto vazio");
  return { texto, provedor: "groq", modelo };
}

async function completarTexto(pedido, { buscar = fetch } = {}) {
  let ollamaFalhou = false;
  if (urlDoOllama()) {
    try {
      const resposta = await peloOllama(pedido, buscar);
      registrar(`provedor=ollama modelo=${resposta.modelo}`);
      return resposta;
    } catch (e) {
      ollamaFalhou = true;
      registrar(`ollama não respondeu (${e.message}); tentando reserva`);
    }
  }
  const reserva = (pedido.reserva || ["google", "groq"]).filter((nome) => (nome === "google" ? temGoogle() : temGroq()));
  let ultimo = null;
  for (const nome of reserva) {
    try {
      const resposta = nome === "google" ? await peloGoogle(pedido, buscar) : await pelaGroq(pedido, buscar);
      registrar(`provedor=${nome} modelo=${resposta.modelo}`);
      return resposta;
    } catch (e) {
      ultimo = e;
      if (!ollamaFalhou) break;
      registrar(`${nome} falhou (${e.message})`);
    }
  }
  throw ultimo || new Error("Nenhum provedor de IA configurado");
}

module.exports = { completarTexto, provedorPreferido, descrever, urlDoOllama };
