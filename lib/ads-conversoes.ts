// Rótulos públicos da conta 1469182096 (AW-304683664).
// Ficam no HTML de qualquer jeito. A env só substitui se estiver preenchida.
// Não disparar a conversão "Compra".

export const CONTA_DE_ANUNCIOS = "AW-304683664";
export const CONTA_DE_ANUNCIOS_ANTIGA = "AW-18292094494";

const PADRAO = {
  whatsapp: "AW-304683664/IHB4CNOAu8QaEJC1pJEB",
  ligacao: "AW-304683664/f05gCIDz9OEaEJC1pJEB",
  rota: "AW-304683664/RHRLCNCAu8QaEJC1pJEB",
} as const;

const ENV = {
  whatsapp: "NEXT_PUBLIC_ADS_SEND_TO_WHATSAPP",
  ligacao: "NEXT_PUBLIC_ADS_SEND_TO_LIGACAO",
  rota: "NEXT_PUBLIC_ADS_SEND_TO_ROTA",
} as const;

export type ConversaoDeAnuncio = keyof typeof PADRAO;

export function sendToDaConversao(
  tipo: ConversaoDeAnuncio,
  env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {}
) {
  const valor = env[ENV[tipo]]?.trim();
  return valor || PADRAO[tipo];
}

export function eventoDeConversao(
  tipo: ConversaoDeAnuncio,
  env?: Record<string, string | undefined>
): { send_to: string; transport_type: "beacon"; value?: number; currency?: "BRL" } {
  const send_to = sendToDaConversao(tipo, env);
  if (tipo === "ligacao") return { send_to, transport_type: "beacon", value: 1.0, currency: "BRL" };
  return { send_to, transport_type: "beacon" };
}

export function ehLinkDeWhatsApp(href: string) {
  const texto = href.toLowerCase();
  return texto.includes("wa.me") || texto.includes("api.whatsapp.com");
}

export function ehLinkDeMapa(href: string) {
  try {
    const url = new URL(href, "https://www.balao.info");
    const host = url.hostname.toLowerCase();
    if (host === "maps.app.goo.gl") return true;
    if (host === "maps.google.com" || host.endsWith(".maps.google.com")) return true;
    if (host === "google.com" || host.endsWith(".google.com")) return url.pathname.startsWith("/maps");
    return false;
  } catch {
    return false;
  }
}

/** Quais conversões o clique dispara. Não inclui Compra. Não segura o link. */
export function conversoesDoClique(href: string): ConversaoDeAnuncio[] {
  const texto = href.trim();
  const lista: ConversaoDeAnuncio[] = [];
  if (ehLinkDeWhatsApp(texto)) lista.push("whatsapp");
  if (texto.toLowerCase().startsWith("tel:")) lista.push("ligacao");
  if (ehLinkDeMapa(texto)) lista.push("rota");
  return lista;
}
