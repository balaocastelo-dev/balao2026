import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { carregarCatalogo } from "@/lib/oquefazer/catalogo";
import {
  diaDaSemana,
  diaInicial,
  dentroDoHorarioComercial,
  instanteNoFuso,
  proximoHorarioComercial,
} from "@/lib/oquefazer/datas";
import {
  instanteDoPasso,
  intencaoDoCliente,
  INTERVALOS_DIAS,
  lerMensagemRecebida,
  normalizarWhatsApp,
  textoModelo,
} from "@/lib/oquefazer/followup";
import { itemEhPc, pcsDaVenda, pessoaDoNome } from "@/lib/oquefazer/pcs";
import { carregarPlanner, diaPorData, metaNoPeriodo } from "@/lib/oquefazer/planner";
import { slugReservado } from "@/lib/vendedor-slug";

describe("roteiro de 2027", () => {
  const plano = carregarPlanner();

  it("traz os 365 dias, de 1º de janeiro a 31 de dezembro", () => {
    expect(plano.exemplo).toBe(false);
    expect(plano.dias).toHaveLength(365);
    expect(plano.dias[0].data).toBe("2027-01-01");
    expect(plano.dias[364].data).toBe("2027-12-31");
    expect(plano.metas).toEqual({ thiago: 300, julia: 200, brendom: 200, isabella: 200, assistencia: 100 });
    expect(diaPorData("2027-01-01", plano)?.tema.toLowerCase()).toContain("ano novo");
    expect(diaPorData("2027-01-01", plano)?.diaSemana).toBe("sexta");
    expect(diaDaSemana("2027-01-01")).toBe(5);
    expect(diaPorData("2027-12-31", plano)?.metaAcumulada?.thiago).toBe(300);
    expect(diaPorData("2027-12-31", plano)?.metaAcumulada?.assistencia).toBe(100);
  });

  it("não corta o detalhe longo da tarefa", () => {
    const julia = diaPorData("2027-01-01", plano)?.tarefas.julia.find((t) => t.id === "2027-01-01-julia-2");
    expect(julia?.detalhe.length).toBeGreaterThan(200);
    expect(julia?.detalhe).toContain("Instagram");
  });

  it("soma a meta de janeiro a partir do arquivo", () => {
    const meta = metaNoPeriodo("2027-01-01", "2027-01-31", plano);
    let thiago = 0;
    for (const dia of plano.dias) if (dia.data.startsWith("2027-01") && dia.metaDia) thiago += dia.metaDia.thiago;
    expect(meta.thiago).toBe(Math.round(thiago));
  });
});

describe("catálogo dos 12 PCs", () => {
  it("lista os doze com foto jpg", () => {
    const pcs = carregarCatalogo();
    expect(pcs).toHaveLength(12);
    expect(pcs.map((p) => p.id)).toEqual([
      "pc-01",
      "pc-02",
      "pc-03",
      "pc-04",
      "pc-05",
      "pc-06",
      "pc-07",
      "pc-08",
      "pc-09",
      "pc-10",
      "pc-11",
      "pc-12",
    ]);
    expect(pcs[0].nome).toBe("Office Essencial i5");
    expect(pcs[0].preco).toBe(1399);
    expect(pcs.every((p) => p.imagem.endsWith(".jpg") && !p.exemplo)).toBe(true);
    expect(pcs.some((p) => p.vendas2026 > 0)).toBe(true);
  });
});

describe("horário comercial e o dia de abertura", () => {
  it("antes de 2027 abre em 1º de janeiro", () => {
    expect(diaInicial(new Date("2026-12-09T15:00:00Z"))).toBe("2027-01-01");
    expect(diaInicial(new Date("2027-06-15T15:00:00Z"))).toBe("2027-06-15");
  });

  it("não manda domingo nem às 19h, e manda sábado às 18h59", () => {
    const domingo = new Date("2027-01-03T18:00:00Z");
    expect(dentroDoHorarioComercial(domingo)).toBe(false);
    expect(proximoHorarioComercial(domingo).toISOString()).toBe("2027-01-04T12:00:00.000Z");
    expect(dentroDoHorarioComercial(new Date("2027-01-02T22:00:00Z"))).toBe(false);
    expect(dentroDoHorarioComercial(new Date("2027-01-02T21:59:00Z"))).toBe(true);
  });
});

describe("regras do follow-up", () => {
  it("espaça as 6 mensagens em 0, 1, 3, 6, 10 e 15 dias", () => {
    expect(INTERVALOS_DIAS).toEqual([0, 1, 3, 6, 10, 15]);
    const ancora = instanteNoFuso("2027-01-04", 10, 0);
    expect(instanteDoPasso(ancora, 1).toISOString()).toBe(instanteNoFuso("2027-01-05", 10, 0).toISOString());
    expect(instanteDoPasso(ancora, 2).toISOString()).toBe(instanteNoFuso("2027-01-07", 10, 0).toISOString());
    expect(instanteDoPasso(ancora, 5).toISOString()).toBe(instanteNoFuso("2027-01-19", 10, 0).toISOString());
  });

  it("para, entrega para gente e não confunde objeção de preço", () => {
    expect(intencaoDoCliente("para de mandar mensagem")).toBe("parar");
    expect(intencaoDoCliente("Não quero")).toBe("parar");
    expect(intencaoDoCliente("não quero gastar muito")).toBe("seguir");
    expect(intencaoDoCliente("quero fechar")).toBe("fechar");
    expect(intencaoDoCliente("quero falar com uma pessoa")).toBe("humano");
  });

  it("lê a mensagem do cliente e ignora a que a loja enviou", () => {
    expect(lerMensagemRecebida({ evento: "mensagem", de: "(19) 99999-8888", texto: "oi", id: "1" })?.de).toBe("5519999998888");
    expect(
      lerMensagemRecebida({
        event: "messages.upsert",
        data: {
          key: { remoteJid: "5511999998888@s.whatsapp.net", fromMe: true, id: "x" },
          message: { conversation: "oi" },
        },
      })
    ).toBeNull();
    expect(normalizarWhatsApp("(19) 98751-0267")).toBe("5519987510267");
  });

  it("não usa outro nome de loja no texto modelo", () => {
    const texto = textoModelo(0, { nome: "Ana", vendedor: "julia", interesse: "um PC para o escritório" });
    expect(texto).toContain("Balão da Informática Anchieta");
    expect(texto.toLowerCase()).not.toContain("castelo");
  });
});

describe("venda de PC no MEU BLING", () => {
  it("conta computador e deixa notebook de fora", () => {
    expect(itemEhPc("PC Gamer Ryzen")).toBe(true);
    expect(itemEhPc("Computador office")).toBe(true);
    expect(itemEhPc("Notebook Dell")).toBe(false);
    expect(itemEhPc("SSD 480 GB")).toBe(false);
    expect(pessoaDoNome("Brendon")).toBe("brendom");
    expect(pessoaDoNome("Isabela")).toBe("isabella");
    expect(pcsDaVenda([{ nome: "Computador office", quantidade: 2, valor: 1000 }])).toMatchObject({ qtd: 2, valor: 2000 });
  });
});

describe("a área não vira página de vendedor nem entra no Google", () => {
  it("reserva /oquefazer, esconde do robô e tem cron", () => {
    expect(slugReservado("oquefazer")).toBe(true);
    const ler = (arquivo: string) => readFileSync(path.join(process.cwd(), arquivo), "utf8");
    expect(ler("app/robots.ts")).toContain("'/oquefazer'");
    expect(ler("vercel.json")).toContain("/api/cron/oquefazer");
    expect(ler("data/oquefazer/planner-2027.json").toLowerCase()).not.toContain("castelo");
    expect(ler("data/oquefazer/catalogo-pcs.json").toLowerCase()).not.toContain("castelo");
  });
});
