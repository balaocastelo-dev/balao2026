// Entrada dos totais diários do Google Ads. O Script da conta manda o JSON.
// O token não é a senha do painel e não vai para o log.

import { timingSafeEqual } from "crypto";
import { turso } from "@/lib/turso";
import { dataUtcMysql } from "@/lib/trafego";
import { garantirEsquemaDoTrafego } from "@/lib/trafego-esquema";

export const CLIENTES_ADS = ["1469182096", "7243233797"] as const;
export const CORPO_MAX = 256 * 1024;
const LOTE = 500;

export type LinhaCampanha = {
  data: string;
  campaignId: string;
  nome: string;
  status: string | null;
  canal: string | null;
  cliques: number;
  impressoes: number;
  custoMicros: number;
  conversoes: number;
  todasConversoes: number;
};

export type LinhaConversao = {
  data: string;
  acao: string;
  categoria: string | null;
  conversoes: number;
  todas: number;
};

export type LinhaPagina = {
  data: string;
  landing: string;
  cliques: number;
  impressoes: number;
};

export type PacoteAds = {
  customerId: string;
  campanhas: LinhaCampanha[];
  conversoes: LinhaConversao[];
  paginas: LinhaPagina[];
};

export function tokenConfere(recebido: string, esperado: string) {
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  if (a.length !== b.length) {
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

function texto(valor: unknown, max: number) {
  if (typeof valor !== "string") return "";
  return valor.replace(/\s+/g, " ").trim().slice(0, max);
}

function numero(valor: unknown) {
  const n = typeof valor === "number" ? valor : Number(valor);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

function dataIso(valor: unknown) {
  const textoData = texto(valor, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(textoData) ? textoData : null;
}

export function lerPacoteAds(bruto: unknown): { ok: true; pacote: PacoteAds } | { ok: false; erro: string } {
  if (!bruto || typeof bruto !== "object") return { ok: false, erro: "JSON inválido" };
  const corpo = bruto as Record<string, unknown>;
  const customerId = texto(corpo.customerId, 16).replace(/-/g, "");
  if (!(CLIENTES_ADS as readonly string[]).includes(customerId)) return { ok: false, erro: "Conta não permitida" };

  const campanhas: LinhaCampanha[] = [];
  for (const item of Array.isArray(corpo.campanhas) ? corpo.campanhas : []) {
    if (!item || typeof item !== "object") return { ok: false, erro: "Campanha inválida" };
    const linha = item as Record<string, unknown>;
    const data = dataIso(linha.data);
    const campaignId = texto(linha.campaignId, 20);
    const nome = texto(linha.nome, 160);
    const cliques = numero(linha.cliques);
    const impressoes = numero(linha.impressoes);
    const custoMicros = numero(linha.custoMicros);
    const conversoes = numero(linha.conversoes);
    const todas = numero(linha.todasConversoes);
    if (!data || !campaignId || !nome || cliques === null || impressoes === null || custoMicros === null || conversoes === null || todas === null) {
      return { ok: false, erro: "Campanha inválida" };
    }
    campanhas.push({
      data,
      campaignId,
      nome,
      status: texto(linha.status, 16) || null,
      canal: texto(linha.canal, 24) || null,
      cliques,
      impressoes,
      custoMicros,
      conversoes,
      todasConversoes: todas,
    });
  }

  const conversoes: LinhaConversao[] = [];
  for (const item of Array.isArray(corpo.conversoes) ? corpo.conversoes : []) {
    if (!item || typeof item !== "object") return { ok: false, erro: "Conversão inválida" };
    const linha = item as Record<string, unknown>;
    const data = dataIso(linha.data);
    const acao = texto(linha.acao, 120);
    const qtd = numero(linha.conversoes);
    const todas = numero(linha.todas);
    if (!data || !acao || qtd === null || todas === null) return { ok: false, erro: "Conversão inválida" };
    conversoes.push({ data, acao, categoria: texto(linha.categoria, 40) || null, conversoes: qtd, todas });
  }

  const paginas: LinhaPagina[] = [];
  for (const item of Array.isArray(corpo.paginas) ? corpo.paginas : []) {
    if (!item || typeof item !== "object") return { ok: false, erro: "Página inválida" };
    const linha = item as Record<string, unknown>;
    const data = dataIso(linha.data);
    const landing = texto(linha.landing, 300);
    const cliques = numero(linha.cliques);
    const impressoes = numero(linha.impressoes);
    if (!data || !landing || cliques === null || impressoes === null) return { ok: false, erro: "Página inválida" };
    paginas.push({ data, landing, cliques, impressoes });
  }

  return { ok: true, pacote: { customerId, campanhas, conversoes, paginas } };
}

function lotes<T>(itens: T[], tamanho: number) {
  const saida: T[][] = [];
  for (let i = 0; i < itens.length; i += tamanho) saida.push(itens.slice(i, i + tamanho));
  return saida;
}

async function gravarLote(sqlBase: string, atualiza: string, linhas: unknown[][], colunas: number) {
  if (linhas.length === 0) return;
  for (const lote of lotes(linhas, LOTE)) {
    const marcas = lote.map(() => `(${Array.from({ length: colunas }, () => "?").join(", ")})`).join(", ");
    await turso.execute({ sql: `${sqlBase} ${marcas} ${atualiza}`, args: lote.flat() });
  }
}

export async function gravarPacoteAds(pacote: PacoteAds) {
  await garantirEsquemaDoTrafego();
  const agora = dataUtcMysql();
  await gravarLote(
    `INSERT INTO ads_diario (customer_id, campaign_id, data, campanha, status, canal, cliques, impressoes, custo_micros, conversoes, todas_conversoes, atualizado_em) VALUES`,
    `ON DUPLICATE KEY UPDATE campanha = VALUES(campanha), status = VALUES(status), canal = VALUES(canal), cliques = VALUES(cliques), impressoes = VALUES(impressoes), custo_micros = VALUES(custo_micros), conversoes = VALUES(conversoes), todas_conversoes = VALUES(todas_conversoes), atualizado_em = VALUES(atualizado_em)`,
    pacote.campanhas.map((linha) => [
      pacote.customerId,
      linha.campaignId,
      linha.data,
      linha.nome,
      linha.status,
      linha.canal,
      linha.cliques,
      linha.impressoes,
      linha.custoMicros,
      linha.conversoes,
      linha.todasConversoes,
      agora,
    ]),
    12
  );
  await gravarLote(
    `INSERT INTO ads_conversoes_diario (customer_id, data, acao, categoria, conversoes, todas, atualizado_em) VALUES`,
    `ON DUPLICATE KEY UPDATE categoria = VALUES(categoria), conversoes = VALUES(conversoes), todas = VALUES(todas), atualizado_em = VALUES(atualizado_em)`,
    pacote.conversoes.map((linha) => [pacote.customerId, linha.data, linha.acao, linha.categoria, linha.conversoes, linha.todas, agora]),
    7
  );
  await gravarLote(
    `INSERT INTO ads_pagina_diario (customer_id, data, landing, cliques, impressoes, atualizado_em) VALUES`,
    `ON DUPLICATE KEY UPDATE cliques = VALUES(cliques), impressoes = VALUES(impressoes), atualizado_em = VALUES(atualizado_em)`,
    pacote.paginas.map((linha) => [pacote.customerId, linha.data, linha.landing, linha.cliques, linha.impressoes, agora]),
    6
  );
  return { campanhas: pacote.campanhas.length, conversoes: pacote.conversoes.length, paginas: pacote.paginas.length };
}
