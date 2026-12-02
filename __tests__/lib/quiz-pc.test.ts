import { describe, expect, it } from "vitest";
import { candidatoDoProduto, selecionarCandidatosDoQuiz, type CandidatoDoQuiz } from "@/lib/quiz/catalogo";
import { PASSOS, PERGUNTAS, primeiroNome, progresso, rotuloDaResposta, valorNaFaixa, type RespostasDoQuiz } from "@/lib/quiz/fluxo";
import { linkDoWhatsApp, textoDoWhatsApp } from "@/lib/quiz/mensagem";
import { recomendar } from "@/lib/quiz/recomendar";
import type { Product } from "@/lib/utils";

function produto(parcial: Partial<Product> & Pick<Product, "name" | "price" | "category">): Product {
  return {
    id: parcial.id || parcial.name,
    image: "/foto.jpg",
    slug: "pc",
    availability: "Pronta entrega",
    ...parcial,
  };
}

function candidato(parcial: Partial<CandidatoDoQuiz> = {}): CandidatoDoQuiz {
  return {
    id: "1",
    nome: "PC de teste",
    titulo: "PC de teste",
    href: "/product/pc-de-teste",
    imagem: "/foto.jpg",
    valor: 5000,
    parcelas: null,
    notebook: false,
    gpu: false,
    vramGb: null,
    memoriaGb: 16,
    apple: false,
    nivelDeIA: null,
    processador: "Intel Core i5",
    placa: null,
    memoria: "16 GB",
    armazenamento: "SSD 512 GB",
    ...parcial,
  };
}

function respostas(parcial: Partial<RespostasDoQuiz> = {}): RespostasDoQuiz {
  return {
    uso: "jogos",
    formato: "desktop",
    detalhe: "fullhd",
    faixa: "4000-7000",
    perifericos: "ja-tem",
    prazo: "agora",
    onde: "campinas",
    pagamento: "pix",
    nome: "",
    ...parcial,
  };
}

describe("fluxo do quiz", () => {
  it("tem oito perguntas e três telas de confiança", () => {
    expect(PERGUNTAS).toHaveLength(8);
    expect(PASSOS.filter((p) => p.tipo === "pergunta")).toHaveLength(8);
    expect(PASSOS.filter((p) => p.tipo === "confianca")).toHaveLength(3);
    expect(progresso(0)).toBe(0);
    expect(progresso(PASSOS.length - 1)).toBe(1);
    expect(rotuloDaResposta("fullhd")).toBe("AAA em Full HD");
    expect(rotuloDaResposta("4000-7000")).toBe("R$ 4.000 a R$ 7.000");
  });

  it("guarda só o primeiro nome", () => {
    expect(primeiroNome("Ana Paula")).toBe("Ana");
    expect(primeiroNome(" joão ")).toBe("joão");
    expect(primeiroNome("maria@email.com")).toBe("maria");
    expect(primeiroNome("11999998888")).toBe("");
    expect(primeiroNome("")).toBe("");
  });
});

describe("catálogo do quiz", () => {
  it("separa PC com placa dedicada, escritório e notebook, e deixa o monitor de fora", () => {
    const lista = selecionarCandidatosDoQuiz([
      produto({
        id: "gamer",
        name: "PC Gamer Ryzen 5 5600, RTX 4060 8GB, 16gb",
        price: "5.499,00",
        category: "Computadores/PC/PC Gamer",
      }),
      produto({
        id: "office",
        name: "Computador Office Intel Core i5 16GB SSD 512GB",
        price: "2.200,00",
        category: "Computadores/PC/Computador Desktop",
      }),
      produto({
        id: "note",
        name: "Notebook Dell Intel Core i5 16GB SSD 512GB",
        price: "3.200,00",
        category: "Computadores/Notebooks",
      }),
      produto({
        id: "monitor",
        name: "Monitor Gamer 27 165Hz",
        price: "1.200,00",
        category: "Computadores/Monitores",
      }),
      produto({
        id: "esgotado",
        name: "PC Gamer Ryzen 7 RTX 4070 12GB 32GB",
        price: "8.000,00",
        category: "Computadores/PC/PC Gamer",
        availability: "Indisponível",
      }),
    ]);

    const gamer = lista.find((c) => c.id === "gamer");
    const office = lista.find((c) => c.id === "office");
    expect(gamer?.gpu).toBe(true);
    expect(gamer?.notebook).toBe(false);
    expect(office?.gpu).toBe(false);
    expect(lista.find((c) => c.id === "note")?.notebook).toBe(true);
    expect(lista.find((c) => c.id === "monitor")).toBeUndefined();
    expect(lista.find((c) => c.id === "esgotado")).toBeUndefined();
    expect(candidatoDoProduto(produto({ name: "Gabinete Gamer", price: "400,00", category: "Computadores/PC/PC Gamer" }))).toBeNull();
  });
});

describe("recomendação", () => {
  const gamer = candidato({
    id: "gamer",
    nome: "PC Gamer RTX 4060",
    titulo: "Ryzen 5 com RTX 4060",
    valor: 5499,
    gpu: true,
    vramGb: 8,
    placa: "GeForce RTX 4060, 8 GB",
  });
  const office = candidato({
    id: "office",
    nome: "PC Office i5",
    titulo: "Core i5",
    valor: 4500,
    gpu: false,
    placa: null,
  });

  it("em Full HD, prefere a placa mais nova que cabe na faixa", () => {
    const antiga = candidato({ id: "580", valor: 4522, gpu: true, vramGb: 8, placa: "Radeon RX 580, 8 GB", nome: "PC RX 580" });
    const nova = candidato({ id: "4060", valor: 6200, gpu: true, vramGb: 8, placa: "GeForce RTX 4060, 8 GB", nome: "PC RTX 4060" });
    expect(recomendar(respostas(), [antiga, nova]).produto?.id).toBe("4060");
  });

  it("para jogos, indica máquina com placa dedicada e o preço do catálogo", () => {
    const rec = recomendar(respostas(), [office, gamer]);
    expect(rec.produto?.id).toBe("gamer");
    expect(rec.preco).toContain("5.499");
    expect(rec.foraDaFaixa).toBe(false);
    expect(rec.pontos.some((p) => /4060|dedicada/i.test(p))).toBe(true);
  });

  it("sem placa dedicada no recorte, descreve o perfil e não inventa preço", () => {
    const rec = recomendar(respostas({ faixa: "ate-2500" }), [office]);
    expect(rec.produto).toBeNull();
    expect(rec.preco).toBeNull();
    expect(rec.resumo.toLowerCase()).toContain("placa de vídeo dedicada");
    expect(rec.pontos.join(" ")).not.toMatch(/R\$\s*\d/);
  });

  it("não empurra uma máquina muito acima da faixa", () => {
    const cara = candidato({ id: "cara", valor: 15000, gpu: true, vramGb: 16, placa: "RTX 4080" });
    const rec = recomendar(respostas({ faixa: "ate-2500" }), [cara]);
    expect(rec.produto).toBeNull();
    expect(rec.preco).toBeNull();
  });

  it("aceita a mais próxima quando a diferença cabe na folga", () => {
    const perto = candidato({ id: "perto", valor: 3200, gpu: true, vramGb: 8, placa: "RTX 4060" });
    const rec = recomendar(respostas({ faixa: "ate-2500", detalhe: "esports" }), [perto]);
    expect(rec.produto?.id).toBe("perto");
    expect(rec.foraDaFaixa).toBe(true);
    expect(rec.preco).toContain("3.200");
  });

  it("IA pesada só entra com o critério da página de IA local", () => {
    const comum = candidato({ id: "comum", gpu: true, vramGb: 8, valor: 8000, nivelDeIA: null });
    const ia = candidato({ id: "ia", gpu: true, vramGb: 12, memoriaGb: 32, valor: 11000, nivelDeIA: "vram-12", titulo: "RTX 12 GB" });
    const sem = recomendar(respostas({ uso: "ia", detalhe: "modelos-pesados", faixa: "7000-12000" }), [comum]);
    expect(sem.produto).toBeNull();
    const com = recomendar(respostas({ uso: "ia", detalhe: "modelos-pesados", faixa: "7000-12000" }), [comum, ia]);
    expect(com.produto?.id).toBe("ia");
  });

  it("estudo leve pode ser um PC sem placa dedicada, dentro da faixa", () => {
    const rec = recomendar(
      respostas({ uso: "estudo", detalhe: "aulas", formato: "notebook", faixa: "2500-4000" }),
      [gamer, candidato({ id: "note", notebook: true, valor: 3200, gpu: false, titulo: "Notebook i5" })]
    );
    expect(rec.produto?.id).toBe("note");
  });
});

describe("mensagem do WhatsApp", () => {
  it("leva as respostas, o preço real e o link da loja", () => {
    const rec = recomendar(respostas({ nome: "Ana" }), [
      candidato({ id: "gamer", nome: "PC Gamer RTX 4060", titulo: "Ryzen 5 com RTX 4060", valor: 5499, gpu: true, vramGb: 8, placa: "RTX 4060" }),
    ]);
    const texto = textoDoWhatsApp(respostas({ nome: "Ana" }), rec);
    expect(texto).toContain("Meu nome: Ana");
    expect(texto).toContain("Uso: Jogos");
    expect(texto).toContain("AAA em Full HD");
    expect(texto).toContain("R$ 4.000 a R$ 7.000");
    expect(texto).toContain("5.499");
    expect(texto).toContain("https://www.balao.info/product/pc-de-teste");
    expect(texto).not.toContain("@");

    const href = linkDoWhatsApp(texto);
    expect(href.startsWith("https://wa.me/5519987510267?")).toBe(true);
    const mensagem = decodeURIComponent(new URL(href).searchParams.get("text") || "");
    expect(mensagem).toContain("Uso: Jogos");
    expect(mensagem).toContain("(vim pelo site: Quiz de PC)");
  });

  it("sem produto, avisa que o preço sai no WhatsApp", () => {
    const rec = recomendar(respostas({ faixa: "ate-2500" }), []);
    const texto = textoDoWhatsApp(respostas({ faixa: "ate-2500", onde: "outra" }), rec);
    expect(texto).toContain("Sem preço fechado");
    expect(texto).toContain("envio para a minha cidade");
    expect(texto).not.toMatch(/Preço no site/);
  });

  it("respeita as faixas de preço", () => {
    expect(valorNaFaixa(2500, "ate-2500")).toBe(true);
    expect(valorNaFaixa(2500, "2500-4000")).toBe(false);
    expect(valorNaFaixa(12000, "7000-12000")).toBe(true);
    expect(valorNaFaixa(12001, "acima-12000")).toBe(true);
  });
});
