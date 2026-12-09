import { readFileSync } from "fs";
import path from "path";
import {
  diaDoAno,
  DIAS_DO_PLANO,
  diasDaSemana,
  diasDoMes,
  dentroDoPlano,
  ehData,
} from "@/lib/oquefazer/datas";
import { IDS_PESSOA, lerMetas, metasZeradas, type Metas, type PessoaId } from "@/lib/oquefazer/pessoas";

export interface PostDoDia {
  rede: string;
  formato: string;
  titulo: string;
  legenda: string;
  hashtags: string[];
}

export interface BuscaDoDia {
  onde: string;
  termo: string;
  objetivo: string;
  responsavel?: string;
}

export interface TarefaDoDia {
  id: string;
  titulo: string;
  detalhe: string;
  tipo: string;
}

export interface DiaDoPlano {
  data: string;
  diaSemana: string;
  tema: string;
  promocao: string;
  post: PostDoDia | null;
  buscas: BuscaDoDia[];
  tarefas: Record<PessoaId, TarefaDoDia[]>;
  metaDia: Metas | null;
  metaAcumulada: Metas | null;
}

export interface Planner {
  ano: number;
  exemplo: boolean;
  metas: Metas;
  dias: DiaDoPlano[];
  porData: Map<string, DiaDoPlano>;
}

function texto(valor: unknown, limite = 4000): string {
  return typeof valor === "string" ? valor.trim().slice(0, limite) : "";
}

function tarefasDe(bruto: unknown): Record<PessoaId, TarefaDoDia[]> {
  const saida = {} as Record<PessoaId, TarefaDoDia[]>;
  const mapa = bruto && typeof bruto === "object" ? (bruto as Record<string, unknown>) : {};
  for (const id of IDS_PESSOA) {
    const lista = Array.isArray(mapa[id]) ? mapa[id] : [];
    saida[id] = lista
      .map((item) => {
        const t = item as Record<string, unknown>;
        const tarefaId = texto(t.id, 96);
        const titulo = texto(t.titulo, 180);
        if (!tarefaId || !titulo) return null;
        return {
          id: tarefaId,
          titulo,
          detalhe: texto(t.detalhe, 1200),
          tipo: texto(t.tipo, 32) || "gestao",
        };
      })
      .filter((t): t is TarefaDoDia => Boolean(t));
  }
  return saida;
}

function diaDe(bruto: unknown): DiaDoPlano | null {
  if (!bruto || typeof bruto !== "object") return null;
  const d = bruto as Record<string, unknown>;
  const data = texto(d.data, 10);
  if (!ehData(data)) return null;
  const postBruto = d.post && typeof d.post === "object" ? (d.post as Record<string, unknown>) : null;
  const post = postBruto
    ? {
        rede: texto(postBruto.rede, 40),
        formato: texto(postBruto.formato, 40),
        titulo: texto(postBruto.titulo, 180),
        legenda: texto(postBruto.legenda, 2000),
        hashtags: Array.isArray(postBruto.hashtags) ? postBruto.hashtags.map((h) => texto(h, 60)).filter(Boolean) : [],
      }
    : null;
  const buscas: BuscaDoDia[] = [];
  if (Array.isArray(d.buscas)) {
    for (const item of d.buscas) {
      const b = item as Record<string, unknown>;
      const onde = texto(b.onde, 80);
      const termo = texto(b.termo, 200);
      if (!onde || !termo) continue;
      const busca: BuscaDoDia = { onde, termo, objetivo: texto(b.objetivo, 400) };
      const responsavel = texto(b.responsavel, 32);
      if (responsavel) busca.responsavel = responsavel;
      buscas.push(busca);
    }
  }
  const metaDiaBruta = d.metaDia && typeof d.metaDia === "object" ? lerMetas(d.metaDia as Record<string, unknown>) : null;
  const metaAcumulada =
    d.metaAcumulada && typeof d.metaAcumulada === "object" ? lerMetas(d.metaAcumulada as Record<string, unknown>) : null;
  return {
    data,
    diaSemana: texto(d.diaSemana, 16),
    tema: texto(d.tema, 180),
    promocao: texto(d.promocao, 240),
    post: post && (post.titulo || post.legenda) ? post : null,
    buscas,
    tarefas: tarefasDe(d.tarefas),
    metaDia: metaDiaBruta,
    metaAcumulada,
  };
}

let cache: Planner | null = null;

// O arquivo tem 365 dias (~3,5 MB). Lê uma vez por instância e fica em memória.
// A página só desenha o dia, a semana ou o mês pedido — o JSON inteiro não vai para o navegador.
const ARQUIVO_DO_PLANO = path.join(process.cwd(), "data", "oquefazer", "planner-2027.json");

export function carregarPlanner(): Planner {
  if (cache) return cache;
  const bruto = JSON.parse(readFileSync(ARQUIVO_DO_PLANO, "utf8")) as {
    ano?: number;
    exemplo?: boolean;
    metas?: Record<string, unknown>;
    dias?: unknown[];
  };
  const dias = (bruto.dias || []).map(diaDe).filter((d): d is DiaDoPlano => Boolean(d));
  dias.sort((a, b) => a.data.localeCompare(b.data));
  cache = {
    ano: Number(bruto.ano) || 2027,
    exemplo: Boolean(bruto.exemplo),
    metas: lerMetas(bruto.metas),
    dias,
    porData: new Map(dias.map((d) => [d.data, d])),
  };
  return cache;
}

export function diaPorData(iso: string, planner = carregarPlanner()): DiaDoPlano | null {
  return planner.porData.get(iso) ?? null;
}

export function semanaDo(iso: string, planner = carregarPlanner()): DiaDoPlano[] {
  return diasDaSemana(iso).map((data) => diaPorData(data, planner) ?? diaVazio(data));
}

export function mesDo(ano: number, mes: number, planner = carregarPlanner()): DiaDoPlano[] {
  return diasDoMes(ano, mes).map((data) => diaPorData(data, planner) ?? diaVazio(data));
}

function diaVazio(data: string): DiaDoPlano {
  return {
    data,
    diaSemana: "",
    tema: "",
    promocao: "",
    post: null,
    buscas: [],
    tarefas: tarefasDe(null),
    metaDia: null,
    metaAcumulada: null,
  };
}

export function acharTarefa(id: string, planner = carregarPlanner()): { pessoa: PessoaId; dia: string } | null {
  for (const dia of planner.dias) {
    for (const pessoa of IDS_PESSOA) {
      if (dia.tarefas[pessoa].some((t) => t.id === id)) return { pessoa, dia: dia.data };
    }
  }
  return null;
}

/** Cota do dia: a do arquivo, quando existe; senão a meta anual dividida pelos 365 dias. */
export function cotaDoDia(iso: string, planner = carregarPlanner()): { metas: Metas; prevista: boolean } {
  const dia = dentroDoPlano(iso) ? diaPorData(iso, planner) : null;
  if (dia?.metaDia) return { metas: dia.metaDia, prevista: false };
  const metas = metasZeradas();
  for (const id of IDS_PESSOA) metas[id] = planner.metas[id] / DIAS_DO_PLANO;
  return { metas, prevista: true };
}

export function acumuladaDoDia(iso: string, planner = carregarPlanner()): { metas: Metas; prevista: boolean } {
  const dia = diaPorData(iso, planner);
  if (dia?.metaAcumulada) return { metas: dia.metaAcumulada, prevista: false };
  const metas = metasZeradas();
  const fim = dentroDoPlano(iso) ? iso : planner.dias[0]?.data;
  if (!fim) return { metas, prevista: true };
  for (const id of IDS_PESSOA) {
    let soma = 0;
    for (let cursor = "2027-01-01"; cursor <= fim; cursor = proximo(cursor)) {
      soma += cotaDoDia(cursor, planner).metas[id];
      if (cursor === fim) break;
    }
    metas[id] = soma;
  }
  return { metas, prevista: true };
}

function proximo(iso: string): string {
  const [ano, mes, dia] = iso.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia + 1));
  const m = String(data.getUTCMonth() + 1).padStart(2, "0");
  const d = String(data.getUTCDate()).padStart(2, "0");
  return `${data.getUTCFullYear()}-${m}-${d}`;
}

export function metaNoPeriodo(de: string, ate: string, planner = carregarPlanner()): Metas {
  const metas = metasZeradas();
  if (!ehData(de) || !ehData(ate) || de > ate) return metas;
  for (const id of IDS_PESSOA) {
    let soma = 0;
    for (let cursor = de; cursor <= ate; cursor = proximo(cursor)) soma += cotaDoDia(cursor, planner).metas[id];
    metas[id] = Math.round(soma);
  }
  return metas;
}

export function textoDoPost(post: PostDoDia): string {
  const tags = post.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ");
  return [`Rede: ${post.rede}`, `Formato: ${post.formato}`, `Título: ${post.titulo}`, "", post.legenda, "", tags]
    .filter((linha, i, lista) => linha !== "" || (i > 0 && lista[i - 1] !== ""))
    .join("\n")
    .trim();
}

export function tarefasVisiveis(dia: DiaDoPlano, pessoa: PessoaId | "todas"): { pessoa: PessoaId; tarefa: TarefaDoDia }[] {
  const pessoas = pessoa === "todas" ? IDS_PESSOA : [pessoa];
  const saida: { pessoa: PessoaId; tarefa: TarefaDoDia }[] = [];
  for (const id of pessoas) for (const tarefa of dia.tarefas[id]) saida.push({ pessoa: id, tarefa });
  return saida;
}

export function buscasVisiveis(dia: DiaDoPlano, pessoa: PessoaId | "todas"): BuscaDoDia[] {
  if (pessoa === "todas") return dia.buscas;
  return dia.buscas.filter((b) => !b.responsavel || b.responsavel === pessoa);
}

export function resumoDoPlanner(planner = carregarPlanner()): { dias: number; exemplo: boolean; ate: string | null } {
  return {
    dias: planner.dias.length,
    exemplo: planner.exemplo,
    ate: planner.dias.length ? planner.dias[planner.dias.length - 1].data : null,
  };
}

export function fatiaDoAno(iso: string): number {
  if (!dentroDoPlano(iso)) return 0;
  return diaDoAno(iso) / DIAS_DO_PLANO;
}
