import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DadosDoArtigo } from "@/components/blog/Rotulos";
import { ROTULO_DO_FORMATO } from "@/lib/blog/rotina";

afterEach(cleanup);

describe("rótulos dos slots novos", () => {
  const base = { publicadoEm: "2026-11-29T12:00:00-03:00", minutos: 8 };

  it("mostra Todo o Brasil, Alto desempenho e Dica rápida, e some no artigo comum", () => {
    const { rerender } = render(<DadosDoArtigo artigo={{ ...base, formato: "brasil" }} />);
    expect(screen.getByText(ROTULO_DO_FORMATO.brasil)).toBeInTheDocument();
    expect(screen.getByText("Todo o Brasil")).toBeInTheDocument();

    rerender(<DadosDoArtigo artigo={{ ...base, formato: "highend" }} />);
    expect(screen.getByText("Alto desempenho")).toBeInTheDocument();
    expect(screen.queryByText("Todo o Brasil")).toBeNull();

    rerender(<DadosDoArtigo artigo={{ ...base, formato: "dica" }} />);
    expect(screen.getByText("Dica rápida")).toBeInTheDocument();

    rerender(<DadosDoArtigo artigo={base} />);
    expect(screen.queryByText("Dica rápida")).toBeNull();
    expect(screen.queryByText("Todo o Brasil")).toBeNull();
    expect(screen.queryByText("Alto desempenho")).toBeNull();
  });
});
