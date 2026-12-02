// Escolhe a máquina do catálogo que cabe no uso e na faixa.
// Sem máquina no recorte, devolve o perfil da configuração — sem preço.

import { emReais } from "@/lib/catalogo/reais";
import type { CandidatoDoQuiz } from "./catalogo";
import { FAIXAS, rotuloDaResposta, valorNaFaixa, type Detalhe, type Faixa, type RespostasDoQuiz, type Uso } from "./fluxo";

export type Recomendacao = {
  titulo: string;
  resumo: string;
  pontos: string[];
  produto: CandidatoDoQuiz | null;
  foraDaFaixa: boolean;
  preco: string | null;
};

type Perfil = { titulo: string; pontos: string[] };

const PERFIS: Record<Uso, Partial<Record<Detalhe, Perfil>>> = {
  jogos: {
    esports: {
      titulo: "PC para jogos competitivos",
      pontos: ["Placa de vídeo dedicada", "16 GB de RAM", "SSD", "Feito para e-sports em Full HD"],
    },
    fullhd: {
      titulo: "PC para jogos em Full HD",
      pontos: ["Placa de vídeo dedicada, na casa de 8 GB", "16 GB de RAM", "SSD"],
    },
    ultra: {
      titulo: "PC para jogos em 1440p ou 4K",
      pontos: ["Placa de vídeo dedicada de 12 GB ou mais", "32 GB de RAM", "SSD NVMe"],
    },
  },
  ia: {
    aprender: {
      titulo: "Computador para estudar IA e programar",
      pontos: ["16 GB de RAM", "SSD", "Serve para curso, IDE e ferramenta leve"],
    },
    "modelos-medios": {
      titulo: "PC para modelos locais médios",
      pontos: ["Placa de vídeo dedicada", "32 GB de RAM ajudam a carregar o modelo", "SSD NVMe"],
    },
    "modelos-pesados": {
      titulo: "PC para IA local pesada",
      pontos: [
        "Placa NVIDIA RTX com 12 GB ou mais e 32 GB de RAM, ou Apple com chip M e 24 GB ou mais",
        "O mesmo critério da página de IA local da loja",
        "SSD NVMe",
      ],
    },
  },
  trabalho: {
    planilha: {
      titulo: "PC de escritório",
      pontos: ["Processador de geração atual", "8 GB de RAM ou mais", "SSD"],
    },
    "varios-programas": {
      titulo: "PC para vários programas abertos",
      pontos: ["16 GB de RAM", "SSD", "Aguenta planilha, navegador e reunião juntos"],
    },
    cad: {
      titulo: "PC para CAD e vários monitores",
      pontos: ["Placa de vídeo dedicada", "32 GB de RAM", "SSD"],
    },
  },
  estudo: {
    aulas: {
      titulo: "Computador para aulas",
      pontos: ["8 GB de RAM ou mais", "SSD", "Para pesquisa, texto e videoaula"],
    },
    faculdade: {
      titulo: "Computador para a faculdade",
      pontos: ["16 GB de RAM", "SSD", "Aguenta vários programas e abas"],
    },
    engenharia: {
      titulo: "Computador para engenharia e design",
      pontos: ["Placa de vídeo dedicada", "16 GB de RAM ou mais", "SSD"],
    },
  },
  edicao: {
    foto: {
      titulo: "Computador para foto e rede social",
      pontos: ["16 GB de RAM", "SSD", "Tela com boa cor, se ainda for escolher o monitor"],
    },
    "video-hd": {
      titulo: "PC para edição de vídeo em Full HD",
      pontos: ["Placa de vídeo dedicada", "16 GB de RAM ou mais", "SSD"],
    },
    "video-4k": {
      titulo: "PC para edição em 4K",
      pontos: ["Placa de vídeo dedicada", "32 GB de RAM", "SSD NVMe"],
    },
  },
  outro: {
    leve: { titulo: "Computador para o dia a dia", pontos: ["8 GB de RAM ou mais", "SSD"] },
    "dia-a-dia": { titulo: "Computador para uso completo", pontos: ["16 GB de RAM", "SSD"] },
    "nao-sei": {
      titulo: "Configuração equilibrada",
      pontos: ["16 GB de RAM", "SSD", "A loja ajusta o resto no WhatsApp"],
    },
  },
};

function perfilDe(r: RespostasDoQuiz): Perfil {
  return (
    PERFIS[r.uso][r.detalhe] || {
      titulo: "Configuração para o seu uso",
      pontos: ["16 GB de RAM", "SSD", "A loja fecha a configuração no WhatsApp"],
    }
  );
}

function cabeNoFormato(c: CandidatoDoQuiz, r: RespostasDoQuiz) {
  if (r.formato === "desktop") return !c.notebook;
  if (r.formato === "notebook") return c.notebook;
  return true;
}

function entraNoUso(c: CandidatoDoQuiz, r: RespostasDoQuiz) {
  if (r.uso === "jogos") return c.gpu;
  if (r.uso === "ia" && r.detalhe === "modelos-pesados") return Boolean(c.nivelDeIA);
  if (r.uso === "ia" && r.detalhe === "modelos-medios") return c.gpu || c.apple;
  if (r.uso === "edicao" && r.detalhe === "video-4k") return c.gpu;
  if ((r.uso === "trabalho" && r.detalhe === "cad") || (r.uso === "estudo" && r.detalhe === "engenharia")) return c.gpu || c.apple;
  return true;
}

function folgaDaFaixa(id: Faixa) {
  const faixa = FAIXAS.find((f) => f.id === id)!;
  const largura = Number.isFinite(faixa.max) ? faixa.max - faixa.min : faixa.min;
  return Math.max(1500, largura * 0.25);
}

function distancia(valor: number, id: Faixa) {
  const faixa = FAIXAS.find((f) => f.id === id)!;
  if (valorNaFaixa(valor, id)) return 0;
  if (id === "acima-12000") return Math.max(0, faixa.min - valor);
  if (valor < faixa.min) return faixa.min - valor;
  return valor - faixa.max;
}

/** Placa mais nova leva vantagem quando as duas cabem na faixa. RX 580 e GTX 1050 ficam atrás de uma RTX 40. */
function geracaoDaPlaca(c: CandidatoDoQuiz) {
  const n = `${c.placa || ""} ${c.nome}`.toLowerCase();
  if (/rtx\s*50|rx\s*9|rx\s*7[6-9]/.test(n)) return 30;
  if (/rtx\s*40/.test(n)) return 24;
  if (/rtx\s*30|rx\s*6/.test(n)) return 16;
  if (/rtx\s*20|gtx\s*16/.test(n)) return 8;
  if (/gtx\s*10|rx\s*5[0-8]0|gt\s*1030/.test(n)) return 0;
  return 10;
}

function pontuar(c: CandidatoDoQuiz, r: RespostasDoQuiz) {
  let nota = 0;
  const dist = distancia(c.valor, r.faixa);
  nota += dist === 0 ? 500 : Math.max(0, 220 - dist / 25);
  if (c.imagem) nota += 20;

  if (r.formato === "tanto-faz") {
    const pesado = r.uso === "jogos" || r.uso === "ia" || r.detalhe === "video-4k" || r.detalhe === "cad" || r.detalhe === "engenharia";
    if (pesado && !c.notebook) nota += 30;
    if (!pesado && c.notebook) nota += 20;
  }

  const vram = c.vramGb ?? 0;
  const ram = c.memoriaGb ?? 0;

  if (r.uso === "jogos") {
    if (r.detalhe === "esports") nota += vram >= 6 && vram <= 8 ? 80 : vram >= 4 ? 40 : 10;
    if (r.detalhe === "fullhd") nota += vram >= 8 && vram <= 12 ? 80 : vram >= 6 ? 40 : 10;
    if (r.detalhe === "ultra") nota += vram >= 12 ? 90 : vram >= 8 ? 25 : 0;
    nota += geracaoDaPlaca(c) * (r.detalhe === "esports" ? 0.5 : 1);
    if (r.detalhe === "esports") nota += Math.max(0, 30 - dist / 100);
  }

  if (r.uso === "ia") {
    if (r.detalhe === "aprender") nota += ram >= 16 ? 40 : 10;
    if (r.detalhe === "modelos-medios") {
      nota += c.gpu && vram >= 8 ? 80 : c.gpu ? 35 : 0;
      if (ram >= 32) nota += 25;
    }
    if (r.detalhe === "modelos-pesados" && c.nivelDeIA) nota += 100;
  }

  if (r.uso === "edicao") {
    if (r.detalhe === "foto") nota += ram >= 16 ? 30 : 0;
    if (r.detalhe === "video-hd") nota += c.gpu ? 50 : 0;
    if (r.detalhe === "video-4k") nota += c.gpu && vram >= 8 ? 70 : c.gpu ? 20 : 0;
  }

  if (r.uso === "trabalho" || r.uso === "estudo" || r.uso === "outro") {
    const leve = r.detalhe === "planilha" || r.detalhe === "aulas" || r.detalhe === "leve";
    if (leve && !c.gpu) nota += 25;
    if (ram >= 16) nota += 20;
    if (ram >= 32 && (r.detalhe === "cad" || r.detalhe === "varios-programas")) nota += 20;
  }

  return nota;
}

function pontosDoProduto(c: CandidatoDoQuiz): string[] {
  const pontos: string[] = [];
  if (c.processador) pontos.push(c.processador);
  if (c.placa) pontos.push(c.placa);
  else if (c.gpu) pontos.push("Placa de vídeo dedicada");
  if (c.memoria) pontos.push(c.memoria);
  if (c.armazenamento) pontos.push(c.armazenamento);
  if (pontos.length === 0) pontos.push(c.notebook ? "Notebook do catálogo da loja" : "PC do catálogo da loja");
  return pontos;
}

export function recomendar(r: RespostasDoQuiz, candidatos: CandidatoDoQuiz[]): Recomendacao {
  const perfil = perfilDe(r);
  const pool = (candidatos || []).filter((c) => c && c.valor > 0 && cabeNoFormato(c, r) && entraNoUso(c, r));
  const dentro = pool.filter((c) => valorNaFaixa(c.valor, r.faixa));
  const folga = folgaDaFaixa(r.faixa);
  const perto = pool.filter((c) => distancia(c.valor, r.faixa) > 0 && distancia(c.valor, r.faixa) <= folga);
  const lista = dentro.length > 0 ? dentro : perto;

  const ordenada = lista
    .map((c) => ({ c, nota: pontuar(c, r) }))
    .sort((a, b) => b.nota - a.nota || a.c.valor - b.c.valor || a.c.nome.localeCompare(b.c.nome, "pt-BR"));

  const produto = ordenada[0]?.c ?? null;
  const foraDaFaixa = Boolean(produto) && !valorNaFaixa(produto!.valor, r.faixa);

  if (!produto) {
    return {
      titulo: perfil.titulo,
      resumo:
        r.uso === "jogos"
          ? "O catálogo de agora não tem uma máquina com placa de vídeo dedicada nesse formato e nessa faixa. O perfil abaixo é o que a loja monta para esse jogo. O preço sai no WhatsApp, com o estoque do dia."
          : "O catálogo de agora não tem uma máquina pronta nesse formato e nessa faixa. O perfil abaixo é o que a loja monta para esse uso. O preço sai no WhatsApp, com o estoque do dia.",
      pontos: perfil.pontos,
      produto: null,
      foraDaFaixa: false,
      preco: null,
    };
  }

  const faixa = rotuloDaResposta(r.faixa);
  return {
    titulo: produto.titulo || produto.nome,
    resumo: foraDaFaixa
      ? `Esta é a opção mais próxima no catálogo de hoje. O preço é o do site e fica fora da faixa ${faixa}.`
      : "Esta máquina está no catálogo da loja agora, dentro da faixa que você marcou.",
    pontos: pontosDoProduto(produto),
    produto,
    foraDaFaixa,
    preco: emReais(produto.valor),
  };
}
