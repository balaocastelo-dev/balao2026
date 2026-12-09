// Conduz o follow-up: primeira mensagem, respostas e a sequência
// do dia 0, 1, 3, 6, 10 e 15. Para na hora se o cliente pedir para sair.
// Quer fechar ou falar com gente: a IA para e o vendedor é avisado.

import { randomUUID } from "crypto";
import {
  atualizarLead,
  bancoLigado,
  criarAviso,
  criarLead as gravarLead,
  gravarMensagem,
  leadPeloWhatsApp,
  leadsVencidos,
  lerLead,
  listarAvisos,
  listarLeads,
  listarMensagens,
  marcarAvisoLido,
  reivindicarEnvio,
  inserirVenda,
  type LeadGravado,
  type MensagemGravada,
} from "@/lib/oquefazer/banco";
import { agoraUtcSql, dentroDoHorarioComercial, dentroDoPlano, hojeNoFuso, INICIO_DO_PLANO, proximoHorarioComercial } from "@/lib/oquefazer/datas";
import {
  atrasoCurto,
  intencaoDoCliente,
  lerDataSql,
  lerMensagemRecebida,
  MAX_FOLLOWUPS,
  normalizarWhatsApp,
  proximoDepoisDeEnviar,
  sqlDoProximo,
  textoDeEntrega,
  textoDeParada,
  textoParaOVendedor,
} from "@/lib/oquefazer/followup";
import { redigirMensagem, provedorDeIa } from "@/lib/oquefazer/ia";
import { ehPessoa } from "@/lib/oquefazer/pessoas";
import { enviarTextoDaLoja, viaDeEnvio, whatsappDoVendedor } from "@/lib/oquefazer/whatsapp";
import type { StatusLead } from "@/lib/oquefazer/regras";

function agora(): Date {
  return new Date();
}

export function integracoes() {
  return {
    banco: bancoLigado(),
    envio: viaDeEnvio(),
    ia: provedorDeIa(),
    webhook: Boolean(process.env.OQUEFAZER_WEBHOOK_SEGREDO),
    meuBling: Boolean((process.env.MEU_BLING_CHAVE || "").trim()),
  };
}

export async function painel(): Promise<{
  leads: LeadGravado[];
  avisos: Awaited<ReturnType<typeof listarAvisos>>;
  integracoes: ReturnType<typeof integracoes>;
}> {
  if (!bancoLigado()) return { leads: [], avisos: [], integracoes: integracoes() };
  const [leads, avisos] = await Promise.all([listarLeads(), listarAvisos()]);
  return { leads, avisos, integracoes: integracoes() };
}

export async function conversa(id: string): Promise<{ lead: LeadGravado; mensagens: MensagemGravada[] } | null> {
  const lead = await lerLead(id);
  if (!lead) return null;
  return { lead, mensagens: await listarMensagens(id) };
}

export async function dispensarAviso(id: number): Promise<void> {
  await marcarAvisoLido(id);
}

export async function abrirLead(entrada: {
  nome: string;
  whatsapp: string;
  vendedor: string;
  interesse: string;
  observacoes: string;
}): Promise<{ ok: true; id: string } | { ok: false; erro: string }> {
  if (!bancoLigado()) return { ok: false, erro: "Banco da loja não configurado (MYSQL_*)." };
  const nome = entrada.nome.trim().slice(0, 120);
  const whatsapp = normalizarWhatsApp(entrada.whatsapp);
  if (nome.length < 2) return { ok: false, erro: "Diga o nome do cliente." };
  if (!whatsapp) return { ok: false, erro: "WhatsApp inválido. Use DDD e número." };
  if (!ehPessoa(entrada.vendedor)) return { ok: false, erro: "Escolha o vendedor responsável." };
  const interesse = entrada.interesse.trim().slice(0, 2000);
  if (interesse.length < 2) return { ok: false, erro: "Diga o que o cliente quer ou o orçamento." };
  const id = randomUUID();
  const quando = proximoHorarioComercial(agora());
  await gravarLead({
    id,
    nome,
    whatsapp,
    vendedor: entrada.vendedor,
    interesse,
    observacoes: entrada.observacoes.trim().slice(0, 2000),
    proximoEnvio: sqlDoProximo(quando),
  });
  await processarFila(4);
  return { ok: true, id };
}

export async function agir(
  id: string,
  acao: "pausar" | "retomar" | "vendido" | "perdido",
  extra: { qtd?: number; valor?: number; dia?: string } = {}
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const lead = await lerLead(id);
  if (!lead) return { ok: false, erro: "Lead não encontrado." };
  if (acao === "pausar") {
    if (lead.status === "nao_contatar" || lead.status === "vendido") return { ok: false, erro: "Este lead não volta para a fila." };
    await atualizarLead(id, {
      status: "parado",
      motivo: "manual",
      statusAntes: lead.status === "parado" ? lead.statusAntes : lead.status,
      proximoEnvio: null,
    });
    await gravarMensagem({ leadId: id, direcao: "sistema", texto: "Follow-up pausado na tela.", origem: "sistema" });
    return { ok: true };
  }
  if (acao === "retomar") {
    if (lead.status === "nao_contatar") return { ok: false, erro: "O cliente pediu para não ser contatado." };
    if (lead.status !== "parado") return { ok: false, erro: "Só um lead parado pode ser retomado." };
    if (lead.semResposta >= MAX_FOLLOWUPS) return { ok: false, erro: "As 6 mensagens sem resposta já foram enviadas." };
    const anterior = lead.statusAntes === "respondeu" || lead.statusAntes === "ativo" ? lead.statusAntes : "ativo";
    await atualizarLead(id, {
      status: anterior,
      motivo: "",
      proximoTipo: "followup",
      proximoEnvio: sqlDoProximo(proximoHorarioComercial(agora())),
    });
    await gravarMensagem({ leadId: id, direcao: "sistema", texto: "Follow-up retomado.", origem: "sistema" });
    await processarFila(2);
    return { ok: true };
  }
  if (acao === "perdido") {
    await atualizarLead(id, { status: "perdido", motivo: "manual", proximoEnvio: null, proximoTipo: null });
    await gravarMensagem({ leadId: id, direcao: "sistema", texto: "Marcado como perdido.", origem: "sistema" });
    return { ok: true };
  }
  const qtd = Number(extra.qtd);
  const valor = Number(extra.valor);
  await atualizarLead(id, { status: "vendido", motivo: "manual", proximoEnvio: null, proximoTipo: null });
  if (Number.isInteger(qtd) && qtd > 0 && qtd <= 99 && Number.isFinite(valor) && valor >= 0 && valor <= 10_000_000) {
    await inserirVenda({
      pessoa: lead.vendedor,
      dia: extra.dia && dentroDoPlano(extra.dia) ? extra.dia : diaDaVenda(),
      qtd,
      valor,
      origem: "manual",
      item: `Lead ${lead.nome}`,
    });
  }
  await gravarMensagem({ leadId: id, direcao: "sistema", texto: "Marcado como vendido. A IA parou.", origem: "sistema" });
  return { ok: true };
}

function diaDaVenda(): string {
  const hoje = hojeNoFuso();
  return dentroDoPlano(hoje) ? hoje : INICIO_DO_PLANO;
}

export async function receberWhatsApp(corpo: unknown): Promise<{ ok: boolean; ignorada?: boolean; duplicada?: boolean }> {
  if (!bancoLigado()) return { ok: false };
  const recebida = lerMensagemRecebida(corpo);
  if (!recebida) return { ok: true, ignorada: true };
  const lead = await leadPeloWhatsApp(recebida.de.slice(-11));
  if (!lead) return { ok: true, ignorada: true };
  const gravacao = await gravarMensagem({
    leadId: lead.id,
    direcao: "entrada",
    texto: recebida.texto,
    origem: "cliente",
    externoId: recebida.id || null,
  });
  if (gravacao === "duplicada") return { ok: true, duplicada: true };
  if (lead.status === "vendido" || lead.status === "perdido" || lead.status === "nao_contatar") return { ok: true };
  const intencao = intencaoDoCliente(recebida.texto);
  if (intencao === "parar") {
    await parar(lead);
    return { ok: true };
  }
  if (intencao === "fechar" || intencao === "humano") {
    await entregar(lead, intencao);
    return { ok: true };
  }
  if (lead.status === "parado" && lead.motivo === "manual") return { ok: true };
  if (lead.status === "quer_fechar") return { ok: true };
  const quando = proximoHorarioComercial(agora());
  await atualizarLead(lead.id, {
    status: "respondeu",
    motivo: "",
    semResposta: 0,
    ancora: null,
    proximoTipo: "resposta",
    proximoEnvio: sqlDoProximo(quando),
  });
  if (quando.getTime() - agora().getTime() < 5_000) await processarFila(4);
  return { ok: true };
}

async function parar(lead: LeadGravado): Promise<void> {
  await atualizarLead(lead.id, { status: "nao_contatar", motivo: "pedido", proximoEnvio: null, proximoTipo: null });
  await tentarEnviar(lead, textoDeParada(lead.nome), "modelo");
}

async function entregar(lead: LeadGravado, motivo: "fechar" | "humano"): Promise<void> {
  await atualizarLead(lead.id, { status: "quer_fechar", motivo, proximoEnvio: null, proximoTipo: null });
  await tentarEnviar(lead, textoDeEntrega(lead.nome, lead.vendedor), "modelo");
  const aviso = textoParaOVendedor(lead, motivo);
  await criarAviso({ leadId: lead.id, vendedor: lead.vendedor, texto: aviso });
  const numero = whatsappDoVendedor(lead.vendedor);
  if (numero) {
    try {
      await enviarTextoDaLoja(numero, aviso);
      await gravarMensagem({ leadId: lead.id, direcao: "sistema", texto: "Vendedor avisado no WhatsApp e na tela.", origem: "sistema" });
    } catch (erro) {
      await gravarMensagem({
        leadId: lead.id,
        direcao: "sistema",
        texto: `Aviso na tela. O WhatsApp do vendedor não saiu: ${(erro as Error).message}`.slice(0, 500),
        origem: "sistema",
      });
    }
  } else {
    await gravarMensagem({
      leadId: lead.id,
      direcao: "sistema",
      texto: `Aviso na tela para ${lead.vendedor}. Para avisar também no WhatsApp, configure OQUEFAZER_AVISO_${lead.vendedor.toUpperCase()}.`,
      origem: "sistema",
    });
  }
}

async function tentarEnviar(lead: LeadGravado, texto: string, origem: string): Promise<boolean> {
  try {
    await enviarTextoDaLoja(lead.whatsapp, texto);
    await gravarMensagem({ leadId: lead.id, direcao: "saida", texto, origem });
    return true;
  } catch (erro) {
    await gravarMensagem({
      leadId: lead.id,
      direcao: "sistema",
      texto: `Mensagem não enviada: ${(erro as Error).message}`.slice(0, 500),
      origem: "sistema",
    });
    return false;
  }
}

export async function processarFila(limite = 8): Promise<{ olhados: number; enviados: number }> {
  if (!bancoLigado()) return { olhados: 0, enviados: 0 };
  const vencidos = await leadsVencidos(agoraUtcSql(agora()), limite);
  let enviados = 0;
  for (const lead of vencidos) {
    const ok = await processarUm(lead);
    if (ok) enviados += 1;
  }
  return { olhados: vencidos.length, enviados };
}

async function processarUm(lead: LeadGravado): Promise<boolean> {
  const instante = agora();
  if (!dentroDoHorarioComercial(instante)) {
    await atualizarLead(lead.id, { proximoEnvio: sqlDoProximo(proximoHorarioComercial(instante)), proximoTipo: lead.proximoTipo });
    return false;
  }
  const levou = await reivindicarEnvio(lead.id, agoraUtcSql(instante));
  if (!levou) return false;
  const mensagens = await listarMensagens(lead.id);
  const historico = mensagens
    .filter((m) => m.direcao !== "sistema")
    .map((m) => ({ direcao: m.direcao, texto: m.texto }));
  const modo = lead.proximoTipo === "resposta" ? "resposta" : "followup";
  const passo = modo === "resposta" ? 0 : lead.semResposta;
  if (modo === "followup" && lead.semResposta >= MAX_FOLLOWUPS) {
    await atualizarLead(lead.id, { status: "parado", motivo: "limite", proximoEnvio: null, proximoTipo: null });
    return false;
  }
  const redigido = await redigirMensagem({
    passo,
    nome: lead.nome,
    vendedor: lead.vendedor,
    interesse: lead.interesse,
    observacoes: lead.observacoes,
    historico,
    modo,
  });
  if (redigido.acao === "parar") {
    await parar(lead);
    return true;
  }
  if (redigido.acao === "fechar" || redigido.acao === "humano") {
    await entregar(lead, redigido.acao);
    return true;
  }
  const saiu = await tentarEnviar(lead, redigido.texto, provedorDeIa() ? "ia" : "modelo");
  if (!saiu) {
    await atualizarLead(lead.id, {
      proximoEnvio: sqlDoProximo(atrasoCurto(instante)),
      proximoTipo: modo,
      status: lead.status === "respondeu" ? "respondeu" : "ativo",
    });
    return false;
  }
  if (modo === "resposta") {
    const proximo = proximoDepoisDeEnviar(instante, 1, instante);
    await atualizarLead(lead.id, {
      status: "respondeu",
      semResposta: 1,
      ancora: agoraUtcSql(instante),
      proximoEnvio: sqlDoProximo(proximo),
      proximoTipo: proximo ? "followup" : null,
      motivo: proximo ? "" : "limite",
    });
    return true;
  }
  const ancora = lerDataSql(lead.ancora) || instante;
  const enviados = lead.semResposta + 1;
  const proximo = proximoDepoisDeEnviar(ancora, enviados, instante);
  const status: StatusLead = proximo ? (lead.status === "respondeu" ? "respondeu" : "ativo") : "parado";
  await atualizarLead(lead.id, {
    status,
    motivo: proximo ? "" : "limite",
    semResposta: enviados,
    ancora: lead.ancora || agoraUtcSql(ancora),
    proximoEnvio: sqlDoProximo(proximo),
    proximoTipo: proximo ? "followup" : null,
  });
  return true;
}
