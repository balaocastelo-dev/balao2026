// Regras puras do movimento do site (www.balao.info/dashboard).
// Sem banco e sem segredo: o cliente, as rotas e os testes leem daqui.
// O relógio de gravação é UTC no formato que o MySQL aceita em DATETIME
// e que ordena certo enquanto a coluna ainda for TEXT.

export const FUSO_DA_LOJA = "America/Sao_Paulo";

/** Páginas de trabalho. Visita, clique e presença daqui não entram no painel. */
export const PREFIXOS_SEM_RASTRO = [
  "/painel",
  "/dashboard",
  "/api",
  "/fechamento",
  "/pdv",
  "/controle",
  "/crm",
  "/login",
  "/logout",
  "/unsubscribe",
] as const;

export const EVENTOS_DE_TRAFEGO = [
  "whatsapp_click",
  "phone_click",
  "email_click",
  "lead_form_attempt",
  "lead_form_success",
  "lead_form_error",
  "lead_section_view",
  "cart_add",
  "cart_click",
  "product_click",
  "banner_click",
  "cta_click",
  "lead_seminovos",
  "quiz_seminovos_concluido",
  "quiz_pc_inicio",
  "quiz_pc_concluido",
  "quiz_pc_whatsapp",
] as const;

export type EventoDeTrafego = (typeof EVENTOS_DE_TRAFEGO)[number];

const EVENTOS_PERMITIDOS = new Set<string>(EVENTOS_DE_TRAFEGO);

export const ROTULO_DO_EVENTO: Record<string, string> = {
  whatsapp_click: "WhatsApp",
  phone_click: "Telefone",
  email_click: "E-mail",
  lead_form_attempt: "Formulário (tentativa)",
  lead_form_success: "Formulário enviado",
  lead_form_error: "Formulário (erro)",
  lead_section_view: "Formulário (visto)",
  cart_add: "Carrinho (adicionar)",
  cart_click: "Carrinho",
  product_click: "Produto",
  banner_click: "Banner",
  cta_click: "Outros botões",
  lead_seminovos: "Seminovos",
  quiz_seminovos_concluido: "Quiz de seminovos",
  quiz_pc_inicio: "Quiz de PC (início)",
  quiz_pc_concluido: "Quiz de PC (conclusão)",
  quiz_pc_whatsapp: "Quiz de PC (WhatsApp)",
};

export type PeriodoTrafego = "hoje" | "ontem" | "7d" | "30d" | "tudo";

/** Visitas de antes do registro com data. Não inventamos horário para elas. */
export const AVISO_VISITAS_SEM_DATA =
  "Visitas antigas não têm data e só aparecem em Desde o início.";

export type PaginaVista = {
  path: string;
  pageviews: number;
  visitantes: number;
};

export type CliquesPorTipo = {
  tipo: string;
  rotulo: string;
  cliques: number;
  paginaMaisComum: string | null;
};

export type AvisosDoTrafego = {
  resumo: string | null;
  online: string | null;
  paginas: string | null;
  cliques: string | null;
};

export type ResumoDeTrafego = {
  periodo: PeriodoTrafego;
  desde: string;
  ate: string;
  visitantesUnicos: number;
  pageviews: number;
  onlineAgora: number;
  cliques: number;
  whatsapp: number;
  paginas: PaginaVista[];
  cliquesPorTipo: CliquesPorTipo[];
  /** Só no print local, quando a resposta foi montada à mão. A API real não manda. */
  exemplo?: boolean;
  /** Aviso geral. Online sozinho não preenche isto: a tela não parece inteira quebrada. */
  aviso?: string | null;
  avisos?: AvisosDoTrafego;
  /** Lembrete discreto: o histórico sem created_at só entra em Desde o início. */
  avisoHistorico?: string | null;
};

const MARCAS_DE_BOT = [
  "crawl",
  "spider",
  "slurp",
  "bingpreview",
  "facebookexternalhit",
  "whatsapp/",
  "telegram",
  "preview",
  "lighthouse",
  "headless",
  "phantom",
  "python-requests",
  "curl",
  "wget",
  "vercel-screenshot",
  "googlebot",
];

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

export function eventoPermitido(evento: string) {
  return EVENTOS_PERMITIDOS.has(evento);
}

export function rotuloDoEvento(tipo: string) {
  return ROTULO_DO_EVENTO[tipo] || "Outros";
}

/**
 * User-Agent de robô, pré-visualização e ferramenta. Comparação sem maiúsculas.
 * "bot" sozinho pegava aparelho raro; vale a palavra inteira. "whatsapp/" é o
 * robô de pré-visualização, não quem abre o site pelo aplicativo.
 */
export function ehBot(userAgent: string | null | undefined) {
  if (!userAgent) return false;
  const ua = userAgent.toLowerCase();
  if (MARCAS_DE_BOT.some((marca) => ua.includes(marca))) return true;
  return /\bbot\b/.test(ua);
}

export function ehPrefetch(headers: { get(nome: string): string | null }) {
  const purpose = `${headers.get("purpose") || ""} ${headers.get("sec-purpose") || ""}`.toLowerCase();
  if (purpose.includes("prefetch")) return true;
  return headers.get("next-router-prefetch") === "1";
}

export function normalizarCaminho(valor: unknown) {
  if (typeof valor !== "string") return null;
  const bruto = valor.trim().split("#")[0]?.split("?")[0] || "";
  if (!bruto.startsWith("/") || bruto.startsWith("//") || bruto.includes("\\")) return null;
  const semBarra = bruto.length > 1 ? bruto.replace(/\/+$/, "") : bruto;
  if (!semBarra.startsWith("/")) return null;
  return semBarra.slice(0, 512);
}

export function ehRotaInterna(pathname: string | null | undefined) {
  const caminho = normalizarCaminho(pathname || "");
  if (!caminho) return true;
  return PREFIXOS_SEM_RASTRO.some((prefixo) => caminho === prefixo || caminho.startsWith(`${prefixo}/`));
}

/** Visitante anônimo do localStorage. Sem isso não há o que gravar. */
export function visitanteValido(valor: unknown) {
  if (typeof valor !== "string") return null;
  const id = valor.trim();
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) return null;
  return id;
}

/** UTC em `YYYY-MM-DD HH:MM:SS.mmm` — o literal que DATETIME e TEXT ordenam igual. */
export function dataUtcMysql(data = new Date()) {
  const iso = data.toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 23)}`;
}

export function instanteParaMysql(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) {
    return valor.slice(0, 23).replace("T", " ").replace("Z", "");
  }
  return dataUtcMysql(data);
}

/**
 * O mesmo instante, nos dois textos que já existem na coluna.
 * Novo: `YYYY-MM-DD HH:MM:SS.mmm` (UTC). Antigo: ISO com `T` e `Z`
 * (`2026-11-28T14:00:00.000Z`). Comparar os dois como texto puro zera o
 * "hoje": no 11º caractere `T` ordena depois do espaço, e o limite de
 * cima do dia ainda é a data de hoje — toda linha ISO fica maior que ele.
 * O indicadores escapava disso porque o fim do dia cai no dia UTC seguinte.
 */
export function sqlInstanteComparavel(coluna: string) {
  const semT = `REPLACE(${coluna}, 'T', ' ')`;
  const recorte = `SUBSTRING(${semT}, 1, 26)`;
  const semFuso = `REPLACE(REPLACE(REPLACE(${recorte}, '+00:00', ''), '+00', ''), 'Z', '')`;
  return `SUBSTRING(${semFuso}, 1, 19)`;
}

/** Igual ao SQL: fica `YYYY-MM-DD HH:MM:SS` ou null se não for data. */
export function instanteComparavel(valor: string) {
  const semT = valor.trim().replace(/T/g, " ");
  const recorte = semT.slice(0, 26);
  const semFuso = recorte.replace(/\+00:00/g, "").replace(/\+00/g, "").replace(/Z/g, "");
  const segundos = semFuso.slice(0, 19);
  return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(segundos) ? segundos : null;
}

export function instanteCabeNaJanela(valor: string, desde: Date, ate: Date) {
  const texto = instanteComparavel(valor);
  if (!texto) return false;
  return texto >= dataUtcMysql(desde).slice(0, 19) && texto <= dataUtcMysql(ate).slice(0, 19);
}

/**
 * Filtro sargável: a coluna entra crua, sem função. Use em `ts` (DATETIME),
 * nunca em `created_at` (texto). Sem função, o índice de `ts` pode ser usado.
 */
export function filtroSargavel(coluna: string, desde: Date | null, ate: Date | null, ateExclusivo = false) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(coluna)) {
    return { sql: "1=0", args: [] as string[] };
  }
  const partes: string[] = [];
  const args: string[] = [];
  if (desde) {
    partes.push(`${coluna} >= ?`);
    args.push(dataUtcMysql(desde));
  }
  if (ate) {
    partes.push(`${coluna} ${ateExclusivo ? "<" : "<="} ?`);
    args.push(dataUtcMysql(ate));
  }
  return {
    sql: partes.length ? partes.join(" AND ") : "1=1",
    args,
  };
}

/** @deprecated As leituras do dashboard usam `filtroSargavel` em `ts`. */
export function filtroDeInstante(coluna: string, desde: Date | null, ate: Date | null) {
  return filtroSargavel(coluna, desde, ate, false);
}

function partesCivis(data: Date, fuso: string) {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: fuso,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(data);
  const ler = (tipo: string) => Number(partes.find((p) => p.type === tipo)?.value || "0");
  return {
    ano: ler("year"),
    mes: ler("month"),
    dia: ler("day"),
    hora: ler("hour") % 24,
    minuto: ler("minute"),
    segundo: ler("second"),
  };
}

/** Diferença entre o relógio civil do fuso e o UTC, em milissegundos. */
function deslocamentoDoFuso(data: Date, fuso: string) {
  const p = partesCivis(data, fuso);
  const comoUtc = Date.UTC(p.ano, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo);
  return comoUtc - data.getTime();
}

function somarDias(ano: number, mes: number, dia: number, delta: number) {
  const data = new Date(Date.UTC(ano, mes - 1, dia + delta));
  return { ano: data.getUTCFullYear(), mes: data.getUTCMonth() + 1, dia: data.getUTCDate() };
}

/** Meia-noite daquele dia civil no fuso, como instante UTC. */
export function meiaNoiteNoFuso(ano: number, mes: number, dia: number, fuso = FUSO_DA_LOJA) {
  const chute = new Date(Date.UTC(ano, mes - 1, dia, 3, 0, 0));
  const deslocamento = deslocamentoDoFuso(chute, fuso);
  let instante = new Date(Date.UTC(ano, mes - 1, dia, 0, 0, 0) - deslocamento);
  const deNovo = deslocamentoDoFuso(instante, fuso);
  if (deNovo !== deslocamento) {
    instante = new Date(Date.UTC(ano, mes - 1, dia, 0, 0, 0) - deNovo);
  }
  return instante;
}

export type Janela = { desde: Date; ate: Date; ateExclusivo: boolean };

/**
 * Janela no fuso da loja.
 * Hoje: meia-noite de hoje até agora.
 * Ontem: meia-noite de ontem até meia-noite de hoje (o fim não entra).
 * 7 dias: meia-noite de (hoje − 6 dias) até agora — sete dias de calendário.
 * 30 dias: meia-noite de (hoje − 29 dias) até agora.
 */
export function janelaDoPeriodo(periodo: Exclude<PeriodoTrafego, "tudo">, agora = new Date(), fuso = FUSO_DA_LOJA): Janela {
  const hoje = partesCivis(agora, fuso);
  if (periodo === "ontem") {
    const ontem = somarDias(hoje.ano, hoje.mes, hoje.dia, -1);
    return {
      desde: meiaNoiteNoFuso(ontem.ano, ontem.mes, ontem.dia, fuso),
      ate: meiaNoiteNoFuso(hoje.ano, hoje.mes, hoje.dia, fuso),
      ateExclusivo: true,
    };
  }
  const diasParaTras = periodo === "30d" ? 29 : periodo === "7d" ? 6 : 0;
  const inicio = somarDias(hoje.ano, hoje.mes, hoje.dia, -diasParaTras);
  return {
    desde: meiaNoiteNoFuso(inicio.ano, inicio.mes, inicio.dia, fuso),
    ate: agora,
    ateExclusivo: false,
  };
}

export function dataCivil(data: Date, fuso = FUSO_DA_LOJA) {
  const p = partesCivis(data, fuso);
  const mes = String(p.mes).padStart(2, "0");
  const dia = String(p.dia).padStart(2, "0");
  return `${p.ano}-${mes}-${dia}`;
}

export function horaCivil(data: Date, fuso = FUSO_DA_LOJA) {
  return partesCivis(data, fuso).hora;
}

export function periodoValido(valor: string | null | undefined): PeriodoTrafego {
  if (valor === "7d" || valor === "30d" || valor === "hoje" || valor === "ontem" || valor === "tudo") return valor;
  return "hoje";
}

/** Código do MySQL/MariaDB, sem a mensagem — ela pode trazer usuário ou host. */
export function codigoDoErroSql(erro: unknown) {
  const codigo = String((erro as { code?: string })?.code || "");
  const errno = (erro as { errno?: number })?.errno;
  const partes = [codigo, typeof errno === "number" && Number.isFinite(errno) ? String(errno) : ""].filter(Boolean);
  return partes.join("/");
}

/**
 * Corpo do rastreador. O sendBeacon sai como text/plain (o Chrome troca
 * application/json por isso e, às vezes, o JSON deixa de parsear). Aceita
 * BOM, espaço e um objeto JSON no meio do texto.
 */
export function lerCorpoDoRastreio(texto: string): unknown {
  const limpo = texto.replace(/^\uFEFF/, "").trim();
  if (!limpo) throw new SyntaxError("corpo vazio");
  try {
    return JSON.parse(limpo);
  } catch (erro) {
    const inicio = limpo.indexOf("{");
    const fim = limpo.lastIndexOf("}");
    if (inicio >= 0 && fim > inicio) {
      try {
        return JSON.parse(limpo.slice(inicio, fim + 1));
      } catch {
        // cai no erro original
      }
    }
    if (erro instanceof SyntaxError) throw erro;
    throw new SyntaxError("corpo inválido");
  }
}

/** Trecho SQL que tira as rotas de trabalho de uma coluna de caminho. */
export function filtroDePaginaPublica(coluna: string) {
  const partes = PREFIXOS_SEM_RASTRO.map(() => `${coluna} NOT LIKE ?`);
  return {
    sql: `${coluna} IS NOT NULL AND ${coluna} <> '' AND ${partes.join(" AND ")}`,
    args: PREFIXOS_SEM_RASTRO.map((prefixo) => `${prefixo}%`),
  };
}

/** O mesmo filtro, mas conserva a linha quando o caminho veio vazio. */
export function filtroDePaginaOpcional(coluna: string) {
  const partes = PREFIXOS_SEM_RASTRO.map(() => `${coluna} NOT LIKE ?`);
  return {
    sql: `(${coluna} IS NULL OR ${coluna} = '' OR (${partes.join(" AND ")}))`,
    args: PREFIXOS_SEM_RASTRO.map((prefixo) => `${prefixo}%`),
  };
}

export function textoPublico(valor: unknown, max = 120) {
  if (typeof valor !== "string") return null;
  const limpo = valor.replace(/\s+/g, " ").trim();
  if (!limpo || EMAIL.test(limpo)) return null;
  const digitos = limpo.replace(/\D/g, "");
  const resto = limpo.replace(/[\d\s().+\-/]/g, "");
  if (digitos.length >= 8 && digitos.length <= 15 && resto.length === 0) return null;
  return limpo.slice(0, max);
}

/** Não guarda telefone nem e-mail. O link do WhatsApp da loja pode ficar, cortado. */
export function destinoPublico(valor: unknown) {
  if (typeof valor !== "string") return null;
  const texto = valor.trim();
  if (!texto || /^tel:/i.test(texto) || /^mailto:/i.test(texto) || EMAIL.test(texto)) return null;
  return texto.slice(0, 300);
}

const CHAVES_PESSOAIS = /email|e-mail|telefone|phone|cpf|cnpj|nome|name|endereco|endereço|address|documento|senha|password|token|ip\b|user-agent|useragent/i;

export function metadataPublica(origem: Record<string, unknown>) {
  const saida: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(origem)) {
    if (CHAVES_PESSOAIS.test(chave)) continue;
    if (typeof valor === "number" && Number.isFinite(valor)) saida[chave] = valor;
    else if (typeof valor === "boolean") saida[chave] = valor;
    else if (typeof valor === "string") {
      const limpo = textoPublico(valor, 120);
      if (limpo) saida[chave] = limpo;
    }
  }
  const json = JSON.stringify(saida);
  return json.length > 1000 ? "{}" : json;
}

export type AlvoDoClique = {
  href: string | null;
  dataTrack: string | null;
  dataTrackLabel: string | null;
  texto: string | null;
  produto: string | null;
};

export type CliqueClassificado = {
  event: EventoDeTrafego;
  label: string;
  product_name?: string;
  destination?: string;
};

function caminhoHttp(href: string) {
  try {
    const url = new URL(href, "https://www.balao.info");
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.origin !== "https://www.balao.info" && !href.startsWith("/")) return null;
    return url.pathname;
  } catch {
    return null;
  }
}

function ehWhatsApp(href: string) {
  return href.includes("wa.me") || href.includes("api.whatsapp.com");
}

/**
 * Um clique vira no máximo os eventos que a página sabe mostrar.
 * Botão sem marca e sem destino conhecido não gera linha: senão cada seta
 * do carrossel abriria conexão no banco.
 */
export function classificarClique(alvo: AlvoDoClique): CliqueClassificado[] {
  const href = (alvo.href || "").trim();
  const marca = (alvo.dataTrack || "").trim().toLowerCase();
  const produto = textoPublico(alvo.produto, 120);
  const rotuloPedido = textoPublico(alvo.dataTrackLabel, 120);
  const rotuloDoTexto = textoPublico(alvo.texto, 120);
  const eventos: CliqueClassificado[] = [];

  const rotuloVisivel = (reserva: string) => rotuloDoTexto || rotuloPedido || reserva;
  const rotuloDaMarca = (reserva: string) => rotuloPedido || rotuloDoTexto || reserva;

  if (href.startsWith("tel:")) {
    eventos.push({ event: "phone_click", label: rotuloVisivel("Telefone") });
  } else if (href.startsWith("mailto:")) {
    eventos.push({ event: "email_click", label: rotuloVisivel("E-mail") });
  } else if (href && ehWhatsApp(href)) {
    const destino = destinoPublico(href);
    eventos.push({
      event: "whatsapp_click",
      label: rotuloVisivel("WhatsApp"),
      ...(destino ? { destination: destino } : {}),
      ...(produto ? { product_name: produto } : {}),
    });
  }

  const caminho = href ? caminhoHttp(href) : null;
  const querBanner = marca === "banner";
  const querCarrinho = marca === "cart" || caminho === "/cart" || Boolean(caminho?.startsWith("/cart/"));
  const querProduto =
    marca === "product" ||
    Boolean(caminho === "/product" || caminho?.startsWith("/product/") || caminho?.startsWith("/p/"));

  if (querBanner) {
    eventos.push({ event: "banner_click", label: rotuloDaMarca("Banner") });
  } else if (querCarrinho && !eventos.some((e) => e.event === "whatsapp_click" || e.event === "phone_click" || e.event === "email_click")) {
    eventos.push({ event: "cart_click", label: rotuloDaMarca("Carrinho") });
  } else if (querProduto && !eventos.some((e) => e.event === "whatsapp_click" || e.event === "phone_click" || e.event === "email_click")) {
    eventos.push({
      event: "product_click",
      label: produto || rotuloDaMarca("Produto"),
      ...(produto ? { product_name: produto } : {}),
    });
  } else if (marca && marca !== "banner" && marca !== "cart" && marca !== "product" && eventos.length === 0) {
    eventos.push({ event: "cta_click", label: rotuloDaMarca(marca.slice(0, 40)) });
  }

  return eventos;
}
