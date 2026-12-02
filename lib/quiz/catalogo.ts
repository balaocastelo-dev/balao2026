// Máquinas do catálogo que o quiz pode indicar.
// A lista que vai para o navegador é curta: um punhado por faixa de preço,
// com e sem placa dedicada, desktop e notebook. O preço é o do catálogo.

import { lerFicha, rotuloDeMemoria, rotuloDePlaca, tituloDaMaquina } from "@/lib/catalogo/ficha";
import { nivelDeIA, type NivelDeIA } from "@/lib/catalogo/ia-local";
import { ehNotebook } from "@/lib/catalogo/notebooks";
import { RAIZ_DESKTOPS } from "@/lib/catalogo/vitrine-premium";
import { ehPecaSolta, temGpuDedicada } from "@/lib/catalogo/recorte-gamer";
import { temFoto } from "@/lib/landing/vitrine";
import { getProductHref, parsePriceToNumber, type Product } from "@/lib/utils";
import { FAIXAS, faixaDoValor, type Faixa } from "./fluxo";

export type CandidatoDoQuiz = {
  id: string;
  nome: string;
  titulo: string;
  href: string;
  imagem: string;
  valor: number;
  parcelas: string | null;
  notebook: boolean;
  gpu: boolean;
  vramGb: number | null;
  memoriaGb: number | null;
  apple: boolean;
  nivelDeIA: NivelDeIA | null;
  processador: string | null;
  placa: string | null;
  memoria: string | null;
  armazenamento: string | null;
};

type ProdutoDeEntrada = Pick<Product, "id" | "name" | "price" | "image" | "category" | "slug" | "availability" | "installment"> &
  Partial<Product>;

const POR_BALDE = 5;

const semAcento = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}+/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const indisponivel = (p: ProdutoDeEntrada) => /indispon|esgotad|sem estoque/i.test(String(p.availability || ""));

function ehDesktop(p: ProdutoDeEntrada): boolean {
  const categoria = String(p.category || "");
  const naCategoria = categoria === RAIZ_DESKTOPS || categoria.startsWith(`${RAIZ_DESKTOPS}/`);
  if (!naCategoria) return false;
  if (ehPecaSolta(p.name)) return false;
  if (ehNotebook(p)) return false;
  const nome = semAcento(p.name);
  if (/^(monitor|gabinete|fonte|placa|memoria|ssd|hd|teclado|mouse|cadeira|headset|fone)\b/.test(nome)) return false;
  return true;
}

export function candidatoDoProduto(p: ProdutoDeEntrada): CandidatoDoQuiz | null {
  if (!p || indisponivel(p)) return null;
  const notebook = ehNotebook(p);
  const desktop = !notebook && ehDesktop(p);
  if (!notebook && !desktop) return null;

  const valor = parsePriceToNumber(p.price);
  if (!(valor >= 900)) return null;
  const nome = String(p.name || "").trim();
  if (!nome || !p.id) return null;

  const ficha = lerFicha({ name: nome, category: String(p.category || "") });
  const gpu = Boolean(ficha.placaDeVideo) || temGpuDedicada(nome);
  const placa = ficha.placaDeVideo ? rotuloDePlaca(ficha) || ficha.placaDeVideo : gpu ? "Placa de vídeo dedicada" : null;
  const foto = String(p.image || "").trim();
  // A cópia do catálogo às vezes traz a foto inteira no campo. URL curta entra;
  // o restante fica sem imagem para a página não estourar o cache.

  return {
    id: String(p.id),
    nome,
    titulo: tituloDaMaquina({ name: nome, category: String(p.category || "") }, ficha) || nome,
    href: getProductHref(p),
    imagem: temFoto(p) && /^https?:\/\//i.test(foto) && foto.length <= 400 ? foto : "",
    valor,
    parcelas: String(p.installment || "").trim() || null,
    notebook,
    gpu,
    vramGb: ficha.vramGb,
    memoriaGb: ficha.memoriaGb,
    apple: ficha.appleSilicon,
    nivelDeIA: nivelDeIA(ficha),
    processador: ficha.processador,
    placa,
    memoria: rotuloDeMemoria(ficha),
    armazenamento: ficha.armazenamento,
  };
}

function espalhar<T>(itens: T[], n: number): T[] {
  if (itens.length <= n) return itens.slice();
  const escolhidos: T[] = [];
  const usados = new Set<number>();
  for (let i = 0; i < n; i++) {
    const idx = Math.round((i * (itens.length - 1)) / (n - 1));
    if (usados.has(idx)) continue;
    usados.add(idx);
    escolhidos.push(itens[idx]);
  }
  return escolhidos;
}

function balde(c: CandidatoDoQuiz): string {
  return `${c.notebook ? "notebook" : "desktop"}-${c.gpu ? "gpu" : "sem"}`;
}

/**
 * Reduz o catálogo a uma amostra que cobre faixa, formato e placa dedicada.
 * Máquina de IA local entra mesmo quando a amostra da faixa já fechou.
 */
export function selecionarCandidatosDoQuiz(produtos: ProdutoDeEntrada[]): CandidatoDoQuiz[] {
  const porNome = new Map<string, CandidatoDoQuiz>();
  for (const produto of produtos || []) {
    const candidato = candidatoDoProduto(produto);
    if (!candidato) continue;
    const chave = semAcento(candidato.nome).slice(0, 96);
    const anterior = porNome.get(chave);
    if (!anterior) {
      porNome.set(chave, candidato);
      continue;
    }
    const esteTemFoto = Boolean(candidato.imagem);
    const outroTemFoto = Boolean(anterior.imagem);
    if (esteTemFoto !== outroTemFoto) {
      if (esteTemFoto) porNome.set(chave, candidato);
      continue;
    }
    if (candidato.valor < anterior.valor) porNome.set(chave, candidato);
  }

  const grupos = new Map<string, CandidatoDoQuiz[]>();
  for (const candidato of porNome.values()) {
    const faixa: Faixa | null = faixaDoValor(candidato.valor);
    if (!faixa) continue;
    const chave = `${faixa}|${balde(candidato)}`;
    const lista = grupos.get(chave) || [];
    lista.push(candidato);
    grupos.set(chave, lista);
  }

  const escolhidos: CandidatoDoQuiz[] = [];
  const ids = new Set<string>();
  for (const faixa of FAIXAS) {
    for (const tipo of ["desktop-gpu", "desktop-sem", "notebook-gpu", "notebook-sem"]) {
      const lista = (grupos.get(`${faixa.id}|${tipo}`) || []).sort((a, b) => a.valor - b.valor || a.nome.localeCompare(b.nome, "pt-BR"));
      for (const item of espalhar(lista, POR_BALDE)) {
        if (ids.has(item.id)) continue;
        ids.add(item.id);
        escolhidos.push(item);
      }
    }
  }

  const ia = [...porNome.values()]
    .filter((c) => c.nivelDeIA)
    .sort((a, b) => a.valor - b.valor || a.nome.localeCompare(b.nome, "pt-BR"));
  for (const item of espalhar(ia, 8)) {
    if (ids.has(item.id)) continue;
    ids.add(item.id);
    escolhidos.push(item);
  }

  return escolhidos;
}
