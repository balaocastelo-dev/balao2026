import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { lerAds } from "@/lib/ads-metrics";
import { gravarPacoteAds, lerPacoteAds, tokenConfere } from "@/lib/ads-ingest";

const execute = vi.fn();
vi.mock("@/lib/turso", () => ({
  turso: { execute: (input: unknown) => execute(input) },
  isTursoActive: () => true,
  ehErroDeCota: () => false,
}));

describe("token e pacote do Ads", () => {
  it("compara o token em tempo constante e recusa conta de fora", () => {
    expect(tokenConfere("a".repeat(32), "a".repeat(32))).toBe(true);
    expect(tokenConfere("a".repeat(32), "b".repeat(32))).toBe(false);
    expect(tokenConfere("curto", "a".repeat(32))).toBe(false);
    expect(lerPacoteAds({ customerId: "999", campanhas: [] }).ok).toBe(false);
    expect(lerPacoteAds({ customerId: "1469182096", campanhas: [{ data: "2026-11-27", campaignId: "1", nome: "X", cliques: -1, impressoes: 1, custoMicros: 1, conversoes: 0, todasConversoes: 0 }] }).ok).toBe(false);
  });

  it("POST sem token é 401 e sem variável é 503", async () => {
    const anterior = process.env.ADS_INGEST_TOKEN;
    delete process.env.ADS_INGEST_TOKEN;
    const { POST } = await import("@/app/api/ads-ingest/route");
    const semVariavel = await POST(new Request("https://www.balao.info/api/ads-ingest", { method: "POST", body: "{}" }));
    expect(semVariavel.status).toBe(503);
    process.env.ADS_INGEST_TOKEN = "t".repeat(40);
    const semToken = await POST(
      new Request("https://www.balao.info/api/ads-ingest", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })
    );
    expect(semToken.status).toBe(401);
    if (anterior === undefined) delete process.env.ADS_INGEST_TOKEN;
    else process.env.ADS_INGEST_TOKEN = anterior;
  });
});

describe("gravação idempotente e ontem da campanha", () => {
  beforeEach(async () => {
    execute.mockReset();
    execute.mockResolvedValue({ rows: [], rowsAffected: 1, columns: [] });
    const { limparGarantiaDoEsquema } = await import("@/lib/trafego-esquema");
    limparGarantiaDoEsquema();
  });

  it("repetir o mesmo corpo gera o mesmo upsert", async () => {
    const lido = lerPacoteAds({
      customerId: "1469182096",
      campanhas: [{ data: "2026-11-27", campaignId: "22535399983", nome: "Só desktops", status: "ENABLED", canal: "SEARCH", cliques: 140, impressoes: 2174, custoMicros: 154170000, conversoes: 9, todasConversoes: 9 }],
      conversoes: [],
      paginas: [],
    });
    expect(lido.ok).toBe(true);
    if (!lido.ok) return;
    await gravarPacoteAds(lido.pacote);
    await gravarPacoteAds(lido.pacote);
    const upserts = execute.mock.calls
      .map((c) => c[0] as { sql?: string })
      .filter((c) => /ON DUPLICATE KEY UPDATE/i.test(c.sql || ""));
    expect(upserts.length).toBeGreaterThan(0);
    expect(upserts[0]?.sql).toContain("ads_diario");
  });

  it("ontem devolve a campanha 22535399983 do dia 27/11", async () => {
    const seed = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../data/ads-seed-20261128.json"), "utf8")) as {
      campanha_22535399983_so_desktops_por_dia: { data: string; cliques: number; impressoes: number; custo_brl: number; conversoes: number }[];
    };
    const dia = seed.campanha_22535399983_so_desktops_por_dia.find((linha) => linha.data === "2026-11-27");
    expect(dia?.cliques).toBe(140);
    execute.mockImplementation(async (input: { sql?: string }) => {
      const sql = input.sql || "";
      if (/FROM ads_diario/i.test(sql)) {
        return {
          rows: [{ id: "22535399983", nome: "Só desktops", status: "ENABLED", cliques: dia?.cliques, impressoes: dia?.impressoes, custo: Math.round((dia?.custo_brl || 0) * 1_000_000), conversoes: dia?.conversoes, todas: dia?.conversoes, atualizado: "2026-11-28 00:50:00.000" }],
          rowsAffected: 1,
          columns: [],
        };
      }
      if (/ads_conversoes_diario/i.test(sql)) return { rows: [], rowsAffected: 0, columns: [] };
      if (/ads_pagina_diario/i.test(sql)) return { rows: [], rowsAffected: 0, columns: [] };
      if (/INFORMATION_SCHEMA|CREATE /i.test(sql)) return { rows: [], rowsAffected: 0, columns: [] };
      if (/site_visits/i.test(sql)) return { rows: [], rowsAffected: 0, columns: [] };
      if (/site_conversion_events/i.test(sql)) return { rows: [], rowsAffected: 0, columns: [] };
      return { rows: [], rowsAffected: 0, columns: [] };
    });
    const resumo = await lerAds("ontem", new Date("2026-11-28T15:00:00.000Z"));
    const campanha = resumo.campanhas.find((linha) => linha.id === "22535399983");
    expect(campanha?.cliques).toBe(140);
    expect(campanha?.conversoes).toBe(9);
    expect(campanha?.custoBRL).toBeCloseTo(154.17, 2);
  });
});
