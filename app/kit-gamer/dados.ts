/**
 * Oferta do anúncio do Kit Gamer Completo.
 * Preço, parcelas e o link do WhatsApp saem daqui: a página, o JSON-LD
 * e o título usam os mesmos números. Não arredondar e não inventar peça.
 */

export const PRECO_A_VISTA = 1999;
export const PARCELAS = 12;
export const VALOR_DA_PARCELA = 199;

export const WHATSAPP =
  "https://wa.me/5519987510267?text=Ol%C3%A1!%20Vi%20a%20oferta%20do%20Kit%20Gamer%20Completo%20por%20R%24%201.999%20e%20quero%20garantir%20o%20meu%20hoje!";

export const LOJA = "Balão da Informática Anchieta";
export const ENDERECO = "Av. Anchieta, 789 – Cambuí, Campinas/SP";
export const CEP = "13015-101";
export const TELEFONE_LOJA = "(19) 3255-1661";
export const TELEFONE_WHATSAPP = "(19) 98751-0267";
/** Mesmo horário publicado em lib/config.ts. */
export const HORARIO = "Seg. a qui. 8h–18h · Sex. 8h–17h · Sáb. 8h–13h · Dom. fechado";
/** Texto que o site já publica (sobre-nos, seminovos, quiz). */
export const TEMPO_DE_CASA = "Loja física em Campinas há mais de 25 anos";
export const CNPJ = "34.397.947/0001-08";

export const INSTAGRAM = "https://www.instagram.com/balaoanchieta/";
export const INSTAGRAM_NOME = "@balaoanchieta";
export const YOUTUBE = "https://www.youtube.com/@balaodainformatica_anchieta";
export const YOUTUBE_NOME = "@balaodainformatica_anchieta";
export const GOOGLE_AVALIACOES = "https://g.page/r/CRDiroCe65RREAE/review";

const corpo = (valor: number) =>
  valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const PRECO_A_VISTA_FORMATADO = `R$ ${corpo(PRECO_A_VISTA)}`;
export const PARCELA_FORMATADA = `R$ ${corpo(VALOR_DA_PARCELA)}`;

export const MIDIA = "/images/kit-gamer";
export const VIDEOS_DIR = "/kit-gamer/videos";

export function reais(valor: number) {
  const numero = valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `R$ ${numero}`;
}

/** Máquinas que o Thiago confirmou montadas na loja. Não arredondar peça nem parcela. */
export type SetupOpcional = { valor: number; itens: string };

export type ModeloPronto = {
  id: string;
  nome: string;
  grupo: "gamer" | "office";
  specs: readonly string[];
  aVista: number;
  parcela: number;
  /** Só nos gamer: o desktop não inclui o setup. */
  setup?: SetupOpcional;
  /** Texto extra que não é spec de peça. */
  nota?: string;
};

const GABINETE_GAMER = "Gabinete aquário preto, com vidro e fans RGB";
const SISTEMA_GAMER = "Windows 11 Trial e Office 2019 Trial";
const SETUP_21 = "Monitor 21\", teclado e mouse gamer, headset gamer e mousepad";
const SETUP_FLASH = "Monitor 19\", teclado e mouse gamer, headset, cabo de rede, cabo de força e mousepad";

export const MODELOS: readonly ModeloPronto[] = [
  {
    id: "zyon",
    nome: "Desktop Gamer ZYON",
    grupo: "gamer",
    specs: ["Intel Core i5 3ª geração", "8GB DDR3", "SSD 240GB", "Placa de vídeo GT 730 4GB", GABINETE_GAMER, SISTEMA_GAMER],
    aVista: 1999,
    parcela: 199,
    setup: { valor: 999, itens: SETUP_21 },
  },
  {
    id: "noel",
    nome: "Desktop Gamer NOEL",
    grupo: "gamer",
    specs: ["Intel Core i5 6ª geração", "8GB DDR4", "SSD 128GB", GABINETE_GAMER, SISTEMA_GAMER],
    aVista: 2199,
    parcela: 219,
    setup: { valor: 999, itens: SETUP_21 },
  },
  {
    id: "flash",
    nome: "Desktop Gamer FLASH",
    grupo: "gamer",
    specs: ["Intel Core i5 3ª geração", "16GB de RAM", "SSD 120GB", "Placa de vídeo GTX 1050 4GB", GABINETE_GAMER, SISTEMA_GAMER],
    aVista: 2499,
    parcela: 249,
    setup: { valor: 799, itens: SETUP_FLASH },
  },
  {
    id: "kayn",
    nome: "Desktop Gamer KAYN",
    grupo: "gamer",
    specs: ["Intel Core i7 7ª geração", "8GB DDR4", "SSD SATA 480GB", "Placa de vídeo GTX 1050 Ti", GABINETE_GAMER, SISTEMA_GAMER],
    aVista: 3299,
    parcela: 329,
    setup: { valor: 999, itens: SETUP_21 },
  },
  {
    id: "saturno",
    nome: "Desktop Gamer SATURNO",
    grupo: "gamer",
    specs: ["Intel Core i5 6ª geração", "16GB DDR4", "SSD 240GB", "Placa de vídeo RX 550", GABINETE_GAMER, SISTEMA_GAMER],
    aVista: 3499,
    parcela: 349,
    setup: { valor: 999, itens: SETUP_21 },
  },
  {
    id: "yone",
    nome: "Desktop Gamer YONE",
    grupo: "gamer",
    specs: ["Intel Core i5 10ª geração", "16GB DDR4", "SSD 480GB", GABINETE_GAMER, SISTEMA_GAMER],
    aVista: 3999,
    parcela: 399,
    setup: { valor: 999, itens: SETUP_21 },
  },
  {
    id: "office-i5",
    nome: "Desktop Office Completo i5",
    grupo: "office",
    specs: [
      "Intel Core i5 3ª geração",
      "16GB DDR3",
      "SSD 480GB",
      "Fonte 200W",
      "Gabinete Office",
      "Monitor 21\"",
      "Kit teclado e mouse com fio",
      "Caixa de som",
    ],
    aVista: 2399,
    parcela: 239,
    nota: "Máquina promocional, com 12 meses de garantia. Monitor, teclado, mouse e caixa de som já estão no preço.",
  },
  {
    id: "office-i7",
    nome: "Desktop Office Completo i7",
    grupo: "office",
    specs: [
      "Intel Core i7 3ª geração",
      "16GB DDR3",
      "SSD 480GB",
      "Fonte 200W",
      "Gabinete Office",
      "Monitor 21\"",
      "Kit teclado e mouse com fio",
      "Caixa de som",
    ],
    aVista: 2999,
    parcela: 299,
    nota: "Máquina promocional, com 12 meses de garantia. Monitor, teclado, mouse e caixa de som já estão no preço.",
  },
];

export function linkDoModelo(nome: string, aVista: number, parcela: number) {
  const texto = `Olá! Quero o ${nome} à pronta entrega por ${reais(aVista)} à vista (ou 12x de ${reais(parcela)}). Pode separar o meu hoje?`;
  return `https://wa.me/5519987510267?text=${encodeURIComponent(texto)}`;
}

export function linkDoSetup(modelo: ModeloPronto) {
  const extra = modelo.setup?.valor ?? 0;
  const texto = `Olá! Quero o ${modelo.nome} por ${reais(modelo.aVista)} à vista, com o Setup Completo (+${reais(extra)}). Pode separar o meu hoje?`;
  return `https://wa.me/5519987510267?text=${encodeURIComponent(texto)}`;
}
