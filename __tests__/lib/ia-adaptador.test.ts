// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockGenerateContent = vi.fn();
const mockGetGenerativeModel = vi.fn(() => ({ generateContent: mockGenerateContent }));

vi.mock("@google/generative-ai", () => ({
  GoogleGenerativeAI: vi.fn(function () {
    return { getGenerativeModel: mockGetGenerativeModel };
  }),
}));

import { completarTexto, provedorPreferido, transcreverAudio } from "@/lib/ia/adaptador";

const CHAVES = ["OLLAMA_BASE_URL", "OLLAMA_MODEL", "GOOGLE_API_KEY", "NEXT_PUBLIC_GEMINI_API_KEY", "GROQ_API_KEY", "WHISPER_BASE_URL", "TRANSCRICAO_URL", "GEMINI_MODEL", "GROQ_MODEL"];
const antes = Object.fromEntries(CHAVES.map((k) => [k, process.env[k]]));

beforeEach(() => {
  for (const k of CHAVES) delete process.env[k];
  mockGenerateContent.mockReset();
  mockGetGenerativeModel.mockClear();
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  for (const [k, v] of Object.entries(antes)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  vi.unstubAllGlobals();
});

describe("adaptador de IA", () => {
  it("sem Ollama usa o Gemini e não chama a rede do Ollama", async () => {
    process.env.GOOGLE_API_KEY = "chave";
    mockGenerateContent.mockResolvedValue({ response: { text: () => "  olá da loja  " } });
    const r = await completarTexto({ prompt: "diga oi", modeloGoogle: "gemini-1.5-flash", reserva: ["google", "groq"] });
    expect(r).toEqual({ texto: "olá da loja", provedor: "google", modelo: "gemini-1.5-flash" });
    expect(mockGetGenerativeModel).toHaveBeenCalledWith({ model: "gemini-1.5-flash" });
    expect(fetch).not.toHaveBeenCalled();
    expect(provedorPreferido()).toBe("google");
  });

  it("Ollama no ar responde e a nuvem não é chamada", async () => {
    process.env.OLLAMA_BASE_URL = "http://192.168.15.20:11434";
    process.env.OLLAMA_MODEL = "qwen3:14b";
    process.env.GOOGLE_API_KEY = "chave";
    vi.mocked(fetch).mockImplementation(async (url: RequestInfo | URL) => {
      const u = String(url);
      if (u.endsWith("/api/tags")) return new Response("{}", { status: 200 });
      if (u.endsWith("/api/chat")) {
        return new Response(JSON.stringify({ message: { content: "tenho o notebook" } }), { status: 200 });
      }
      throw new Error(`fetch inesperado ${u}`);
    });
    const r = await completarTexto({ prompt: "notebook", reserva: ["google"] });
    expect(r.provedor).toBe("ollama");
    expect(r.modelo).toBe("qwen3:14b");
    expect(r.texto).toBe("tenho o notebook");
    expect(mockGenerateContent).not.toHaveBeenCalled();
    expect(provedorPreferido()).toBe("ollama");
  });

  it("PC desligado cai no Gemini e registra a reserva", async () => {
    process.env.OLLAMA_BASE_URL = "http://192.168.15.20:11434";
    process.env.GOOGLE_API_KEY = "chave";
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.mocked(fetch).mockRejectedValue(new Error("connect ECONNREFUSED"));
    mockGenerateContent.mockResolvedValue({ response: { text: () => "pela nuvem" } });
    const r = await completarTexto({ prompt: "oi", modeloGoogle: "gemini-1.5-flash" });
    expect(r).toMatchObject({ texto: "pela nuvem", provedor: "google" });
    expect(log.mock.calls.map((c) => String(c[0])).join("\n")).toMatch(/ollama não respondeu/);
    expect(log.mock.calls.map((c) => String(c[0])).join("\n")).toMatch(/provedor=google/);
    log.mockRestore();
  });

  it("sem nenhum provedor falha", async () => {
    await expect(completarTexto({ prompt: "oi" })).rejects.toThrow(/Nenhum provedor/);
  });

  it("whisper local primeiro; se a sonda falha, a Groq transcreve", async () => {
    process.env.WHISPER_BASE_URL = "http://192.168.15.20:8000";
    process.env.GROQ_API_KEY = "gsk";
    vi.mocked(fetch).mockImplementation(async (url: RequestInfo | URL) => {
      const u = String(url);
      if (u === "http://192.168.15.20:8000") throw new Error("offline");
      if (u.includes("api.groq.com")) return new Response(JSON.stringify({ text: "quanto custa" }), { status: 200 });
      throw new Error(u);
    });
    const r = await transcreverAudio({ bytes: Buffer.from("ogg"), tipo: "audio/ogg" });
    expect(r).toMatchObject({ texto: "quanto custa", provedor: "groq" });
  });
});
