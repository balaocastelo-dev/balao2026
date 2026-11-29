import { describe, expect, it } from "vitest";
import {
  atualizarSessao,
  classificarOrigem,
  lerSessaoNoNavegador,
  origemParaGravar,
  SESSAO_MS,
} from "@/lib/origem";

const host = "www.balao.info";

describe("classificar origem", () => {
  it("gclid e gbraid são anúncio do Google", () => {
    expect(classificarOrigem({ search: "?gclid=abc", referrer: "", host }).tipo).toBe("google_ads");
    expect(classificarOrigem({ search: "?gbraid=1", referrer: "", host }).tipo).toBe("google_ads");
    expect(classificarOrigem({ search: "?utm_source=google&utm_medium=cpc", referrer: "", host }).tipo).toBe("google_ads");
  });

  it("separa busca, redes e direto", () => {
    expect(classificarOrigem({ search: "", referrer: "https://www.google.com/", host }).tipo).toBe("google_organico");
    expect(classificarOrigem({ search: "", referrer: "https://l.instagram.com/", host }).tipo).toBe("instagram");
    expect(classificarOrigem({ search: "", referrer: "", host }).tipo).toBe("direto");
    expect(classificarOrigem({ search: "", referrer: "https://www.balao.info/pcgamer", host }).tipo).toBe("interno");
  });

  it("descarta gclid com caractere inválido", () => {
    const origem = origemParaGravar({ tipo: "google_ads", clickId: { tipo: "gclid", valor: "abc def" } });
    expect(origem.gclid).toBeNull();
    expect(origem.clickIdTipo).toBeNull();
  });
});

describe("sessão", () => {
  it("30 min parado abre outra sessão; navegar dentro do prazo mantém", () => {
    const id = () => "sessao-nova-123";
    const primeira = atualizarSessao(null, 0, { search: "?gclid=abc", referrer: "", host, landing: "/pcgamer" }, () => "sessao-1");
    expect(primeira.nova).toBe(true);
    expect(primeira.sessao.origem.tipo).toBe("google_ads");

    const segue = atualizarSessao(primeira.sessao, 10 * 60 * 1000, { search: "", referrer: "https://www.balao.info/", host, landing: "/notebooks" }, id);
    expect(segue.nova).toBe(false);
    expect(segue.sessao.id).toBe("sessao-1");
    expect(segue.sessao.origem.tipo).toBe("google_ads");

    const depois = atualizarSessao(primeira.sessao, SESSAO_MS + 1, { search: "", referrer: "", host, landing: "/" }, id);
    expect(depois.nova).toBe(true);
    expect(depois.sessao.id).toBe("sessao-nova-123");
  });

  it("storage indisponível não lança", () => {
    const memoria = {
      getItem() {
        throw new Error("bloqueado");
      },
      setItem() {
        throw new Error("bloqueado");
      },
    };
    expect(() => lerSessaoNoNavegador(memoria, 0, { search: "", referrer: "", host, landing: "/" }, () => "abc")).not.toThrow();
  });
});
