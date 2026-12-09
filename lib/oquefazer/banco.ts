// Checkboxes, vendas, leads e avisos.
//
// O cliente ainda se chama `turso` (lib/turso.ts). Nas páginas do site ele
// grava no MySQL da Hostinger (MYSQL_*). É o banco compartilhado: quem marca
// a tarefa aqui vê a mesma marcação em outro celular. As tabelas nascem na
// primeira gravação (CREATE IF NOT EXISTS), sem varrer a loja.

import { isTursoActive, turso } from "@/lib/turso";
import { agoraUtcSql } from "@/lib/oquefazer/datas";
import type { PessoaId } from "@/lib/oquefazer/pessoas";
import type { StatusLead } from "@/lib/oquefazer/regras";

export function bancoLigado(): boolean {
  return isTursoActive();
}

const TABELAS = [
  `CREATE TABLE IF NOT EXISTS oq_tarefa_feita (
    tarefa_id VARCHAR(96) NOT NULL PRIMARY KEY,
    pessoa VARCHAR(32) NOT NULL,
    dia DATE NOT NULL,
    feito_em DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS oq_venda (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    pessoa VARCHAR(32) NOT NULL,
    dia DATE NOT NULL,
    qtd INT NOT NULL,
    valor DECIMAL(12,2) NOT NULL,
    origem VARCHAR(16) NOT NULL,
    sistema_id VARCHAR(64) NULL,
    item VARCHAR(180) NOT NULL DEFAULT '',
    criado_em DATETIME NOT NULL,
    UNIQUE KEY uk_oq_venda_sistema (sistema_id),
    KEY idx_oq_venda_dia (dia)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS oq_lead (
    id CHAR(36) NOT NULL PRIMARY KEY,
    nome VARCHAR(120) NOT NULL,
    whatsapp VARCHAR(20) NOT NULL,
    vendedor VARCHAR(32) NOT NULL,
    interesse TEXT,
    observacoes TEXT,
    status VARCHAR(20) NOT NULL,
    motivo VARCHAR(40) NOT NULL DEFAULT '',
    status_antes VARCHAR(20) NOT NULL DEFAULT '',
    sem_resposta INT NOT NULL DEFAULT 0,
    ancora DATETIME NULL,
    proximo_envio DATETIME NULL,
    proximo_tipo VARCHAR(16) NULL,
    criado_em DATETIME NOT NULL,
    atualizado_em DATETIME NOT NULL,
    KEY idx_oq_lead_fila (status, proximo_envio),
    KEY idx_oq_lead_whatsapp (whatsapp)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS oq_mensagem (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    lead_id CHAR(36) NOT NULL,
    direcao VARCHAR(8) NOT NULL,
    texto TEXT NOT NULL,
    origem VARCHAR(16) NOT NULL,
    externo_id VARCHAR(80) NULL,
    criada_em DATETIME NOT NULL,
    UNIQUE KEY uk_oq_msg_ext (externo_id),
    KEY idx_oq_msg_lead (lead_id, id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS oq_aviso (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    lead_id CHAR(36) NOT NULL,
    vendedor VARCHAR(32) NOT NULL,
    texto VARCHAR(500) NOT NULL,
    lido TINYINT NOT NULL DEFAULT 0,
    criado_em DATETIME NOT NULL,
    KEY idx_oq_aviso (lido, id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

let esquema: Promise<void> | null = null;

export async function garantirEsquema(): Promise<void> {
  if (!isTursoActive()) throw new Error("Banco da loja não configurado (MYSQL_*).");
  if (!esquema) {
    esquema = (async () => {
      for (const sql of TABELAS) await turso.execute(sql);
    })().catch((erro) => {
      esquema = null;
      throw erro;
    });
  }
  return esquema;
}

export function ehDuplicata(erro: unknown): boolean {
  const e = erro as { code?: string; errno?: number; message?: string };
  return e?.code === "ER_DUP_ENTRY" || e?.errno === 1062 || /duplicate/i.test(String(e?.message || ""));
}

function texto(valor: unknown): string {
  if (valor == null) return "";
  return String(valor);
}

function diaDe(valor: unknown): string {
  return texto(valor).slice(0, 10);
}

export async function listarFeitas(ids: string[]): Promise<Set<string>> {
  const feitas = new Set<string>();
  if (!ids.length || !isTursoActive()) return feitas;
  await garantirEsquema();
  const marcas = ids.map(() => "?").join(",");
  const res = await turso.execute({
    sql: `SELECT tarefa_id FROM oq_tarefa_feita WHERE tarefa_id IN (${marcas})`,
    args: ids,
  });
  for (const linha of res.rows) feitas.add(texto(linha.tarefa_id));
  return feitas;
}

export async function marcarTarefa(id: string, pessoa: PessoaId, dia: string, feito: boolean): Promise<void> {
  await garantirEsquema();
  if (feito) {
    await turso.execute({
      sql: `INSERT INTO oq_tarefa_feita (tarefa_id, pessoa, dia, feito_em) VALUES (?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE feito_em = VALUES(feito_em), pessoa = VALUES(pessoa), dia = VALUES(dia)`,
      args: [id, pessoa, dia, agoraUtcSql()],
    });
    return;
  }
  await turso.execute({ sql: "DELETE FROM oq_tarefa_feita WHERE tarefa_id = ?", args: [id] });
}

export interface VendaGravada {
  id: number;
  pessoa: string;
  dia: string;
  qtd: number;
  valor: number;
  origem: string;
  sistemaId: string;
  item: string;
  criadoEm: string;
}

function vendaDe(linha: Record<string, unknown>): VendaGravada {
  return {
    id: Number(linha.id),
    pessoa: texto(linha.pessoa),
    dia: diaDe(linha.dia),
    qtd: Number(linha.qtd) || 0,
    valor: Number(linha.valor) || 0,
    origem: texto(linha.origem),
    sistemaId: texto(linha.sistema_id),
    item: texto(linha.item),
    criadoEm: texto(linha.criado_em),
  };
}

export async function listarVendas(de: string, ate: string): Promise<VendaGravada[]> {
  if (!isTursoActive()) return [];
  await garantirEsquema();
  const res = await turso.execute({
    sql: `SELECT id, pessoa, dia, qtd, valor, origem, sistema_id, item, criado_em
          FROM oq_venda WHERE dia >= ? AND dia <= ? ORDER BY dia, id`,
    args: [de, ate],
  });
  return res.rows.map(vendaDe);
}

export async function inserirVenda(venda: {
  pessoa: PessoaId;
  dia: string;
  qtd: number;
  valor: number;
  origem: "manual" | "sistema";
  sistemaId?: string | null;
  item?: string;
}): Promise<"gravada" | "duplicada"> {
  await garantirEsquema();
  try {
    await turso.execute({
      sql: `INSERT INTO oq_venda (pessoa, dia, qtd, valor, origem, sistema_id, item, criado_em)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        venda.pessoa,
        venda.dia,
        venda.qtd,
        venda.valor,
        venda.origem,
        venda.sistemaId || null,
        (venda.item || "").slice(0, 180),
        agoraUtcSql(),
      ],
    });
    return "gravada";
  } catch (erro) {
    if (ehDuplicata(erro)) return "duplicada";
    throw erro;
  }
}

export async function apagarVendaManual(id: number): Promise<boolean> {
  await garantirEsquema();
  const res = await turso.execute({
    sql: "DELETE FROM oq_venda WHERE id = ? AND origem = 'manual'",
    args: [id],
  });
  return res.rowsAffected > 0;
}

export async function sistemasJaGravados(ids: string[]): Promise<Set<string>> {
  const tem = new Set<string>();
  if (!ids.length) return tem;
  await garantirEsquema();
  const marcas = ids.map(() => "?").join(",");
  const res = await turso.execute({
    sql: `SELECT sistema_id FROM oq_venda WHERE sistema_id IN (${marcas})`,
    args: ids,
  });
  for (const linha of res.rows) tem.add(texto(linha.sistema_id));
  return tem;
}

export interface LeadGravado {
  id: string;
  nome: string;
  whatsapp: string;
  vendedor: PessoaId;
  interesse: string;
  observacoes: string;
  status: StatusLead;
  motivo: string;
  statusAntes: string;
  semResposta: number;
  ancora: string | null;
  proximoEnvio: string | null;
  proximoTipo: "followup" | "resposta" | null;
  criadoEm: string;
  atualizadoEm: string;
}

function leadDe(linha: Record<string, unknown>): LeadGravado {
  const tipo = texto(linha.proximo_tipo);
  return {
    id: texto(linha.id),
    nome: texto(linha.nome),
    whatsapp: texto(linha.whatsapp),
    vendedor: texto(linha.vendedor) as PessoaId,
    interesse: texto(linha.interesse),
    observacoes: texto(linha.observacoes),
    status: texto(linha.status) as StatusLead,
    motivo: texto(linha.motivo),
    statusAntes: texto(linha.status_antes),
    semResposta: Number(linha.sem_resposta) || 0,
    ancora: texto(linha.ancora) || null,
    proximoEnvio: texto(linha.proximo_envio) || null,
    proximoTipo: tipo === "followup" || tipo === "resposta" ? tipo : null,
    criadoEm: texto(linha.criado_em),
    atualizadoEm: texto(linha.atualizado_em),
  };
}

const COLUNAS_LEAD = `id, nome, whatsapp, vendedor, interesse, observacoes, status, motivo, status_antes,
  sem_resposta, ancora, proximo_envio, proximo_tipo, criado_em, atualizado_em`;

export async function criarLead(lead: {
  id: string;
  nome: string;
  whatsapp: string;
  vendedor: PessoaId;
  interesse: string;
  observacoes: string;
  proximoEnvio: string | null;
}): Promise<void> {
  await garantirEsquema();
  const agora = agoraUtcSql();
  await turso.execute({
    sql: `INSERT INTO oq_lead
      (id, nome, whatsapp, vendedor, interesse, observacoes, status, motivo, status_antes, sem_resposta, ancora, proximo_envio, proximo_tipo, criado_em, atualizado_em)
      VALUES (?, ?, ?, ?, ?, ?, 'ativo', '', '', 0, NULL, ?, 'followup', ?, ?)`,
    args: [lead.id, lead.nome, lead.whatsapp, lead.vendedor, lead.interesse, lead.observacoes, lead.proximoEnvio, agora, agora],
  });
}

export async function listarLeads(): Promise<LeadGravado[]> {
  if (!isTursoActive()) return [];
  await garantirEsquema();
  const res = await turso.execute(`SELECT ${COLUNAS_LEAD} FROM oq_lead ORDER BY atualizado_em DESC LIMIT 300`);
  return res.rows.map(leadDe);
}

export async function lerLead(id: string): Promise<LeadGravado | null> {
  await garantirEsquema();
  const res = await turso.execute({ sql: `SELECT ${COLUNAS_LEAD} FROM oq_lead WHERE id = ? LIMIT 1`, args: [id] });
  return res.rows[0] ? leadDe(res.rows[0]) : null;
}

export async function leadPeloWhatsApp(ultimos11: string): Promise<LeadGravado | null> {
  await garantirEsquema();
  const res = await turso.execute({
    sql: `SELECT ${COLUNAS_LEAD} FROM oq_lead WHERE RIGHT(whatsapp, 11) = ? ORDER BY atualizado_em DESC LIMIT 1`,
    args: [ultimos11],
  });
  return res.rows[0] ? leadDe(res.rows[0]) : null;
}

export interface PatchLead {
  status?: StatusLead;
  motivo?: string;
  statusAntes?: string;
  semResposta?: number;
  ancora?: string | null;
  proximoEnvio?: string | null;
  proximoTipo?: "followup" | "resposta" | null;
}

export async function atualizarLead(id: string, patch: PatchLead): Promise<void> {
  await garantirEsquema();
  const sets = ["atualizado_em = ?"];
  const args: unknown[] = [agoraUtcSql()];
  const campos: [keyof PatchLead, string][] = [
    ["status", "status"],
    ["motivo", "motivo"],
    ["statusAntes", "status_antes"],
    ["semResposta", "sem_resposta"],
    ["ancora", "ancora"],
    ["proximoEnvio", "proximo_envio"],
    ["proximoTipo", "proximo_tipo"],
  ];
  for (const [chave, coluna] of campos) {
    if (patch[chave] !== undefined) {
      sets.push(`${coluna} = ?`);
      args.push(patch[chave]);
    }
  }
  args.push(id);
  await turso.execute({ sql: `UPDATE oq_lead SET ${sets.join(", ")} WHERE id = ?`, args });
}

export async function leadsVencidos(agoraSql: string, limite: number): Promise<LeadGravado[]> {
  if (!isTursoActive()) return [];
  await garantirEsquema();
  const res = await turso.execute({
    sql: `SELECT ${COLUNAS_LEAD} FROM oq_lead
          WHERE status IN ('ativo', 'respondeu') AND proximo_envio IS NOT NULL AND proximo_envio <= ?
          ORDER BY proximo_envio LIMIT ?`,
    args: [agoraSql, limite],
  });
  return res.rows.map(leadDe);
}

/** Tira o horário da fila. Só um cron leva o lead: o outro vê zero linhas. */
export async function reivindicarEnvio(id: string, agoraSql: string): Promise<boolean> {
  await garantirEsquema();
  const res = await turso.execute({
    sql: `UPDATE oq_lead SET proximo_envio = NULL, atualizado_em = ?
          WHERE id = ? AND proximo_envio IS NOT NULL AND proximo_envio <= ?
            AND status IN ('ativo', 'respondeu')`,
    args: [agoraSql, id, agoraSql],
  });
  return res.rowsAffected > 0;
}

export interface MensagemGravada {
  id: number;
  leadId: string;
  direcao: string;
  texto: string;
  origem: string;
  criadaEm: string;
}

export async function gravarMensagem(msg: {
  leadId: string;
  direcao: "saida" | "entrada" | "sistema";
  texto: string;
  origem: string;
  externoId?: string | null;
}): Promise<"gravada" | "duplicada"> {
  await garantirEsquema();
  try {
    await turso.execute({
      sql: `INSERT INTO oq_mensagem (lead_id, direcao, texto, origem, externo_id, criada_em) VALUES (?, ?, ?, ?, ?, ?)`,
      args: [msg.leadId, msg.direcao, msg.texto.slice(0, 4000), msg.origem, msg.externoId || null, agoraUtcSql()],
    });
    return "gravada";
  } catch (erro) {
    if (ehDuplicata(erro)) return "duplicada";
    throw erro;
  }
}

export async function listarMensagens(leadId: string): Promise<MensagemGravada[]> {
  await garantirEsquema();
  const res = await turso.execute({
    sql: `SELECT id, lead_id, direcao, texto, origem, criada_em FROM oq_mensagem WHERE lead_id = ? ORDER BY id`,
    args: [leadId],
  });
  return res.rows.map((linha) => ({
    id: Number(linha.id),
    leadId: texto(linha.lead_id),
    direcao: texto(linha.direcao),
    texto: texto(linha.texto),
    origem: texto(linha.origem),
    criadaEm: texto(linha.criada_em),
  }));
}

export interface AvisoGravado {
  id: number;
  leadId: string;
  vendedor: string;
  texto: string;
  lido: boolean;
  criadoEm: string;
}

export async function criarAviso(aviso: { leadId: string; vendedor: string; texto: string }): Promise<void> {
  await garantirEsquema();
  await turso.execute({
    sql: `INSERT INTO oq_aviso (lead_id, vendedor, texto, lido, criado_em) VALUES (?, ?, ?, 0, ?)`,
    args: [aviso.leadId, aviso.vendedor, aviso.texto.slice(0, 500), agoraUtcSql()],
  });
}

export async function listarAvisos(): Promise<AvisoGravado[]> {
  if (!isTursoActive()) return [];
  await garantirEsquema();
  const res = await turso.execute(
    `SELECT id, lead_id, vendedor, texto, lido, criado_em FROM oq_aviso WHERE lido = 0 ORDER BY id DESC LIMIT 30`
  );
  return res.rows.map((linha) => ({
    id: Number(linha.id),
    leadId: texto(linha.lead_id),
    vendedor: texto(linha.vendedor),
    texto: texto(linha.texto),
    lido: Boolean(linha.lido),
    criadoEm: texto(linha.criado_em),
  }));
}

export async function marcarAvisoLido(id: number): Promise<void> {
  await garantirEsquema();
  await turso.execute({ sql: "UPDATE oq_aviso SET lido = 1 WHERE id = ?", args: [id] });
}
