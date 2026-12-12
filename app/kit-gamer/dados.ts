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
