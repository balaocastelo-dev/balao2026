// Fluxo do quiz "Qual PC é ideal pra você?" (/quiz).
// Funções puras: a tela, o teste e a mensagem do WhatsApp leem daqui.

export type Uso = "jogos" | "ia" | "trabalho" | "estudo" | "edicao" | "outro";

export type Formato = "desktop" | "notebook" | "tanto-faz";

export type Detalhe =
  | "esports"
  | "fullhd"
  | "ultra"
  | "aprender"
  | "modelos-medios"
  | "modelos-pesados"
  | "foto"
  | "video-hd"
  | "video-4k"
  | "planilha"
  | "varios-programas"
  | "cad"
  | "aulas"
  | "faculdade"
  | "engenharia"
  | "leve"
  | "dia-a-dia"
  | "nao-sei";

export type Faixa = "ate-2500" | "2500-4000" | "4000-7000" | "7000-12000" | "acima-12000";

export type Perifericos = "ja-tem" | "falta-monitor" | "kit" | "so-o-pc";

export type Prazo = "agora" | "mes" | "pesquisando";

export type Onde = "campinas" | "outra";

export type Pagamento = "pix" | "cartao" | "nao-sei";

export type IdDaPergunta =
  | "uso"
  | "formato"
  | "detalhe"
  | "faixa"
  | "perifericos"
  | "prazo"
  | "onde"
  | "pagamento";

export type RespostasDoQuiz = {
  uso: Uso;
  formato: Formato;
  detalhe: Detalhe;
  faixa: Faixa;
  perifericos: Perifericos;
  prazo: Prazo;
  onde: Onde;
  pagamento: Pagamento;
  /** Primeiro nome, opcional. Vazio quando a pessoa pulou. */
  nome: string;
};

export type Opcao = { valor: string; rotulo: string; apoio?: string };

export type Passo =
  | { tipo: "pergunta"; id: IdDaPergunta }
  | { tipo: "confianca"; id: "loja" | "bancada" | "envio" }
  | { tipo: "nome" };

export const PERGUNTAS: IdDaPergunta[] = [
  "uso",
  "formato",
  "detalhe",
  "faixa",
  "perifericos",
  "prazo",
  "onde",
  "pagamento",
];

/** Uma pergunta por tela, com três telas de confiança no meio. */
export const PASSOS: Passo[] = [
  { tipo: "pergunta", id: "uso" },
  { tipo: "pergunta", id: "formato" },
  { tipo: "confianca", id: "loja" },
  { tipo: "pergunta", id: "detalhe" },
  { tipo: "pergunta", id: "faixa" },
  { tipo: "confianca", id: "bancada" },
  { tipo: "pergunta", id: "perifericos" },
  { tipo: "pergunta", id: "prazo" },
  { tipo: "pergunta", id: "onde" },
  { tipo: "pergunta", id: "pagamento" },
  { tipo: "confianca", id: "envio" },
  { tipo: "nome" },
];

export const FAIXAS: { id: Faixa; rotulo: string; min: number; max: number }[] = [
  { id: "ate-2500", rotulo: "Até R$ 2.500", min: 0, max: 2500 },
  { id: "2500-4000", rotulo: "R$ 2.500 a R$ 4.000", min: 2500, max: 4000 },
  { id: "4000-7000", rotulo: "R$ 4.000 a R$ 7.000", min: 4000, max: 7000 },
  { id: "7000-12000", rotulo: "R$ 7.000 a R$ 12.000", min: 7000, max: 12000 },
  { id: "acima-12000", rotulo: "Acima de R$ 12.000", min: 12000, max: Number.POSITIVE_INFINITY },
];

const USOS: Opcao[] = [
  { valor: "jogos", rotulo: "Jogos", apoio: "Do competitivo ao lançamento pesado" },
  { valor: "ia", rotulo: "IA e programação", apoio: "Estudar, programar ou rodar modelo local" },
  { valor: "trabalho", rotulo: "Trabalho e escritório", apoio: "Planilha, reunião, sistema da empresa" },
  { valor: "estudo", rotulo: "Estudo", apoio: "Aula, faculdade ou curso" },
  { valor: "edicao", rotulo: "Edição de vídeo e foto", apoio: "Foto, redes ou vídeo" },
  { valor: "outro", rotulo: "Outro", apoio: "Conta pra loja no fim do quiz" },
];

const FORMATOS: Opcao[] = [
  { valor: "desktop", rotulo: "PC de mesa", apoio: "Fica na mesa e aceita upgrade" },
  { valor: "notebook", rotulo: "Notebook", apoio: "Leva pra aula, trabalho ou viagem" },
  { valor: "tanto-faz", rotulo: "Tanto faz", apoio: "A loja indica o formato" },
];

const DETALHES: Record<Uso, { pergunta: string; opcoes: Opcao[] }> = {
  jogos: {
    pergunta: "Que tipo de jogo você quer rodar?",
    opcoes: [
      { valor: "esports", rotulo: "E-sports leve", apoio: "Valorant, CS2, League, Fortnite" },
      { valor: "fullhd", rotulo: "AAA em Full HD", apoio: "Lançamento atual em 1080p" },
      { valor: "ultra", rotulo: "1440p ou 4K no ultra", apoio: "Qualidade alta e tela grande" },
    ],
  },
  ia: {
    pergunta: "O que você quer rodar de IA?",
    opcoes: [
      { valor: "aprender", rotulo: "Aprender e programar", apoio: "Curso, IDE e ferramenta na nuvem" },
      { valor: "modelos-medios", rotulo: "Modelos locais médios", apoio: "Assistente e modelo que cabe na placa" },
      { valor: "modelos-pesados", rotulo: "Modelo local pesado", apoio: "O critério da página de IA local da loja" },
    ],
  },
  trabalho: {
    pergunta: "Como é o seu trabalho no computador?",
    opcoes: [
      { valor: "planilha", rotulo: "Planilha, e-mail e navegador", apoio: "O dia a dia do escritório" },
      { valor: "varios-programas", rotulo: "Vários programas ao mesmo tempo", apoio: "Sistema, reunião e muitas abas" },
      { valor: "cad", rotulo: "CAD ou vários monitores", apoio: "Projeto, desenho e tela extra" },
    ],
  },
  estudo: {
    pergunta: "Para que serve na hora de estudar?",
    opcoes: [
      { valor: "aulas", rotulo: "Aula, pesquisa e texto", apoio: "Videoaula e trabalho da escola" },
      { valor: "faculdade", rotulo: "Faculdade, com vários programas", apoio: "Abas, PDF e o sistema do curso" },
      { valor: "engenharia", rotulo: "Engenharia, design ou 3D", apoio: "Software pesado de curso técnico" },
    ],
  },
  edicao: {
    pergunta: "O que você edita?",
    opcoes: [
      { valor: "foto", rotulo: "Foto e rede social", apoio: "Lightroom, Canva, cortes curtos" },
      { valor: "video-hd", rotulo: "Vídeo em Full HD", apoio: "Corte e exportação em 1080p" },
      { valor: "video-4k", rotulo: "Vídeo em 4K", apoio: "Linha do tempo pesada e exportação longa" },
    ],
  },
  outro: {
    pergunta: "O uso é mais leve ou mais pesado?",
    opcoes: [
      { valor: "leve", rotulo: "Uso leve", apoio: "Navegar, assistir e escrever" },
      { valor: "dia-a-dia", rotulo: "Uso do dia a dia, completo", apoio: "Um pouco de tudo, sem travar" },
      { valor: "nao-sei", rotulo: "Ainda não sei", apoio: "A loja pergunta o resto no WhatsApp" },
    ],
  },
};

const PERIFERICOS: Opcao[] = [
  { valor: "ja-tem", rotulo: "Já tenho monitor e periféricos", apoio: "Teclado e mouse também" },
  { valor: "falta-monitor", rotulo: "Preciso de monitor", apoio: "O computador pode vir com a tela" },
  { valor: "kit", rotulo: "Preciso do kit completo", apoio: "Monitor, teclado e mouse" },
  { valor: "so-o-pc", rotulo: "Por enquanto, só o computador", apoio: "O resto a gente vê depois" },
];

const PRAZOS: Opcao[] = [
  { valor: "agora", rotulo: "Hoje ou essa semana", apoio: "Quer andar logo" },
  { valor: "mes", rotulo: "Esse mês", apoio: "Dá para comparar com calma" },
  { valor: "pesquisando", rotulo: "Só pesquisando", apoio: "Ainda está olhando preço e configuração" },
];

const ONDE: Opcao[] = [
  { valor: "campinas", rotulo: "Campinas e região", apoio: "Retirar na loja do Cambuí" },
  { valor: "outra", rotulo: "Outra cidade", apoio: "Receber em casa" },
];

const PAGAMENTOS: Opcao[] = [
  { valor: "pix", rotulo: "Pix", apoio: "10% de desconto no Pix, na compra pelo site" },
  { valor: "cartao", rotulo: "Cartão parcelado", apoio: "Até 12x sem juros" },
  { valor: "nao-sei", rotulo: "Ainda não sei", apoio: "A loja mostra as duas condições" },
];

const ROTULO = new Map<string, string>();
function gravarRotulos(opcoes: { valor: string; rotulo: string }[]) {
  for (const opcao of opcoes) ROTULO.set(opcao.valor, opcao.rotulo);
}
gravarRotulos(USOS);
gravarRotulos(FORMATOS);
gravarRotulos(PERIFERICOS);
gravarRotulos(PRAZOS);
gravarRotulos(ONDE);
gravarRotulos(PAGAMENTOS);
gravarRotulos(FAIXAS.map((f) => ({ valor: f.id, rotulo: f.rotulo })));
for (const bloco of Object.values(DETALHES)) gravarRotulos(bloco.opcoes);

export function rotuloDaResposta(valor: string): string {
  return ROTULO.get(valor) || valor;
}

export function tituloDaPergunta(id: IdDaPergunta, uso?: Uso): string {
  if (id === "uso") return "Pra que você vai usar?";
  if (id === "formato") return "Prefere desktop ou notebook?";
  if (id === "detalhe") return (uso && DETALHES[uso].pergunta) || "Conta um pouco mais do uso";
  if (id === "faixa") return "Quanto pretende investir?";
  if (id === "perifericos") return "Já tem monitor e periféricos?";
  if (id === "prazo") return "Pra quando você precisa?";
  if (id === "onde") return "Onde você está?";
  return "Forma de pagamento preferida";
}

export function opcoesDaPergunta(id: IdDaPergunta, uso?: Uso): Opcao[] {
  if (id === "uso") return USOS;
  if (id === "formato") return FORMATOS;
  if (id === "detalhe") return (uso && DETALHES[uso].opcoes) || DETALHES.outro.opcoes;
  if (id === "faixa") return FAIXAS.map((f) => ({ valor: f.id, rotulo: f.rotulo }));
  if (id === "perifericos") return PERIFERICOS;
  if (id === "prazo") return PRAZOS;
  if (id === "onde") return ONDE;
  return PAGAMENTOS;
}

/** 0 no começo, 1 quando as oito perguntas já foram respondidas. */
export function progresso(indice: number): number {
  const atual = PASSOS[indice];
  const perguntasAteAqui = PASSOS.slice(0, indice).filter((p) => p.tipo === "pergunta").length;
  const respondidas = atual?.tipo === "pergunta" ? perguntasAteAqui : Math.min(PERGUNTAS.length, perguntasAteAqui);
  return respondidas / PERGUNTAS.length;
}

export function valorNaFaixa(valor: number, id: Faixa): boolean {
  const faixa = FAIXAS.find((f) => f.id === id);
  if (!faixa || !(valor > 0)) return false;
  if (id === "ate-2500") return valor <= faixa.max;
  if (id === "acima-12000") return valor > faixa.min;
  return valor > faixa.min && valor <= faixa.max;
}

export function faixaDoValor(valor: number): Faixa | null {
  if (!(valor > 0)) return null;
  if (valor <= 2500) return "ate-2500";
  if (valor <= 4000) return "2500-4000";
  if (valor <= 7000) return "4000-7000";
  if (valor <= 12000) return "7000-12000";
  return "acima-12000";
}

/** Primeiro nome, só letras. E-mail, número e sobrenome ficam de fora. */
export function primeiroNome(bruto: string): string {
  const semEmail = String(bruto || "").split("@")[0] || "";
  const limpo = semEmail
    .normalize("NFKC")
    .replace(/[^\p{L}\s'-]/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
  const primeiro = limpo.split(" ")[0] || "";
  return primeiro.slice(0, 24);
}
