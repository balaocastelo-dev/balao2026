import { describe, expect, it } from "vitest";
import { vendaDoProduto } from "@/lib/precos/faixas";

describe("reajuste de 66% na pronta entrega", () => {
  const origem = { pix: 100, cartao: 100, parcelas: 12 };
  it("não mexe em fonte que não é de fornecedor local", () => {
    expect(vendaDoProduto(origem, 50, { nome: "Mouse", categoria: "" }).price).toBe("150,00");
  });
  it("soma 66% depois da margem para fornecedor local", () => {
    const v = vendaDoProduto(origem, 50, { nome: "Mouse", categoria: "" }, true);
    expect(v.price).toBe("249,00");
    expect(v.price_card).toBe("R$ 249,00");
    expect(v.installment).toBe("12x de R$ 20,75");
  });
  it("é idempotente: recalcular dá o mesmo preço", () => {
    const a = vendaDoProduto(origem, 200, { nome: "Teclado", categoria: "" }, true);
    const b = vendaDoProduto(origem, 200, { nome: "Teclado", categoria: "" }, true);
    expect(a).toEqual(b);
    expect(a.price).toBe("498,00");
  });
});
