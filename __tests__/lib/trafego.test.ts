// @vitest-environment node
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  classificarClique,
  dataUtcMysql,
  ehBot,
  ehPrefetch,
  ehRotaInterna,
  eventoPermitido,
  instanteParaMysql,
  janelaDoPeriodo,
  textoPublico,
} from "@/lib/trafego";

const execute = vi.fn();
const estado = { banco: true, logado: true };

vi.mock("@/lib/turso", () => ({
  turso: { execute: (input: unknown) => execute(input) },
  isTursoActive: () => estado.banco,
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
    for (const evento of ["cart_add", "banner_click", "product_click", "lead_seminovos", "quiz_seminovos_concluido"]) {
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
    expect(execute).toHaveBeenCalledTimes(1);
    const chamada = execute.mock.calls[0][0] as { sql: string; args: unknown[] };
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
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("não grava o telefone no destino do clique", async () => {
    const { gravarEvento } = await import("@/lib/trafego-gravar");
    await gravarEvento(NAVEGADOR, {
      event: "phone_click",
      payload: { visitor_id: "visitante1", page_path: "/", destination: "tel:+5519987510267", label: "Ligar" },
    });
    const args = (execute.mock.calls[0][0] as { args: unknown[] }).args;
    expect(args.join(" ")).not.toContain("5519987510267");
  });

  it("o heartbeat é um UPSERT e o repetido não volta ao banco", async () => {
    const { gravarPresenca } = await import("@/lib/trafego-gravar");
    await gravarPresenca(NAVEGADOR, { visitorId: "visitante1", page: "/" });
    await gravarPresenca(NAVEGADOR, { visitorId: "visitante1", page: "/pcgamer" });
    expect(execute).toHaveBeenCalledTimes(1);
    expect((execute.mock.calls[0][0] as { sql: string }).sql).toContain("ON DUPLICATE KEY UPDATE");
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
  });
});
