// @vitest-environment node
import { describe, expect, it } from "vitest";
import { deveRodar, disparar } from "../../scripts/cron-selfhost.mjs";

describe("cron self-host", () => {
  it("segue os quatro horários do vercel.json", () => {
    const as = (iso: string) => new Date(iso);
    expect(deveRodar({ cadaMinutos: 10 }, as("2026-12-09T10:10:30Z"))).toBe(true);
    expect(deveRodar({ cadaMinutos: 10 }, as("2026-12-09T10:11:00Z"))).toBe(false);
    expect(deveRodar({ cadaMinutos: 5 }, as("2026-12-09T10:05:00Z"))).toBe(true);
    expect(deveRodar({ cadaMinutos: 15 }, as("2026-12-09T10:15:00Z"))).toBe(true);
    expect(deveRodar({ cadaMinutos: 15 }, as("2026-12-09T10:10:00Z"))).toBe(false);
    expect(deveRodar({ horaUtc: 7, minutoUtc: 0 }, as("2026-12-09T07:00:00Z"))).toBe(true);
    expect(deveRodar({ horaUtc: 7, minutoUtc: 0 }, as("2026-12-09T04:00:00Z"))).toBe(false);
  });

  it("chama o site com o segredo e sem o cabeçalho da Vercel", async () => {
    const chamadas: { url: string; authorization?: string; vercel?: string }[] = [];
    const buscar = async (url: string, init: { headers: Record<string, string> }) => {
      chamadas.push({ url, authorization: init.headers.authorization, vercel: init.headers["x-vercel-cron"] });
      return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true }) };
    };
    const r = await disparar(
      { nome: "precos", caminho: "/api/cron/precos" },
      { buscar, segredo: "s3gredo", base: "http://site:3000" }
    );
    expect(r.ok).toBe(true);
    expect(chamadas[0]).toEqual({
      url: "http://site:3000/api/cron/precos",
      authorization: "Bearer s3gredo",
      vercel: undefined,
    });
  });
});
