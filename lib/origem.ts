// Origem da visita. Funções puras: o navegador e o servidor usam a mesma regra.
// O gclid não aparece em log nem em tela. Falha de storage não pode quebrar a página.

export const TIPOS_DE_ORIGEM = [
  "google_ads",
  "google_organico",
  "direto",
  "instagram",
  "facebook",
  "whatsapp",
  "youtube",
  "email",
  "outros_sites",
  "interno",
] as const;

export type TipoDeOrigem = (typeof TIPOS_DE_ORIGEM)[number];

export type ClickId = { tipo: "gclid" | "gbraid" | "wbraid"; valor: string };

export type Utm = {
  source?: string;
  medium?: string;
  campaign?: string;
  term?: string;
  content?: string;
};

export type OrigemSessao = {
  tipo: TipoDeOrigem;
  detalhe: string | null;
  utm: Utm;
  clickId?: ClickId;
  landing: string;
};

export type SessaoGuardada = {
  id: string;
  origem: OrigemSessao;
  ultimoHit: number;
};

export const SESSAO_MS = 30 * 60 * 1000;
export const CHAVE_SESSAO = "balao_sessao";
export const CHAVE_PRIMEIRO_TOQUE = "balao_primeiro_toque";

const ROTULO: Record<TipoDeOrigem, string> = {
  google_ads: "Google (anúncio)",
  google_organico: "Google (busca normal)",
  direto: "Direto",
  instagram: "Instagram",
  facebook: "Facebook",
  whatsapp: "WhatsApp",
  youtube: "YouTube",
  email: "E-mail",
  outros_sites: "Outros sites",
  interno: "Interno",
};

export function rotuloDaOrigem(tipo: string | null | undefined) {
  if (tipo && tipo in ROTULO) return ROTULO[tipo as TipoDeOrigem];
  return "Sem origem registrada";
}

export function tipoDeOrigem(valor: unknown): TipoDeOrigem | null {
  return typeof valor === "string" && (TIPOS_DE_ORIGEM as readonly string[]).includes(valor) ? (valor as TipoDeOrigem) : null;
}

function cortar(valor: string, max: number) {
  const limpo = valor.replace(/\s+/g, " ").trim();
  return limpo ? limpo.slice(0, max) : "";
}

function hostDe(url: string) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function parametros(search: string) {
  const texto = search.startsWith("?") ? search.slice(1) : search;
  return new URLSearchParams(texto);
}

function utmDe(params: URLSearchParams): Utm {
  const ler = (nome: string, max: number) => {
    const valor = cortar(params.get(nome) || "", max);
    return valor || undefined;
  };
  return {
    source: ler("utm_source", 80),
    medium: ler("utm_medium", 80),
    campaign: ler("utm_campaign", 80),
    term: ler("utm_term", 120),
    content: ler("utm_content", 80),
  };
}

function clickIdDe(params: URLSearchParams): ClickId | undefined {
  for (const tipo of ["gclid", "gbraid", "wbraid"] as const) {
    const valor = (params.get(tipo) || "").trim();
    if (/^[A-Za-z0-9_-]{1,120}$/.test(valor)) return { tipo, valor };
  }
  return undefined;
}

function utmGooglePago(utm: Utm) {
  const meio = (utm.medium || "").toLowerCase();
  const fonte = (utm.source || "").toLowerCase();
  return fonte === "google" && ["cpc", "ppc", "paid", "paidsearch"].includes(meio);
}

function fonteCurta(utm: Utm) {
  return (utm.source || "").toLowerCase();
}

function hostEh(host: string, marcas: string[]) {
  return marcas.some((marca) => host === marca || host.endsWith(`.${marca}`));
}

export function classificarOrigem(input: { search: string; referrer: string; host: string; landing?: string }): OrigemSessao {
  const params = parametros(input.search || "");
  const utm = utmDe(params);
  const clickId = clickIdDe(params);
  const landing = (input.landing || "/").startsWith("/") ? (input.landing || "/").slice(0, 512) : "/";
  const referrer = input.referrer || "";
  const hostReferrer = hostDe(referrer);
  const hostNosso = (input.host || "").toLowerCase().replace(/^www\./, "").split(":")[0] || "";
  const detalheUtm = utm.source || null;

  const base = (tipo: TipoDeOrigem, detalhe: string | null): OrigemSessao => ({
    tipo,
    detalhe,
    utm,
    ...(clickId ? { clickId } : {}),
    landing,
  });

  if (clickId || utmGooglePago(utm)) return base("google_ads", detalheUtm || clickId?.tipo || null);

  const fonte = fonteCurta(utm);
  if (["instagram", "ig"].includes(fonte) || hostEh(hostReferrer, ["instagram.com", "l.instagram.com"])) {
    return base("instagram", hostReferrer || detalheUtm);
  }
  if (["facebook", "fb"].includes(fonte) || hostEh(hostReferrer, ["facebook.com", "fb.com", "l.facebook.com", "m.facebook.com"])) {
    return base("facebook", hostReferrer || detalheUtm);
  }
  if (fonte === "whatsapp" || hostEh(hostReferrer, ["wa.me", "whatsapp.com", "web.whatsapp.com"])) {
    return base("whatsapp", hostReferrer || detalheUtm);
  }
  if (fonte === "youtube" || hostEh(hostReferrer, ["youtube.com", "youtu.be"])) return base("youtube", hostReferrer || detalheUtm);
  if ((utm.medium || "").toLowerCase() === "email") return base("email", detalheUtm);

  if (hostReferrer.includes("google.") || hostReferrer.includes("googlequicksearchbox") || referrer.includes("googlequicksearchbox")) {
    const maps =
      (utm.source || "").toLowerCase() === "gbp" ||
      (utm.source || "").toLowerCase() === "maps" ||
      hostReferrer.startsWith("maps.google");
    return base("google_organico", maps ? "maps" : hostReferrer || "google");
  }

  if (!referrer.trim()) return base("direto", null);
  if (hostNosso && (hostReferrer === hostNosso || hostReferrer.endsWith(`.${hostNosso}`))) return base("interno", hostReferrer);
  return base("outros_sites", hostReferrer || null);
}

function utmMudou(anterior: Utm, proxima: Utm) {
  const campos = ["source", "medium", "campaign"] as const;
  return campos.some((campo) => {
    const novo = proxima[campo];
    return Boolean(novo) && novo !== anterior[campo];
  });
}

export function atualizarSessao(
  guardada: SessaoGuardada | null,
  agora: number,
  sinais: { search: string; referrer: string; host: string; landing?: string },
  novoId: () => string
): { sessao: SessaoGuardada; nova: boolean } {
  const classificada = classificarOrigem(sinais);
  const dentro = Boolean(guardada) && agora - (guardada?.ultimoHit || 0) <= SESSAO_MS;
  const clickNovo = Boolean(classificada.clickId && classificada.clickId.valor !== guardada?.origem.clickId?.valor);
  const utmNovo = Boolean(guardada && utmMudou(guardada.origem.utm, classificada.utm));

  if (guardada && dentro && !clickNovo && !utmNovo) {
    return { sessao: { ...guardada, ultimoHit: agora }, nova: false };
  }

  const origem = classificada.tipo === "interno" ? { ...classificada, tipo: "direto" as const, detalhe: null } : classificada;
  return {
    sessao: { id: novoId(), origem, ultimoHit: agora },
    nova: true,
  };
}

export type MemoriaCurta = { getItem(chave: string): string | null; setItem(chave: string, valor: string): void };

export function lerSessaoNoNavegador(
  memoria: MemoriaCurta | null,
  agora: number,
  sinais: { search: string; referrer: string; host: string; landing?: string },
  novoId: () => string
) {
  let guardada: SessaoGuardada | null = null;
  if (memoria) {
    try {
      const bruto = memoria.getItem(CHAVE_SESSAO);
      if (bruto) {
        const json = JSON.parse(bruto) as SessaoGuardada;
        if (json && typeof json.id === "string" && json.origem && typeof json.ultimoHit === "number") guardada = json;
      }
    } catch {
      guardada = null;
    }
  }
  const resultado = atualizarSessao(guardada, agora, sinais, novoId);
  if (memoria) {
    try {
      memoria.setItem(CHAVE_SESSAO, JSON.stringify(resultado.sessao));
      if (resultado.nova && !memoria.getItem(CHAVE_PRIMEIRO_TOQUE)) {
        memoria.setItem(CHAVE_PRIMEIRO_TOQUE, JSON.stringify({ tipo: resultado.sessao.origem.tipo, em: agora }));
      }
    } catch {
      // Storage cheio ou bloqueado: a visita segue, sem origem guardada.
    }
  }
  return resultado;
}

const CLICK_TIPOS = new Set(["gclid", "gbraid", "wbraid"]);

/** O servidor não confia no corpo: corta, valida e descarta gclid inválido. */
export function origemParaGravar(bruto: unknown) {
  const obj = bruto && typeof bruto === "object" ? (bruto as Record<string, unknown>) : {};
  const tipo = tipoDeOrigem(obj.tipo);
  const utmBruto = obj.utm && typeof obj.utm === "object" ? (obj.utm as Record<string, unknown>) : {};
  const clickBruto = obj.clickId && typeof obj.clickId === "object" ? (obj.clickId as Record<string, unknown>) : {};
  const clickTipo = typeof clickBruto.tipo === "string" ? clickBruto.tipo : "";
  const clickValor = typeof clickBruto.valor === "string" ? clickBruto.valor.trim() : "";
  const clickOk = CLICK_TIPOS.has(clickTipo) && /^[A-Za-z0-9_-]{1,120}$/.test(clickValor);
  const texto = (valor: unknown, max: number) => (typeof valor === "string" ? valor.replace(/\s+/g, " ").trim().slice(0, max) : "");
  return {
    tipo,
    detalhe: texto(obj.detalhe, 120) || null,
    utmSource: texto(utmBruto.source, 80) || null,
    utmMedium: texto(utmBruto.medium, 80) || null,
    utmCampaign: texto(utmBruto.campaign, 80) || null,
    utmTerm: texto(utmBruto.term, 120) || null,
    utmContent: texto(utmBruto.content, 80) || null,
    gclid: clickOk && clickTipo === "gclid" ? clickValor : null,
    clickIdTipo: clickOk ? clickTipo : null,
    landing: typeof obj.landing === "string" && obj.landing.startsWith("/") ? obj.landing.slice(0, 512) : null,
  };
}

export function sessaoValida(valor: unknown) {
  if (typeof valor !== "string") return null;
  const id = valor.trim();
  return /^[A-Za-z0-9-]{8,40}$/.test(id) ? id : null;
}

export function aparelhoDoUserAgent(userAgent: string | null | undefined) {
  const ua = (userAgent || "").toLowerCase();
  if (/ipad|tablet/.test(ua)) return "tablet";
  if (/mobi|android|iphone/.test(ua)) return "mobile";
  return "desktop";
}

/** O que a visita manda ao servidor. Visita seguinte não repete o gclid. */
export function pacoteDaSessao(resultado: { sessao: SessaoGuardada; nova: boolean }) {
  const { sessao, nova } = resultado;
  if (!nova) {
    return { sessionId: sessao.id, novaSessao: 0, origem: { tipo: sessao.origem.tipo } };
  }
  return {
    sessionId: sessao.id,
    novaSessao: 1,
    origem: {
      tipo: sessao.origem.tipo,
      detalhe: sessao.origem.detalhe,
      utm: sessao.origem.utm,
      clickId: sessao.origem.clickId,
      landing: sessao.origem.landing,
    },
  };
}
