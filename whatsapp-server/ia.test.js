const test = require("node:test");
const assert = require("node:assert");

function isolado() {
  const chaves = ["OLLAMA_BASE_URL", "OLLAMA_MODEL", "GOOGLE_API_KEY", "GROQ_API_KEY", "GEMINI_MODEL"];
  const antes = Object.fromEntries(chaves.map((k) => [k, process.env[k]]));
  for (const k of chaves) delete process.env[k];
  delete require.cache[require.resolve("./ia")];
  const ia = require("./ia");
  return {
    ia,
    fim() {
      for (const [k, v] of Object.entries(antes)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    },
  };
}

test("sem Ollama, a Groq responde e o Gemini não é chamado", async () => {
  const { ia, fim } = isolado();
  process.env.GROQ_API_KEY = "gsk";
  const urls = [];
  try {
    const r = await ia.completarTexto(
      { prompt: "oi", reserva: ["groq"] },
      {
        buscar: async (url) => {
          urls.push(String(url));
          return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "olá" } }] }) };
        },
      }
    );
    assert.deepStrictEqual(r, { texto: "olá", provedor: "groq", modelo: "llama-3.3-70b-versatile" });
    assert.ok(urls[0].includes("groq"));
    assert.equal(ia.provedorPreferido(), "groq");
  } finally {
    fim();
  }
});

test("Ollama no ar não chama a nuvem", async () => {
  const { ia, fim } = isolado();
  process.env.OLLAMA_BASE_URL = "http://192.168.15.20:11434/";
  process.env.OLLAMA_MODEL = "qwen3:14b";
  process.env.GROQ_API_KEY = "gsk";
  try {
    const r = await ia.completarTexto(
      { prompt: "oi" },
      {
        buscar: async (url) => {
          const u = String(url);
          if (u.endsWith("/api/tags")) return { ok: true, status: 200, json: async () => ({}), text: async () => "" };
          if (u.endsWith("/api/chat")) return { ok: true, status: 200, json: async () => ({ message: { content: "da placa" } }) };
          throw new Error(u);
        },
      }
    );
    assert.equal(r.provedor, "ollama");
    assert.equal(r.texto, "da placa");
    assert.equal(ia.provedorPreferido(), "ollama");
  } finally {
    fim();
  }
});

test("PC desligado cai na Groq", async () => {
  const { ia, fim } = isolado();
  process.env.OLLAMA_BASE_URL = "http://192.168.15.20:11434";
  process.env.GROQ_API_KEY = "gsk";
  try {
    const r = await ia.completarTexto(
      { prompt: "oi", reserva: ["groq", "google"] },
      {
        buscar: async (url) => {
          const u = String(url);
          if (u.includes("11434")) throw new Error("ECONNREFUSED");
          return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "nuvem" } }] }) };
        },
      }
    );
    assert.equal(r.provedor, "groq");
    assert.equal(r.texto, "nuvem");
  } finally {
    fim();
  }
});
