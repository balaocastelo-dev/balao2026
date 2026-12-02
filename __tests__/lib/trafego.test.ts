// @vitest-environment node
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AVISO_VISITAS_SEM_DATA,
  classificarClique,
  dataUtcMysql,
  ehBot,
  ehPrefetch,
  ehRotaInterna,
  eventoPermitido,
  instanteCabeNaJanela,
  instanteComparavel,
  instanteParaMysql,
  janelaDoPeriodo,
  lerCorpoDoRastreio,
  periodoValido,
  sqlInstanteComparavel,
  textoPublico,
} from "@/lib/trafego";
import { pacoteDeEnvio } from "@/lib/tracking";

const execute = vi.fn();
const estado = { banco: true, logado: true };

vi.mock("@/lib/turso", () => ({
  turso: { execute: (input: unknown) => execute(input) },
  isTursoActive: () => estado.banco,
  ehErroDeCota: (erro: unknown) => {
    const texto = String((erro as { message?: string })?.message || erro || "");
    return texto.includes("max_connections_per_hour") || texto.includes("max_user_connections");
  },
}));

vi.mock("@/lib/painel-auth", () => ({
  isPainelAuthenticated: () => Promise.resolve(estado.logado),
}));

const NAVEGADOR = { get: (nome: string) => (nome === "user-agent" ? "Mozilla/5.0 Chrome/120.0.0.0" : null) };

describe("janela do movimento no fuso de Brasília", () => {
  const agora = new Date("2026-11-28T13:10:00.000Z");

  it("hoje começa à meia-noite de São Paulo", () => {
    const janela = janelaDoPeriodo("hoje", agora);
    expect(janela.desde.toISOString()).toBe("2026-11-28T03:00:00.000Z");
    expect(janela.ate.toISOString()).toBe("2026-11-28T13:10:00.000Z");
  });

  it("7 dias e 30 dias são dias de calendário, não semana de segunda nem mês civil", () => {
    expect(janelaDoPeriodo("7d", agora).desde.toISOString()).toBe("2026-11-22T03:00:00.000Z");
    expect(janelaDoPeriodo("30d", agora).desde.toISOString()).toBe("2026-10-30T03:00:00.000Z");
  });

  it("grava o instante em UTC no formato que o MySQL compara", () => {
    expect(dataUtcMysql(new Date("2026-11-28T13:10:00.123Z"))).toBe("2026-11-28 13:10:00.123");
    expect(instanteParaMysql("2026-11-28T03:00:00.000Z")).toBe("2026-11-28 03:00:00.000");
  });

  it("conta a linha ISO antiga e a linha UTC nova no mesmo dia de Brasília", () => {
    const agora = new Date("2026-11-28T15:00:00.000Z");
    const hoje = janelaDoPeriodo("hoje", agora);
    const iso = "2026-11-28T14:00:00.000Z";
    const novo = "2026-11-28 14:00:00.000";

    // A comparação antiga (texto puro contra o limite com espaço) exclui o ISO
    // de hoje: 'T' ordena depois do espaço.
    expect(iso <= dataUtcMysql(hoje.ate)).toBe(false);
    expect(instanteCabeNaJanela(iso, hoje.desde, hoje.ate)).toBe(true);
    expect(instanteCabeNaJanela(novo, hoje.desde, hoje.ate)).toBe(true);
    expect(instanteComparavel(iso)).toBe(instanteComparavel(novo));

    expect(instanteCabeNaJanela("2026-11-28T02:30:00.000Z", hoje.desde, hoje.ate)).toBe(false);
    expect(instanteCabeNaJanela("2026-11-28 02:30:00", hoje.desde, hoje.ate)).toBe(false);
    expect(instanteCabeNaJanela("2026-11-27T18:00:00.000Z", hoje.desde, hoje.ate)).toBe(false);

    const sete = janelaDoPeriodo("7d", agora);
    expect(instanteCabeNaJanela("2026-11-22T04:00:00.000Z", sete.desde, sete.ate)).toBe(true);
    expect(instanteCabeNaJanela("2026-11-22 04:00:00.000", sete.desde, sete.ate)).toBe(true);
    expect(instanteCabeNaJanela("2026-11-22T02:00:00.000Z", sete.desde, sete.ate)).toBe(false);
    expect(instanteCabeNaJanela("2026-11-28T15:00:00.123456Z", hoje.desde, hoje.ate)).toBe(true);
    expect(instanteCabeNaJanela("2026-11-28 15:00:00+00", hoje.desde, hoje.ate)).toBe(true);

    expect(sqlInstanteComparavel("created_at")).toContain("REPLACE");
    expect(sqlInstanteComparavel("created_at")).toContain("'T'");
    expect(hoje.desde.toISOString()).toBe("2026-11-28T03:00:00.000Z");
    expect(instanteCabeNaJanela("", hoje.desde, hoje.ate)).toBe(false);
    expect(instanteComparavel("")).toBeNull();
    expect(periodoValido("tudo")).toBe("tudo");
    expect(periodoValido("ontem")).toBe("ontem");
    const ontem = janelaDoPeriodo("ontem", new Date("2026-11-28T15:00:00.000Z"));
    expect(ontem.desde.toISOString()).toBe("2026-11-27T03:00:00.000Z");
    expect(ontem.ate.toISOString()).toBe("2026-11-28T03:00:00.000Z");
    expect(ontem.ateExclusivo).toBe(true);
  });
});

describe("o que não entra no movimento", () => {
  it("reconhece robô, prefetch e rota de trabalho", () => {
    expect(ehBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(true);
    expect(ehBot("curl/8.5.0")).toBe(true);
    expect(ehBot("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36")).toBe(false);
    expect(ehBot(null)).toBe(false);
    expect(ehPrefetch(new Headers({ purpose: "prefetch" }))).toBe(true);
    expect(ehPrefetch(new Headers({ "next-router-prefetch": "1" }))).toBe(true);
    expect(ehPrefetch(new Headers())).toBe(false);
    expect(ehRotaInterna("/dashboard")).toBe(true);
    expect(ehRotaInterna("/painel/indicadores")).toBe(true);
    expect(ehRotaInterna("/pdv")).toBe(true);
    expect(ehRotaInterna("/")).toBe(false);
    expect(ehRotaInterna("/product/rtx-3060")).toBe(false);
    expect(ehRotaInterna("/p/oferta")).toBe(false);
  });

  it("não guarda e-mail nem telefone como rótulo", () => {
    expect(textoPublico("cliente@loja.com")).toBeNull();
    expect(textoPublico("(19) 98751-0267")).toBeNull();
    expect(textoPublico("Notebook Acer Predator Helios 300")).toBe("Notebook Acer Predator Helios 300");
  });

  it("aceita os cliques novos e os leads de seminovos que a API recusava", () => {
    for (const evento of ["cart_add", "banner_click", "product_click", "lead_seminovos", "quiz_seminovos_concluido", "quiz_pc_inicio", "quiz_pc_concluido", "quiz_pc_whatsapp"]) {
      expect(eventoPermitido(evento), evento).toBe(true);
    }
    expect(eventoPermitido("page_view_livre")).toBe(false);
  });
});

describe("classificação do clique", () => {
  it("separa o banner do WhatsApp e não leva o telefone do cliente", () => {
    const eventos = classificarClique({
      href: "https://wa.me/5519987510267?text=oi",
      dataTrack: "banner",
      dataTrackLabel: "destaque-predator",
      texto: "Chamar no WhatsApp",
      produto: null,
    });
    expect(eventos.map((e) => e.event)).toEqual(["whatsapp_click", "banner_click"]);
    expect(eventos[0]?.label).toBe("Chamar no WhatsApp");
    expect(eventos[1]?.label).toBe("destaque-predator");

    const telefone = classificarClique({
      href: "tel:+5519987510267",
      dataTrack: null,
      dataTrackLabel: null,
      texto: "Ligar",
      produto: null,
    });
    expect(telefone[0]?.event).toBe("phone_click");
    expect(telefone[0]?.destination).toBeUndefined();
    expect(JSON.stringify(telefone)).not.toContain("5519987510267");
  });

  it("reconhece produto, carrinho e ignora botão sem marca", () => {
    expect(
      classificarClique({ href: "/product/rtx-3060", dataTrack: "product", dataTrackLabel: "RTX 3060", texto: "Comprar", produto: "RTX 3060" })[0]
    ).toMatchObject({ event: "product_click", label: "RTX 3060" });
    expect(
      classificarClique({ href: "/cart", dataTrack: "cart", dataTrackLabel: "Ícone do carrinho", texto: "Carrinho", produto: null })[0]?.event
    ).toBe("cart_click");
    expect(classificarClique({ href: null, dataTrack: null, dataTrackLabel: null, texto: "Próximo", produto: null })).toEqual([]);
  });
});

describe("gravação no banco da loja", () => {
  beforeEach(async () => {
    estado.banco = true;
    estado.logado = true;
    execute.mockReset();
    execute.mockResolvedValue({ rows: [], rowsAffected: 1, columns: [] });
    const { limparEstadoDoTrafego } = await import("@/lib/trafego-gravar");
    const { limparPausaDasMetricas } = await import("@/lib/trafego-metrics");
    limparEstadoDoTrafego();
    limparPausaDasMetricas();
  });

  it("não abre o banco para robô, prefetch, rota interna nem banco desligado", async () => {
    const { gravarVisita } = await import("@/lib/trafego-gravar");
    await gravarVisita(new Headers({ "user-agent": "Googlebot" }), { page: "/", visitorId: "visitante1" });
    await gravarVisita(new Headers({ "user-agent": "Mozilla/5.0", purpose: "prefetch" }), { page: "/", visitorId: "visitante1" });
    await gravarVisita(NAVEGADOR, { page: "/dashboard", visitorId: "visitante1" });
    estado.banco = false;
    await gravarVisita(NAVEGADOR, { page: "/", visitorId: "visitante1" });
    expect(execute).not.toHaveBeenCalled();
  });

  it("grava a visita com data e não repete a mesma página em seguida", async () => {
    const { gravarVisita } = await import("@/lib/trafego-gravar");
    await gravarVisita(NAVEGADOR, { page: "/pcgamer", visitorId: "visitante1" });
    await gravarVisita(NAVEGADOR, { page: "/pcgamer", visitorId: "visitante1" });
    const chamada = execute.mock.calls
      .map((c) => c[0] as { sql: string; args: unknown[] })
      .find((c) => /INSERT INTO site_visits/i.test(c.sql));
    if (!chamada) throw new Error("insert da visita não aconteceu");
    expect(chamada.sql).toContain("created_at");
    expect(chamada.sql.toLowerCase()).not.toContain("user_agent");
    expect(chamada.args[1]).toBe("/pcgamer");
    expect(String(chamada.args[3])).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}$/);
  });

  it("passa a aceitar seminovos e recusa evento desconhecido ou sem visitante", async () => {
    const { gravarEvento } = await import("@/lib/trafego-gravar");
    const ok = await gravarEvento(NAVEGADOR, {
      event: "lead_seminovos",
      payload: { visitor_id: "visitante1", page_path: "/seminovos", label: "Notebook" },
    });
    expect(ok.status).toBe(200);
    const recusado = await gravarEvento(NAVEGADOR, { event: "qualquer_coisa", payload: { visitor_id: "visitante1" } });
    expect(recusado.status).toBe(400);
    const semId = await gravarEvento(NAVEGADOR, { event: "cart_add", payload: { label: "SSD" } });
    expect(semId.status).toBe(400);
    const inserts = execute.mock.calls.filter((c) => /INSERT INTO site_conversion_events/i.test(String((c[0] as { sql?: string }).sql || "")));
    expect(inserts).toHaveLength(1);
  });

  it("não grava o telefone no destino do clique", async () => {
    const { gravarEvento } = await import("@/lib/trafego-gravar");
    await gravarEvento(NAVEGADOR, {
      event: "phone_click",
      payload: { visitor_id: "visitante1", page_path: "/", destination: "tel:+5519987510267", label: "Ligar" },
    });
    const insert = execute.mock.calls
      .map((c) => c[0] as { sql?: string; args: unknown[] })
      .find((c) => /INSERT INTO site_conversion_events/i.test(c.sql || ""));
    const args = insert?.args || [];
    expect(args.join(" ")).not.toContain("5519987510267");
  });

  it("o heartbeat é um UPSERT e o repetido não volta ao banco", async () => {
    const { gravarPresenca } = await import("@/lib/trafego-gravar");
    await gravarPresenca(NAVEGADOR, { visitorId: "visitante1", page: "/" });
    await gravarPresenca(NAVEGADOR, { visitorId: "visitante1", page: "/pcgamer" });
    const upserts = execute.mock.calls.filter((chamada) =>
      String((chamada[0] as { sql?: string }).sql || "").includes("ON DUPLICATE KEY UPDATE")
    );
    expect(upserts).toHaveLength(1);
  });

  it("se a tabela ainda não existe, a página não quebra e a instância para de insistir", async () => {
    execute.mockRejectedValue(Object.assign(new Error("Table 'loja.site_presence' doesn't exist"), { code: "ER_NO_SUCH_TABLE" }));
    const { lerOnlineAgora, lerTrafego } = await import("@/lib/trafego-metrics");
    const online = await lerOnlineAgora(new Date("2026-11-28T13:10:00.000Z"));
    expect(online.onlineAgora).toBe(0);
    execute.mockClear();
    const deNovo = await lerOnlineAgora();
    expect(deNovo.onlineAgora).toBe(0);
    expect(execute).not.toHaveBeenCalled();

    const { limparPausaDasMetricas } = await import("@/lib/trafego-metrics");
    limparPausaDasMetricas();
    execute.mockRejectedValue(Object.assign(new Error("Table 'loja.site_visits' doesn't exist"), { code: "ER_NO_SUCH_TABLE" }));
    const resumo = await lerTrafego("hoje", new Date("2026-11-28T13:10:00.000Z"));
    expect(resumo.visitantesUnicos).toBe(0);
    expect(resumo.pageviews).toBe(0);
    expect(resumo.paginas).toEqual([]);
    expect(resumo.aviso).toBeTruthy();
  });
});

describe("leitura protegida", () => {
  beforeEach(async () => {
    estado.banco = true;
    estado.logado = true;
    execute.mockReset();
    const { limparPausaDasMetricas } = await import("@/lib/trafego-metrics");
    limparPausaDasMetricas();
    execute.mockImplementation(async (input: { sql?: string }) => {
      const sql = input.sql || "";
      if (sql.includes("site_presence")) return { rows: [{ n: 4 }], rowsAffected: 0, columns: [] };
      if (sql.includes("GROUP BY page")) {
        return {
          rows: [
            { path: "/", pageviews: 3, visitantes: 1 },
            { path: "/pcgamer", pageviews: 1, visitantes: 1 },
          ],
          rowsAffected: 0,
          columns: [],
        };
      }
      if (sql.includes("COUNT(DISTINCT visitor_id)")) return { rows: [{ pageviews: 4, visitantes: 1 }], rowsAffected: 0, columns: [] };
      if (sql.includes("GROUP BY event_name")) {
        return {
          rows: [
            { tipo: "whatsapp_click", pagina: "/", n: 2 },
            { tipo: "banner_click", pagina: "/", n: 1 },
          ],
          rowsAffected: 0,
          columns: [],
        };
      }
      if (sql.includes("site_conversion_events")) return { rows: [{ cliques: 3, whatsapp: 2 }], rowsAffected: 0, columns: [] };
      return { rows: [], rowsAffected: 0, columns: [] };
    });
  });

  it("sem a senha a API não consulta o banco", async () => {
    estado.logado = false;
    const { GET } = await import("@/app/api/dashboard/trafego/route");
    const { GET: online } = await import("@/app/api/dashboard/online/route");
    expect((await GET(new Request("https://www.balao.info/api/dashboard/trafego"))).status).toBe(401);
    expect((await online()).status).toBe(401);
    expect(execute).not.toHaveBeenCalled();
  });

  it("com a senha devolve únicos, views, online e cliques", async () => {
    const { GET } = await import("@/app/api/dashboard/trafego/route");
    const resposta = await GET(new Request("https://www.balao.info/api/dashboard/trafego?periodo=hoje"));
    expect(resposta.status).toBe(200);
    const json = await resposta.json();
    expect(json.visitantesUnicos).toBe(1);
    expect(json.pageviews).toBe(4);
    expect(json.onlineAgora).toBe(4);
    expect(json.cliques).toBe(3);
    expect(json.whatsapp).toBe(2);
    expect(json.paginas[0].path).toBe("/");
    expect(json.cliquesPorTipo[0]).toMatchObject({ tipo: "whatsapp_click", rotulo: "WhatsApp", cliques: 2 });
    expect(json.exemplo).toBeUndefined();
  });

  it("corpo grande demais não é gravado", async () => {
    const { POST } = await import("@/app/api/track-event/route");
    const corpo = "x".repeat(9000);
    const resposta = await POST(
      new Request("https://www.balao.info/api/track-event", {
        method: "POST",
        headers: { "content-type": "application/json", "content-length": String(corpo.length) },
        body: corpo,
      })
    );
    expect(resposta.status).toBe(413);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe("o que a migração pode fazer", () => {
  it("não apaga tabela nem linha, e o dashboard fica fora do sitemap e do Google", async () => {
    const sql = readFileSync(new URL("../../supabase/site_trafego_schema.sql", import.meta.url), "utf8");
    const script = readFileSync(new URL("../../scripts/migrar-trafego-site.mjs", import.meta.url), "utf8");
    expect(sql).not.toMatch(/\bDROP\b/);
    expect(sql).not.toMatch(/\bDELETE\b/);
    expect(script).not.toMatch(/\bDROP\b/);
    expect(script).not.toMatch(/\bDELETE\b/);
    expect(sql).toContain("site_presence");

    const sitemap = readFileSync(new URL("../../app/sitemap.ts", import.meta.url), "utf8");
    expect(sitemap).not.toContain("'/dashboard'");
    expect(sitemap).not.toContain('"/dashboard"');

    const robots = (await import("@/app/robots")).default;
    const regras = robots().rules;
    const primeira = Array.isArray(regras) ? regras[0] : regras;
    expect(primeira?.disallow).toContain("/dashboard");

    const vercel = readFileSync(new URL("../../vercel.json", import.meta.url), "utf8");
    expect(vercel).toContain("/api/cron/trafego-limpeza");

    const cron = readFileSync(new URL("../../app/api/cron/trafego-limpeza/route.ts", import.meta.url), "utf8");
    expect(cron).toMatch(/DELETE\s+FROM\s+site_presence/i);
    expect(cron).not.toMatch(/DELETE\s+FROM\s+site_visits/i);
    expect(cron).not.toMatch(/DELETE\s+FROM\s+site_conversion_events/i);

    const esquema = readFileSync(new URL("../../lib/trafego-esquema.ts", import.meta.url), "utf8");
    expect(esquema).not.toMatch(/\bDROP\b/);
    expect(esquema).not.toMatch(/\bDELETE\b/);
    expect(esquema).not.toMatch(/\bTRUNCATE\b/);
    expect(esquema).not.toMatch(/\bMODIFY\b/);
    expect(esquema).not.toMatch(/\bUPDATE\s+\w+\s+SET\b/i);
    expect(esquema).toContain("ADD COLUMN");
    expect(esquema).toContain("idx_site_visits_ts");
    expect(esquema).not.toContain("ON site_visits (created_at)");
    expect(script).toContain("SUB_PART");

    const bloco = (fonte: string) =>
      fonte.match(/CREATE TABLE IF NOT EXISTS site_presence \([\s\S]*?\) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci/)?.[0].replace(/\s+/g, " ").trim();
    expect(bloco(esquema)).toBe(bloco(script));
    expect(esquema).not.toContain("CREATE INDEX idx_site_visits_created_at");
  });
});

describe("esquema criado pela própria instância", () => {
  beforeEach(async () => {
    estado.banco = true;
    estado.logado = true;
    execute.mockReset();
    const { limparGarantiaDoEsquema } = await import("@/lib/trafego-esquema");
    const { limparEstadoDoTrafego } = await import("@/lib/trafego-gravar");
    const { limparPausaDasMetricas } = await import("@/lib/trafego-metrics");
    limparGarantiaDoEsquema();
    limparEstadoDoTrafego();
    limparPausaDasMetricas();
  });

  function sqlDe(input: unknown) {
    if (typeof input === "string") return input;
    return String((input as { sql?: string })?.sql || "");
  }

  function bancoComEsquema(opcoes: { indicesProntos?: boolean; duplicar?: string } = {}) {
    const criados = new Set<string>();
    execute.mockImplementation(async (input: unknown) => {
      const sql = sqlDe(input);
      if (/INFORMATION_SCHEMA\.TABLES/i.test(sql)) {
        return {
          rows: [{ nome: "site_presence" }, { nome: "site_visits" }, { nome: "site_conversion_events" }],
          rowsAffected: 3,
          columns: [],
        };
      }
      if (/INFORMATION_SCHEMA\.COLUMNS/i.test(sql)) {
        return {
          rows: [
            { tabela: "site_visits", coluna: "created_at", tipo: "datetime" },
            { tabela: "site_conversion_events", coluna: "created_at", tipo: "datetime" },
          ],
          rowsAffected: 2,
          columns: [],
        };
      }
      if (/INFORMATION_SCHEMA\.STATISTICS/i.test(sql)) {
        const linhas = opcoes.indicesProntos
          ? [
              ["site_presence", "idx_site_presence_last_seen"],
              ["site_visits", "idx_site_visits_ts"],
              ["site_visits", "idx_site_visits_origem_ts"],
              ["site_visits", "idx_site_visits_session"],
              ["site_visits", "idx_site_visits_visitor_ts"],
              ["site_conversion_events", "idx_site_conversion_ts"],
              ["site_conversion_events", "idx_site_conversion_event_ts"],
              ["site_conversion_events", "idx_site_conversion_origem_ts"],
            ]
          : [...criados].map((chave) => {
              const [tabela, indice] = chave.split(".");
              return [tabela, indice];
            });
        return {
          rows: linhas.map(([tabela, indice]) => ({ tabela, indice })),
          rowsAffected: linhas.length,
          columns: [],
        };
      }
      if (/CREATE INDEX/i.test(sql)) {
        const nome = sql.match(/CREATE INDEX (\S+)/i)?.[1] || "";
        if (opcoes.duplicar && nome === opcoes.duplicar) {
          throw Object.assign(new Error(`Duplicate key name '${nome}'`), { code: "ER_DUP_KEYNAME", errno: 1061 });
        }
        const tabela = sql.match(/ON\s+(\w+)/i)?.[1] || "";
        criados.add(`${tabela}.${nome}`);
        return { rows: [], rowsAffected: 0, columns: [] };
      }
      return { rows: [], rowsAffected: 0, columns: [] };
    });
    return criados;
  }

  it("cria a tabela uma vez e a segunda chamada não mexe no banco", async () => {
    bancoComEsquema();
    const { garantirEsquemaDoTrafego } = await import("@/lib/trafego-esquema");
    await garantirEsquemaDoTrafego();
    await garantirEsquemaDoTrafego();
    const creates = execute.mock.calls.filter((c) => /CREATE TABLE/i.test(sqlDe(c[0])));
    const indices = execute.mock.calls.filter((c) => /CREATE INDEX/i.test(sqlDe(c[0])));
    expect(creates.length).toBeGreaterThan(0);
    expect(creates.filter((c) => /site_presence/i.test(sqlDe(c[0]))).length).toBe(1);
    expect(indices.length).toBeGreaterThan(0);
    const chamadas = execute.mock.calls.length;
    await garantirEsquemaDoTrafego();
    expect(execute.mock.calls.length).toBe(chamadas);
  });

  it("não cria índice que o information_schema já lista", async () => {
    bancoComEsquema({ indicesProntos: true });
    const { garantirEsquemaDoTrafego } = await import("@/lib/trafego-esquema");
    await garantirEsquemaDoTrafego();
    const indices = execute.mock.calls.filter((c) => /CREATE INDEX/i.test(sqlDe(c[0])));
    expect(indices).toHaveLength(0);
    expect(execute.mock.calls.some((c) => /CREATE TABLE IF NOT EXISTS/i.test(sqlDe(c[0])))).toBe(true);
  });

  it("ignora índice duplicado e segue para o próximo", async () => {
    const criados = bancoComEsquema({ duplicar: "idx_site_visits_ts" });
    const { garantirEsquemaDoTrafego } = await import("@/lib/trafego-esquema");
    await garantirEsquemaDoTrafego();
    expect(criados.has("site_visits.idx_site_visits_ts")).toBe(false);
    expect(criados.has("site_visits.idx_site_visits_visitor_ts")).toBe(true);
  });

  it("duas preparações ao mesmo tempo criam a tabela uma vez só", async () => {
    let creates = 0;
    let soltar: () => void = () => {};
    const trava = new Promise<void>((resolve) => {
      soltar = resolve;
    });
    execute.mockImplementation(async (input: unknown) => {
      const sql = sqlDe(input);
      if (/CREATE TABLE/i.test(sql) && /site_presence/i.test(sql)) {
        creates += 1;
        await trava;
      }
      if (/INFORMATION_SCHEMA\.TABLES/i.test(sql)) {
        return {
          rows: [{ nome: "site_presence" }, { nome: "site_visits" }, { nome: "site_conversion_events" }],
          rowsAffected: 3,
          columns: [],
        };
      }
      if (/INFORMATION_SCHEMA\.STATISTICS/i.test(sql)) {
        return { rows: [{ tabela: "site_presence", indice: "idx_site_presence_last_seen" }], rowsAffected: 1, columns: [] };
      }
      return { rows: [], rowsAffected: 0, columns: [] };
    });
    const { garantirEsquemaDoTrafego } = await import("@/lib/trafego-esquema");
    const uma = garantirEsquemaDoTrafego();
    const outra = garantirEsquemaDoTrafego();
    soltar();
    await Promise.all([uma, outra]);
    expect(creates).toBe(1);
  });

  it("falta de permissão no CREATE não derruba a rota e o resto segue zerado com aviso", async () => {
    const erro = Object.assign(
      new Error("CREATE command denied to user 'loja'@'vercel' for table 'site_presence' password=segredo-nao-logar"),
      { code: "ER_TABLEACCESS_DENIED_ERROR", errno: 1142 }
    );
    execute.mockImplementation(async (input: unknown) => {
      const sql = sqlDe(input);
      if (/CREATE\s+TABLE/i.test(sql)) throw erro;
      throw Object.assign(new Error("Table 'loja.site_visits' doesn't exist"), { code: "ER_NO_SUCH_TABLE" });
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { GET } = await import("@/app/api/dashboard/trafego/route");
      const { GET: online } = await import("@/app/api/dashboard/online/route");
      const resposta = await GET(new Request("https://www.balao.info/api/dashboard/trafego?periodo=hoje"));
      expect(resposta.status).toBe(200);
      const json = await resposta.json();
      expect(json.visitantesUnicos).toBe(0);
      expect(json.pageviews).toBe(0);
      expect(json.cliques).toBe(0);
      expect(json.aviso).toBeTruthy();
      const aoVivo = await online();
      expect(aoVivo.status).toBe(200);
      const corpo = await aoVivo.json();
      expect(corpo.onlineAgora).toBe(0);
      expect(corpo.aviso).toBe("A presença ao vivo ainda não está no banco.");
      const log = spy.mock.calls.flat().join(" ");
      expect(log).toContain("ER_TABLEACCESS_DENIED_ERROR");
      expect(log).not.toContain("segredo-nao-logar");
    } finally {
      spy.mockRestore();
    }
  });

  it("coluna texto ganha prefixo e a coluna data mantém o índice inteiro", async () => {
    const tipos = new Map<string, string>([
      ["site_visits", "text"],
      ["site_conversion_events", "varchar"],
    ]);
    execute.mockImplementation(async (input: unknown) => {
      const sql = sqlDe(input);
      if (/INFORMATION_SCHEMA\.COLUMNS/i.test(sql)) {
        return {
          rows: [...tipos.entries()].map(([tabela, tipo]) => ({ tabela, coluna: "created_at", tipo })),
          rowsAffected: tipos.size,
          columns: [],
        };
      }
      if (/INFORMATION_SCHEMA\.TABLES/i.test(sql)) {
        return {
          rows: [{ nome: "site_presence" }, { nome: "site_visits" }, { nome: "site_conversion_events" }],
          rowsAffected: 3,
          columns: [],
        };
      }
      if (/INFORMATION_SCHEMA\.STATISTICS/i.test(sql)) {
        return { rows: [], rowsAffected: 0, columns: [] };
      }
      return { rows: [], rowsAffected: 0, columns: [] };
    });
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { garantirEsquemaDoTrafego } = await import("@/lib/trafego-esquema");
      await garantirEsquemaDoTrafego();
      const indices = execute.mock.calls.map((c) => sqlDe(c[0])).filter((sql) => /CREATE INDEX/i.test(sql));
      const historico = indices.filter((sql) => /site_visits|site_conversion_events/i.test(sql));
      expect(historico.some((sql) => /idx_site_visits_ts/i.test(sql))).toBe(true);
      for (const sql of historico) {
        expect(sql).not.toMatch(/\(created_at\)/);
        expect(sql).not.toContain("created_at(32)");
      }
      expect(indices.some((sql) => /idx_site_presence_last_seen/i.test(sql))).toBe(true);
      expect(erro).not.toHaveBeenCalled();
      expect(info.mock.calls.flat().join(" ")).not.toContain("ER_TOO_LONG_KEY");
    } finally {
      info.mockRestore();
      erro.mockRestore();
    }
  });

  it("ER_TOO_LONG_KEY num índice não derruba site_presence nem a leitura", async () => {
    const ordem: string[] = [];
    const chaveLonga = Object.assign(new Error("Specified key was too long; max key length is 3072 bytes"), {
      code: "ER_TOO_LONG_KEY",
      errno: 1071,
    });
    execute.mockImplementation(async (input: unknown) => {
      const sql = sqlDe(input);
      if (/CREATE TABLE/i.test(sql)) {
        ordem.push("presenca");
        return { rows: [], rowsAffected: 0, columns: [] };
      }
      if (/INFORMATION_SCHEMA\.COLUMNS/i.test(sql)) {
        return {
          rows: [
            { tabela: "site_visits", coluna: "created_at", tipo: "datetime" },
            { tabela: "site_conversion_events", coluna: "created_at", tipo: "datetime" },
          ],
          rowsAffected: 2,
          columns: [],
        };
      }
      if (/INFORMATION_SCHEMA\.TABLES/i.test(sql)) {
        return {
          rows: [{ nome: "site_presence" }, { nome: "site_visits" }, { nome: "site_conversion_events" }],
          rowsAffected: 3,
          columns: [],
        };
      }
      if (/INFORMATION_SCHEMA\.STATISTICS/i.test(sql)) {
        return { rows: [], rowsAffected: 0, columns: [] };
      }
      if (/CREATE INDEX/i.test(sql)) {
        ordem.push(sql);
        if (/idx_site_visits_ts\b/i.test(sql)) throw chaveLonga;
        return { rows: [], rowsAffected: 0, columns: [] };
      }
      if (/COUNT\(DISTINCT visitor_id\)/i.test(sql)) {
        return { rows: [{ pageviews: 6, visitantes: 2 }], rowsAffected: 0, columns: [] };
      }
      if (/GROUP BY page/i.test(sql)) {
        return { rows: [{ path: "/", pageviews: 6, visitantes: 2 }], rowsAffected: 0, columns: [] };
      }
      if (/GROUP BY event_name/i.test(sql)) {
        return { rows: [{ tipo: "whatsapp_click", pagina: "/", n: 1 }], rowsAffected: 0, columns: [] };
      }
      if (/site_conversion_events/i.test(sql)) {
        return { rows: [{ cliques: 1, whatsapp: 1 }], rowsAffected: 0, columns: [] };
      }
      if (/site_presence/i.test(sql)) {
        return { rows: [{ n: 3 }], rowsAffected: 0, columns: [] };
      }
      return { rows: [], rowsAffected: 0, columns: [] };
    });

    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      const { lerTrafego } = await import("@/lib/trafego-metrics");
      const resumo = await lerTrafego("hoje", new Date("2026-11-28T15:00:00.000Z"));
      expect(ordem[0]).toBe("presenca");
      expect(ordem.some((sql) => /idx_site_visits_visitor_ts/.test(sql))).toBe(true);
      expect(resumo.pageviews).toBe(6);
      expect(resumo.visitantesUnicos).toBe(2);
      expect(resumo.onlineAgora).toBe(3);
      expect(resumo.cliques).toBe(1);
      expect(resumo.aviso).toBeNull();
      const logErro = erro.mock.calls.flat().join(" ");
      expect(logErro).not.toContain("não consegui criar site_presence");
      expect(logErro).not.toContain("não consegui preparar o esquema");
      expect(`${info.mock.calls.flat().join(" ")} ${erro.mock.calls.flat().join(" ")}`).not.toContain("não consegui criar site_presence");
    } finally {
      erro.mockRestore();
      info.mockRestore();
    }
  });

  it("índice que continua falhando não trava a leitura e é tentado de novo depois de alguns minutos", async () => {
    const instante = 1_700_000_000_000;
    const relogio = vi.spyOn(Date, "now").mockReturnValue(instante);
    let creates = 0;
    let tentativasDoIndice = 0;
    const chaveLonga = Object.assign(new Error("Specified key was too long; max key length is 3072 bytes"), {
      code: "ER_TOO_LONG_KEY",
      errno: 1071,
    });
    execute.mockImplementation(async (input: unknown) => {
      const sql = sqlDe(input);
      if (/CREATE TABLE/i.test(sql)) {
        if (/site_presence/i.test(sql)) creates += 1;
        return { rows: [], rowsAffected: 0, columns: [] };
      }
      if (/INFORMATION_SCHEMA\.COLUMNS/i.test(sql)) {
        return {
          rows: [
            { tabela: "site_visits", coluna: "created_at", tipo: "longtext" },
            { tabela: "site_conversion_events", coluna: "created_at", tipo: "text" },
          ],
          rowsAffected: 2,
          columns: [],
        };
      }
      if (/INFORMATION_SCHEMA\.TABLES/i.test(sql)) {
        return {
          rows: [{ nome: "site_presence" }, { nome: "site_visits" }, { nome: "site_conversion_events" }],
          rowsAffected: 3,
          columns: [],
        };
      }
      if (/INFORMATION_SCHEMA\.STATISTICS/i.test(sql)) {
        return { rows: [], rowsAffected: 0, columns: [] };
      }
      if (/CREATE INDEX/i.test(sql) && /idx_site_visits_ts\b/i.test(sql)) {
        tentativasDoIndice += 1;
        throw chaveLonga;
      }
      if (/COUNT\(DISTINCT visitor_id\)/i.test(sql)) {
        return { rows: [{ pageviews: 4, visitantes: 1 }], rowsAffected: 0, columns: [] };
      }
      if (/site_presence/i.test(sql) && /COUNT\(\*\)/i.test(sql)) {
        return { rows: [{ n: 2 }], rowsAffected: 0, columns: [] };
      }
      return { rows: [], rowsAffected: 0, columns: [] };
    });

    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { garantirEsquemaDoTrafego, ESPERA_PARA_TENTAR_O_ESQUEMA_MS } = await import("@/lib/trafego-esquema");
      const { lerTrafego } = await import("@/lib/trafego-metrics");
      const resumo = await lerTrafego("hoje", new Date("2026-11-28T15:00:00.000Z"));
      expect(resumo.pageviews).toBe(4);
      expect(resumo.visitantesUnicos).toBe(1);
      expect(resumo.onlineAgora).toBe(2);
      expect(creates).toBe(1);
      expect(tentativasDoIndice).toBe(1);
      expect(erro.mock.calls.flat().join(" ")).not.toContain("site_presence");

      await garantirEsquemaDoTrafego();
      relogio.mockReturnValue(instante + ESPERA_PARA_TENTAR_O_ESQUEMA_MS - 1);
      await garantirEsquemaDoTrafego();
      expect(creates).toBe(1);
      expect(tentativasDoIndice).toBe(1);

      relogio.mockReturnValue(instante + ESPERA_PARA_TENTAR_O_ESQUEMA_MS);
      await garantirEsquemaDoTrafego();
      expect(creates).toBe(2);
      expect(tentativasDoIndice).toBe(2);
      const log = aviso.mock.calls.flat().join(" ");
      expect(log).toContain("ER_TOO_LONG_KEY/1071");
      expect(log).toContain("A presença e a leitura seguem");
    } finally {
      aviso.mockRestore();
      info.mockRestore();
      erro.mockRestore();
      relogio.mockRestore();
    }
  });
});

describe("cada bloco do dashboard falha sozinho", () => {
  beforeEach(async () => {
    estado.banco = true;
    estado.logado = true;
    execute.mockReset();
    const { limparGarantiaDoEsquema } = await import("@/lib/trafego-esquema");
    const { limparPausaDasMetricas } = await import("@/lib/trafego-metrics");
    limparGarantiaDoEsquema();
    limparPausaDasMetricas();
  });

  it("presença ausente não zera visitas nem cliques, e o filtro pede a meia-noite de Brasília", async () => {
    execute.mockImplementation(async (input: { sql?: string; args?: unknown[] }) => {
      const sql = input.sql || "";
      if (/CREATE TABLE|INFORMATION_SCHEMA/i.test(sql)) return { rows: [], rowsAffected: 0, columns: [] };
      if (/site_presence/i.test(sql)) {
        throw Object.assign(new Error("Table 'loja.site_presence' doesn't exist"), { code: "ER_NO_SUCH_TABLE" });
      }
      if (/GROUP BY page/i.test(sql)) {
        return { rows: [{ path: "/", pageviews: 9, visitantes: 4 }], rowsAffected: 0, columns: [] };
      }
      if (/COUNT\(DISTINCT visitor_id\)/i.test(sql)) {
        return { rows: [{ pageviews: 9, visitantes: 4 }], rowsAffected: 0, columns: [] };
      }
      if (/GROUP BY event_name/i.test(sql)) {
        return { rows: [{ tipo: "whatsapp_click", pagina: "/", n: 2 }], rowsAffected: 0, columns: [] };
      }
      if (/site_conversion_events/i.test(sql)) {
        return { rows: [{ cliques: 2, whatsapp: 2 }], rowsAffected: 0, columns: [] };
      }
      return { rows: [], rowsAffected: 0, columns: [] };
    });

    const agora = new Date("2026-11-28T15:00:00.000Z");
    const { lerTrafego } = await import("@/lib/trafego-metrics");
    const resumo = await lerTrafego("hoje", agora);
    expect(resumo.pageviews).toBe(9);
    expect(resumo.visitantesUnicos).toBe(4);
    expect(resumo.cliques).toBe(2);
    expect(resumo.whatsapp).toBe(2);
    expect(resumo.paginas[0]?.path).toBe("/");
    expect(resumo.onlineAgora).toBe(0);
    expect(resumo.avisos?.online).toBe("A presença ao vivo ainda não está no banco.");
    expect(resumo.avisos?.resumo).toBeNull();
    expect(resumo.avisos?.cliques).toBeNull();
    expect(resumo.aviso).toBeNull();

    const visita = execute.mock.calls.map((c) => c[0] as { sql?: string; args?: unknown[] }).find((c) => /COUNT\(DISTINCT visitor_id\)/.test(c.sql || ""));
    expect(visita?.sql).toContain("ts >=");
    expect(visita?.sql).not.toContain("REPLACE");
    expect(visita?.args?.[0]).toBe("2026-11-28 03:00:00.000");
    expect(visita?.args?.[1]).toBe("2026-11-28 15:00:00.000");
  });

  it("pedido quebrado não zera visita, e visita quebrada não zera pedido", async () => {
    const { getDashboardMetrics } = await import("@/lib/dashboard-metrics");
    const { getPainelMetrics } = await import("@/lib/painel-metrics");

    execute.mockImplementation(async (input: { sql?: string }) => {
      const sql = input.sql || "";
      if (/FROM orders/i.test(sql)) throw new Error("orders down");
      if (/site_visits/i.test(sql)) return { rows: [{ c: 8 }], rowsAffected: 0, columns: [] };
      return { rows: [], rowsAffected: 0, columns: [] };
    });
    const semPedido = await getDashboardMetrics({
      startDate: "2026-11-28T03:00:00.000Z",
      endDate: "2026-11-28T15:00:00.000Z",
    });
    expect(semPedido.totalOrders).toBe(0);
    expect(semPedido.totalVisits).toBe(8);
    expect(semPedido.avisos?.pedidos).toBeTruthy();
    expect(semPedido.avisos?.visitas).toBeUndefined();

    execute.mockImplementation(async (input: { sql?: string }) => {
      const sql = input.sql || "";
      if (/site_visits/i.test(sql)) throw new Error("visits down");
      if (/order_items/i.test(sql)) return { rows: [], rowsAffected: 0, columns: [] };
      if (/SELECT id, total FROM orders/i.test(sql)) return { rows: [], rowsAffected: 0, columns: [] };
      if (/FROM orders/i.test(sql)) {
        return {
          rows: [{ id: "ped-1", total: 100, created_at: "2026-11-28T12:00:00.000Z", status: "paid", payment_method: "pix", seller_id: null }],
          rowsAffected: 0,
          columns: [],
        };
      }
      if (/weekly_orders|arena_vendedores/i.test(sql)) throw new Error("sem tabela");
      if (/site_conversion_events/i.test(sql)) return { rows: [], rowsAffected: 0, columns: [] };
      return { rows: [], rowsAffected: 0, columns: [] };
    });
    const semVisita = await getPainelMetrics({
      startDate: "2026-11-28T03:00:00.000Z",
      endDate: "2026-11-28T15:00:00.000Z",
    });
    expect(semVisita.totalOrders).toBe(1);
    expect(semVisita.totalRevenue).toBe(100);
    expect(semVisita.totalVisits).toBe(0);
    expect(semVisita.avisos?.visitas).toBeTruthy();
    const eventos = execute.mock.calls.map((c) => c[0] as { sql?: string; args?: string[] }).find((c) => /site_conversion_events/i.test(c.sql || ""));
    expect(eventos?.sql).toContain("ts >=");
    expect(eventos?.sql).not.toContain("REPLACE");
    expect(eventos?.args?.[0]).toBe("2026-11-28 03:00:00.000");
    expect(eventos?.args?.[1]).toBe("2026-11-28 15:00:00.000");
  });
});

describe("histórico sem data e corpo do rastreador", () => {
  function sqlDe(input: unknown) {
    if (typeof input === "string") return input;
    return String((input as { sql?: string })?.sql || "");
  }

  beforeEach(async () => {
    estado.banco = true;
    estado.logado = true;
    execute.mockReset();
    execute.mockResolvedValue({ rows: [], rowsAffected: 1, columns: [] });
    const { limparGarantiaDoEsquema } = await import("@/lib/trafego-esquema");
    const { limparEstadoDoTrafego } = await import("@/lib/trafego-gravar");
    const { limparPausaDasMetricas } = await import("@/lib/trafego-metrics");
    limparGarantiaDoEsquema();
    limparEstadoDoTrafego();
    limparPausaDasMetricas();
  });

  it("Desde o início conta a linha sem data; hoje e 7 dias só contam linha datada", async () => {
    const { lerTrafego } = await import("@/lib/trafego-metrics");
    const agora = new Date("2026-11-28T15:00:00.000Z");
    await lerTrafego("tudo", agora);
    const doInicio = execute.mock.calls.map((c) => sqlDe(c[0])).filter((sql) => /FROM site_visits/i.test(sql) && /COUNT\(\*\)/i.test(sql));
    expect(doInicio.length).toBeGreaterThan(0);
    for (const sql of doInicio) {
      expect(sql).toContain("1=1");
      expect(sql).not.toContain("REPLACE");
      expect(sql).not.toMatch(/created_at\s+IS\s+NULL/i);
    }

    execute.mockClear();
    await lerTrafego("hoje", agora);
    const deHoje = execute.mock.calls.map((c) => sqlDe(c[0])).find((sql) => /COUNT\(DISTINCT visitor_id\)/i.test(sql)) || "";
    expect(deHoje).toContain("ts >=");
    expect(deHoje).not.toContain("REPLACE");
    expect(deHoje).not.toMatch(/OR\s+created_at\s+IS\s+NULL/i);
    const resumo = await lerTrafego("tudo", agora);
    expect(resumo.avisoHistorico).toBe(AVISO_VISITAS_SEM_DATA);
    expect(resumo.periodo).toBe("tudo");
  });

  it("text/plain do sendBeacon entra; lixo continua 400", async () => {
    const { POST } = await import("@/app/api/track-visit/route");
    const { POST: pulso } = await import("@/app/api/track-heartbeat/route");
    const corpo = `\uFEFF${JSON.stringify({ page: "/", visitorId: "visitante1" })}`;
    const visita = await POST(
      new Request("https://www.balao.info/api/track-visit", {
        method: "POST",
        headers: {
          "content-type": "text/plain;charset=UTF-8",
          "user-agent": "Mozilla/5.0 Chrome/120.0.0.0",
        },
        body: corpo,
      })
    );
    expect(visita.status).toBe(200);
    const presenca = await pulso(
      new Request("https://www.balao.info/api/track-heartbeat", {
        method: "POST",
        headers: {
          "content-type": "text/plain;charset=UTF-8",
          "user-agent": "Mozilla/5.0 Chrome/120.0.0.0",
        },
        body: `prefixo ${JSON.stringify({ page: "/pcgamer", visitorId: "visitante1" })} sufixo`,
      })
    );
    expect(presenca.status).toBe(200);
    const ruim = await POST(
      new Request("https://www.balao.info/api/track-visit", {
        method: "POST",
        headers: { "content-type": "text/plain", "user-agent": "Mozilla/5.0 Chrome/120.0.0.0" },
        body: "não é json",
      })
    );
    expect(ruim.status).toBe(400);
    expect(pacoteDeEnvio({ page: "/", visitorId: "visitante1" }).tipo.startsWith("text/plain")).toBe(true);
    expect(lerCorpoDoRastreio(pacoteDeEnvio({ page: "/", visitorId: "abc123" }).payload)).toMatchObject({
      page: "/",
      visitorId: "abc123",
    });
  });

  it("o log da gravação traz o código SQL e não a senha", async () => {
    execute.mockImplementation(async (input: unknown) => {
      const sql = sqlDe(input);
      if (/CREATE\s+TABLE|CREATE\s+INDEX|INFORMATION_SCHEMA/i.test(sql)) return { rows: [], rowsAffected: 0, columns: [] };
      throw Object.assign(new Error("password=segredo-nao-logar"), { code: "ER_NO_SUCH_TABLE", errno: 1146 });
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { gravarVisita } = await import("@/lib/trafego-gravar");
      const { lerOnlineAgora } = await import("@/lib/trafego-metrics");
      await gravarVisita(NAVEGADOR, { page: "/pcgamer", visitorId: "visitante9" });
      await lerOnlineAgora(new Date("2026-11-28T15:00:00.000Z"));
      const log = spy.mock.calls.flat().join(" ");
      expect(log).toContain("ER_NO_SUCH_TABLE/1146");
      expect(log).toContain("falha ao gravar site_visits");
      expect(log).toContain("falha ao ler site_presence");
      expect(log).not.toContain("segredo-nao-logar");
    } finally {
      spy.mockRestore();
    }
  });
});
