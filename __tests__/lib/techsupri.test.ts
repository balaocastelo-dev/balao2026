import { describe, it, expect } from "vitest";
import { lerRegra, margemDoProduto, margemPelaRegra, REGRA_TECHSUPRI, descreverRegra } from "@/lib/precos/margem";
import {
  categoriaDoTechsupri,
  disponivelNoKyte,
  marcaDoTechsupri,
  nomeDoTechsupri,
  paraItemTechsupri,
  precoDoKyte,
  produtoDaPaginaKyte,
  produtosDaCaptura,
} from "@/lib/precos/techsupri";
import { montarProduto, type RegrasDaFonte } from "@/lib/precos/produto";
import { semelhanca, modelosDoNome, termoDeBusca } from "@/lib/precos/fotos";
import { ehCartuchoCompativel } from "@/lib/precos/techsupri";

const m = (nome: string, preco: number, categoria = "Informática/Acessórios") =>
  margemPelaRegra(REGRA_TECHSUPRI, { nome, categoria, preco });

describe("margem escalonada", () => {
  it("barato leva a máxima, caro leva a mínima", () => {
    expect(m("Cabo USB-C 1m", 12)).toBe(150);
    expect(m("Cabo USB-C 1m", 20)).toBe(150);
    expect(m("Roteador AX3000", 400)).toBe(66);
    expect(m("Roteador AX3000", 900)).toBe(66);
  });

  it("cai em escala logarítmica entre os dois preços", () => {
    const a = m("Mouse", 40);
    const b = m("Mouse", 100);
    const c = m("Mouse", 200);
    expect(a).toBeLessThan(150);
    expect(a).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(c);
    expect(c).toBeGreaterThan(66);
    // Ponto médio geométrico (√(20·400) ≈ 89,4) fica no meio da faixa.
    expect(m("Mouse", Math.sqrt(20 * 400))).toBeCloseTo(108, 0);
  });

  it("notebook, cartucho, tinta e celular ficam sempre na mínima", () => {
    expect(m("Cartucho HP 664 Preto", 30)).toBe(66);
    expect(m("Kit Cartucho HP 667", 25)).toBe(66);
    expect(m("Tinta Epson T544 Ciano", 40)).toBe(66);
    expect(m("Smartphone Xiaomi Redmi 14C", 900)).toBe(66);
    expect(m("Qualquer coisa", 10, "Celular & Smartphone/Smartphones")).toBe(66);
  });

  it("toner tem margem própria de 300%, em qualquer preço", () => {
    expect(m("Toner Compatível CF258A", 15)).toBe(300);
    expect(m("Toner Evolut Compatível Lexmark X264 9K", 65)).toBe(300);
    expect(m("Qualquer coisa", 10, "Impressão/Toners")).toBe(300);
    expect(m("Fotocondutor Brother DR3440", 120)).toBe(66);
    expect(lerRegra(JSON.parse(JSON.stringify(REGRA_TECHSUPRI)))?.especiais).toEqual([{ palavras: ["toner"], margem: 300 }]);
    expect(descreverRegra(REGRA_TECHSUPRI)).toContain("toner: 300%");
  });

  it("acessório de notebook ou celular segue como acessório", () => {
    expect(m("Fonte para Notebook Dell 65W", 30, "Energia/Fontes para Notebook")).toBeGreaterThan(120);
    expect(m("Capa para Celular", 15, "Celular & Smartphone/Acessórios para Smartphones")).toBe(150);
    expect(m("Relógio Amazfit", 300, "Celular & Smartphone/Wearables")).toBeGreaterThan(66);
  });

  it("fonte sem regra usa a margem única", () => {
    expect(margemDoProduto({ margem: 33 }, { nome: "x", categoria: "y", preco: 10 })).toBe(33);
    expect(margemDoProduto({ margem: 33, regra_margem: REGRA_TECHSUPRI }, { nome: "Cabo", categoria: "", preco: 10 })).toBe(150);
  });

  it("lê a regra gravada como texto e recusa lixo", () => {
    expect(lerRegra(JSON.stringify(REGRA_TECHSUPRI))).toEqual(REGRA_TECHSUPRI);
    expect(lerRegra("não é json")).toBeNull();
    expect(lerRegra({ tipo: "outra" })).toBeNull();
    expect(descreverRegra(REGRA_TECHSUPRI)).toContain("150%");
  });
});

describe("TechSupri", () => {
  it("preço: promoção vigente vence, custo nunca entra", () => {
    expect(precoDoKyte({ salePrice: 100, salePromotionalPrice: 80 })).toBe(80);
    expect(precoDoKyte({ salePrice: 100, salePromotionalPrice: 0 })).toBe(100);
    expect(precoDoKyte({ salePrice: 100, salePromotionalPrice: 120 })).toBe(100);
    expect(precoDoKyte({ salePrice: null })).toBe(0);
  });

  it("disponibilidade", () => {
    expect(disponivelNoKyte({ id: "1", name: "a" })).toBe(true);
    expect(disponivelNoKyte({ id: "1", name: "a", active: false })).toBe(false);
    expect(disponivelNoKyte({ id: "1", name: "a", showOnCatalog: false })).toBe(false);
    expect(disponivelNoKyte({ id: "1", name: "a", stockActive: true, stock: { current: 0 } })).toBe(false);
    expect(disponivelNoKyte({ id: "1", name: "a", stockActive: true, stock: { current: 3 } })).toBe(true);
    expect(disponivelNoKyte({ id: "1", name: "a", stockActive: false, stock: { current: 0 } })).toBe(true);
    expect(disponivelNoKyte({ id: "1", name: "a", stockStatus: "OUT_OF_STOCK" })).toBe(false);
  });

  it("categoria pelo nome, depois pela categoria da Kyte", () => {
    expect(categoriaDoTechsupri("Toner Compatível HP CF258A", "Toner HP Compatível")).toBe("Impressão/Toners");
    expect(categoriaDoTechsupri("Cartucho HP 664 Preto Original", "Cartucho HP Original")).toBe("Impressão/Cartuchos");
    expect(categoriaDoTechsupri("Garrafa de Tinta Epson T544", "Tinta Epson Original")).toBe("Impressão/Tintas");
    expect(categoriaDoTechsupri("Roteador TP Link AX1500 AX12", "TP-Link")).toBe("Conectividade/Dispositivo de Rede");
    expect(categoriaDoTechsupri("Fone de Ouvido JBL Tune 520BT", "JBL")).toBe("Áudio/Fone de Ouvido");
    expect(categoriaDoTechsupri("Caixa de Som JBL Flip 6", "JBL")).toBe("Áudio/Caixa de Som");
    expect(categoriaDoTechsupri("Headset Gamer Onikuma K10", "Onikuma")).toBe("Áudio/Headset");
    expect(categoriaDoTechsupri("Controle DualSense PS5", "Acessório PlayStation")).toBe("Games/Playstation");
    expect(categoriaDoTechsupri("Pen Drive Sandisk 64GB", "Sandisk")).toBe("Armazenamento/Pen Drive");
    expect(categoriaDoTechsupri("Pilha Alcalina AA Duracell", "Pilhas/Bateria")).toBe("Energia/Pilhas e Baterias");
    expect(categoriaDoTechsupri("Fonte para Notebook Dell 19V", "Fonte Notebook")).toBe("Energia/Fontes para Notebook");
    expect(categoriaDoTechsupri("Mouse sem fio Logitech M170", "Logitech")).toBe("Periféricos/Mouses");
    expect(categoriaDoTechsupri("Echo Dot 5ª geração", "Amazon")).toBe("Áudio/Assistente Virtual");
    expect(categoriaDoTechsupri("Produto misterioso", "Jogos")).toBe("Games/Jogos");
    expect(categoriaDoTechsupri("Produto misterioso", null)).toBe("Informática/Acessórios");
  });

  it("marca e nome", () => {
    expect(marcaDoTechsupri("Roteador TP-Link AX1500")).toBe("TP-Link");
    expect(marcaDoTechsupri("ROTEADOR TP LINK AX12")).toBeNull();
    expect(marcaDoTechsupri("Fone JBL Tune")).toBe("JBL");
    expect(nomeDoTechsupri("FONE BLUETOOTH JBL TUNE 520BT")).toBe("Fone Bluetooth JBL Tune 520BT");
    expect(nomeDoTechsupri("Roteador TP Link AX12")).toBe("Roteador TP Link AX12");
  });

  it("item: id com prefixo, sem foto da Kyte, pronta entrega no produto", () => {
    const item = paraItemTechsupri({
      id: "1731590851913-X5mQX",
      name: "Cabo HDMI 2m",
      salePrice: 15,
      foto: "https://images-cdn.kyte.site/x.jpg",
      fotos: ["https://images-cdn.kyte.site/x.jpg", "https://images.kabum.com.br/p/1.jpg"],
    })!;
    expect(item.codigo).toBe("ts-1731590851913-X5mQX");
    expect(item.foto).toBe("https://images.kabum.com.br/p/1.jpg");
    expect(item.fotos).toEqual(["https://images.kabum.com.br/p/1.jpg"]);
    expect(item.categoria).toBe("Informática/Cabos e Adaptadores");

    const fonte: RegrasDaFonte = {
      id: "ts", nome: "TechSupri", so_loja: true, margem: 66, preco_min: null, preco_max: null, trilha: null,
      categoria_destino: null, regra_margem: REGRA_TECHSUPRI, fornecedor: "TechSupri", pronta_entrega: true,
    };
    const p = montarProduto(item, fonte);
    expect(p.availability).toBe("Pronta entrega");
    expect(p.supplier).toBe("TechSupri");
    expect(p.venda.pix).toBe(62.25); // 15 + 150%, depois + 66% da pronta entrega (17/12)
    expect(p.category).toBe("Informática/Cabos e Adaptadores");
  });

  it("tira o produto do payload RSC da página da Kyte", () => {
    const produto = { _id: "1-X", id: "1-X", name: 'Roteador "AX12"', salePrice: 180, category: { name: "TP-Link" } };
    const pedaco = `1c:["$","$L1c",null,{"product":${JSON.stringify(produto)}}]`;
    const html = `<script>self.__next_f.push([1,${JSON.stringify(pedaco)}])</script>`;
    expect(produtoDaPaginaKyte(html)).toEqual(produto);
    expect(produtoDaPaginaKyte("<html></html>")).toBeNull();
  });
});


describe("foto pela KaBuM!", () => {
  it("modelo precisa bater", () => {
    expect(modelosDoNome("Roteador TP Link AX1500 AX12")).toEqual(["ax1500", "ax12"]);
    expect(semelhanca("Roteador TP Link AX1500 AX12", "Roteador Tp-Link Gigabit Ex141, Wi-Fi 6, Dual Band - AX1500")).toBe(0);
    expect(semelhanca("Cartucho HP 664 Preto", "Cartucho De Tinta Hp 664 F6v29ab Preto")).toBeGreaterThan(0.55);
    expect(semelhanca("Caixa de Som JBL Flip 6", "Caixa De Som JBL Flip 5, Bluetooth")).toBe(0);
  });

  it("cor, kit e acessório no lugar do produto são recusados", () => {
    expect(semelhanca("Mouse Sem Fio Logitech M170 Vermelho", "Mouse Wireless Logitech M170 Preto")).toBe(0);
    expect(semelhanca("Cartucho Compatível HP 933XL Azul", "Cartucho Compatível HP 933XL Ciano")).toBeGreaterThan(0);
    expect(semelhanca("Pilha Recarregável AA C/4 Mox", "Carregador Com 4 Pilha Recarregável 2600mah Aa Mox")).toBe(0);
    expect(semelhanca("Kit Cartucho HP 667", "Kit Cartucho HP 667 Preto e Colorido")).toBeGreaterThan(0);
  });

  it("compatível nunca leva foto do original (caso do HP 932XL, 11/10)", () => {
    expect(semelhanca("Cartucho Compatível HP 932XL Preto 50ML", "Cartucho de Tinta Hp 932xl Cn053al Preto")).toBe(0);
    expect(semelhanca("Toner Compatível Hp 105A/107A 1K Evolut", "Toner Original Hp W1105a 105a 107a")).toBe(0);
    expect(semelhanca("Controle Ps4 Compativel Preto", "Controle Sony Dualshock 4, Playstation 4, Sem Fio, Preto - PS4")).toBe(0);
    // 12/10: a marca do compatível (Evolut) também tem de estar no anúncio da foto.
    expect(semelhanca("Toner Evolut Compativel Hp CB541A/CE321A/CF211A Azul 1.8K", "Cart. Toner Comp. C/ Cb541a/ce321a/cf211a Cyan")).toBe(0);
    expect(semelhanca("Toner Evolut Compativel Hp CB541A/CE321A/CF211A Azul 1.8K", "Toner Compatível Evolut HP Cb541a/ce321a/cf211a Cyan")).toBeGreaterThan(0);
    // e o original não leva foto de compatível
    expect(semelhanca("Cartucho HP 664 Preto Original", "Cartucho Compatível HP 664 Preto")).toBe(0);
    // compatível não diz que é da marca da impressora
    expect(marcaDoTechsupri("Cartucho Compatível HP 932XL Preto 50ML")).toBeNull();
    expect(marcaDoTechsupri("Cartucho HP 664 Preto Original")).toBe("HP");
  });

  it("cartucho e toner: só a foto exata (normal x XL, A x X, cor, kit, marca) — pedido de 11/10", () => {
    const ok = (a: string, b: string) => semelhanca(a, b) > 0.55;
    expect(ok("Cartucho Hp 667AL Preto Original", "Cartucho De Tinta Hp 667xl Preto (3ym81ab)")).toBe(false);
    expect(ok("Cartucho Hp 667AL Preto Original", "Cartucho de Tinta HP 667 Preto 3YM79AB")).toBe(true);
    expect(ok("Cartucho Hp 667xl Preto Original", "Cartucho Hp 667xl - Preto -")).toBe(true);
    expect(ok("Cartucho Hp 98al Preto Original", "Cartucho HP 664XL, Jato De Tinta, 8.5ml, Preto - F6V31AB")).toBe(false);
    expect(ok("Tinta Epson 673 Preto Original", "Tinta Epson 673 Ecotank T673320al Magenta")).toBe(false);
    expect(ok("Tinta Epson 673 Magenta Light Original", "Tinta Epson 673 Ecotank T673320al Magenta")).toBe(false);
    expect(ok("Tinta Epson 664 Azul Original", "Tinta P/ Impressora Epson 664 4 Litros Cores Black, Ciano, Magenta E Y")).toBe(false);
    expect(ok("Cartucho Hp 22XL Color 11ml", "Cartucho De Tinta Compatível Hp 22xl Color - Ollix 14ml")).toBe(false);
    expect(ok("Refil De Tinta Epson 544 Preto", "Refil De Tinta P/ Impressora Epson T504/544 100ml Preto Multi - Rf027")).toBe(false);
    expect(ok("Cartucho Epson T1942 Azul 3ml", "Cartucho De Tinta Epson T194220 T194 Ciano")).toBe(true);
    expect(ok("Toner Compatível Hp Cf401X Azul 2.3K Evolut", "Toner Cf401a Ciano 201a Compatível M252")).toBe(false);
    expect(ok("Toner Compatível Hp Cf382A/Ce412A/Cc532 Amarelo 2.8K", "Toner Compatível HP CF412A Amarelo")).toBe(false);
    expect(ok("Toner Evolut Compativel Hp CF230X Preto 3.5K", "Toner Compatível HP W2300X 230X Preto 7.5K")).toBe(false);
    expect(ok("Toner Compatível Brother TN2370/TN660 2.6K Evolut", "3x Toner Para Brother Compativel Tn2370 Tn2340")).toBe(false);
    expect(ok("Toner Compatível Hp Cf381A/Ce411A/Cc531 Azul 2.8K Evolut", "Toner Compatível Evolut HP CF381A 312A Ciano")).toBe(true);
    expect(ok("Toner Compatível Hp Cf381A/Ce411A/Cc531 Azul 2.8K Evolut", "Toner Compatível HP CF381A 312A Ciano")).toBe(false);
  });

  it("cartucho de tinta compatível não é vendido; toner compatível continua", () => {
    expect(ehCartuchoCompativel("Cartucho Compatível HP 932XL Preto 50ML")).toBe(true);
    expect(ehCartuchoCompativel("Cartucho Compatível Epson T1351 Preto 14,5ML")).toBe(true);
    expect(ehCartuchoCompativel("Cartucho Hp 667AL Preto Original")).toBe(false);
    expect(ehCartuchoCompativel("Toner Compatível Hp CF230A 1.6K Evolut")).toBe(false);
    expect(ehCartuchoCompativel("Controle Ps4 Compativel Preto")).toBe(false);
  });

  it("sem código de modelo não há foto automática (auditoria de 12/10)", () => {
    expect(semelhanca("Pen Drive Sandisk 64GB Cruzer Blade", "Pen Drive Sandisk 64gb Usb C/lightning")).toBe(0);
    expect(semelhanca("Pen Drive Sandisk 64GB Cruzer Blade", "Pen Drive 64gb Sandisk Cruzer Blade Z50")).toBe(0);
    expect(semelhanca("Cabo de Rede Cat5 Exbom 2 Metros", "Cabo De Rede Furukawa Sohoplus Cat5 Branco 24awg 305 Metros")).toBe(0);
  });

  it("termo de busca", () => {
    expect(termoDeBusca("Caixa de Som JBL Flip 6")).toBe("caixa-som-jbl-flip-6");
  });
});

describe("foto: com fio x sem fio", () => {
  it("não troca um pelo outro", () => {
    expect(semelhanca("Controle Ps2 7&Z Com Fio", "Controle Ps2 Joystick Sem Fio Analógico")).toBe(0);
    expect(semelhanca("Headset com fio Logitech H390", "Headset Logitech H390, USB")).toBeGreaterThan(0);
  });
});


describe("captura em texto", () => {
  it("lê as linhas do navegador e ignora lixo", () => {
    const p = produtosDaCaptura("1640857761165|Duplicador HDMI|5||Informática/Acessórios|\nlixo\n1640808671408|Fone JBL|55|49|JBL|X\n");
    expect(p).toHaveLength(2);
    expect(p[0]).toMatchObject({ id: "1640857761165-X5mQX", name: "Duplicador HDMI", salePrice: 5, active: true });
    expect(p[1]).toMatchObject({ salePromotionalPrice: 49, active: false, category: { name: "JBL" } });
  });
});
