// Servidor do WhatsApp da loja — versão Evolution API.
//
// O que mudou em relação ao server.js antigo (whatsapp-web.js + Chromium):
//  - quem conversa com o WhatsApp é a Evolution API (Baileys), num container
//    ao lado. Nada de navegador escondido: foto, vídeo, áudio e documento
//    usam o mesmo protocolo do celular, e o id de cada envio é o id real;
//  - todo socket e toda rota de envio exigem o ingresso emitido pelo site
//    (ver evo/acesso.js). Antes, qualquer um lia e mandava mensagens;
//  - nenhum "sucesso" inventado: se a Evolution recusar, o painel fica
//    sabendo o motivo;
//  - conversas @lid são traduzidas para o número de telefone sempre que o
//    WhatsApp informa o par, e o histórico vem do banco da Evolution.
//
// O painel do site (components/crm/CrmWhatsAppClient.tsx) continua falando o
// mesmo "idioma" de eventos de antes (panel:* / whatsapp:*).

const fs = require("fs");
const path = require("path");
const http = require("http");
const crypto = require("crypto");
const express = require("express");
const { Server } = require("socket.io");

const { criarEvolution, ErroEvolution } = require("./evo/evolution");
const { criarAcesso } = require("./evo/acesso");
const N = require("./evo/normalizar");
const { enviarOferta } = require("./evo/envio");
const { criarEspelhoDoCatalogo } = require("./catalogo");
const { abrirBanco } = require("./status/db");
const { criarServicoDeStatus } = require("./status/servico");
const { montarRotasDeStatus } = require("./status/rotas");
const { abrirBanco: abrirBancoDoCrm } = require("./crm/db");
const { criarServicoDoCrm } = require("./crm/servico");
const { montarRotasDoCrm } = require("./crm/rotas");
const { criarCampanhas, opcoesDoAmbiente } = require("./crm/campanha");
const { criarAgente } = require("./agente/agente");
const { montarRotasDoAgente } = require("./agente/rotas");
const { ID_DO_AGENTE } = require("./agente/regras");
const { paraOBanco, paraOPainel } = require("./crm/formato");
const { criarMedicao } = require("./medicao");
const { proximaRecargaCompleta, lerHorario, filtroDeJanela } = require("./recarga");
const { criarTranscricao } = require("./transcricao");
const { montarRotaDeUpload } = require("./upload");

process.on("unhandledRejection", (motivo) => console.warn("[processo] promessa rejeitada:", motivo?.message || motivo));
process.on("uncaughtException", (erro) => console.warn("[processo] exceção:", erro?.message || erro));

// ------------------------------------------------------------------
// Configuração
// ------------------------------------------------------------------
const DATA_ROOT = process.env.DATA_ROOT || __dirname;
const DATA_DIR = path.join(DATA_ROOT, "data");
const MIDIA_DIR = path.join(DATA_DIR, "midia");
const FOTOS_DIR = path.join(DATA_DIR, "fotos");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const ARQUIVO_PAINEL = path.join(DATA_DIR, "panel-data.json");
const PORTA = Number(process.env.PORT || process.env.WHATSAPP_PANEL_PORT || 4100);
const SITE_URL = (process.env.SITE_URL || "https://www.balao.info").replace(/\/$/, "");
const INSTANCIA = process.env.EVOLUTION_INSTANCIA || "loja";
// Segunda linha, usada só no teste cruzado (recebe o que a loja manda e
// confirma que chegou de verdade, com a mídia baixável).
const INSTANCIA_TESTE = process.env.EVOLUTION_INSTANCIA_TESTE || "fora";
const WEBHOOK_URL = process.env.WEBHOOK_URL_INTERNA || `http://balao-whats:${PORTA}/evolution/webhook`;
const ORIGENS = String(process.env.WHATSAPP_PANEL_ALLOWED_ORIGIN || "https://www.balao.info,https://balao.info")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const VERSAO = (() => {
  try {
    return fs.readFileSync(path.join(__dirname, "VERSAO"), "utf8").trim();
  } catch {
    return process.env.VERSAO || "dev";
  }
})();

for (const pasta of [DATA_DIR, MIDIA_DIR, FOTOS_DIR, UPLOAD_DIR]) fs.mkdirSync(pasta, { recursive: true });

// Endereço deste servidor DENTRO da rede do Docker: é por ele que a Evolution
// busca o arquivo enviado pelo painel (upload) e a mídia de status.
const URL_INTERNA = (process.env.URL_INTERNA_SERVIDOR || `http://balao-whats:${PORTA}`).replace(/\/$/, "");
const LIMITE_UPLOAD_BYTES = Math.max(1, Number(process.env.UPLOAD_LIMITE_MB || 64)) * 1024 * 1024;

// Ritmo das releituras (padrões da loja; a bancada encurta pelo ambiente).
const MIN = 60_000;
const CONCILIAR_A_CADA_MS = Number(process.env.CONCILIAR_A_CADA_MS || 20_000);
// A varredura relê as N mensagens mais recentes DESTA janela. Sem janela, o
// findMessages contava a tabela inteira a cada 20 s só para devolver 40.
const JANELA_CONCILIAR_MS = Number(process.env.JANELA_CONCILIAR_MS || 6 * 60 * MIN);
// Rede de segurança da lista de conversas: a cada 5 min, só a última hora.
const REDE_A_CADA_MS = Number(process.env.REDE_A_CADA_MS || 5 * MIN);
const JANELA_REDE_MS = Number(process.env.JANELA_REDE_MS || 60 * MIN);
// Lista inteira: no boot e uma vez de madrugada (fuso de São Paulo).
const HORARIO_RECARGA = lerHorario(process.env.RECARGA_COMPLETA_AS || "03:30");

function lerOuCriarSegredo(nomeVar, arquivo) {
  if (process.env[nomeVar]) return process.env[nomeVar];
  const caminho = path.join(DATA_ROOT, arquivo);
  try {
    return fs.readFileSync(caminho, "utf8").trim();
  } catch {
    const novo = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(caminho, novo, { mode: 0o600 });
    return novo;
  }
}

// Segredo que a Evolution manda no cabeçalho de cada webhook. Sem ele,
// qualquer um poderia forjar "mensagem recebida" para o painel.
const SEGREDO_WEBHOOK = lerOuCriarSegredo("WEBHOOK_SEGREDO", "webhook.segredo");
// Segredo do trabalhador do agente JUL.IA no PC (scripts/agente-local). Vai
// para o PC pelo deploy-evo.ps1 -Agente, sem aparecer na tela.
const SEGREDO_AGENTE = lerOuCriarSegredo("AGENTE_SEGREDO", "agente.segredo");
// Chave da URL interna por onde a Evolution busca o arquivo enviado pelo painel.
const SEGREDO_UPLOAD = lerOuCriarSegredo("UPLOAD_SEGREDO", "upload.segredo");
// Senha do trabalhador de transcrição (modo puxado), mandada no cabeçalho
// x-transcricao-segredo. Fica em DATA_ROOT/transcricao.segredo — é de lá que o
// Thiago copia para o trabalhador no computador dele.
const SEGREDO_TRANSCRICAO = lerOuCriarSegredo("TRANSCRICAO_SEGREDO", "transcricao.segredo");

const evolution = criarEvolution({
  url: process.env.EVOLUTION_URL || "http://evolution:8080",
  chave: process.env.EVOLUTION_API_KEY,
});
const acesso = criarAcesso({ urlDoSite: SITE_URL });

// Ver os status dos contatos exige que a Evolution receba status@broadcast,
// e a Evolution só recebe com "readStatus" ligado — que marca como visto
// todo status que chega (decisão do dono da loja em 21/09/2026).
const LER_STATUS_DOS_CONTATOS = process.env.STATUS_LER_CONTATOS !== "0";
const SEGREDO_STATUS = lerOuCriarSegredo("STATUS_SEGREDO", "status.segredo");
let statusServico = null; // módulo de Status (liga quando o banco responde)
let crmServico = null; // Centro de Comando (contatos, mensagens, métricas)
let campanhas = null; // Disparo por tema (crm/campanha.js), liga junto com o CRM
let agente = null; // JUL.IA (agente/), liga junto com o CRM; quem pensa é o PC do Thiago
const espelhoDoCatalogo = criarEspelhoDoCatalogo({ pasta: DATA_DIR, urlDoSite: SITE_URL });
setTimeout(() => espelhoDoCatalogo.atualizar({ motivo: "boot" }), 20_000).unref?.();
setInterval(() => espelhoDoCatalogo.atualizar({ motivo: "agendado" }), 30 * 60_000).unref?.();

// ------------------------------------------------------------------
// Dados do painel (mesmo arquivo do servidor antigo: vendedores, funil,
// preferências e atribuições continuam de onde estavam).
// ------------------------------------------------------------------
const store = {
  labels: [],
  signatures: [],
  quickReplies: [],
  schedules: [],
  chatLabels: {},
  chatAssignments: {},
  notifications: [],
  vendedores: [],
  kanbanPorVendedor: {},
  preferenciasPorVendedor: {},
  statusFeed: [],
  // Novos
  lids: {}, // "123@lid" -> "5519..." (aprendido com o próprio WhatsApp)
  transcricoes: {}, // idMensagem -> texto
  notas: {}, // chatId -> nota do cliente
  nomes: {}, // chatId -> nome que o próprio cliente usa no WhatsApp
  fotos: {}, // número -> { em, tem } última consulta da foto de perfil
  // Conversa que o atendente apagou: fica escondida do painel até o cliente
  // escrever de novo. Sem isto, o "Apagar conversa" era só visual — a lista
  // vinda do servidor trazia a conversa de volta minutos depois.
  ocultas: {}, // chatId -> { em, ateTimestamp }
  // "Fixar no topo" era só visual: a próxima sincronização desfixava, porque o
  // campo vinha do WhatsApp. Agora o painel tem o seu próprio, que vale para
  // todos os vendedores.
  fixadas: {}, // chatId -> em (ISO)
  // Quem pediu PARAR/SAIR. Fica aqui, e não só no banco do CRM, porque o
  // disparo precisa consultar isto a cada destinatário sem depender de o
  // Postgres estar de pé. O registro auditável continua no CRM.
  optout: {}, // chatId -> { em, texto }
  bloqueados: {}, // chatId -> em (ISO)
};

function carregarStore() {
  try {
    const salvo = JSON.parse(fs.readFileSync(ARQUIVO_PAINEL, "utf8"));
    for (const chave of Object.keys(store)) {
      if (salvo[chave] === undefined) continue;
      const esperado = Array.isArray(store[chave]) ? "array" : "object";
      const veio = Array.isArray(salvo[chave]) ? "array" : typeof salvo[chave];
      if (veio === esperado) store[chave] = salvo[chave];
    }
  } catch (erro) {
    if (erro.code !== "ENOENT") console.error("[painel] Não consegui ler panel-data.json:", erro.message);
  }
}

let gravacaoPendente = null;
function salvarStore() {
  if (gravacaoPendente) return;
  gravacaoPendente = setTimeout(() => {
    gravacaoPendente = null;
    const ids = Object.keys(store.transcricoes);
    if (ids.length > 5000) for (const id of ids.slice(0, ids.length - 5000)) delete store.transcricoes[id];
    const temp = `${ARQUIVO_PAINEL}.tmp`;
    try {
      // Sem indentação: o arquivo tem 12 mil fotos e 12 mil nomes, e o
      // `null, 1` inflava ~25% de texto a cada gravação.
      fs.writeFileSync(temp, JSON.stringify(store));
      fs.renameSync(temp, ARQUIVO_PAINEL);
    } catch (erro) {
      console.error("[painel] Falha ao gravar:", erro.message);
    }
    // Folga maior: a gravação é síncrona e trava o servidor. Juntar 2 s de
    // alterações custa pouco e devolve event loop para as mensagens.
  }, 2000);
}

carregarStore();

function garantirVendedoresFixos() {
  let fixos = [];
  try {
    fixos = JSON.parse(fs.readFileSync(path.join(__dirname, "vendedores-fixos.json"), "utf8")).vendedores || [];
  } catch {
    return;
  }
  for (const fixo of fixos) {
    const id = String(fixo?.id || "").trim();
    const nome = String(fixo?.nome || "").trim();
    if (!id || !nome) continue;
    const existente = store.vendedores.find((v) => String(v.id) === id);
    const dados = {
      nome,
      cargo: String(fixo.cargo || ""),
      assinatura: String(fixo.assinatura || ""),
      protegido: fixo.protegido !== false,
    };
    if (existente) {
      // O arquivo semeia; a edição feita no painel manda. Antes, todo reinício
      // desfazia o que a loja tinha ajustado em nome, cargo e assinatura.
      existente.protegido = dados.protegido;
      for (const campo of ["nome", "cargo", "assinatura"]) {
        if (!String(existente[campo] || "").trim()) existente[campo] = dados[campo];
      }
    } else {
      store.vendedores.push({ id, pin: null, ...dados });
    }
  }
  salvarStore();
}
garantirVendedoresFixos();

const publicoVendedor = (v) => ({ id: v.id, nome: v.nome, cargo: v.cargo || "", assinatura: v.assinatura || "" });

// ------------------------------------------------------------------
// Estado da conexão e memória de conversas
// ------------------------------------------------------------------
const estado = {
  status: "initializing",
  connected: false,
  session: false,
  qrCode: null,
  rawQr: null,
  phoneNumber: null,
  perfil: null,
  ultimoErro: null,
  motor: "evolution",
};

const conversas = new Map(); // chatId -> resumo
const mensagensPorChat = new Map(); // chatId -> Map(id -> msg)
const LIMITE_POR_CHAT = 400;
let ultimaSincronizacao = null;

const lidParaNumero = (lid) => store.lids[lid] || null;

function aprenderLid(chave) {
  const par = N.jidDaChave(chave || {});
  if (par.lid && par.jid && !N.ehLid(par.jid)) {
    const numero = N.digitos(par.jid);
    if (numero && store.lids[par.lid] !== numero) {
      store.lids[par.lid] = numero;
      migrarChaveDeConversa(par.lid, `${numero}@c.us`);
      salvarStore();
    }
  }
}

// Conversa que estava salva como @lid (funil, vendedor, etiqueta) passa a
// valer para o número assim que o WhatsApp revela o par.
function migrarChaveDeConversa(antigo, novo) {
  const mover = (obj) => {
    if (obj && obj[antigo] !== undefined && obj[novo] === undefined) {
      obj[novo] = obj[antigo];
      delete obj[antigo];
    }
  };
  mover(store.chatAssignments);
  mover(store.chatLabels);
  mover(store.notas);
  mover(store.nomes);
  for (const k of Object.values(store.kanbanPorVendedor || {})) mover(k);
  mover(store.ocultas);
  if (conversas.has(antigo)) {
    const c = conversas.get(antigo);
    conversas.delete(antigo);
    const ja = conversas.get(novo);
    // Se o número já tinha conversa própria, fica a mais recente — e o nome
    // de verdade, quando só um dos dois tem.
    const base = ja && (ja.lastMessageTimestamp || 0) >= (c.lastMessageTimestamp || 0) ? ja : c;
    const nome = [base.contactName, ja?.contactName, c.contactName].find((n) => n && !/^\d+$/.test(n) && n !== "Contato");
    conversas.set(novo, {
      ...base,
      chatId: novo,
      lid: antigo,
      contactName: nome || N.formatarNumero(novo),
      realNumber: N.digitos(novo),
      displayNumber: N.digitos(novo),
      unreadCount: (ja?.unreadCount || 0) + (c.unreadCount || 0),
    });
  }
  if (mensagensPorChat.has(antigo)) {
    const velhas = mensagensPorChat.get(antigo);
    mensagensPorChat.delete(antigo);
    const destino = mensagensPorChat.get(novo) || new Map();
    for (const [id, m] of velhas) destino.set(id, { ...m, chatId: novo });
    mensagensPorChat.set(novo, destino);
  }
}

function aprenderNome(msg) {
  if (msg?.direction !== "in" || !msg.contactName || msg.contactName === "Você") return;
  if (store.nomes[msg.chatId] !== msg.contactName) {
    store.nomes[msg.chatId] = msg.contactName;
    salvarStore();
  }
}

function comExtras(msg) {
  if (!msg) return msg;
  const t = store.transcricoes[msg.id];
  return t ? { ...msg, transcricao: t } : msg;
}

function guardarMensagem(msg) {
  let mapa = mensagensPorChat.get(msg.chatId);
  if (!mapa) {
    mapa = new Map();
    mensagensPorChat.set(msg.chatId, mapa);
  }
  const anterior = mapa.get(msg.id);
  // Um evento posterior (status, reenvio do histórico) não pode apagar o que
  // o primeiro trouxe, como o cartão do produto — nem o que aconteceu com a
  // mensagem depois: reação, edição, "apagada", transcrição, o seq do banco.
  const final = anterior
    ? {
        ...anterior,
        ...msg,
        produto: msg.produto || anterior.produto || null,
        citada: msg.citada || anterior.citada || null,
        reacoes: msg.reacoes || anterior.reacoes,
        editadaEm: msg.editadaEm || anterior.editadaEm,
        body: anterior.editadaEm && !msg.editadaEm ? anterior.body : msg.body,
        apagada: msg.apagada || anterior.apagada,
        ligacao: msg.ligacao || anterior.ligacao,
        motivoFalha: msg.status && msg.status !== "failed" ? null : msg.motivoFalha || anterior.motivoFalha || null,
        transcricao: msg.transcricao || anterior.transcricao,
        seq: Math.max(Number(msg.seq) || 0, Number(anterior.seq) || 0) || undefined,
      }
    : msg;
  mapa.set(msg.id, final);
  if (mapa.size > LIMITE_POR_CHAT) {
    const ordenadas = [...mapa.values()].sort((a, b) => a.timestamp - b.timestamp);
    for (const velha of ordenadas.slice(0, mapa.size - LIMITE_POR_CHAT)) mapa.delete(velha.id);
  }
  return { final, nova: !anterior };
}

function mensagensRecentes(limite = 300) {
  const todas = [];
  for (const mapa of mensagensPorChat.values())
    for (const m of mapa.values()) if (!estaOculta(m.chatId, m.timestamp)) todas.push(m);
  return todas
    .sort((a, b) => a.timestamp - b.timestamp)
    .slice(-limite)
    .map(comExtras);
}

/** Conversa apagada pelo atendente e sem mensagem nova depois disso. */
function estaOculta(chatId, ultimoTimestamp = 0) {
  const o = store.ocultas?.[chatId];
  if (!o) return false;
  return Number(ultimoTimestamp || 0) <= Number(o.ateTimestamp || 0);
}

// Campos do painel que moram aqui, não no WhatsApp: etiquetas, vendedor
// responsável e "fixar no topo". Antes só viviam no navegador de quem clicou —
// o colega ao lado não via a etiqueta, e ela desaparecia ao limpar o cache.
function comCamposDoPainel(c) {
  return {
    ...c,
    profilePicUrl: fotoLocal(c.chatId) || c.profilePicUrl || null,
    assignedSellerId: store.chatAssignments[c.chatId] || null,
    labels: store.chatLabels[c.chatId] || [],
    isPinned: Boolean(store.fixadas[c.chatId]) || Boolean(c.isPinned),
    optOut: Boolean(store.optout[c.chatId]),
    isBlocked: Boolean(store.bloqueados[c.chatId]),
  };
}

// Janela da lista de conversas.
//
// O painel recebia as mais de 12 mil conversas da loja ao abrir — vários
// megabytes, e a tela desenhava todas. Agora vai só o que importa no dia a dia:
// as conversas dos últimos 30 dias, mais as que não podem sumir em hipótese
// nenhuma (fixadas, com mensagem não lida, ou numa etapa do funil). As mais
// antigas continuam aqui e chegam ao painel sob pedido (panel:conversas-antigas),
// pela busca ou pelo botão "carregar mais antigas".
const DIAS_DA_LISTA = Math.max(1, Number(process.env.CRM_DIAS_LISTA) || 30);
const DIA_MS = 86_400_000;
const ETAPAS_QUE_NAO_SEGURAM = new Set(["novos", "__fora_do_funil__"]);

function estaNoFunil(chatId) {
  for (const mapa of Object.values(store.kanbanPorVendedor || {})) {
    const etapa = mapa?.[chatId];
    if (etapa && !ETAPAS_QUE_NAO_SEGURAM.has(String(etapa))) return true;
  }
  return false;
}

function entraNaLista(c, corte) {
  if ((c.lastMessageTimestamp || 0) >= corte) return true;
  if (store.fixadas[c.chatId] || c.isPinned) return true;
  if ((c.unreadCount || 0) > 0) return true;
  return estaNoFunil(c.chatId);
}

function listaDeConversas({ todas = false } = {}) {
  const corte = Date.now() - DIAS_DA_LISTA * DIA_MS;
  return [...conversas.values()]
    .filter((c) => !estaOculta(c.chatId, c.lastMessageTimestamp))
    .filter((c) => todas || entraNaLista(c, corte))
    .map(comCamposDoPainel)
    .sort((a, b) => (b.lastMessageTimestamp || 0) - (a.lastMessageTimestamp || 0));
}

/**
 * Conversas fora da janela, sob pedido do painel.
 * - com `busca`: procura em TODAS pelo nome ou pelo número (mínimo 3 letras);
 * - sem busca: as de um período mais antigo (`antesDe` menos `dias`).
 */
function conversasSobPedido(p) {
  const limite = Math.min(1500, Math.max(1, Number(p?.limite) || 300));
  const busca = String(p?.busca || "").trim().toLowerCase();
  const digitos = busca.replace(/\D/g, "");
  const visiveis = [...conversas.values()].filter((c) => !estaOculta(c.chatId, c.lastMessageTimestamp));
  let itens;
  if (busca) {
    if (busca.length < 3) return { ok: true, conversas: [], total: 0 };
    itens = visiveis.filter((c) => {
      if (String(c.contactName || "").toLowerCase().includes(busca)) return true;
      if (digitos.length < 3) return false;
      const numeros = `${c.realNumber || ""} ${c.displayNumber || ""} ${c.chatId || ""}`.replace(/\D/g, " ");
      return numeros.includes(digitos);
    });
  } else {
    const antesDe = Number(p?.antesDe) || Date.now() - DIAS_DA_LISTA * DIA_MS;
    const dias = Math.min(365, Math.max(1, Number(p?.dias) || DIAS_DA_LISTA));
    const desde = antesDe - dias * DIA_MS;
    itens = visiveis.filter((c) => {
      const t = c.lastMessageTimestamp || 0;
      return t < antesDe && t >= desde;
    });
  }
  itens.sort((a, b) => (b.lastMessageTimestamp || 0) - (a.lastMessageTimestamp || 0));
  return { ok: true, total: itens.length, conversas: itens.slice(0, limite).map(comCamposDoPainel) };
}

/**
 * Mensagem chegou: a conversa sobe na lista e ganha a prévia nova.
 *
 * `contarNaoLida` existe porque as duas coisas tinham sido amarradas na mesma
 * trava de 10 minutos, e isso escondia conversa do vendedor. A sincronização do
 * histórico traz mensagem antiga em lote; contar cada uma como não lida enche o
 * contador de falso. Mas ATUALIZAR a lista é seguro em qualquer caso: a data só
 * anda para frente (ver o `>=` abaixo), então mensagem velha não desarruma
 * nada. Separando os dois, mensagem que chega pela varredura — e não pelo
 * webhook — passa a aparecer na lista como deveria.
 */
function tocarConversa(msg, { contarNaoLida = true } = {}) {
  if (estado.phoneNumber && N.digitos(msg.chatId) === N.digitos(estado.phoneNumber)) return;
  // Conversa apagada volta sozinha quando o cliente escreve de novo — apagar
  // não é bloquear, e ninguém pode ficar sem resposta por causa disso.
  const oculta = store.ocultas?.[msg.chatId];
  if (oculta && Number(msg.timestamp || 0) > Number(oculta.ateTimestamp || 0)) {
    delete store.ocultas[msg.chatId];
    salvarStore();
  }
  const atual = conversas.get(msg.chatId) || {
    chatId: msg.chatId,
    contactName: msg.contactName || (msg.realNumber ? N.formatarNumero(msg.realNumber) : "Contato"),
    realNumber: msg.realNumber,
    displayNumber: msg.displayNumber,
    profilePicUrl: null,
    unreadCount: 0,
    isGroup: false,
  };
  if (msg.timestamp >= (atual.lastMessageTimestamp || 0)) {
    atual.lastMessageBody = N.descreverResumo(msg);
    atual.lastMessageTimestamp = msg.timestamp;
  }
  if (msg.direction === "in") {
    if (contarNaoLida) atual.unreadCount = (atual.unreadCount || 0) + 1;
    if (msg.contactName && (!atual.contactName || /^\(?\d/.test(atual.contactName))) atual.contactName = msg.contactName;
  }
  conversas.set(msg.chatId, atual);
  agendarConversas([msg.chatId]);
  pedirFoto(msg.chatId);
}

// ------------------------------------------------------------------
// Fotos de perfil
//
// O link de foto que o WhatsApp entrega expira em poucos dias — por isso as
// fotos "sumiam" antes. Aqui cada foto é baixada e guardada em disco, e o
// painel recebe um caminho estável (/foto/<número>). Se o contato esconder
// a foto depois, a guardada continua valendo: nunca troca foto por avatar
// genérico. Consulta de novo a cada 3 dias, uma por vez, sem pressa.
// ------------------------------------------------------------------
const VALIDADE_FOTO_MS = 3 * 24 * 3600_000;
const LIMITE_FILA_FOTOS = Number(process.env.LIMITE_FILA_FOTOS || 150);
const filaFotos = new Set();
let processandoFotos = false;

function arquivoDaFoto(numero) {
  return path.join(FOTOS_DIR, `${numero}.jpg`);
}

// Quais números já têm foto guardada, em memória.
//
// Antes, montar a lista de conversas fazia um fs.existsSync POR CONVERSA. Com
// 12 mil conversas eram 12 mil chamadas ao disco, travando o servidor inteiro
// a cada atualização da lista — e é justamente durante esse travamento que a
// mensagem nova fica esperando para ser processada. Agora o disco é lido uma
// vez só, no boot, e o índice é atualizado quando uma foto é gravada.
const numerosComFoto = new Set();
function indexarFotos() {
  try {
    for (const nome of fs.readdirSync(FOTOS_DIR)) {
      if (nome.endsWith(".jpg")) numerosComFoto.add(nome.slice(0, -4));
    }
    console.log(`[fotos] ${numerosComFoto.size} foto(s) no disco.`);
  } catch {
    /* pasta ainda não existe: será criada na primeira foto */
  }
}

function fotoLocal(chatId) {
  const numero = String(chatId || "").endsWith("@c.us") ? N.digitos(chatId) : "";
  if (!numero) return null;
  return numerosComFoto.has(numero) ? `/foto/${numero}` : null;
}

function pedirFoto(chatId) {
  const numero = String(chatId || "").endsWith("@c.us") ? N.digitos(chatId) : "";
  if (!numero || numero === N.digitos(estado.phoneNumber)) return;
  const ultima = store.fotos[numero];
  if (ultima && Date.now() - ultima.em < VALIDADE_FOTO_MS) return;
  // Teto na fila: cada foto é uma consulta ao WhatsApp pela MESMA conexão que
  // envia mensagem. Enfileirar 12 mil de uma vez deixava o WhatsApp ocupado
  // com retrato por horas, disputando espaço com o atendimento.
  if (filaFotos.size >= LIMITE_FILA_FOTOS) return;
  filaFotos.add(numero);
  if (!processandoFotos) processarFilaDeFotos();
}

async function processarFilaDeFotos() {
  processandoFotos = true;
  try {
    while (filaFotos.size && estado.connected) {
      const numero = filaFotos.values().next().value;
      filaFotos.delete(numero);
      try {
        const r = await evolution.fotoDoPerfil(INSTANCIA, numero);
        const url = r?.profilePictureUrl;
        if (url) {
          const resposta = await fetch(url, { signal: AbortSignal.timeout(15_000) });
          const tipo = resposta.headers.get("content-type") || "";
          if (resposta.ok && tipo.startsWith("image/")) {
            const bytes = Buffer.from(await resposta.arrayBuffer());
            if (bytes.length > 500) {
              await fs.promises.writeFile(arquivoDaFoto(numero), bytes);
              numerosComFoto.add(numero);
              const c = conversas.get(`${numero}@c.us`);
              if (c) {
                c.profilePicUrl = `/foto/${numero}`;
                c.profilePicOriginal = url;
                // Só a conversa que mudou vai para a tela — antes cada foto
                // baixada reenviava as 12 mil conversas.
                agendarConversas([c.chatId]);
              }
            }
          }
        }
        store.fotos[numero] = { em: Date.now(), tem: Boolean(url) };
        salvarStore();
      } catch (erro) {
        // Falha de rede não marca como consultado: tenta de novo depois.
        console.warn(`[fotos] ${numero}: ${erro.message}`);
      }
      await new Promise((r) => setTimeout(r, 800));
    }
  } finally {
    processandoFotos = false;
  }
}

// ------------------------------------------------------------------
// Socket.IO (só para quem tem ingresso)
// ------------------------------------------------------------------
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: ORIGENS, methods: ["GET", "POST"] },
  maxHttpBufferSize: 80 * 1024 * 1024, // vídeo de até ~60 MB em base64
  // A lista de conversas é um JSON muito repetitivo; comprimida cai para
  // cerca de um décimo. Sem isto, a lista inteira ocupava o canal por
  // segundos e a mensagem nova ficava na fila atrás dela.
  perMessageDeflate: { threshold: 16 * 1024 },
});
const SALA = "painel";
const paraPainel = () => io.to(SALA);

io.use(async (socket, next) => {
  const quem = await acesso.verificar(socket.handshake.auth?.ticket || socket.handshake.query?.ticket);
  if (!quem) return next(new Error("nao-autorizado"));
  socket.data.quem = quem;
  next();
});

const emitirEstado = () => paraPainel().emit("whatsapp:state", estado);
const emitirToast = (message, alvo = null) => (alvo || paraPainel()).emit("whatsapp:toast", { message });
function configuracoes() {
  return {
    labels: store.labels,
    signatures: store.signatures,
    quickReplies: store.quickReplies,
    schedules: store.schedules,
    chatLabels: store.chatLabels,
    chatAssignments: store.chatAssignments,
    notifications: store.notifications,
    // transcricaoNoServidor: com provedor ligado aqui, o painel não precisa
    // transcrever sozinho o áudio da conversa aberta (seriam duas transcrições
    // do mesmo áudio, pagas duas vezes).
    apiInfo: { motor: "evolution", versao: VERSAO, transcricaoNoServidor: transcricao.ativo },
  };
}
const emitirConfiguracoes = () => paraPainel().emit("whatsapp:settings", configuracoes());
const emitirVendedores = () => paraPainel().emit("whatsapp:vendedores", store.vendedores.map(publicoVendedor));

/** Uma conversa, do jeito que o painel espera recebê-la. */
function conversaParaOPainel(chatId) {
  const c = conversas.get(chatId);
  if (!c) return null;
  if (estaOculta(c.chatId, c.lastMessageTimestamp)) return null;
  return comCamposDoPainel(c);
}

// Entrega incremental da lista de conversas.
//
// Este era o maior motivo de a mensagem demorar a aparecer: a cada mensagem o
// servidor remontava e mandava a lista INTEIRA — com 12 mil conversas, vários
// megabytes — e o aviso da mensagem nova (1 KB) ficava preso na fila atrás
// dela. Agora só a conversa que mudou é enviada, e a lista completa vai apenas
// quando o painel abre ou na sincronização.
let conversasPendentes = new Set();
let envioDeConversasAgendado = null;
function agendarConversas(chatIds) {
  for (const id of chatIds || []) if (id) conversasPendentes.add(id);
  if (envioDeConversasAgendado || conversasPendentes.size === 0) return;
  envioDeConversasAgendado = setTimeout(() => {
    envioDeConversasAgendado = null;
    const ids = [...conversasPendentes];
    conversasPendentes = new Set();
    const itens = ids.map(conversaParaOPainel).filter(Boolean);
    if (itens.length) paraPainel().emit("whatsapp:chats-parcial", itens);
  }, 400);
}

/** Lista completa: só no bootstrap e na sincronização. */
function enviarListaCompleta(alvo = null) {
  (alvo || paraPainel()).emit("whatsapp:chats", listaDeConversas());
}

// Mantido para quem ainda chama pelo nome antigo (mudança de etapa, apagar e
// restaurar conversa): agora manda a lista completa, que nesses casos é raro.
let envioDaListaAgendado = null;
function agendarEnvioDaLista() {
  if (envioDaListaAgendado) return;
  envioDaListaAgendado = setTimeout(() => {
    envioDaListaAgendado = null;
    enviarListaCompleta();
  }, 1500);
}

// Números do funcionamento, para descobrir de fora onde uma mensagem parou.
// Só contadores e horários — nenhum número de cliente, nenhum texto.
const diag = {
  ultimoWebhookEm: null,
  ultimoWebhookEvento: null,
  ultimaMensagemEm: null,
  ultimaMensagemDirecao: null,
  ultimaMensagemPor: null, // "webhook" | "conciliacao" | "historico"
  ultimaSaindoDoCelularEm: null, // mensagem da loja que NÃO saiu do CRM
  // A marca que faltava. "ultimaMensagemEm" conta as duas direções, e enviar
  // continuou funcionando durante todo o apagão de 29/09 — então ela ficava
  // sempre fresca e dizia que estava tudo bem. Só esta responde à pergunta que
  // importa: quando foi a última vez que um CLIENTE conseguiu falar com a loja?
  ultimaEntradaEm: null,
  vigia: null,
  webhooksDeMensagem: 0,
  conciliacoes: 0,
  conciliadasNovas: 0,
  conciliacaoErros: 0,
  ultimoErroConciliacao: null,
  ultimoErroListaConversas: null,
  webhook: null,
  // Contadores SEPARADOS por instância. A "fora" (instância de teste) entra
  // no mesmo webhook e, quando ela fica num laço de QR, infla o contador geral
  // e faz parecer que a loja está recebendo quando não está.
  porInstancia: {},
  // Mensagem que chegou e foi DESCARTADA na normalização. Só a forma — tipo do
  // endereço e nome do campo — nunca número, nome ou texto de cliente.
  descartadas: 0,
  motivosDescarte: {},
  emitidasParaOPainel: 0,
  // Reação, edição, apagada, ligação: só contagem por tipo.
  eventos: {},
  // Lista de conversas: quando a inteira foi lida, quantas janelas e
  // releituras de uma conversa só (quanto se pede à Evolution).
  recarga: {
    completas: 0,
    ultimaCompletaEm: null,
    proximaCompletaEm: null,
    janelas: 0,
    ultimaJanelaEm: null,
    releiturasDeConversa: 0,
    conversasNovasPelaJanela: 0,
  },
};

// Latência de cada mensagem nova, por caminho (medicao.js explica).
const medicao = criarMedicao({ tamanho: 500 });

// Ids que já foram entregues ao painel. Sem isto, uma mensagem que entrou em
// silêncio (lote de histórico) ficava guardada no servidor sem nunca chegar à
// tela: para o vendedor, é o mesmo que não existir.
const jaEmitidas = new Set();
function emitirMensagem(msg, extras = {}) {
  if (msg?.id) {
    if (jaEmitidas.size > 8000) jaEmitidas.clear();
    jaEmitidas.add(msg.id);
    medicao.emitiu(msg.id);
  }
  diag.emitidasParaOPainel++;
  diag.ultimaMensagemEm = new Date().toISOString();
  diag.ultimaMensagemDirecao = msg?.direction || null;
  paraPainel().emit("whatsapp:message", { ...comExtras(msg), ...extras });
}

// Quando chega um lote (sincronização de histórico), vale mais mandar a lista
// pronta uma vez do que um evento por mensagem.
let envioDasMensagensAgendado = null;
function agendarEnvioDasMensagens() {
  if (envioDasMensagensAgendado) return;
  envioDasMensagensAgendado = setTimeout(() => {
    envioDasMensagensAgendado = null;
    const lote = mensagensRecentes();
    paraPainel().emit("whatsapp:messages", lote);
    const agora = Date.now();
    for (const m of lote) medicao.emitiu(m.id, agora);
  }, 1500);
}

/** Muda uma mensagem que o painel já mostra (reação, edição, apagada, ligação). */
function emitirMudanca(id, chatId, patch) {
  paraPainel().emit("whatsapp:message-update", { id, chatId, patch });
}

// ------------------------------------------------------------------
// Conexão com a Evolution
// ------------------------------------------------------------------
const EVENTOS_WEBHOOK = [
  "QRCODE_UPDATED",
  "CONNECTION_UPDATE",
  "MESSAGES_UPSERT",
  "MESSAGES_UPDATE",
  "MESSAGES_DELETE",
  "SEND_MESSAGE",
  // Mensagem que a Evolution recebeu pela sincronização do histórico (o que
  // acontece com o que a loja escreve pelo celular enquanto o servidor está
  // reiniciando, ou logo depois de reconectar). Sem este evento essa mensagem
  // só apareceria no painel na varredura seguinte.
  "MESSAGES_SET",
  // Editar e "apagar para todos" NÃO chegam como MESSAGES_UPSERT: a Evolution
  // 2.3.7 manda o protocolMessage só por MESSAGES_EDITED (para os dois) e
  // pula o upsert (whatsapp.baileys.service, messages.upsert: `continue` em
  // editedMessage). Sem este evento, edição do cliente nunca aparecia.
  "MESSAGES_EDITED",
  // A conversa que mudou, sem reler a lista inteira. CHATS_UPDATE traz só o
  // remoteJid; CHATS_UPSERT traz o remoteJid e as não lidas de conversa nova.
  "CHATS_UPSERT",
  "CHATS_UPDATE",
  // Ligação recebida (oferta, atendida, perdida). A 2.3.7 manda o evento
  // "call" do Baileys por webhook (os pacotes crus CB:call vão só para
  // websocket e não chegam aqui).
  "CALL",
];

async function prepararInstancia() {
  const lista = await evolution.listarInstancias().catch((erro) => {
    throw new Error(`não consegui falar com a Evolution: ${erro.message}`);
  });
  const existe = (lista || []).find((i) => (i.name || i.instance?.instanceName) === INSTANCIA);

  const webhook = {
    enabled: true,
    url: WEBHOOK_URL,
    byEvents: false,
    base64: false,
    headers: { "x-balao-webhook": SEGREDO_WEBHOOK },
    events: EVENTOS_WEBHOOK,
  };

  const configuracoesDaInstancia = {
    rejectCall: false,
    msgCall: "",
    groupsIgnore: true,
    alwaysOnline: false,
    readMessages: false,
    readStatus: LER_STATUS_DOS_CONTATOS,
    syncFullHistory: true,
  };

  if (!existe) {
    console.log(`[evolution] Criando a instância "${INSTANCIA}"`);
    await evolution.criarInstancia(INSTANCIA, {
      groupsIgnore: true,
      rejectCall: false,
      alwaysOnline: false,
      readMessages: false,
      readStatus: LER_STATUS_DOS_CONTATOS,
      syncFullHistory: true,
      webhook,
    });
  } else {
    await evolution.definirWebhook(INSTANCIA, webhook);
    await evolution
      .definirConfiguracoes(INSTANCIA, configuracoesDaInstancia)
      .catch((e) => console.warn("[evolution] Não consegui aplicar as configurações:", e.message));
  }

  await atualizarEstadoDaConexao();
}

async function atualizarEstadoDaConexao() {
  const r = await evolution.estadoConexao(INSTANCIA);
  const situacao = r?.instance?.state || r?.state;
  if (situacao === "open") {
    await aoConectar();
  } else {
    Object.assign(estado, { status: "qr", connected: false, session: false });
    emitirEstado();
    await pedirQr();
  }
}

async function pedirQr() {
  try {
    const r = await evolution.conectar(INSTANCIA);
    if (r?.base64) {
      Object.assign(estado, { status: "qr", qrCode: r.base64, rawQr: r.code || null });
      emitirEstado();
    }
  } catch (erro) {
    estado.ultimoErro = { mensagem: `Falha ao pedir QR Code: ${erro.message}`, quando: new Date().toISOString() };
    emitirEstado();
  }
}

async function aoConectar(dados = {}) {
  try {
    const lista = await evolution.listarInstancias();
    const eu = (lista || []).find((i) => (i.name || i.instance?.instanceName) === INSTANCIA) || {};
    const dono = dados.wuid || eu.ownerJid || eu.instance?.owner || "";
    Object.assign(estado, {
      status: "ready",
      connected: true,
      session: true,
      qrCode: null,
      rawQr: null,
      phoneNumber: N.digitos(dono) || estado.phoneNumber,
      perfil: dados.profileName || eu.profileName || estado.perfil,
      ultimoErro: null,
    });
  } catch {
    Object.assign(estado, { status: "ready", connected: true, session: true, qrCode: null, rawQr: null });
  }
  emitirEstado();
  // Lista inteira só na PRIMEIRA conexão depois do boot. Reconectar (a
  // Evolution reinicia, o celular fica sem rede, o vigia mexe na conexão)
  // relê só a janela em que se esteve fora — antes, cada "open" pedia as
  // 12 mil conversas de novo.
  if (!listaInteiraLidaNoBoot) {
    listaInteiraLidaNoBoot = true;
    sincronizarConversas({ motivo: "boot" }).catch((e) => console.warn("[conversas] Falha na sincronização:", e.message));
  } else {
    const fora = desconectadoEm ? Date.now() - desconectadoEm + 10 * MIN : 0;
    desconectadoEm = null;
    sincronizarJanela({ duracaoMs: Math.min(24 * 60 * MIN, Math.max(JANELA_REDE_MS, fora)), motivo: "reconexao" }).catch(
      (e) => console.warn("[conversas] Falha na releitura da janela:", e.message)
    );
  }
  reenfileirarTranscricoes();
}

let listaInteiraLidaNoBoot = false;
let desconectadoEm = null;

async function sincronizarConversas({ motivo = "manual" } = {}) {
  diag.recarga.completas++;
  diag.recarga.ultimaCompletaEm = new Date().toISOString();
  console.log(`[conversas] Lista inteira (${motivo}).`);
  // Primeiro as mensagens recentes: são elas que ensinam qual @lid é qual
  // número (remoteJidAlt) e o nome de quem escreveu. Com isso a lista de
  // conversas já sai com número e nome certos.
  const recentes = await evolution
    .buscarMensagens(INSTANCIA, { where: {}, offset: 500, page: 1 })
    .catch(() => null);
  for (const rec of recentes?.messages?.records || []) aprenderLid(rec?.key);
  for (const rec of recentes?.messages?.records || []) {
    const m = N.normalizarMensagem(rec, { lidParaNumero, numeroDaLoja: estado.phoneNumber });
    if (!m) continue;
    aprenderNome(m);
    guardarMensagem(m);
  }

  // A lista do WhatsApp é opcional; a entrega ao painel NÃO é.
  //
  // Antes, se esta busca falhasse (são 12 mil conversas no timeout padrão de
  // 60 s), a função toda rejeitava ANTES de emitir a lista para o painel — e o
  // erro era engolido pelo .catch(() => {}) do intervalo. O painel ficava horas
  // sem receber a lista completa, ou seja, sem a rede de segurança que corrige
  // qualquer desencontro. Era isso que transformava um engano momentâneo em
  // "conversas sumidas desde as 15:47".
  const lista = await evolution
    .buscarConversas(INSTANCIA, {}, { timeoutMs: 120_000 })
    .catch((erro) => {
      console.warn("[conversas] O WhatsApp não devolveu a lista:", erro.message);
      diag.ultimoErroListaConversas = String(erro.message || erro).slice(0, 200);
      return null;
    });
  if (!lista) {
    // Sem lista nova, mas o painel ainda recebe o que já temos em memória.
    // É exatamente aqui que o painel se cura de qualquer conversa fora de
    // lugar — não pode depender do WhatsApp responder.
    ultimaSincronizacao = Date.now();
    enviarListaCompleta();
    paraPainel().emit("whatsapp:messages", mensagensRecentes());
    return;
  }
  diag.ultimoErroListaConversas = null;
  const novas = new Map();
  for (const item of lista || []) {
    if (item?.lastMessage?.key) aprenderLid(item.lastMessage.key);
    const c = N.normalizarConversa(item, { lidParaNumero, numeroDaLoja: estado.phoneNumber, fotoLocal });
    if (!c) continue;
    if (store.nomes[c.chatId] && (c.contactName === "Contato" || /^\(?\d/.test(c.contactName))) {
      c.contactName = store.nomes[c.chatId];
    }
    const ja = novas.get(c.chatId);
    if (!ja || (c.lastMessageTimestamp || 0) > (ja.lastMessageTimestamp || 0)) {
      novas.set(c.chatId, { ...(conversas.get(c.chatId) || {}), ...c });
    }
  }
  // Conversa nova que chegou pelo webhook e ainda não está no banco fica.
  for (const [id, c] of conversas) if (!novas.has(id)) novas.set(id, c);
  conversas.clear();
  for (const [id, c] of novas) {
    conversas.set(id, c);
    guardarConversaNoCrm(c);
  }
  ultimaSincronizacao = Date.now();
  enviarListaCompleta();
  // Só as conversas com movimento recente pedem foto. Antes eram as 12 mil a
  // cada 5 minutos, o que mantinha a fila cheia o tempo todo.
  for (const c of listaDeConversas().slice(0, LIMITE_FILA_FOTOS)) pedirFoto(c.chatId);
  resolverLids().catch((e) => console.warn("[lid] Falha ao resolver:", e.message));

  paraPainel().emit("whatsapp:messages", mensagensRecentes());
}

// ------------------------------------------------------------------
// Recarga incremental da lista de conversas (recarga.js explica o porquê)
// ------------------------------------------------------------------

/**
 * Uma conversa vinda do findChats entra na lista sem desarrumar o que o
 * servidor já sabe. Devolve o chatId se algo mudou (para mandar ao painel).
 *
 * Não lidas: em conversa NOVA, vale o número da Evolution. Em conversa que já
 * conhecemos, NÃO: a 2.3.7 zera o "unreadMessages" do Chat a cada recibo de
 * qualquer mensagem da conversa (inclusive "entregue" de mensagem NOSSA —
 * whatsapp.baileys.service, messages.update, chat.update com unreadMessages
 * 0), então copiar dali apagaria a bolinha de mensagem que ninguém leu. Quem
 * zera aqui é o recibo de LEITURA de mensagem do cliente (ver
 * conversaLidaNoCelular), que é o que acontece quando ela é lida no celular.
 */
function mesclarConversa(item) {
  if (item?.lastMessage?.key) aprenderLid(item.lastMessage.key);
  const c = N.normalizarConversa(item, { lidParaNumero, numeroDaLoja: estado.phoneNumber, fotoLocal });
  if (!c) return null;
  const nomeGuardado = store.nomes[c.chatId];
  const nomeEhNumero = (n) => !n || n === "Contato" || /^\(?\d/.test(n);
  if (nomeGuardado && nomeEhNumero(c.contactName)) c.contactName = nomeGuardado;
  const atual = conversas.get(c.chatId);
  if (!atual) {
    conversas.set(c.chatId, c);
    guardarConversaNoCrm(c);
    pedirFoto(c.chatId);
    return c.chatId;
  }
  let mudou = false;
  if ((c.lastMessageTimestamp || 0) > (atual.lastMessageTimestamp || 0)) {
    atual.lastMessageTimestamp = c.lastMessageTimestamp;
    atual.lastMessageBody = c.lastMessageBody;
    mudou = true;
  }
  if (!nomeEhNumero(c.contactName) && c.contactName !== atual.contactName && nomeEhNumero(atual.contactName)) {
    atual.contactName = c.contactName;
    mudou = true;
  }
  if (!atual.lid && c.lid) atual.lid = c.lid;
  return mudou ? c.chatId : null;
}

/**
 * Relê só as conversas com mensagem na janela (findChats com
 * where.messageTimestamp.gte/lte — o filtro que a 2.3.7 aceita; com o índice
 * balao_msg_inst_ts custa ~1 ms em vez de ler a tabela inteira).
 */
async function sincronizarJanela({ duracaoMs = JANELA_REDE_MS, motivo = "rede" } = {}) {
  if (!estado.connected) return 0;
  const lista = await evolution.buscarConversas(INSTANCIA, { where: filtroDeJanela(Date.now(), duracaoMs) }, { timeoutMs: 60_000 });
  diag.recarga.janelas++;
  diag.recarga.ultimaJanelaEm = new Date().toISOString();
  const mudadas = [];
  for (const item of Array.isArray(lista) ? lista : []) {
    const antes = conversas.size;
    const id = mesclarConversa(item);
    if (conversas.size > antes) diag.recarga.conversasNovasPelaJanela++;
    if (id) mudadas.push(id);
  }
  if (mudadas.length) {
    agendarConversas(mudadas);
    console.log(`[conversas] Janela (${motivo}): ${mudadas.length} conversa(s) atualizada(s).`);
  }
  if ((Array.isArray(lista) ? lista : []).some((i) => N.ehLid(i?.remoteJid))) {
    resolverLids().catch(() => {});
  }
  return mudadas.length;
}

// CHATS_UPSERT / CHATS_UPDATE: relê SÓ a conversa que mudou. Juntadas em
// lotes de 1,5 s, e cada conversa no máximo uma vez a cada 20 s: a 2.3.7
// manda CHATS_UPSERT a cada recibo (entregue/lida) de cada mensagem.
const conversasParaReler = new Set();
const ultimaReleitura = new Map(); // remoteJid -> ms
let releituraAgendada = null;
function agendarReleitura(remoteJids) {
  for (const jid of remoteJids) {
    if (!jid || !N.ehConversaDireta(jid)) continue;
    if (Date.now() - (ultimaReleitura.get(jid) || 0) < 20_000) continue;
    conversasParaReler.add(jid);
  }
  if (releituraAgendada || !conversasParaReler.size) return;
  releituraAgendada = setTimeout(() => {
    releituraAgendada = null;
    relerConversas().catch((e) => console.warn("[conversas] Falha ao reler conversa:", e.message));
  }, 1500);
}

async function relerConversas() {
  const jids = [...conversasParaReler];
  conversasParaReler.clear();
  if (!estado.connected || !jids.length) return;
  // Muitas de uma vez (reconexão, sincronização do celular): uma janela só sai
  // mais barato que uma consulta por conversa.
  if (jids.length > 20) return void (await sincronizarJanela({ motivo: "muitas conversas mudaram" }));
  const mudadas = [];
  if (ultimaReleitura.size > 5000) ultimaReleitura.clear();
  for (const jid of jids) {
    ultimaReleitura.set(jid, Date.now());
    diag.recarga.releiturasDeConversa++;
    const lista = await evolution.buscarConversas(INSTANCIA, { where: { remoteJid: jid } }, { timeoutMs: 30_000 }).catch(() => null);
    for (const item of Array.isArray(lista) ? lista : []) {
      const id = mesclarConversa(item);
      if (id) mudadas.push(id);
    }
  }
  if (mudadas.length) agendarConversas(mudadas);
}

/**
 * Recibo de LEITURA de mensagem do CLIENTE (fromMe=false, READ/PLAYED): é o
 * que o Baileys emite quando outro aparelho da loja — o celular — lê a
 * conversa (receipt "read-self"). As não lidas passam a ser só as que
 * chegaram DEPOIS da mensagem lida.
 */
async function conversaLidaNoCelular(idLida, remoteJid) {
  let lida = acharNaMemoria(idLida);
  if (!lida && crmServico) {
    const linha = (await noMaximo(crmServico.mensagem(idLida), 2000)).valor;
    if (linha) lida = { chatId: linha.chat_id, timestamp: new Date(linha.em).getTime() };
  }
  const chatId = lida?.chatId || N.paraChatId(remoteJid, lidParaNumero);
  const c = chatId ? conversas.get(chatId) : null;
  if (!c || !lida) return;
  let depois = 0;
  for (const m of mensagensPorChat.get(chatId)?.values() || []) {
    if (m.direction === "in" && m.timestamp > lida.timestamp) depois++;
  }
  if ((c.unreadCount || 0) !== depois) {
    c.unreadCount = depois;
    agendarConversas([chatId]);
  }
}

function agendarRecargaCompleta() {
  const proxima = proximaRecargaCompleta(Date.now(), HORARIO_RECARGA);
  diag.recarga.proximaCompletaEm = new Date(proxima).toISOString();
  setTimeout(() => {
    if (estado.connected) sincronizarConversas({ motivo: "madrugada" }).catch(() => {});
    agendarRecargaCompleta();
  }, Math.max(1000, proxima - Date.now())).unref?.();
}
agendarRecargaCompleta();

// A rede de segurança: só a última hora, a cada 5 minutos.
setInterval(() => {
  if (estado.connected) sincronizarJanela({ motivo: "rede" }).catch((e) => console.warn("[conversas] Janela falhou:", e.message));
}, REDE_A_CADA_MS).unref?.();

// Conversas que o WhatsApp só identifica pelo código interno (@lid). Tenta
// descobrir o número de verdade por dois caminhos oficiais da Evolution: o
// histórico (mensagens trazem remoteJidAlt) e o cache de números
// (whatsappNumbers). Se nenhum souber, o painel mostra "número oculto".
const lidsSemNumero = new Map(); // lid -> última tentativa (ms)
async function resolverLids() {
  const pendentes = [...conversas.keys()]
    .filter((id) => N.ehLid(id) && Date.now() - (lidsSemNumero.get(id) || 0) > 6 * 3600_000)
    .slice(0, 40);
  let resolvidos = 0;
  for (const lid of pendentes) {
    lidsSemNumero.set(lid, Date.now());
    const r = await evolution
      .buscarMensagens(INSTANCIA, { where: { key: { remoteJid: lid } }, offset: 40, page: 1 })
      .catch(() => null);
    for (const rec of r?.messages?.records || []) aprenderLid(rec.key);
    if (!store.lids[lid]) {
      const w = await evolution.temWhatsApp(INSTANCIA, [lid]).catch(() => null);
      const jid = Array.isArray(w) ? w.find((x) => x?.jid && !N.ehLid(x.jid))?.jid : null;
      if (jid) aprenderLid({ remoteJid: lid, remoteJidAlt: jid });
    }
    if (store.lids[lid]) resolvidos++;
  }
  if (resolvidos) {
    console.log(`[lid] ${resolvidos} de ${pendentes.length} conversas @lid ganharam o número real`);
    agendarEnvioDaLista();
  }
}

let tentativasDePreparo = 0;
async function iniciar() {
  try {
    await prepararInstancia();
    tentativasDePreparo = 0;
  } catch (erro) {
    tentativasDePreparo += 1;
    estado.status = "disconnected";
    estado.ultimoErro = { mensagem: erro.message, quando: new Date().toISOString() };
    emitirEstado();
    const espera = Math.min(60_000, 3000 * tentativasDePreparo);
    console.warn(`[evolution] ${erro.message} — tento de novo em ${espera / 1000}s`);
    setTimeout(iniciar, espera);
  }
}

// ------------------------------------------------------------------
// Webhook da Evolution (rede interna do Docker)
// ------------------------------------------------------------------
function tratarStatusRecebido(rec) {
  if (!statusServico || rec.key.fromMe) return;
  const autorJid = [rec.key.participantAlt, rec.key.participant].find((j) => j && !N.ehLid(j)) || rec.key.participant;
  const autor = N.paraChatId(autorJid, lidParaNumero);
  if (!autor) return;
  const c = N.extrairConteudo(rec);
  if (c.ignorar) return;
  const tipo = c.mediaType === "image" ? "imagem" : c.mediaType === "video" ? "video" : c.mediaType ? null : "texto";
  if (!tipo) return; // áudio/figurinha em status: fora do escopo por enquanto
  statusServico
    .registrarRecebido({
      id: String(rec.key.id),
      autor,
      autorNome: rec.pushName || store.nomes[autor] || null,
      tipo,
      texto: c.body,
      mime: c.mimetype,
      recebidoEm: N.timestampMs(rec.messageTimestamp),
    })
    .catch((e) => console.warn("[status] Falha ao guardar status recebido:", e.message));
  if (tipo !== "texto") baixarMidia(String(rec.key.id)).catch(() => {});
  pedirFoto(autor);
}

// ------------------------------------------------------------------
// Ponte para o banco do Centro de Comando
// ------------------------------------------------------------------
// O atendimento não pode depender do banco: se ele estiver fora, a loja
// continua conversando e só a estatística fica para trás. Por isso tudo aqui
// é "sem quebrar" — erro vira log, nunca exceção no caminho da mensagem.
// Grava no banco da loja e devolve { nova, seq } — ou null se o banco não
// estiver de pé. O seq vai junto da mensagem para o painel (panel:desde).
function guardarNoCrm(msg, origem, vendedorId = null) {
  if (!crmServico || !msg?.id) return Promise.resolve(null);
  const linha = paraOBanco(msg);
  if (!linha) return Promise.resolve(null);
  return crmServico.registrarMensagemSemQuebrar(linha, { origem, vendedorId });
}

// Espera o banco no máximo isto antes de mandar a mensagem para a tela sem o
// seq. O atendimento não pode ficar refém do banco: com ele lento ou fora, a
// mensagem sai na hora e só o "desde" do painel perde aquela.
const ESPERA_SEQ_MS = 300;

/** A promessa, ou `padrao` se ela demorar mais que `ms`. Diz qual dos dois aconteceu. */
function noMaximo(promessa, ms, padrao = null) {
  let relogio;
  const prazo = new Promise((ok) => {
    relogio = setTimeout(() => ok({ valor: padrao, estourou: true }), ms);
  });
  return Promise.race([
    Promise.resolve(promessa).then((valor) => ({ valor, estourou: false }), () => ({ valor: padrao, estourou: false })),
    prazo,
  ]).finally(() => clearTimeout(relogio));
}

// Disjuntor: se o banco estourou o prazo 3 vezes seguidas, para de esperar
// por 1 minuto. Sem isto, com o banco lento cada mensagem de uma rajada
// esperaria os 300 ms inteiros, uma atrás da outra.
let esperasEstouradas = 0;
let naoEsperarAte = 0;
async function gravarComSeq(final, origem, vendedorId = null) {
  const gravacao = guardarNoCrm(final, origem, vendedorId);
  // Chegando tarde, o seq ainda vale para a memória (e o próximo bootstrap).
  gravacao.then((r) => {
    if (r?.seq && !(final.seq >= r.seq)) final.seq = r.seq;
  });
  if (Date.now() < naoEsperarAte) return null;
  const { valor, estourou } = await noMaximo(gravacao, ESPERA_SEQ_MS);
  if (!estourou) esperasEstouradas = 0;
  else if (++esperasEstouradas >= 3) {
    esperasEstouradas = 0;
    naoEsperarAte = Date.now() + 60_000;
    diag.bancoLentoDesde = new Date().toISOString();
    console.warn("[comando] Banco lento: as mensagens vão para a tela sem esperar o seq por 1 minuto.");
  }
  return valor;
}

/** Mensagem pelo id: memória primeiro, depois o banco da loja. */
function acharNaMemoria(id) {
  if (!id) return null;
  for (const mapa of mensagensPorChat.values()) {
    const m = mapa.get(id);
    if (m) return m;
  }
  return null;
}
async function acharMensagem(id) {
  const m = acharNaMemoria(id);
  if (m || !crmServico || !id) return m;
  const linha = (await noMaximo(crmServico.mensagem(id), 2000)).valor;
  return linha ? mensagemDoBanco(linha) : null;
}

/** Linha de crm_mensagem -> mensagem do painel (com o @lid já traduzido, se o número for conhecido). */
function mensagemDoBanco(linha) {
  const m = paraOPainel(linha, { numeroDaLoja: estado.phoneNumber, nomeDe: (c) => store.nomes[c] });
  const numero = m && N.ehLid(m.chatId) ? store.lids[m.chatId] : null;
  if (numero) {
    m.lid = m.chatId;
    m.chatId = `${numero}@c.us`;
    m.realNumber = m.displayNumber = numero;
  }
  return m;
}

// panel:desde devolve no máximo isto por pedido (o painel pede de novo se
// vier `completo: false`) e volta FOLGA seqs para trás: duas gravações
// simultâneas podem terminar fora de ordem (o 105 chegar à tela antes do
// 104), e repetir umas mensagens é inofensivo — o painel junta pelo id.
const LIMITE_DO_DESDE = 2000;
const FOLGA_DO_DESDE = 50;

/** Os endereços pelos quais a Evolution conhece a conversa: o número e os @lid dela. */
function enderecosDaConversa(chatId) {
  if (N.ehLid(chatId)) return { jids: [chatId], chatIds: [chatId] };
  const numero = N.digitos(chatId);
  const lids = Object.entries(store.lids)
    .filter(([, n]) => n === numero)
    .map(([lid]) => lid);
  return { jids: [`${numero}@s.whatsapp.net`, ...lids], chatIds: [chatId, ...lids] };
}

// Conversa em que a Evolution já foi conferida e não tinha nada além do que
// o banco tem: não pergunta de novo por 6 horas (chave: conversa + página).
const historicoConferido = new Map();

/**
 * Histórico de uma conversa: o banco da loja (crm_mensagem, índice
 * chat_id+em) primeiro. A Evolution só é consultada quando o banco não
 * encheu a página — conversa anterior à importação, ou o banco fora do ar —
 * e o que vier de lá é gravado no banco para a próxima vez.
 *
 * Antes eram de 2 a 4 findMessages na Evolution a CADA conversa aberta, cada
 * um lendo a tabela inteira de mensagens; e "carregar mais antigas" não
 * paginava (o maisAntigas era ignorado), só pedia um número maior.
 */
async function historicoDaConversa({ chatId, limite = 80, antesDe = null }) {
  const { jids, chatIds } = enderecosDaConversa(chatId);
  const porId = new Map();
  let temMais = false;
  let fonte = "banco";

  if (crmServico) {
    const linhas = await crmServico.historico({ chatIds, antesDe, limite: limite + 1 });
    temMais = linhas.length > limite;
    for (const linha of linhas.slice(0, limite)) {
      const m = mensagemDoBanco(linha);
      if (m) porId.set(m.id, { ...m, chatId }); // a conversa aberta é a referência do painel
    }
  }

  const chave = `${chatId}|${antesDe || "agora"}`;
  const conferidaEm = historicoConferido.get(chave) || 0;
  if (porId.size < limite && Date.now() - conferidaEm > 6 * 3600_000) {
    const janela = antesDe
      ? { messageTimestamp: { gte: new Date(0).toISOString(), lte: new Date(antesDe - 1).toISOString() } }
      : {};
    let novas = 0;
    for (const jid of jids) {
      for (const filtro of [{ key: { remoteJid: jid } }, { key: { remoteJidAlt: jid } }]) {
        const r = await evolution
          .buscarMensagens(INSTANCIA, { where: { ...filtro, ...janela }, offset: limite, page: 1 })
          .catch(() => null);
        for (const rec of r?.messages?.records || []) {
          if (!rec?.key?.id || porId.has(String(rec.key.id))) continue;
          aprenderLid(rec.key);
          const m = N.normalizarMensagem(rec, { lidParaNumero, numeroDaLoja: estado.phoneNumber });
          if (!m) continue;
          m.chatId = chatId;
          porId.set(m.id, m);
          novas++;
          // Fica no banco: da próxima vez, esta conversa abre sem a Evolution.
          guardarNoCrm(m, "historico");
        }
      }
    }
    if (novas) fonte = crmServico ? "banco+evolution" : "evolution";
    else {
      if (historicoConferido.size > 5000) historicoConferido.clear();
      historicoConferido.set(chave, Date.now());
    }
  }

  const mensagens = [...porId.values()].sort((a, b) => b.timestamp - a.timestamp).slice(0, limite).reverse();
  return {
    mensagens,
    fonte,
    temMais: temMais || porId.size > limite,
    maisAntiga: mensagens.length ? mensagens[0].timestamp : null,
  };
}

function guardarConversaNoCrm(c) {
  if (!crmServico || !c?.chatId) return;
  crmServico.registrarContatoSemQuebrar({
    chatId: c.chatId,
    numero: c.realNumber || null,
    nome: c.contactName || null,
    foto: c.profilePicUrl || c.profilePicOriginal || null,
    ultimaEm: c.lastMessageTimestamp || null,
    previa: c.lastMessageBody || null,
  });
}

// Mídia é baixada na CHEGADA, nas duas direções: o link do WhatsApp expira
// em alguns dias. Antes só a que ENTRAVA era baixada — foto que a loja mandou
// pelo celular sumia do painel depois de uma semana. Histórico velho não
// entra (seria baixar meses de mídia de uma vez); só o que tem menos de 1 dia.
function baixarNaChegada(final) {
  if (!final?.hasMedia || Date.now() - final.timestamp > JANELA_PARA_EMITIR) return;
  baixarMidia(final.id).catch(() => {});
}

function ehAudioParaTranscrever(m) {
  return m?.direction === "in" && (m.mediaType === "ptt" || m.mediaType === "audio" || Boolean(m.videoRecado));
}

function pedirTranscricao(final) {
  if (!transcricao.ativo || !ehAudioParaTranscrever(final) || final.transcricao || store.transcricoes[final.id]) return;
  if (Date.now() - final.timestamp > JANELA_PARA_EMITIR) return;
  transcricao.enfileirar({ id: final.id, chatId: final.chatId });
}

function contarDescarte(rec) {
  // Por que a mensagem foi descartada? Sem isso, "chegou e sumiu" é chute.
  // Guardamos só a FORMA: tipo do endereço e nome do campo da mensagem.
  // Nenhum número, nenhum nome, nenhum texto.
  const jid = String(rec?.key?.remoteJid || "");
  const tipoEndereco = jid.endsWith("@lid")
    ? "@lid"
    : jid.endsWith("@g.us")
    ? "@g.us (grupo)"
    : jid.endsWith("@newsletter")
    ? "@newsletter"
    : jid.includes("broadcast")
    ? "broadcast"
    : jid.endsWith("@s.whatsapp.net") || jid.endsWith("@c.us")
    ? "numero"
    : jid
    ? "outro"
    : "sem endereço";
  const campos = Object.keys(rec?.message || {});
  const motivo = `${tipoEndereco} / ${campos.length ? campos.join("+") : "sem conteúdo"}`;
  diag.descartadas++;
  diag.motivosDescarte[motivo] = (diag.motivosDescarte[motivo] || 0) + 1;
}

// Cópia da mensagem do cliente para o follow-up do site (/oquefazer).
// Só sai se a VPS tiver OQUEFAZER_WEBHOOK_URL. Não troca o webhook da
// Evolution: o CRM continua dono do evento. Falha aqui não trava o painel.
function encaminharParaOqueFazer(final) {
  const url = process.env.OQUEFAZER_WEBHOOK_URL;
  if (!url || final.direction !== "in") return;
  const jid = String(final.chatId || "");
  if (jid.endsWith("@g.us") || jid === "status@broadcast") return;
  const numero = String(final.realNumber || "").replace(/\D/g, "");
  if (numero.length < 10) return;
  const segredo = process.env.OQUEFAZER_WEBHOOK_SEGREDO || "";
  fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(segredo ? { "x-oquefazer-segredo": segredo } : {}),
    },
    body: JSON.stringify({
      evento: "mensagem",
      de: numero,
      nome: final.contactName || "",
      texto: String(final.body || "").slice(0, 4000),
      id: String(final.id || ""),
    }),
    signal: AbortSignal.timeout(8000),
  }).catch((erro) => console.warn("[oquefazer] encaminhamento não saiu:", erro.message));
}

async function tratarMensagemRecebida(rec, { chegada = Date.now() } = {}) {
  if (rec.key.remoteJid === "status@broadcast") return tratarStatusRecebido(rec);
  aprenderLid(rec.key);
  // Reação (e, se vier, edição/apagada embrulhada) muda OUTRA mensagem.
  const evento = N.extrairEvento(rec);
  if (evento) return aplicarEvento(evento);
  const msg = N.normalizarMensagem(rec, { lidParaNumero, numeroDaLoja: estado.phoneNumber });
  if (!msg) return contarDescarte(rec);
  aprenderNome(msg);
  const { final, nova } = guardarMensagem(msg);
  if (nova) medicao.chegou(final.id, { caminho: "webhook", noWhatsapp: final.timestamp, chegada });
  await gravarComSeq(final, "webhook");
  emitirMensagem(final);
  diag.ultimaMensagemPor = "webhook";
  if (final.direction === "out") diag.ultimaSaindoDoCelularEm = new Date().toISOString();
  if (final.direction === "in") marcarEntrada(final.timestamp);
  if (nova && final.direction === "in") encaminharParaOqueFazer(final);
  if (nova) tocarConversa(final);
  baixarNaChegada(final);
  pedirTranscricao(final);
  agente?.aoMensagem(final, { nova }).catch(() => {});
  if (final.direction === "in" && /^(SAIR|PARAR|CANCELAR|DESCADASTRAR|STOP)$/i.test(final.body.trim())) {
    emitirToast(`Cliente ${final.contactName || final.realNumber} pediu para sair dos disparos.`);
    // Antes, o "não mandar mais" vivia só na tela de quem estava com o painel
    // aberto naquele segundo. Quem abrisse o CRM depois não sabia do pedido e
    // o disparo mandava de novo. Agora quem decide é o servidor.
    store.optout[final.chatId] = { em: new Date().toISOString(), texto: final.body.trim().slice(0, 200) };
    salvarStore();
    agendarConversas([final.chatId]);
    // Registro auditável do "PARAR" — é o que a LGPD pede que se prove.
    crmServico
      ?.registrarConsentimento({
        chatId: final.chatId,
        acao: "opt_out",
        canal: "whatsapp",
        texto: final.body.trim().slice(0, 200),
        por: "cliente",
      })
      .catch(() => {});
  }
}

// ------------------------------------------------------------------
// Reação, edição, "apagar para todos" e ligação
// ------------------------------------------------------------------
// Tudo isso existia no WhatsApp e não existia no painel: a reação do cliente
// era descartada, a edição nem chegava (a Evolution manda só por
// MESSAGES_EDITED) e "apagar para todos" trocava o texto da tela por
// "Mensagem apagada" — inclusive o que a LOJA precisava guardar.
//
// Cada um vira um `whatsapp:message-update` { id, chatId, patch } para a tela
// e uma alteração em crm_mensagem (com seq novo, para o painel que estava
// dormindo receber no panel:desde). O texto de mensagem apagada NÃO é apagado
// do banco: só a tela mostra o aviso.

async function mudarNoBanco(id, mudanca) {
  if (!crmServico) return null;
  return (await noMaximo(crmServico.atualizarMensagemSemQuebrar(id, mudanca), ESPERA_SEQ_MS)).valor;
}

async function aplicarEvento(ev) {
  if (!ev?.alvoId) return;
  diag.eventos[ev.tipo] = (diag.eventos[ev.tipo] || 0) + 1;
  const alvo = acharNaMemoria(ev.alvoId);
  let patch;
  let mudanca;
  if (ev.tipo === "reacao") {
    // Uma reação por pessoa: a nova substitui, e emoji vazio retira.
    const de = ev.deMim ? "loja" : "cliente";
    const reacoes = (alvo?.reacoes || []).filter((r) => r.de !== de);
    if (ev.emoji) reacoes.push({ emoji: ev.emoji, de, em: ev.em });
    patch = { reacoes };
    mudanca = { reacao: { de, emoji: ev.emoji, em: ev.em } };
  } else if (ev.tipo === "edicao") {
    if (!ev.texto) return;
    patch = { body: ev.texto, editadaEm: ev.em };
    mudanca = { corpo: ev.texto, editadaEm: ev.em };
  } else if (ev.tipo === "apagada") {
    patch = { apagada: true };
    mudanca = { apagada: true };
  } else {
    return;
  }
  if (alvo) Object.assign(alvo, patch);
  const r = await mudarNoBanco(ev.alvoId, mudanca);
  if (ev.tipo === "reacao" && r?.reacoes) {
    patch.reacoes = r.reacoes; // o banco tem a lista completa (inclusive de antes do boot)
    if (alvo) alvo.reacoes = r.reacoes;
  }
  if (r?.seq) {
    patch.seq = r.seq;
    if (alvo) alvo.seq = r.seq;
  }
  const chatId = alvo?.chatId || r?.chatId;
  if (!chatId) return; // mensagem que ninguém conhece: nada a mostrar
  emitirMudanca(ev.alvoId, chatId, patch);
  // A prévia da lista acompanha quando a mudada é a última da conversa.
  const c = conversas.get(chatId);
  if (alvo && c && ev.tipo !== "reacao" && alvo.timestamp >= (c.lastMessageTimestamp || 0)) {
    c.lastMessageBody = ev.tipo === "apagada" ? "🚫 Mensagem apagada" : N.descreverResumo(alvo);
    agendarConversas([chatId]);
  }
}

// Estado da ligação a partir do status do Baileys (offer, ringing, accept,
// reject, timeout, terminate). "terminate" sem ter sido atendida é perdida.
function estadoDaLigacao(status, anterior) {
  switch (String(status || "")) {
    case "offer":
    case "ringing":
      return anterior && anterior !== "tocando" ? anterior : "tocando";
    case "accept":
      return "atendida";
    case "reject":
      return "recusada";
    case "timeout":
      return "perdida";
    case "terminate":
      return anterior === "atendida" || anterior === "encerrada" ? "encerrada" : "perdida";
    default:
      return anterior || "tocando";
  }
}

async function tratarLigacao(data) {
  const lista = Array.isArray(data) ? data : [data];
  for (const c of lista) {
    if (!c?.id || c.isGroup) continue;
    const chatId = N.paraChatId(c.from || c.chatId, lidParaNumero);
    if (!chatId || (estado.phoneNumber && N.digitos(chatId) === N.digitos(estado.phoneNumber))) continue;
    diag.eventos.ligacao = (diag.eventos.ligacao || 0) + 1;
    const id = `ligacao-${String(c.id).replace(/[^A-Za-z0-9]/g, "").slice(0, 60)}`;
    const ja = acharNaMemoria(id);
    const estadoNovo = estadoDaLigacao(c.status, ja?.ligacao?.estado);
    if (ja) {
      if (ja.ligacao?.estado === estadoNovo) continue;
      ja.ligacao = { ...ja.ligacao, estado: estadoNovo };
      const r = await mudarNoBanco(id, { midia: { ligacao: ja.ligacao } });
      if (r?.seq) ja.seq = r.seq;
      emitirMudanca(id, ja.chatId, { ligacao: ja.ligacao, ...(r?.seq ? { seq: r.seq } : {}) });
      continue;
    }
    const numero = chatId.endsWith("@c.us") ? N.digitos(chatId) : null;
    const msg = {
      id,
      chatId,
      lid: N.ehLid(c.from) ? c.from : null,
      from: chatId,
      to: estado.phoneNumber || null,
      body: "",
      direction: "in",
      timestamp: Date.parse(c.date) || Date.now(),
      contactName: store.nomes[chatId] || null,
      realNumber: numero,
      displayNumber: numero,
      hasMedia: false,
      mediaType: null,
      status: "read",
      ligacao: { estado: estadoNovo, video: Boolean(c.isVideo) },
    };
    const { final } = guardarMensagem(msg);
    await gravarComSeq(final, "ligacao");
    emitirMensagem(final);
    tocarConversa(final);
    const quem = store.nomes[chatId] || (numero ? N.formatarNumero(numero) : "um cliente");
    emitirToast(`${c.isVideo ? "📹" : "📞"} Ligação de ${quem} no WhatsApp da loja.`);
  }
}

// ------------------------------------------------------------------
// Conciliação — a mensagem tem de aparecer no CRM venha de onde vier
// ------------------------------------------------------------------
// O webhook é o caminho normal, mas ele falha de vez em quando: mensagem
// escrita no celular da loja pode chegar à Evolution pela sincronização do
// histórico (que dispara MESSAGES_SET, não MESSAGES_UPSERT), o container pode
// estar reiniciando na hora, a rede pode piscar. Nesses casos a mensagem fica
// só no banco da Evolution e o painel não mostra nada. Estas rotinas releem as
// mensagens mais recentes e entregam ao painel o que faltou — sem duplicar,
// porque guardarMensagem avisa quando a mensagem já era conhecida.

// Mensagem mais velha que isto não toca a conversa: ela veio de uma
// sincronização de histórico e não pode inflar o contador de não lidas nem
// reordenar a lista de conversas.
const JANELA_PARA_TOCAR = 10 * 60_000;

// Mensagem com menos de um dia ainda vale um aviso individual para a tela.
const JANELA_PARA_EMITIR = 24 * 3600_000;

async function absorverRegistro(rec, { emitir = true, origem = "conciliacao" } = {}) {
  if (!rec?.key?.id || rec.key.remoteJid === "status@broadcast") return null;
  aprenderLid(rec.key);
  // Reação que só a varredura achou também vale (a Evolution guarda reação
  // como mensagem; antes ela era descartada aqui). Só aplica se mudou algo.
  const evento = N.extrairEvento(rec);
  if (evento) {
    if (evento.tipo === "reacao") {
      const alvo = acharNaMemoria(evento.alvoId);
      const de = evento.deMim ? "loja" : "cliente";
      const atual = alvo?.reacoes?.find((r) => r.de === de);
      if (alvo && (atual?.emoji || "") !== evento.emoji) await aplicarEvento(evento);
    }
    return null;
  }
  const msg = N.normalizarMensagem(rec, { lidParaNumero, numeroDaLoja: estado.phoneNumber });
  if (!msg) return null;
  const { final, nova } = guardarMensagem(msg);
  const idade = Date.now() - final.timestamp;
  // Não basta ser desconhecida: mensagem que já estava guardada mas nunca foi
  // entregue ao painel (veio num lote de histórico, por exemplo) também tem de
  // ir para a tela. Era exatamente aqui que a mensagem escrita no celular
  // sumia: ficava no servidor, mas o vendedor nunca via.
  const faltaEntregar = !jaEmitidas.has(final.id) && idade < JANELA_PARA_EMITIR;
  if (!nova && !faltaEntregar) return null;
  aprenderNome(final);
  if (nova) {
    medicao.chegou(final.id, { caminho: origem === "historico" ? "historico" : "varredura", noWhatsapp: final.timestamp });
    if (origem === "historico") {
      // Histórico vem aos milhares e sai num lote só, depois: esperar o banco
      // mensagem a mensagem seguraria a fila do webhook (e as mensagens novas
      // atrás dela). O seq entra quando o banco responder.
      guardarNoCrm(final, origem).then((r) => {
        if (r?.seq && !(final.seq >= r.seq)) final.seq = r.seq;
      });
    } else {
      await gravarComSeq(final, origem);
    }
  }
  if (emitir && (nova || faltaEntregar)) {
    emitirMensagem(final);
    diag.ultimaMensagemPor = origem;
    if (final.direction === "out") diag.ultimaSaindoDoCelularEm = new Date().toISOString();
    if (final.direction === "in") marcarEntrada(final.timestamp);
  } else if (!emitir) {
    // Guardada em silêncio: fica marcada como pendente, e a varredura leva.
    jaEmitidas.delete(final.id);
  }
  // Antes: `if (nova && idade < JANELA_PARA_TOCAR)`. A mensagem era guardada e
  // entregue, mas a CONVERSA não era atualizada — então ela não subia na lista
  // e continuava mostrando a prévia e o horário velhos. Com o webhook de
  // entrada falhando (hoje: 1 webhook contra 25 mensagens trazidas pela
  // varredura), era isso que deixava a lista com buracos de horas.
  if (nova || faltaEntregar) tocarConversa(final, { contarNaoLida: idade < JANELA_PARA_TOCAR });
  if (nova) {
    baixarNaChegada(final);
    pedirTranscricao(final);
    if (origem !== "historico") agente?.aoMensagem(final, { nova }).catch(() => {});
  }
  return final;
}

let conciliando = false;
let ultimaConciliacao = 0;
async function conciliarRecentes(quantas = 40) {
  if (conciliando || !estado.connected) return 0;
  conciliando = true;
  try {
    // Só a janela recente: as N mais novas DELA. Sem janela, o findMessages
    // da Evolution conta a tabela inteira (o count(*) que vem antes da
    // página) a cada 20 segundos, só para devolver 40 mensagens.
    const r = await evolution.buscarMensagens(INSTANCIA, {
      where: filtroDeJanela(Date.now(), JANELA_CONCILIAR_MS),
      offset: quantas,
      page: 1,
    });
    let novas = 0;
    for (const rec of r?.messages?.records || []) if (await absorverRegistro(rec)) novas++;
    ultimaConciliacao = Date.now();
    diag.conciliacoes++;
    diag.conciliadasNovas += novas;
    diag.ultimaConciliacaoEm = new Date().toISOString();
    diag.ultimoErroConciliacao = null;
    if (novas) console.log(`[conciliacao] ${novas} mensagem(ns) que o webhook não trouxe.`);
    return novas;
  } catch (erro) {
    diag.conciliacaoErros++;
    diag.ultimoErroConciliacao = String(erro.message || erro).slice(0, 200);
    console.warn("[conciliacao] Falha ao reler as mensagens recentes:", erro.message);
    return 0;
  } finally {
    conciliando = false;
  }
}

// ------------------------------------------------------------------
// Guarda do webhook
// ------------------------------------------------------------------
// O servidor REGISTRA os eventos que quer receber no boot. Mas registrar não é
// receber: se a Evolution reiniciar, perder a configuração ou aceitar só parte
// dos eventos, mensagem que ENTRA deixa de chegar e ninguém é avisado. O
// sintoma é cruel, porque enviar continua funcionando: só o que o cliente
// escreve é que não aparece.
//
// Então o servidor pergunta à Evolution o que ela TEM registrado, compara com o
// que precisa, publica a diferença no /health e reinscreve sozinho quando falta
// evento. Sem adivinhação.
async function conferirWebhook({ consertar = true } = {}) {
  try {
    const r = await evolution.consultarWebhook(INSTANCIA);
    const cfg = r?.webhook || r || {};
    const temEventos = (cfg.events || cfg.Events || []).map((e) => String(e).toUpperCase());
    const faltando = EVENTOS_WEBHOOK.filter((e) => !temEventos.includes(e));
    const urlOk = String(cfg.url || "") === String(WEBHOOK_URL);

    diag.webhook = {
      ligado: cfg.enabled !== false,
      urlConfere: urlOk,
      eventosRegistrados: temEventos.length,
      faltando,
      conferidoEm: new Date().toISOString(),
    };

    if (consertar && (faltando.length || !urlOk || cfg.enabled === false)) {
      console.warn(
        `[webhook] Reinscrevendo: faltando=${faltando.join(",") || "nenhum"} urlConfere=${urlOk} ligado=${cfg.enabled !== false}`
      );
      await evolution.definirWebhook(INSTANCIA, {
        enabled: true,
        url: WEBHOOK_URL,
        byEvents: false,
        base64: false,
        headers: { "x-balao-webhook": SEGREDO_WEBHOOK },
        events: EVENTOS_WEBHOOK,
      });
      diag.webhook.reinscritoEm = new Date().toISOString();
    }
  } catch (erro) {
    diag.webhook = { erro: String(erro.message || erro).slice(0, 200), conferidoEm: new Date().toISOString() };
    console.warn("[webhook] Não consegui conferir:", erro.message);
  }
}

setTimeout(() => conferirWebhook().catch(() => {}), 30_000).unref?.();
setInterval(() => conferirWebhook().catch(() => {}), 10 * 60_000).unref?.();

// ------------------------------------------------------------------
// Vigia de recebimento
// ------------------------------------------------------------------
// De 29/09 às 18:08 até 01/10 às 07:28, nenhuma mensagem de cliente entrou.
// A Evolution dizia "conectado". O painel dizia "conectado". O /health dizia
// "conectado". Enviar funcionava. Foram dois dias de loja aberta com o
// telefone surdo, e o jeito de descobrir foi o dono estranhar o silêncio.
//
// O que o vigia acrescenta não é mais um "está conectado?" — essa pergunta já
// tinha resposta, e era mentira. É esta: faz tempo demais que ninguém escreve,
// NESTE horário, PARA ESTA loja? O ritmo vem do próprio histórico do CRM
// (vigia.js explica), então madrugada e domingo não acordam ninguém.
//
// A escada é de propósito. Suspeita: conserta o que dá para consertar sozinho,
// calado. Surdez confirmada: avisa — no painel, no WhatsApp do dono (enviar
// continua funcionando justamente quando receber para) e no Telegram, se
// estiver configurado. Reiniciar a sessão, não: isso pode cair num pedido de
// QR novo, e um QR esperando às 3h da manhã é pior que o silêncio. Fica atrás
// de VIGIA_AUTOCURA=1, para quando ele confiar.
const { criarVigia } = require("./vigia.js");

const VIGIA_LIGADO = process.env.VIGIA !== "0";
const VIGIA_WHATSAPP = String(process.env.VIGIA_AVISAR_WHATSAPP || "").replace(/\D/g, "");
const VIGIA_TELEGRAM_TOKEN = process.env.VIGIA_TELEGRAM_TOKEN || "";
const VIGIA_TELEGRAM_CHAT = process.env.VIGIA_TELEGRAM_CHAT || "";
const VIGIA_AUTOCURA = process.env.VIGIA_AUTOCURA === "1";
// De quanto em quanto tempo o vigia olha. Cinco minutos na loja; a bancada
// baixa isso para rodar um apagão de duas horas em dois segundos.
const VIGIA_INTERVALO_MS = Number(process.env.VIGIA_INTERVALO_MS || 5 * 60_000);
// Ritmo cravado à mão, em vez de aprendido do CRM. Serve para dois casos:
// a bancada de teste (que não tem Postgres) e o dia em que o histórico ainda
// não existe mas já se quer o alarme de pé. Formato: {"2:15": 14, ...}
const VIGIA_BASE_FIXA = (() => {
  try {
    return process.env.VIGIA_BASE ? JSON.parse(process.env.VIGIA_BASE) : null;
  } catch {
    console.warn("[vigia] VIGIA_BASE não é JSON válido — ignorando.");
    return null;
  }
})();

/** "há 1 minuto" / "há 90 minutos" / "há 2 horas" — sem "1 minutos". */
function minutos(n) {
  const m = Math.max(1, Math.round(Number(n) || 0));
  if (m < 60) return `há ${m} minuto${m === 1 ? "" : "s"}`;
  const h = Math.round(m / 60);
  return `há ${h} hora${h === 1 ? "" : "s"}`;
}

function marcarEntrada(timestamp) {
  const ts = Number(timestamp) || Date.now();
  // Mensagem de histórico (chega atrasada, em lote) não pode fingir que o
  // recebimento está vivo: só conta o que é do presente.
  if (Date.now() - ts > 30 * 60_000) return;
  const atual = diag.ultimaEntradaEm ? Date.parse(diag.ultimaEntradaEm) : 0;
  if (ts > atual) diag.ultimaEntradaEm = new Date(ts).toISOString();
}

async function avisarTelegram(texto) {
  if (!VIGIA_TELEGRAM_TOKEN || !VIGIA_TELEGRAM_CHAT) return;
  await fetch(`https://api.telegram.org/bot${VIGIA_TELEGRAM_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: VIGIA_TELEGRAM_CHAT, text: texto, disable_notification: false }),
    signal: AbortSignal.timeout(15_000),
  });
}

const vigia = criarVigia({
  // Suspeita calada, e aviso quando a surdez se confirma.
  tentarCurar: async (parecer) => {
    console.warn(`[vigia] Suspeita: ${parecer.motivo}. Tentando consertar em silêncio.`);
    // Na ordem do mais provável para o menos: webhook desinscrito (acontece
    // quando a Evolution reinicia), varredura atrasada, lista velha.
    await conferirWebhook({ consertar: true }).catch(() => {});
    await atualizarEstadoDaConexao().catch(() => {});
    await conciliarRecentes(120).catch(() => {});
    if (VIGIA_AUTOCURA) {
      console.warn("[vigia] VIGIA_AUTOCURA=1 — reiniciando a sessão da Evolution.");
      await evolution.reiniciar(INSTANCIA).catch((e) => console.warn("[vigia] reinício falhou:", e.message));
    }
  },

  avisar: async ({ tipo, parecer }) => {
    const voltou = tipo === "voltou";
    const titulo = voltou ? "WhatsApp voltou a receber" : "WhatsApp NÃO está recebendo";
    const corpo = voltou
      ? "Entrou mensagem de cliente agora. O recebimento voltou ao normal."
      : `Nenhuma mensagem de cliente entrou ${minutos(parecer.silencioMin)}. ` +
        `O WhatsApp aparece como conectado e o envio funciona — é o recebimento que parou. ` +
        `Confira o aparelho da loja e, se precisar, reconecte pelo painel.`;

    // 1) No painel, em letras grandes. Quem está com o CRM aberto vê na hora.
    paraPainel().emit("whatsapp:vigia", { estado: voltou ? "ok" : "surdo", titulo, corpo, parecer });
    diag.vigia = vigia.estado;

    // 2) No WhatsApp do dono. A ironia é o que faz funcionar: quando receber
    //    para, ENVIAR continua de pé, então este é o canal mais confiável que
    //    existe nesta hora. Só para o número configurado — nunca um cliente.
    if (VIGIA_WHATSAPP && estado.connected) {
      await evolution
        .enviarTexto(INSTANCIA, N.paraDestino(VIGIA_WHATSAPP), `${voltou ? "✅" : "🚨"} ${titulo}\n\n${corpo}`)
        .catch((e) => console.warn("[vigia] aviso por WhatsApp falhou:", e.message));
    }

    // 3) No Telegram, se configurado — para o caso de o WhatsApp estar pior do
    //    que o vigia imagina.
    await avisarTelegram(`${voltou ? "✅" : "🚨"} ${titulo}\n${corpo}`).catch(() => {});
  },
});

async function aprenderRitmoDaLoja() {
  if (VIGIA_BASE_FIXA) {
    vigia.aprender(VIGIA_BASE_FIXA);
    console.log("[vigia] Ritmo cravado por VIGIA_BASE.");
    return;
  }
  if (!crmServico?.ritmoDeEntrada) return;
  try {
    const base = await crmServico.ritmoDeEntrada({ semanas: 8 });
    vigia.aprender(base);
    const movimentadas = Object.values(base).filter((n) => n >= 2).length;
    console.log(`[vigia] Ritmo aprendido: ${movimentadas} de 168 faixas de hora com movimento.`);
  } catch (e) {
    console.warn("[vigia] Não consegui aprender o ritmo:", e.message);
  }
}

if (VIGIA_LIGADO) {
  // Aprende depois do boot (o CRM leva alguns segundos para subir) e reaprende
  // de 6 em 6 horas: o horário da loja muda, e a referência tem de mudar com ele.
  setTimeout(() => aprenderRitmoDaLoja(), VIGIA_BASE_FIXA ? 500 : 90_000).unref?.();
  setInterval(() => aprenderRitmoDaLoja(), 6 * 3600_000).unref?.();

  setInterval(() => {
    const ultima = diag.ultimaEntradaEm ? Date.parse(diag.ultimaEntradaEm) : 0;
    vigia
      .olhar(ultima)
      .then(() => {
        diag.vigia = vigia.estado;
      })
      .catch((e) => console.warn("[vigia] olhada falhou:", e.message));
  }, VIGIA_INTERVALO_MS).unref?.();
} else {
  console.warn("[vigia] Desligado por VIGIA=0.");
}

// Varredura curta e barata: 40 mensagens, a cada 20 segundos. É o que garante
// que uma mensagem escrita no celular aparece no CRM em segundos mesmo quando
// o webhook não chegou.
setInterval(() => {
  conciliarRecentes().catch(() => {});
}, CONCILIAR_A_CADA_MS).unref?.();

// Painel voltando do sono / abrindo a tela pede a conciliação na hora, sem
// esperar o próximo ciclo — no máximo uma vez a cada 3 segundos, para muitos
// painéis abertos ao mesmo tempo não virarem uma enxurrada de consultas.
function conciliarAgora() {
  if (Date.now() - ultimaConciliacao < 3000) return Promise.resolve(0);
  return conciliarRecentes();
}

// Os avisos são tratados UM DE CADA VEZ, na ordem em que chegaram. Agora que
// gravar no banco é esperado (para o seq ir junto), dois avisos tratados em
// paralelo podiam se cruzar: o recibo de "lida" de uma mensagem chegando
// antes de a própria mensagem estar gravada.
let filaDoWebhook = Promise.resolve();

app.post("/evolution/webhook", express.json({ limit: "60mb" }), (req, res) => {
  const recebido = String(req.headers["x-balao-webhook"] || "");
  const ok =
    recebido.length === SEGREDO_WEBHOOK.length &&
    crypto.timingSafeEqual(Buffer.from(recebido), Buffer.from(SEGREDO_WEBHOOK));
  if (!ok) return res.status(401).end();
  res.status(200).json({ ok: true });

  const chegada = Date.now();
  const { event, data, instance } = req.body || {};
  const evento = String(event || "").toLowerCase().replace(/_/g, ".");
  diag.ultimoWebhookEm = new Date().toISOString();
  diag.ultimoWebhookEvento = evento;
  if (evento === "messages.upsert" || evento === "send.message" || evento === "messages.set") {
    diag.webhooksDeMensagem++;
    const nome = String(instance || "sem-nome");
    diag.porInstancia[nome] = (diag.porInstancia[nome] || 0) + 1;
  }
  if (instance && instance === INSTANCIA_TESTE && instance !== INSTANCIA) return tratarWebhookDeTeste(evento, data);
  if (instance && instance !== INSTANCIA) return;

  filaDoWebhook = filaDoWebhook
    .then(() => tratarEventoDoWebhook(evento, data, chegada))
    .catch((erro) => console.error("[webhook] Falha ao tratar", evento, erro));
});

// Ids que este processo enviou. Um ERROR antigo (histórico, ou de antes do
// boot) não pode disparar um reenvio para o cliente.
const enviadasAgora = new Set();
const retentouEntrega = new Set();
const fotosDeOferta = new Set();

function lembrarId(conjunto, id) {
  if (!id) return;
  conjunto.add(String(id));
  if (conjunto.size > 4000) conjunto.delete(conjunto.values().next().value);
}

function motivoDoErro(erro) {
  if (!erro) return "falha desconhecida";
  if (erro instanceof ErroEvolution) {
    return N.motivoDaFalha({ status: erro.status, message: erro.message, resposta: erro.resposta }) || erro.message;
  }
  return N.motivoDaFalha(erro.message || String(erro)) || erro.message || "falha desconhecida";
}

/**
 * O WhatsApp devolveu ERROR (o 463 do tctoken entra aqui, quando a Evolution
 * repassa o código). Uma mensagem nova, com o JID completo, e só uma.
 * A foto do catálogo não reenvia o texto da oferta.
 */
async function retentarEntrega(m) {
  const id = m?.id ? String(m.id) : "";
  const corpo = String(m?.body || "");
  const segue = N.deveRetentarEntrega({
    id,
    status: "failed",
    deSaida: m?.direction === "out",
    retentativa: Boolean(m?.retentativa),
    jaRetentou: retentouEntrega.has(id),
    fotoDeOferta: fotosDeOferta.has(id),
    enviadaNestaSessao: enviadasAgora.has(id),
    corpo,
  });
  lembrarId(retentouEntrega, id);
  if (!segue) return;
  try {
    const rec = await N.enviarComRetentativa(m.chatId, (jid) => evolution.enviarTexto(INSTANCIA, jid, corpo));
    const nova = registrarEnviada(rec, { produto: m.produto || undefined });
    if (nova?.id) {
      nova.retentativa = true;
      lembrarId(retentouEntrega, nova.id);
    }
  } catch (erro) {
    console.warn("[envio] retentativa única não saiu:", erro.message);
  }
}

/** Recibo (entregue/lida/tocada) e, às vezes, edição: a 2.3.7 manda os dois por MESSAGES_UPDATE. */
async function tratarAtualizacao(u) {
  const id = u?.keyId || u?.key?.id;
  if (!id) return;
  // Edição feita no celular: o Baileys emite messages.update com
  // message.editedMessage.message, e a Evolution repassa assim (com status
  // "SERVER_ACK" de enfeite — não é recibo nenhum).
  const editado = u.message?.editedMessage?.message;
  if (editado) {
    return aplicarEvento({ tipo: "edicao", alvoId: String(id), texto: N.textoDe(editado), em: Date.now() });
  }
  if (!u.status) return;
  const status = N.statusDoPainel(u.status, u.fromMe);
  const motivo = status === "failed" ? N.motivoDaFalha(u) || "ERROR" : "";
  const m = acharNaMemoria(id);
  if (m) {
    m.status = status;
    m.motivoFalha = motivo || null;
  }
  const mudanca = { situacao: status };
  if (motivo) mudanca.midia = { motivoFalha: motivo };
  const r = await mudarNoBanco(id, mudanca);
  if (r?.seq && m) m.seq = r.seq;
  const chatId = m?.chatId || r?.chatId;
  if (chatId) {
    paraPainel().emit("whatsapp:message-status", {
      id,
      chatId,
      status,
      ...(motivo ? { motivo } : {}),
      ...(r?.seq ? { seq: r.seq } : {}),
    });
  }
  if (status === "failed") await retentarEntrega(m);
  // Mensagem do CLIENTE marcada como lida: foi lida no celular da loja.
  const leitura = String(u.status).toUpperCase();
  if (u.fromMe === false && (leitura === "READ" || leitura === "PLAYED")) await conversaLidaNoCelular(id, u.remoteJid);
}

async function tratarEventoDoWebhook(evento, data, chegada) {
  switch (evento) {
    case "qrcode.updated": {
      const qr = data?.qrcode;
      if (qr?.base64) {
        Object.assign(estado, { status: "qr", qrCode: qr.base64, rawQr: qr.code || null, connected: false });
        emitirEstado();
      }
      break;
    }
    case "connection.update": {
      if (data?.state === "open") aoConectar(data);
      else if (data?.state === "close") {
        if (estado.connected) desconectadoEm = Date.now();
        Object.assign(estado, { status: "disconnected", connected: false, session: false });
        estado.ultimoErro = { mensagem: `Conexão fechada (código ${data?.statusReason})`, quando: new Date().toISOString() };
        emitirEstado();
        // 401 = o aparelho desconectou este computador. Precisa de QR novo.
        if (Number(data?.statusReason) === 401) setTimeout(pedirQr, 2000);
      } else if (data?.state === "connecting" && !estado.connected) {
        estado.status = estado.qrCode ? "qr" : "loading";
        emitirEstado();
      }
      break;
    }
    case "messages.upsert":
    case "send.message": {
      const lista = Array.isArray(data) ? data : data?.messages || [data];
      for (const rec of lista) if (rec?.key) await tratarMensagemRecebida(rec, { chegada });
      break;
    }
    // Histórico sincronizado pelo celular. Pode vir aos milhares na primeira
    // conexão, por isso guarda tudo em silêncio e manda uma lista só para o
    // painel, em vez de um evento por mensagem.
    case "messages.set": {
      const lista = Array.isArray(data) ? data : data?.messages || [data];
      let novas = 0;
      for (const rec of lista) if (rec?.key && (await absorverRegistro(rec, { emitir: false, origem: "historico" }))) novas++;
      if (novas) agendarEnvioDasMensagens();
      break;
    }
    case "messages.update": {
      const lista = Array.isArray(data) ? data : [data];
      for (const u of lista) await tratarAtualizacao(u);
      break;
    }
    // O protocolMessage de editar e de apagar para todos (a 2.3.7 manda os
    // dois por aqui, e não por MESSAGES_UPSERT).
    case "messages.edited": {
      const lista = Array.isArray(data) ? data : [data];
      for (const p of lista) await aplicarEvento(N.eventoDoProtocolo(p, Date.now()));
      break;
    }
    case "messages.delete": {
      const id = data?.id || data?.keyId || data?.key?.id;
      if (id) await aplicarEvento({ tipo: "apagada", alvoId: String(id), em: Date.now() });
      break;
    }
    case "chats.upsert":
    case "chats.update": {
      const lista = Array.isArray(data) ? data : [data];
      agendarReleitura(lista.map((c) => c?.remoteJid).filter(Boolean));
      break;
    }
    case "call":
      await tratarLigacao(data);
      break;
    default:
      break;
  }
}

// ------------------------------------------------------------------
// Teste cruzado: loja -> linha de teste (e volta), conferindo a chegada
// ------------------------------------------------------------------
const teste = { estado: "desligado", qrCode: null, numero: null, recebidas: [] };

function tratarWebhookDeTeste(evento, data) {
  if (evento === "qrcode.updated" && data?.qrcode?.base64) {
    Object.assign(teste, { estado: "qr", qrCode: data.qrcode.base64 });
  } else if (evento === "connection.update") {
    if (data?.state === "open") Object.assign(teste, { estado: "conectado", qrCode: null, numero: N.digitos(data.wuid) || teste.numero });
    else if (data?.state === "close") teste.estado = "desconectado";
  } else if (evento === "messages.upsert") {
    const lista = Array.isArray(data) ? data : [data];
    for (const rec of lista) {
      if (!rec?.key || rec.key.fromMe) continue;
      const c = N.extrairConteudo(rec);
      teste.recebidas.push({
        id: rec.key.id,
        de: N.digitos(N.jidDaChave(rec.key).jid),
        tipo: c.mediaType || "texto",
        texto: c.body,
        mimetype: c.mimetype,
        nomeArquivo: c.mediaName,
        em: Date.now(),
      });
    }
    if (teste.recebidas.length > 200) teste.recebidas.splice(0, teste.recebidas.length - 200);
  }
}

async function prepararInstanciaDeTeste() {
  const lista = await evolution.listarInstancias();
  const existe = (lista || []).find((i) => (i.name || i.instance?.instanceName) === INSTANCIA_TESTE);
  const webhook = {
    enabled: true,
    url: WEBHOOK_URL,
    byEvents: false,
    base64: false,
    headers: { "x-balao-webhook": SEGREDO_WEBHOOK },
    events: ["QRCODE_UPDATED", "CONNECTION_UPDATE", "MESSAGES_UPSERT"],
  };
  if (!existe) {
    await evolution.criarInstancia(INSTANCIA_TESTE, {
      groupsIgnore: true,
      readMessages: false,
      syncFullHistory: false,
      webhook,
    });
  } else {
    await evolution.definirWebhook(INSTANCIA_TESTE, webhook);
  }
  const st = await evolution.estadoConexao(INSTANCIA_TESTE);
  if ((st?.instance?.state || st?.state) === "open") {
    const eu = (await evolution.listarInstancias()).find((i) => (i.name || i.instance?.instanceName) === INSTANCIA_TESTE) || {};
    Object.assign(teste, { estado: "conectado", qrCode: null, numero: N.digitos(eu.ownerJid) || teste.numero });
  } else {
    const r = await evolution.conectar(INSTANCIA_TESTE);
    if (r?.base64) Object.assign(teste, { estado: "qr", qrCode: r.base64 });
  }
  return { estado: teste.estado, qrCode: teste.qrCode, numero: teste.numero };
}

const AMOSTRAS = path.join(__dirname, "evo", "amostras");
const amostra = (nome) => fs.readFileSync(path.join(AMOSTRAS, nome)).toString("base64");

async function esperarChegada(filtro, desde, timeoutMs = 45_000) {
  const fim = Date.now() + timeoutMs;
  while (Date.now() < fim) {
    const achou = teste.recebidas.find((r) => r.em >= desde && filtro(r));
    if (achou) return achou;
    await new Promise((r) => setTimeout(r, 700));
  }
  return null;
}

async function testeCruzado({ produtoId } = {}) {
  if (!estado.connected) throw new Error("a linha da loja não está conectada");
  if (teste.estado !== "conectado" || !teste.numero) throw new Error("a linha de teste não está conectada");
  const destino = teste.numero;
  const tag = `[TESTE ${Date.now().toString(36).toUpperCase()}]`;
  const casos = [
    { nome: "texto", tipo: "texto", enviar: () => evolution.enviarTexto(INSTANCIA, N.paraDestino(destino), `${tag} texto`) },
    {
      nome: "foto (arquivo)",
      tipo: "image",
      enviar: () => enviarMidia({ destino, base64: amostra("foto.jpg"), mimetype: "image/jpeg", filename: "foto.jpg", caption: `${tag} foto` }),
    },
    {
      nome: "foto (link)",
      tipo: "image",
      enviar: () => enviarMidia({ destino, url: "https://images.kabum.com.br/produtos/fotos/926244/filtro-hepa-para-robo-aspirador-de-po-kabum-smart-550-kshpr212_1774534842_gg.jpg", mimetype: "image/jpeg", caption: `${tag} foto por link` }),
    },
    {
      nome: "vídeo",
      tipo: "video",
      enviar: () => enviarMidia({ destino, base64: amostra("video.mp4"), mimetype: "video/mp4", filename: "video.mp4", caption: `${tag} vídeo` }),
    },
    {
      nome: "áudio de voz",
      tipo: "ptt",
      enviar: () => enviarMidia({ destino, base64: amostra("audio.ogg"), mimetype: "audio/ogg", filename: "audio.ogg", comoVoz: true }),
    },
    {
      nome: "PDF",
      tipo: "document",
      enviar: () =>
        enviarMidia({ destino, base64: amostra("doc.pdf"), mimetype: "application/pdf", filename: "orcamento-teste.pdf", caption: `${tag} pdf`, comoDocumento: true }),
    },
  ];
  if (produtoId) {
    casos.push({
      nome: "produto do catálogo",
      tipo: "image",
      enviar: async () => (await enviarProduto({ destino, product: { id: produtoId }, obs: tag })).rec,
    });
  }

  const resultado = [];
  for (const caso of casos) {
    const desde = Date.now();
    const linha = { caso: caso.nome, enviado: false, idEnvio: null, chegou: false, midiaOk: null, detalhe: null, ms: null };
    try {
      const rec = await caso.enviar();
      linha.enviado = Boolean(rec?.key?.id);
      linha.idEnvio = rec?.key?.id || null;
      const chegada = await esperarChegada(
        (r) => r.de === N.digitos(estado.phoneNumber) && r.tipo === caso.tipo && (caso.tipo === "ptt" || (r.texto || "").includes(tag)),
        desde
      );
      linha.chegou = Boolean(chegada);
      linha.ms = chegada ? chegada.em - desde : null;
      if (chegada && caso.tipo !== "texto") {
        const m = await evolution.baixarMidia(INSTANCIA_TESTE, chegada.id).catch((e) => ({ erro: e.message }));
        const bytes = m?.base64 ? Buffer.from(m.base64, "base64").length : 0;
        linha.midiaOk = bytes > 0;
        linha.detalhe = bytes ? `${m.mimetype || chegada.mimetype} · ${bytes} bytes` : `mídia não baixou: ${m?.erro || "vazia"}`;
        linha.idRecebido = chegada.id;
      }
      if (!chegada) linha.detalhe = "não chegou em 45 s";
    } catch (erro) {
      linha.detalhe = `envio recusado: ${erro.message}`;
    }
    resultado.push(linha);
  }

  // Sentido inverso: a linha de teste escreve para a loja e o painel precisa
  // receber (é o caminho de um cliente mandando mensagem).
  const tagVolta = `${tag} volta`;
  const desdeVolta = Date.now();
  const volta = { caso: "cliente -> loja (texto)", enviado: false, chegou: false };
  try {
    const rec = await evolution.enviarTexto(INSTANCIA_TESTE, N.paraDestino(estado.phoneNumber), tagVolta);
    volta.enviado = Boolean(rec?.key?.id);
    const fim = Date.now() + 30_000;
    while (Date.now() < fim && !volta.chegou) {
      for (const mapa of mensagensPorChat.values()) {
        for (const m of mapa.values()) if (m.direction === "in" && m.timestamp >= desdeVolta - 5000 && m.body === tagVolta) volta.chegou = true;
      }
      if (!volta.chegou) await new Promise((r) => setTimeout(r, 700));
    }
    volta.ms = volta.chegou ? Date.now() - desdeVolta : null;
  } catch (erro) {
    volta.detalhe = erro.message;
  }
  resultado.push(volta);

  return {
    tag,
    loja: estado.phoneNumber,
    teste: destino,
    resultado,
    audioRecebidoId: resultado.find((r) => r.caso === "áudio de voz")?.idRecebido || null,
  };
}

// ------------------------------------------------------------------
// Mídia: baixada da Evolution na primeira vez, depois servida do disco
// ------------------------------------------------------------------
const baixando = new Map();
const nomeSeguro = (id) => String(id).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80);

// Tudo aqui é assíncrono (fs.promises). Antes, gravar a mídia era
// writeFileSync: um vídeo de 50 MB parava o servidor inteiro — webhook,
// painel, tudo — enquanto o disco escrevia. E com a mídia sendo baixada na
// chegada nas duas direções, isso passaria a acontecer o tempo todo.

async function midiaEmDisco(id) {
  const base = nomeSeguro(id);
  try {
    const meta = JSON.parse(await fs.promises.readFile(path.join(MIDIA_DIR, `${base}.json`), "utf8"));
    const arquivo = path.join(MIDIA_DIR, meta.arquivo);
    await fs.promises.access(arquivo);
    return { ...meta, caminho: arquivo };
  } catch {
    return null;
  }
}

async function gravarMeta(base, arquivo, mimetype, nomeOriginal) {
  const meta = { arquivo, mimetype: mimetype || "application/octet-stream", nome: nomeOriginal || null, em: Date.now() };
  // O .json por último, e por rename: quem lê nunca vê meta de arquivo pela metade.
  const temp = path.join(MIDIA_DIR, `${base}.json.tmp`);
  await fs.promises.writeFile(temp, JSON.stringify(meta));
  await fs.promises.rename(temp, path.join(MIDIA_DIR, `${base}.json`));
  return { ...meta, caminho: path.join(MIDIA_DIR, arquivo) };
}

async function gravarMidia(id, buffer, mimetype, nomeOriginal) {
  const base = nomeSeguro(id);
  const arquivo = `${base}.${N.extensaoDoMime(mimetype)}`;
  const temp = path.join(MIDIA_DIR, `${arquivo}.tmp`);
  await fs.promises.writeFile(temp, buffer);
  await fs.promises.rename(temp, path.join(MIDIA_DIR, arquivo));
  return gravarMeta(base, arquivo, mimetype, nomeOriginal);
}

/** Arquivo que já está em disco (upload do painel) vira a mídia da mensagem. */
async function adotarArquivoComoMidia(id, caminho, mimetype, nomeOriginal) {
  const base = nomeSeguro(id);
  const arquivo = `${base}.${N.extensaoDoMime(mimetype)}`;
  await fs.promises.rename(caminho, path.join(MIDIA_DIR, arquivo));
  return gravarMeta(base, arquivo, mimetype, nomeOriginal);
}

// No máximo 2 downloads da Evolution ao mesmo tempo: cada um passa a mídia
// inteira em base64 pela memória, e uma rajada de vídeos derrubaria o
// container. Os outros esperam a vez.
const MAX_DOWNLOADS = 2;
let downloadsAtivos = 0;
const esperandoVez = [];
async function comVez(fn) {
  if (downloadsAtivos >= MAX_DOWNLOADS) await new Promise((ok) => esperandoVez.push(ok));
  downloadsAtivos++;
  try {
    return await fn();
  } finally {
    downloadsAtivos--;
    esperandoVez.shift()?.();
  }
}

async function baixarMidia(id) {
  const pronto = await midiaEmDisco(id);
  if (pronto) return pronto;
  if (!baixando.has(id)) {
    baixando.set(
      id,
      comVez(async () => {
        const ja = await midiaEmDisco(id); // pode ter chegado enquanto esperava a vez
        if (ja) return ja;
        const r = await evolution.baixarMidia(INSTANCIA, id);
        if (!r?.base64) throw new Error("a Evolution não devolveu a mídia");
        return gravarMidia(id, Buffer.from(r.base64, "base64"), r.mimetype, r.fileName);
      }).finally(() => baixando.delete(id))
    );
  }
  return baixando.get(id);
}

// Faxina: mídia com mais de 90 dias sai do disco (continua no celular); upload
// que ficou para trás (envio que falhou no meio) sai depois de 1 dia.
async function faxinaDeMidia() {
  const limpar = async (pasta, idadeMs) => {
    const limite = Date.now() - idadeMs;
    let nomes = [];
    try {
      nomes = await fs.promises.readdir(pasta);
    } catch {
      return;
    }
    for (const nome of nomes) {
      const caminho = path.join(pasta, nome);
      try {
        const st = await fs.promises.stat(caminho);
        if (st.isFile() && st.mtimeMs < limite) await fs.promises.unlink(caminho);
      } catch {}
    }
  };
  await limpar(MIDIA_DIR, 90 * 24 * 3600_000);
  await limpar(UPLOAD_DIR, 24 * 3600_000);
}
setInterval(() => faxinaDeMidia().catch(() => {}), 12 * 3600_000).unref?.();

// ------------------------------------------------------------------
// Transcrição no servidor (transcricao.js explica os três provedores)
// ------------------------------------------------------------------
async function guardarTranscricao(id, texto, { provedor } = {}) {
  store.transcricoes[id] = texto;
  salvarStore();
  const m = acharNaMemoria(id);
  if (m) m.transcricao = texto;
  const r = await mudarNoBanco(id, { transcricao: texto });
  if (r?.seq && m) m.seq = r.seq;
  const chatId = m?.chatId || r?.chatId || null;
  paraPainel().emit("whatsapp:transcricao", { id, chatId, texto, provedor: provedor || null, ...(r?.seq ? { seq: r.seq } : {}) });
}

const { descrever: descreverIa } = require("./ia");
console.log(`[ia] ${descreverIa()}`);

const transcricao = criarTranscricao({
  url: process.env.TRANSCRICAO_URL || process.env.WHISPER_BASE_URL || "",
  chaveUrl: process.env.TRANSCRICAO_CHAVE || "",
  modeloUrl: process.env.TRANSCRICAO_MODELO || "whisper-1",
  chaveGroq: process.env.GROQ_API_KEY || "",
  modeloGroq: process.env.GROQ_WHISPER_MODEL || "whisper-large-v3-turbo",
  puxada: process.env.TRANSCRICAO_PUXADA === "1",
  obterAudio: async (id) => {
    const m = await baixarMidia(id);
    return { buffer: await fs.promises.readFile(m.caminho), mimetype: m.mimetype };
  },
  aoTranscrever: guardarTranscricao,
});
if (transcricao.ativo) console.log(`[transcricao] Ligada: ${transcricao.estado().provedores.join(" -> ")}`);

/** Depois de (re)conectar: áudio do último dia que ficou sem texto volta para a fila. */
function reenfileirarTranscricoes() {
  if (!transcricao.ativo) return;
  for (const mapa of mensagensPorChat.values()) for (const m of mapa.values()) pedirTranscricao(m);
}

// Modo puxado: o trabalhador no computador do Thiago. Autenticado pelo
// cabeçalho x-transcricao-segredo (o conteúdo de DATA_ROOT/transcricao.segredo).
function exigirTrabalhador(req, res, next) {
  const k = String(req.headers["x-transcricao-segredo"] || "");
  const ok = k.length === SEGREDO_TRANSCRICAO.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(SEGREDO_TRANSCRICAO));
  if (!ok) return res.status(401).json({ ok: false, erro: "segredo inválido" });
  if (process.env.TRANSCRICAO_PUXADA !== "1") return res.status(409).json({ ok: false, erro: "modo puxado desligado (TRANSCRICAO_PUXADA=1)" });
  next();
}
app.get("/api/transcricao/pendentes", exigirTrabalhador, async (req, res) => {
  res.json({ ok: true, itens: await transcricao.pendentes({ limite: Math.min(10, Math.max(1, Number(req.query.limite) || 3)) }) });
});
app.post("/api/transcricao/resultado", exigirTrabalhador, express.json({ limit: "1mb" }), async (req, res) => {
  const aceito = await transcricao.resultado({ id: req.body?.id, texto: req.body?.texto, erro: req.body?.erro });
  res.status(aceito ? 200 : 404).json({ ok: aceito });
});


// ------------------------------------------------------------------
// Rotas HTTP
// ------------------------------------------------------------------
app.use((req, res, next) => {
  const origem = req.headers.origin;
  if (origem && ORIGENS.includes(origem)) {
    res.setHeader("Access-Control-Allow-Origin", origem);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "authorization, content-type, x-balao-ticket");
    // PUT/PATCH/DELETE faltavam aqui. Sem eles o navegador barra no preflight
    // qualquer edição ou exclusão feita pelo painel — o que já afetava apagar
    // e reagendar status, e afetaria o Centro de Comando inteiro.
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  }
  if (req.method === "OPTIONS") return res.status(204).end();
  next();
});

// O upload tem de vir DEPOIS do CORS acima: rota registrada antes responde
// sem o Access-Control-Allow-Origin, e o navegador esconde a resposta do painel.
// ------------------------------------------------------------------
// Upload direto do painel (upload.js explica)
// ------------------------------------------------------------------
montarRotaDeUpload(app, {
  acesso,
  pasta: UPLOAD_DIR,
  limiteBytes: LIMITE_UPLOAD_BYTES,
  segredo: SEGREDO_UPLOAD,
  extensaoDoMime: N.extensaoDoMime,
  aoReceber: async ({ arquivo, campos, quem, urlInterna }) => {
    const destino = campos.chatId || campos.number;
    // A Evolution busca o arquivo pela rede interna, em vez de receber base64.
    const rec = await enviarMidia({
      destino,
      url: urlInterna(URL_INTERNA),
      mimetype: campos.mimetype || arquivo.mimetype,
      filename: campos.nome || arquivo.nome,
      caption: campos.legenda || "",
      comoVoz: campos.comoVoz === "1" || campos.comoVoz === "true",
      comoDocumento: campos.comoDocumento === "1" || campos.comoDocumento === "true",
    }).catch((erro) => {
      throw Object.assign(new Error(motivoDoErro(erro)), {
        status: erro instanceof ErroEvolution && erro.status >= 400 && erro.status < 500 ? 422 : 502,
      });
    });
    const msg = registrarEnviada(rec, {
      tempId: campos.tempId || undefined,
      vendedorId: quem?.vendedor?.id || campos.vendedorId || null,
    });
    // O arquivo vira a mídia da mensagem: o painel mostra sem baixar de volta.
    await adotarArquivoComoMidia(msg.id, arquivo.caminho, campos.mimetype || arquivo.mimetype, campos.nome || arquivo.nome).catch(() => {});
    return { msgId: msg.id, bytes: arquivo.tamanho };
  },
});

// Público de propósito: só diz se está no ar. Nada de QR, número ou conversa.
app.get(["/health", "/status", "/api/status"], (_req, res) => {
  let mensagensNaMemoria = 0;
  for (const mapa of mensagensPorChat.values()) mensagensNaMemoria += mapa.size;
  res.json({
    ok: true,
    motor: "evolution",
    versao: { hash: VERSAO },
    estado: estado.status,
    status: estado.status,
    connected: estado.connected,
    // Diagnóstico: só horários e contagens, nenhum dado de cliente.
    diagnostico: {
      ...diag,
      // Mediana e p95 das últimas 500 mensagens novas, por caminho, em ms:
      // WhatsApp -> servidor (ateChegar), servidor -> painel (ateEmitir) e o
      // total. Só números (medicao.js).
      latencia: medicao.resumo(),
      transcricao: transcricao.estado(),
      // Só a chave e se o PC está de pé: nada de conversa.
      agente: agente
        ? { modo: agente.config.modo, publico: agente.config.publico, pcOnline: agente.estadoDoPc().online }
        : null,
      downloadsDeMidia: { ativos: downloadsAtivos, esperando: esperandoVez.length },
      conversas: conversas.size,
      mensagensNaMemoria,
      paineisAbertos: io.sockets.adapter.rooms.get(SALA)?.size || 0,
      agoraNoServidor: new Date().toISOString(),
      // As 12 conversas mais recentes, SÓ os horários.
      //
      // Sem nome, sem número, sem texto: nada de cliente. Serve para uma
      // pergunta que eu não conseguia responder de fora — quando o vendedor
      // diz "a lista está com um buraco de oito horas", é a lista do SERVIDOR
      // que está assim, ou só a tela dele? Sem isso, a resposta era chute.
      ultimasConversas: listaDeConversas()
        .slice(0, 12)
        .map((c) => ({
          em: c.lastMessageTimestamp ? new Date(c.lastMessageTimestamp).toISOString() : null,
          naoLidas: c.unreadCount || 0,
          porCodigoInterno: String(c.chatId || "").endsWith("@lid"),
        })),
    },
  });
});

// Completo, para o painel e para o site (com ingresso).
app.get(["/api/crm/status", "/api/crm/estado"], acesso.exigir(), (_req, res) => {
  res.json({
    ok: true,
    motor: "evolution",
    versao: { hash: VERSAO },
    ...estado,
    estado: estado.status,
    conta: estado.phoneNumber ? { numero: estado.phoneNumber } : null,
    conversas: {
      total: conversas.size,
      mensagensEmMemoria: [...mensagensPorChat.values()].reduce((s, m) => s + m.size, 0),
      ultimaSincronizacao: ultimaSincronizacao ? new Date(ultimaSincronizacao).toISOString() : null,
    },
    catalogo: espelhoDoCatalogo.estado,
  });
});

app.get(["/api/qr", "/api/crm/qr"], acesso.exigir(["admin"]), (_req, res) => {
  res.json({ ok: true, estado: estado.status, qrCode: estado.qrCode, rawQr: estado.rawQr, connected: estado.connected });
});

// Catálogo espelhado — são os mesmos dados públicos do site.
app.get(["/api/crm/catalogo", "/api/catalogo"], (_req, res) => {
  const { produtos, categorias, banners, blog, total, atualizadoEm } = espelhoDoCatalogo.ler();
  res.json({ ok: true, total, atualizadoEm, produtos, categorias, banners, blog });
});
app.get(["/api/crm/catalogo/estado", "/api/catalogo/estado"], (_req, res) => {
  res.json({ ok: true, ...espelhoDoCatalogo.estado, origem: SITE_URL });
});
app.post(["/api/crm/catalogo/atualizar", "/api/catalogo/atualizar"], acesso.exigir(), async (_req, res) => {
  res.json(await espelhoDoCatalogo.atualizar({ motivo: "site avisou" }));
});

app.get("/foto/:numero", acesso.exigir(), (req, res) => {
  const numero = N.digitos(req.params.numero);
  const arquivo = numero ? arquivoDaFoto(numero) : null;
  if (!arquivo || !fs.existsSync(arquivo)) return res.status(404).end();
  res.setHeader("Content-Type", "image/jpeg");
  res.setHeader("Cache-Control", "private, max-age=86400");
  res.sendFile(arquivo);
});

app.get("/midia/:id", acesso.exigir(), async (req, res) => {
  try {
    const m = await baixarMidia(req.params.id);
    res.setHeader("Content-Type", m.mimetype);
    res.setHeader("Cache-Control", "private, max-age=86400");
    if (m.nome) res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(m.nome)}"`);
    res.sendFile(m.caminho);
  } catch (erro) {
    res.status(404).json({ ok: false, erro: `Mídia indisponível: ${erro.message}` });
  }
});

/**
 * Reconecta o WhatsApp da loja SEM deslogar — não pede QR novo.
 *
 * Existe porque acontece de o aparelho ficar "meio conectado": continua
 * recebendo mensagem normalmente, mas o envio trava e nunca responde. Nesse
 * estado o painel mostra tudo verde e mesmo assim nada sai. Reiniciar só a
 * conexão resolve, e é bem diferente de "Relogar", que desloga e obriga a ler
 * o QR de novo no celular.
 */
app.post(["/api/crm/reconectar", "/api/reconectar"], acesso.exigir(["admin"]), async (_req, res) => {
  try {
    await evolution.reiniciar(INSTANCIA);
    Object.assign(estado, { status: "loading", ultimoErro: null });
    emitirEstado();
    // A Evolution avisa pelo webhook quando voltar; isto é só uma rede de
    // segurança para o painel não ficar preso em "conectando".
    setTimeout(() => {
      evolution
        .estadoConexao(INSTANCIA)
        .then((r) => {
          if (r?.instance?.state === "open") aoConectar({});
        })
        .catch(() => {});
    }, 8000);
    res.json({ ok: true, mensagem: "Reconectando o WhatsApp da loja. Em alguns segundos volta ao ar." });
  } catch (erro) {
    res.status(502).json({ ok: false, erro: erro.message });
  }
});

app.post("/api/diagnostico/linha-teste", acesso.exigir(["admin"]), async (_req, res) => {
  try {
    res.json({ ok: true, ...(await prepararInstanciaDeTeste()) });
  } catch (erro) {
    res.status(500).json({ ok: false, erro: erro.message });
  }
});

// O teste leva de 1 a 3 minutos: começa com POST e o resultado sai no GET.
const execucao = { rodando: false, inicio: null, fim: null, resultado: null, erro: null };
app.post("/api/diagnostico/cruzado", acesso.exigir(["admin"]), express.json(), (req, res) => {
  if (execucao.rodando) return res.json({ ok: true, jaRodando: true, inicio: execucao.inicio });
  Object.assign(execucao, { rodando: true, inicio: Date.now(), fim: null, resultado: null, erro: null });
  testeCruzado({ produtoId: req.body?.produtoId })
    .then((r) => (execucao.resultado = r))
    .catch((e) => (execucao.erro = e.message))
    .finally(() => Object.assign(execucao, { rodando: false, fim: Date.now() }));
  res.json({ ok: true, iniciado: true, inicio: execucao.inicio });
});
// Compara o que a Evolution tem com o que o painel recebeu. Números saem
// mascarados (só os 4 últimos dígitos) e o texto não sai.
app.get("/api/diagnostico/mensagens", acesso.exigir(["admin"]), async (req, res) => {
  const quantas = Math.min(100, Math.max(5, Number(req.query.n) || 30));
  try {
    const r = await evolution.buscarMensagens(INSTANCIA, { where: {}, offset: quantas, page: 1 });
    const linhas = (r?.messages?.records || []).map((rec) => {
      const m = N.normalizarMensagem(rec, { lidParaNumero, numeroDaLoja: estado.phoneNumber });
      const id = String(rec?.key?.id || "");
      const chat = m?.chatId || String(rec?.key?.remoteJid || "");
      return {
        id: id.slice(0, 10),
        conversa: `…${chat.replace(/\D/g, "").slice(-4)}${chat.endsWith("@lid") ? " (@lid)" : ""}`,
        deQuem: rec?.key?.fromMe ? "loja" : "cliente",
        tipo: rec?.messageType || null,
        quando: m ? new Date(m.timestamp).toISOString() : null,
        traduzida: Boolean(m),
        naMemoriaDoServidor: Boolean(m && mensagensPorChat.get(m.chatId)?.has(m.id)),
        entregueAoPainel: jaEmitidas.has(id),
      };
    });
    res.json({
      ok: true,
      totalNaEvolution: r?.messages?.total ?? null,
      paineisAbertos: io.sockets.adapter.rooms.get(SALA)?.size || 0,
      linhas,
    });
  } catch (erro) {
    res.status(502).json({ ok: false, erro: String(erro.message || erro).slice(0, 300) });
  }
});

app.get("/api/diagnostico/cruzado", acesso.exigir(["admin"]), (_req, res) => {
  res.json({ ok: true, ...execucao, linhaTeste: { estado: teste.estado, numero: teste.numero } });
});

// Mídia recebida pela linha de teste (para conferir a transcrição do áudio).
app.get("/api/diagnostico/midia-teste/:id", acesso.exigir(["admin"]), async (req, res) => {
  try {
    const m = await evolution.baixarMidia(INSTANCIA_TESTE, req.params.id);
    res.setHeader("Content-Type", m.mimetype || "application/octet-stream");
    res.end(Buffer.from(m.base64, "base64"));
  } catch (erro) {
    res.status(404).json({ ok: false, erro: erro.message });
  }
});

app.all(["/api/reset-session", "/api/crm/reset-session", "/api/reconnect"], acesso.exigir(["admin"]), async (_req, res) => {
  const r = await reiniciarSessao();
  res.json(r);
});

// ------------------------------------------------------------------
// Envio — o mesmo caminho para socket e HTTP
// ------------------------------------------------------------------
function assinar(texto, signatureId) {
  const a = store.signatures.find((s) => s.id === signatureId);
  return a ? `${texto}\n\n${a.signature}\n${a.sellerName}` : texto;
}

function exigirConectado() {
  if (!estado.connected) throw new Error("O WhatsApp da loja não está conectado. Leia o QR Code no /crm.");
}

/** Registra o que a Evolution confirmou e devolve a mensagem do painel. */
function registrarEnviada(rec, extrasComOrigem = {}) {
  if (!rec?.key?.id) throw new Error("A Evolution não confirmou o envio (sem id).");
  // automatico: "agente" | "campanha" — não vai para a mensagem, só diz ao
  // agente que não foi gente da loja que escreveu.
  const { automatico = null, ...extras } = extrasComOrigem;
  aprenderLid(rec.key);
  const msg =
    N.normalizarMensagem(rec, { lidParaNumero, numeroDaLoja: estado.phoneNumber }) || {
      id: rec.key.id,
      chatId: N.paraChatId(rec.key.remoteJid, lidParaNumero),
      direction: "out",
      body: "",
      timestamp: Date.now(),
    };
  const { final } = guardarMensagem({ ...msg, ...extras });
  emitirMensagem(final, extras.tempId ? { tempId: extras.tempId } : {});
  // O envio não espera o banco; o seq entra quando ele responder (e vai para
  // a tela de novo com o eco do webhook, o send.message).
  guardarNoCrm(final, "crm", extras.vendedorId || null).then((r) => {
    if (r?.seq && !(final.seq >= r.seq)) final.seq = r.seq;
  });
  tocarConversa(final);
  lembrarId(enviadasAgora, final.id);
  agente?.aoEnviarPelaLoja(final, { vendedorId: extras.vendedorId || null, automatico }).catch(() => {});
  return final;
}

async function enviarTexto({ destino, texto, signatureId, responderA }) {
  exigirConectado();
  if (!N.paraDestino(destino)) throw new Error("Número de destino inválido.");
  const corpo = assinar(String(texto || "").trim(), signatureId);
  if (!corpo) throw new Error("Mensagem vazia.");
  const extras = {};
  if (responderA) {
    // Memória primeiro; mensagem antiga (aberta pelo histórico) vem do banco.
    const original = await acharMensagem(responderA);
    if (original?.chave) extras.quoted = { key: original.chave, message: { conversation: original.body || "" } };
  }
  return N.enviarComRetentativa(destino, (jid) => evolution.enviarTexto(INSTANCIA, jid, corpo, extras));
}

async function fonteDaMidia({ dataUrl, url, base64, mimetype }) {
  if (url && /^https?:\/\//i.test(url)) return { media: url, mimetype: mimetype || null };
  const partes = N.separarDataUrl(dataUrl || base64 || "");
  if (!partes.base64) throw new Error("Nenhum arquivo informado.");
  return { media: partes.base64, mimetype: mimetype || partes.mimetype || null };
}

async function enviarMidia({ destino, dataUrl, url, base64, mimetype, filename, caption, comoVoz, comoDocumento }) {
  exigirConectado();
  if (!N.paraDestino(destino)) throw new Error("Número de destino inválido.");
  const fonte = await fonteDaMidia({ dataUrl, url, base64, mimetype });
  const mime = fonte.mimetype || "application/octet-stream";
  let tipo = comoDocumento ? "document" : N.tipoPeloMime(mime, filename);
  if (tipo === "sticker") tipo = "image";

  if (tipo === "audio" && comoVoz !== false) {
    // Vira mensagem de voz: a Evolution converte para ogg/opus.
    return N.enviarComRetentativa(destino, (jid) => evolution.enviarAudio(INSTANCIA, jid, fonte.media));
  }
  const nome = filename || `arquivo.${N.extensaoDoMime(mime)}`;
  return N.enviarComRetentativa(destino, (jid) =>
    evolution.enviarMidia(INSTANCIA, jid, {
      mediatype: tipo,
      mimetype: mime,
      media: fonte.media,
      caption: tipo === "audio" ? undefined : String(caption || "") || undefined,
      fileName: nome,
    })
  );
}

// Produto: nome, foto e link vêm do site, não de quem pede — assim ninguém
// manda "oferta" com foto ou produto trocado. O preço pode ser o do vendedor
// (desconto negociado), mas nunca abaixo do custo quando o custo é conhecido.
async function buscarProdutoNoSite(id) {
  if (!id) return null;
  try {
    const r = await fetch(`${SITE_URL}/api/products/${encodeURIComponent(id)}`, {
      signal: AbortSignal.timeout(10_000),
      headers: { accept: "application/json" },
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j?.product || j || null;
  } catch {
    return null;
  }
}

function lerPreco(valor) {
  if (valor == null || valor === "") return 0;
  if (typeof valor === "number") return valor;
  const s = String(valor).replace(/[^\d,.-]/g, "");
  const n = s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
  return Number.isFinite(n) ? n : 0;
}

const SPECS_INTERNAS = /(custo|fornecedor|margem|estoque|sku|ncm|supplier|cost)/i;

async function montarOferta({ product = {}, price, obs }) {
  const doSite = await buscarProdutoNoSite(product.id);
  const nome = doSite?.name || product.nome || product.name || product.title;
  if (!nome) throw new Error("Produto sem nome.");
  const precoSite = lerPreco(doSite?.price ?? product.preco ?? product.price);
  const preco = price != null && lerPreco(price) > 0 ? lerPreco(price) : precoSite;
  if (!preco) throw new Error("Produto sem preço.");
  const custo = lerPreco(product.custo);
  if (custo > 0 && preco < custo) {
    throw new Error(`Preço (R$ ${preco.toFixed(2)}) menor que o custo (R$ ${custo.toFixed(2)}).`);
  }
  const imagem = doSite?.image || product.imagem || product.image || null;
  const slug = doSite?.slug || product.slug;
  const link = slug ? `${SITE_URL}/product/${encodeURIComponent(slug)}` : null;
  const specs = (Array.isArray(product.specs) ? product.specs : [])
    .map(String)
    .filter((s) => s && !SPECS_INTERNAS.test(s))
    .slice(0, 6);
  const precoFmt = preco.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const texto = [
    `⚡ *Oferta Balão da Informática*`,
    `*${nome}*`,
    ``,
    `💵 *Preço especial:* *R$ ${precoFmt}*`,
    specs.length ? `• ${specs.join("\n• ")}` : null,
    obs ? `\n_Obs: ${String(obs).trim()}_` : null,
    link ? `\n🔗 ${link}` : null,
    ``,
    `📍 Pronta entrega na loja da Anchieta, Campinas.`,
    `Para reservar ou tirar dúvidas, é só responder aqui! 🎈`,
  ]
    .filter((l) => l !== null)
    .join("\n");

  return {
    texto,
    imagem,
    produto: { id: doSite?.id || product.id, nome, preco, precoFormatado: `R$ ${precoFmt}`, imagem, link },
    conferidoNoSite: Boolean(doSite),
  };
}

async function enviarProduto({ destino, product, price, obs, signatureId }) {
  exigirConectado();
  if (!N.paraDestino(destino)) throw new Error("Número de destino inválido.");
  const oferta = await montarOferta({ product, price, obs });
  const legenda = assinar(oferta.texto, signatureId);
  // Texto primeiro, foto à parte. O painel registra o texto. Se a foto
  // falhar, esse texto não vira "Falhou".
  const r = await enviarOferta({
    destino,
    legenda,
    imagem: oferta.imagem,
    enviarTexto: (jid) => evolution.enviarTexto(INSTANCIA, jid, legenda),
    enviarMidia: (jid) =>
      evolution.enviarMidia(INSTANCIA, jid, {
        mediatype: "image",
        mimetype: "image/jpeg",
        media: oferta.imagem,
        fileName: "produto.jpg",
      }),
    marcarFoto: (id) => lembrarId(fotosDeOferta, id),
  });
  if (!r.comFoto && oferta.imagem) console.warn("[produto] Foto recusada; o texto da oferta permanece:", r.motivoSemFoto);
  return { rec: r.rec, oferta, comFoto: r.comFoto, motivoSemFoto: r.motivoSemFoto };
}

async function reiniciarSessao() {
  try {
    await evolution.desconectar(INSTANCIA).catch(() => {});
    Object.assign(estado, { status: "qr", connected: false, session: false, qrCode: null });
    emitirEstado();
    await pedirQr();
    return { ok: true, mensagem: "Sessão reiniciada. Leia o novo QR Code." };
  } catch (erro) {
    return { ok: false, erro: erro.message };
  }
}

// HTTP: mesmas operações, para rotinas do site e testes.
const rotaHttp = (fn) => async (req, res) => {
  try {
    res.json({ ok: true, ...(await fn(req.body || {}, req)) });
  } catch (erro) {
    const status = erro instanceof ErroEvolution && erro.status >= 400 && erro.status < 500 ? 422 : 500;
    res.status(status).json({ ok: false, erro: motivoDoErro(erro) });
  }
};
const json = express.json({ limit: "80mb" });

app.post(["/api/enviar", "/api/send", "/api/crm/send"], acesso.exigir(), json, rotaHttp(async (b) => {
  const rec = await enviarTexto({
    destino: b.chat || b.number,
    texto: b.texto || b.text,
    signatureId: b.signatureId,
    responderA: b.replyTo,
  });
  return { msgId: registrarEnviada(rec).id };
}));

// ---------- Arena de vendas: avisos no grupo da equipe ----------
// O site (www.balao.info/painel/arena) escolhe um grupo da linha da loja e,
// quando alguém bate a meta, pede o aviso aqui. Não entra no CRM (não chama
// registrarEnviada) e só aceita grupo (…@g.us) ou número brasileiro.
const avisosDaArena = [];
function destinoDaArena(v) {
  const s = String(v || "").trim();
  if (/^[0-9-]{10,40}@g\.us$/.test(s)) return s;
  const d = s.replace(/\D/g, "");
  return d.length >= 12 && d.length <= 13 && d.startsWith("55") ? N.paraDestino(d) : null;
}

app.get("/api/arena/grupos", acesso.exigir(["admin"]), rotaHttp(async () => {
  exigirConectado();
  const lista = await evolution.listarGrupos(INSTANCIA);
  const grupos = (Array.isArray(lista) ? lista : [])
    .filter((g) => g && typeof g.id === "string" && g.id.endsWith("@g.us"))
    .map((g) => ({ id: g.id, nome: String(g.subject || "Grupo sem nome").slice(0, 80), participantes: Number(g.size) || null }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return { grupos };
}));

app.post("/api/arena/aviso", acesso.exigir(["admin"]), json, rotaHttp(async (b) => {
  exigirConectado();
  const destino = destinoDaArena(b.destino);
  if (!destino) throw new Error("Destino inválido: use um grupo da loja ou um número com DDD.");
  const texto = String(b.texto || "").trim().slice(0, 1500);
  if (!texto) throw new Error("Aviso vazio.");
  // Freio: no máximo 30 avisos por hora (a Arena manda poucos; isto só segura erro).
  const umaHora = Date.now() - 3600_000;
  while (avisosDaArena.length && avisosDaArena[0] < umaHora) avisosDaArena.shift();
  if (avisosDaArena.length >= 30) throw new Error("Muitos avisos da Arena na última hora; segurei este.");
  avisosDaArena.push(Date.now());
  await evolution.enviarTexto(INSTANCIA, destino, texto);
  return {};
}));

app.post(["/api/enviar-foto", "/api/crm/enviar-foto", "/api/enviar-midia", "/api/enviar-documento", "/api/crm/enviar-documento"],
  acesso.exigir(), json, rotaHttp(async (b, req) => {
    const rec = await enviarMidia({
      destino: b.chat || b.number,
      dataUrl: b.dataUrl,
      url: b.url,
      base64: b.base64,
      mimetype: b.mimetype,
      filename: b.nome || b.filename,
      caption: b.legenda || b.caption,
      comoDocumento: req.path.includes("documento") || b.comoDocumento,
      comoVoz: b.comoVoz,
    });
    return { msgId: registrarEnviada(rec).id };
  }));

app.post(["/api/enviar-produto", "/api/crm/enviar-produto"], acesso.exigir(), json, rotaHttp(async (b) => {
  const r = await enviarProduto({
    destino: b.chat || b.number,
    product: b.product,
    price: b.price,
    obs: b.obs,
    signatureId: b.signatureId,
  });
  const msg = registrarEnviada(r.rec, { produto: r.oferta.produto });
  return { msgId: msg.id, comFoto: r.comFoto, motivoSemFoto: r.motivoSemFoto || null, conferidoNoSite: r.oferta.conferidoNoSite };
}));

// ------------------------------------------------------------------
// Eventos do painel
// ------------------------------------------------------------------
io.on("connection", (socket) => {
  const quem = socket.data.quem;
  const ehAdmin = quem.papel === "admin";
  socket.join(SALA);

  const ack = (payload, sucesso, id, erro) =>
    socket.emit("whatsapp:send-ack", {
      tempId: payload?.tempId || null,
      chatId: payload?.chatId || null,
      success: sucesso,
      id: id || null,
      error: erro || null,
    });

  const entregar = () => {
    socket.emit("whatsapp:state", estado);
    socket.emit("whatsapp:settings", configuracoes());
    socket.emit("whatsapp:messages", mensagensRecentes());
    socket.emit("whatsapp:chats", listaDeConversas());
    socket.emit("whatsapp:status-feed", store.statusFeed);
    socket.emit("whatsapp:vendedores", store.vendedores.map(publicoVendedor));
    // Painel que abre no meio de uma pane tem de já abrir avisando. Sem isto,
    // o alerta só existia para quem estava com a tela aberta na hora do grito.
    const v = diag.vigia || vigia.estado;
    if (v?.estado === "surdo") {
      socket.emit("whatsapp:vigia", {
        estado: "surdo",
        titulo: "WhatsApp NÃO está recebendo",
        corpo: `Nenhuma mensagem de cliente entra ${minutos(v.silencioMin)}. O envio continua funcionando — é o recebimento que parou.`,
        parecer: v,
      });
    }
  };
  // O painel pede panel:bootstrap logo ao conectar, e a conexão aqui já
  // entrega tudo. Sem esta trava a lista completa ia DUAS vezes (três, com o
  // panel:identify-vendedor) a cada vez que alguém abria o /crm.
  let entregueEm = 0;
  const entregarSeFaz = () => {
    if (Date.now() - entregueEm < 15_000) return false;
    entregar();
    entregueEm = Date.now();
    return true;
  };
  entregarSeFaz();
  // Painel abrindo (ou voltando do sono) relê as mensagens recentes na hora:
  // se alguma escrita no celular não chegou pelo webhook, ela aparece aqui.
  conciliarAgora().catch(() => {});
  socket.on("panel:bootstrap", () => {
    if (entregarSeFaz()) conciliarAgora().catch(() => {});
  });
  // Conversas fora da janela de 30 dias: busca por nome/número ou período antigo.
  socket.on("panel:conversas-antigas", (p, cb) => {
    try {
      cb?.(conversasSobPedido(p));
    } catch (erro) {
      cb?.({ ok: false, erro: erro.message });
    }
  });
  // Chamado quando a aba volta a ficar visível.
  socket.on("panel:conciliar", (_p, cb) => {
    conciliarAgora()
      .then((novas) => cb?.({ ok: true, novas }))
      .catch((erro) => cb?.({ ok: false, erro: erro.message }));
  });

  // ---- vendedores e funil ----
  socket.on("panel:vendedor-login", (p, cb) => {
    const pin = String(p?.pin || "").trim();
    const v = /^\d{4,6}$/.test(pin) ? store.vendedores.find((x) => x.pin && x.pin === pin) : null;
    cb?.(v ? { ok: true, vendedor: publicoVendedor(v) } : { ok: false });
  });

  socket.on("panel:add-vendedor", (p, cb) => {
    if (!ehAdmin) return cb?.({ ok: false, erro: "Só a administração cadastra vendedores." });
    const nome = String(p?.nome || "").trim();
    const pin = String(p?.pin || "").trim();
    if (!nome || !/^\d{4,6}$/.test(pin)) return cb?.({ ok: false, erro: "Nome e PIN (4 a 6 números) são obrigatórios." });
    if (store.vendedores.some((v) => v.pin === pin)) return cb?.({ ok: false, erro: "Esse PIN já está em uso." });
    const novo = { id: crypto.randomUUID(), nome, cargo: String(p?.cargo || ""), assinatura: String(p?.assinatura || ""), pin };
    store.vendedores.push(novo);
    salvarStore();
    emitirVendedores();
    cb?.({ ok: true, vendedor: publicoVendedor(novo) });
  });

  socket.on("panel:remove-vendedor", (p) => {
    if (!ehAdmin) return emitirToast("Só a administração remove vendedores.", socket);
    const id = String(p?.id || "");
    const alvo = store.vendedores.find((v) => String(v.id) === id);
    if (!alvo) return;
    if (alvo.protegido) return emitirToast(`${alvo.nome} entra pela página pessoal do site; remova em lib/vendedores.ts.`, socket);
    store.vendedores = store.vendedores.filter((v) => String(v.id) !== id);
    delete store.kanbanPorVendedor[id];
    salvarStore();
    emitirVendedores();
  });

  socket.on("panel:identify-vendedor", (p) => {
    const id = String(p?.vendedorId || "").trim();
    if (!id) return;
    socket.join(`vendedor:${id}`);
    socket.emit("whatsapp:kanban", store.kanbanPorVendedor[id] || {});
    socket.emit("whatsapp:preferencias", store.preferenciasPorVendedor[id] || {});
    // A lista é a mesma para todos os vendedores: só manda se a conexão ainda
    // não tiver entregado agora há pouco.
    if (Date.now() - entregueEm >= 15_000) socket.emit("whatsapp:chats", listaDeConversas());
  });

  socket.on("panel:set-preferencias", (p) => {
    const id = String(p?.vendedorId || "").trim();
    if (!id || !p?.preferencias || typeof p.preferencias !== "object") return;
    if (JSON.stringify(p.preferencias).length > 200_000) return;
    store.preferenciasPorVendedor[id] = { ...(store.preferenciasPorVendedor[id] || {}), ...p.preferencias, atualizadoEm: Date.now() };
    salvarStore();
    socket.broadcast.to(`vendedor:${id}`).emit("whatsapp:preferencias", store.preferenciasPorVendedor[id]);
  });

  // ---- apagar / restaurar conversa ----
  // Some do painel de todo mundo e fica marcada como apagada no servidor, com
  // a data da última mensagem. Se o cliente escrever depois disso, a conversa
  // volta sozinha (ver tocarConversa).
  socket.on("panel:apagar-conversa", (p, cb) => {
    const chatId = String(p?.chatId || "").trim();
    if (!chatId) return cb?.({ ok: false, erro: "Conversa inválida." });
    const conversa = conversas.get(chatId);
    const ultima = Number(p?.ateTimestamp || conversa?.lastMessageTimestamp || Date.now());
    store.ocultas[chatId] = { em: new Date().toISOString(), ateTimestamp: ultima, por: quem.vendedor?.nome || quem.papel };
    salvarStore();
    paraPainel().emit("whatsapp:conversa-apagada", { chatId });
    agendarEnvioDaLista();
    cb?.({ ok: true });
  });

  socket.on("panel:restaurar-conversa", (p, cb) => {
    const chatId = String(p?.chatId || "").trim();
    if (!chatId || !store.ocultas[chatId]) return cb?.({ ok: false });
    delete store.ocultas[chatId];
    salvarStore();
    agendarEnvioDaLista();
    paraPainel().emit("whatsapp:messages", mensagensRecentes());
    cb?.({ ok: true });
  });

  socket.on("panel:set-kanban-card", (p) => {
    const id = String(p?.vendedorId || "").trim();
    const chatId = String(p?.chatId || "").trim();
    if (!id || !chatId) return;
    store.kanbanPorVendedor[id] = store.kanbanPorVendedor[id] || {};
    if (p.colId) store.kanbanPorVendedor[id][chatId] = String(p.colId);
    else delete store.kanbanPorVendedor[id][chatId];
    salvarStore();
    crmServico?.definirEtapa(chatId, p.colId || null, id).catch(() => {});
    io.to(`vendedor:${id}`).emit("whatsapp:kanban", store.kanbanPorVendedor[id]);
  });

  socket.on("panel:assign-seller", (p) => {
    const chatId = String(p?.chatId || "").trim();
    if (!chatId) return;
    if (p.sellerId) store.chatAssignments[chatId] = String(p.sellerId);
    else delete store.chatAssignments[chatId];
    salvarStore();
    crmServico?.definirVendedor(chatId, p.sellerId || null).catch(() => {});
    agente?.aoAtribuir(chatId, p.sellerId ? String(p.sellerId) : null).catch(() => {});
    // Só a conversa que mudou de dono — não a lista inteira para todo mundo.
    agendarConversas([chatId]);
    emitirConfiguracoes();
  });

  socket.on("panel:add-label", (p) => {
    const l = String(p?.label || "").trim();
    if (!l || store.labels.includes(l)) return;
    store.labels.push(l);
    salvarStore();
    emitirConfiguracoes();
  });

  socket.on("panel:toggle-chat-label", (p) => {
    const chatId = String(p?.chatId || "").trim();
    const l = String(p?.label || "").trim();
    if (!chatId || !l) return;
    const atuais = new Set(store.chatLabels[chatId] || []);
    if (atuais.has(l)) atuais.delete(l);
    else atuais.add(l);
    store.chatLabels[chatId] = [...atuais];
    salvarStore();
    emitirConfiguracoes();
    // A etiqueta aparece na lista de conversas, então a lista precisa saber.
    agendarConversas([chatId]);
  });

  // ---- bloquear contato ----
  //
  // Bloqueio é no WhatsApp mesmo, e não só na tela: o contato bloqueado para
  // de chegar. Mesmo que a Evolution recuse (versão antiga do endpoint), a
  // marca fica guardada aqui e tira o contato de qualquer disparo.
  socket.on("panel:bloquear-contato", async (p, cb) => {
    const responder = typeof cb === "function" ? cb : () => {};
    const chatId = String(p?.chatId || "").trim();
    if (!chatId) return responder({ ok: false, erro: "conversa não informada" });
    const bloquear = p?.bloquear === undefined ? !store.bloqueados[chatId] : Boolean(p.bloquear);

    if (bloquear) store.bloqueados[chatId] = new Date().toISOString();
    else delete store.bloqueados[chatId];
    salvarStore();
    agendarConversas([chatId]);

    try {
      await evolution.bloquearContato(INSTANCIA, N.paraDestino(chatId), bloquear);
      responder({ ok: true, bloqueado: bloquear, noWhatsapp: true });
    } catch (erro) {
      // Vale avisar: o painel esconde a conversa, mas a mensagem do contato
      // ainda chega até alguém bloquear no celular.
      emitirToast(
        `Marquei como ${bloquear ? "bloqueado" : "desbloqueado"} no painel, mas o WhatsApp recusou: ${erro.message}`,
        socket
      );
      responder({ ok: true, bloqueado: bloquear, noWhatsapp: false, erro: erro.message });
    }
  });

  // ---- fixar conversa no topo ----
  socket.on("panel:fixar-conversa", (p, cb) => {
    const chatId = String(p?.chatId || "").trim();
    if (!chatId) return typeof cb === "function" && cb({ ok: false });
    const fixar = p?.fixar === undefined ? !store.fixadas[chatId] : Boolean(p.fixar);
    if (fixar) store.fixadas[chatId] = new Date().toISOString();
    else delete store.fixadas[chatId];
    salvarStore();
    agendarConversas([chatId]);
    if (typeof cb === "function") cb({ ok: true, fixada: fixar });
  });

  socket.on("panel:add-signature", (p) => {
    const sellerName = String(p?.sellerName || "").trim();
    const signature = String(p?.signature || "").trim();
    if (!sellerName || !signature) return;
    store.signatures.push({ id: crypto.randomUUID(), sellerName, signature });
    salvarStore();
    emitirConfiguracoes();
  });

  socket.on("panel:add-quick-reply", (p) => {
    const title = String(p?.title || "").trim();
    const message = String(p?.message || "").trim();
    if (!title || !message) return;
    store.quickReplies.push({ id: crypto.randomUUID(), title, message });
    salvarStore();
    emitirConfiguracoes();
  });

  // ---- sessão ----
  socket.on("panel:reconectar", async (_p, cb) => {
    if (!ehAdmin) return cb?.({ ok: false, erro: "Só a administração reconecta." });
    try {
      await evolution.reiniciar(INSTANCIA);
      Object.assign(estado, { status: "loading", ultimoErro: null });
      emitirEstado();
      emitirToast("Reconectando o WhatsApp da loja — sem precisar ler o QR.");
      cb?.({ ok: true });
    } catch (erro) {
      cb?.({ ok: false, erro: erro.message });
      emitirToast(`Não consegui reconectar: ${erro.message}`, socket);
    }
  });

  socket.on("panel:reset-session", async () => {
    if (!ehAdmin) return emitirToast("Só a administração pode reiniciar a sessão.", socket);
    const r = await reiniciarSessao();
    emitirToast(r.ok ? r.mensagem : `Falha ao reiniciar: ${r.erro}`, socket);
  });

  socket.on("panel:sync-conversations", async () => {
    try {
      await conciliarRecentes(80);
      await sincronizarConversas();
    } catch (erro) {
      emitirToast(`Falha ao sincronizar: ${erro.message}`, socket);
    }
  });

  // ---- histórico de uma conversa (banco da Evolution) ----
  socket.on("panel:carregar-historico", async (p, cb) => {
    const chatId = String(p?.chatId || "").trim();
    const limite = Math.min(500, Math.max(20, Number(p?.limite) || 80));
    // `antesDe` (ms): a página anterior à mensagem mais antiga que o painel já
    // tem — é isso que "Carregar mensagens mais antigas" pede. Painel antigo
    // manda só `maisAntigas` (um número que nada dizia ao servidor): aí vêm
    // as `limite` mais recentes, como antes.
    const antesDe = Number(p?.antesDe) > 0 ? Number(p.antesDe) : null;
    if (!chatId) return cb?.({ ok: false, erro: "Conversa inválida." });
    try {
      const r = await historicoDaConversa({ chatId, limite, antesDe });
      socket.emit("whatsapp:messages", r.mensagens.map(comExtras));
      cb?.({ ok: true, total: r.mensagens.length, fonte: r.fonte, temMais: r.temMais, maisAntiga: r.maisAntiga });
    } catch (erro) {
      cb?.({ ok: false, erro: `Falha ao carregar o histórico: ${erro.message}` });
    }
  });

  // ---- o que veio depois do último seq que o painel viu ----
  // O painel guarda o maior seq que recebeu e pergunta isto ao reconectar ou
  // voltar do sono. Sem isto, a volta dependia das 300 mensagens mais
  // recentes do bootstrap: numa tarde movimentada com o notebook dormindo uma
  // hora, o que passou dessas 300 só aparecia abrindo a conversa.
  socket.on("panel:desde", async (p, cb) => {
    const responder = typeof cb === "function" ? cb : () => {};
    if (!crmServico) return responder({ ok: false, erro: "Banco da loja indisponível." });
    try {
      const pedido = Math.max(0, Number(p?.seq) || 0);
      const atual = await crmServico.seqAtual();
      // Sem seq conhecido (painel acabou de abrir): o bootstrap já trouxe o
      // recente; só devolve o número atual para ele começar a contar.
      if (!pedido) return responder({ ok: true, seq: atual, ate: atual, completo: true, mensagens: [] });
      const linhas = await crmServico.desde({ seq: Math.max(0, pedido - FOLGA_DO_DESDE), limite: LIMITE_DO_DESDE });
      const mensagens = linhas
        .map(mensagemDoBanco)
        .filter((m) => m && !estaOculta(m.chatId, m.timestamp))
        .map(comExtras);
      responder({
        ok: true,
        seq: atual,
        ate: linhas.length ? Number(linhas[linhas.length - 1].seq) : atual,
        completo: linhas.length < LIMITE_DO_DESDE,
        mensagens,
      });
    } catch (erro) {
      responder({ ok: false, erro: erro.message });
    }
  });

  // ---- envio ----
  socket.on("panel:send-message", async (p) => {
    try {
      const rec = await enviarTexto({
        destino: p.chatId || p.number,
        texto: p.text,
        signatureId: p.signatureId,
        responderA: p.replyTo,
      });
      const msg = registrarEnviada(rec, { tempId: p.tempId, vendedorId: quem.vendedor?.id || p.vendedorId || null });
      ack(p, true, msg.id);
    } catch (erro) {
      const motivo = motivoDoErro(erro);
      ack(p, false, null, motivo);
      emitirToast(`⛔ Mensagem não enviada: ${motivo}`, socket);
    }
  });

  socket.on("panel:send-media", async (p) => {
    try {
      const rec = await enviarMidia({
        destino: p.chatId || p.number,
        dataUrl: p.dataUrl,
        url: p.url,
        base64: p.base64,
        mimetype: p.mimetype,
        filename: p.filename,
        caption: p.caption,
        comoVoz: p.sendAudioAsVoice !== false,
        comoDocumento: Boolean(p.sendMediaAsDocument),
      });
      const msg = registrarEnviada(rec, { tempId: p.tempId });
      ack(p, true, msg.id);
      // O arquivo que o painel mandou já é a mídia da mensagem: guarda, em vez
      // de baixar de volta da Evolution.
      const partes = N.separarDataUrl(p.dataUrl || p.base64 || "");
      if (partes.base64 && !/^https?:\/\//i.test(String(p.url || ""))) {
        gravarMidia(msg.id, Buffer.from(partes.base64, "base64"), p.mimetype || partes.mimetype, p.filename).catch(() => {});
      }
    } catch (erro) {
      const motivo = motivoDoErro(erro);
      ack(p, false, null, motivo);
      emitirToast(`⛔ Arquivo não enviado: ${motivo}`, socket);
    }
  });

  socket.on("panel:send-product", async (p) => {
    try {
      const r = await enviarProduto({
        destino: p.chatId || p.number,
        product: p.product,
        price: p.price,
        obs: p.obs,
        signatureId: p.signatureId,
      });
      const msg = registrarEnviada(r.rec, { tempId: p.tempId, produto: r.oferta.produto });
      ack(p, true, msg.id);
      emitirToast(
        r.comFoto
          ? `Produto "${r.oferta.produto.nome}" enviado com foto.`
          : `Produto "${r.oferta.produto.nome}" enviado SEM foto (${r.motivoSemFoto}).`,
        socket
      );
    } catch (erro) {
      const motivo = motivoDoErro(erro);
      ack(p, false, null, motivo);
      emitirToast(`⛔ Produto não enviado: ${motivo}`, socket);
    }
  });

  socket.on("panel:send-reaction", async (p) => {
    try {
      // Mensagem antiga (aberta pelo histórico) não está na memória: vem do banco.
      const m = await acharMensagem(p?.messageId);
      if (!m?.chave) throw new Error("mensagem não encontrada");
      await evolution.enviarReacao(INSTANCIA, m.chave, String(p.reaction || ""));
    } catch (erro) {
      emitirToast(`Falha ao reagir: ${erro.message}`, socket);
    }
  });

  socket.on("panel:send-location", async (p) => {
    try {
      exigirConectado();
      const rec = await evolution.enviarLocalizacao(INSTANCIA, N.paraDestino(p.chatId), {
        latitude: Number(p.lat),
        longitude: Number(p.lng),
        name: p.description || "Balão da Informática",
        address: p.address || "",
      });
      registrarEnviada(rec);
      socket.emit("whatsapp:location-sent", { ok: true });
    } catch (erro) {
      emitirToast(`Falha ao enviar localização: ${erro.message}`, socket);
    }
  });

  socket.on("panel:send-poll", async (p) => {
    try {
      exigirConectado();
      const opcoes = (p.options || []).map(String).filter(Boolean).slice(0, 12);
      if (!p.question || opcoes.length < 2) throw new Error("A enquete precisa de pergunta e 2 opções.");
      const rec = await evolution.enviarEnquete(INSTANCIA, N.paraDestino(p.chatId), String(p.question), opcoes);
      registrarEnviada(rec);
      socket.emit("whatsapp:poll-sent", { ok: true });
    } catch (erro) {
      emitirToast(`Falha ao criar enquete: ${erro.message}`, socket);
    }
  });

  const apagar = async (id) => {
    const m = await acharMensagem(id);
    if (!m?.chave) throw new Error("mensagem não encontrada");
    if (!m.chave.fromMe) throw new Error("só dá para apagar mensagens da loja");
    await evolution.apagarParaTodos(INSTANCIA, m.chave);
    // Igual a quando o cliente apaga: a tela mostra o aviso e o banco guarda o texto.
    await aplicarEvento({ tipo: "apagada", alvoId: String(id), em: Date.now() });
  };
  socket.on("panel:delete-message", async (p) => {
    try {
      await apagar(p?.messageId);
    } catch (erro) {
      emitirToast(`Falha ao apagar: ${erro.message}`, socket);
    }
  });

  socket.on("panel:chat-action", async (p) => {
    const chatId = String(p?.chatId || "").trim();
    const acao = String(p?.action || "").trim();
    try {
      if (acao === "delete-message") await apagar(p?.payload?.msgId || p?.msgId);
      else if (acao === "set-note") {
        store.notas[chatId] = String(p?.note ?? p?.payload?.note ?? "");
        salvarStore();
      } else if (acao === "get-note") socket.emit("whatsapp:chat-note", { chatId, note: store.notas[chatId] || "" });
      else if (acao === "typing" || acao === "recording")
        await evolution.presenca(INSTANCIA, N.paraDestino(chatId), acao === "typing" ? "composing" : "recording");
      else if (acao === "mark-read") await marcarLida(chatId);
      else throw new Error("ação não disponível nesta versão");
      socket.emit("whatsapp:chat-action-result", { chatId, action: acao, result: { success: true } });
    } catch (erro) {
      emitirToast(`Falha na ação da conversa: ${erro.message}`, socket);
    }
  });

  async function marcarLida(chatId) {
    const mapa = mensagensPorChat.get(chatId);
    const naoLidas = [...(mapa?.values() || [])].filter((m) => m.direction === "in" && m.chave).slice(-20);
    if (naoLidas.length) await evolution.marcarComoLida(INSTANCIA, naoLidas.map((m) => m.chave)).catch(() => {});
    const c = conversas.get(chatId);
    if (c) c.unreadCount = 0;
    // Abrir uma conversa mudava só ela — mandar as 12 mil por causa disso era
    // o que travava o painel justamente no clique do vendedor.
    agendarConversas([chatId]);
  }
  socket.on("panel:mark-seen", (p) => marcarLida(String(p?.chatId || "")).catch(() => {}));
  socket.on("panel:mark-chat-read", (p) => marcarLida(String(p?.chatId || "")).catch(() => {}));

  // ---- busca por texto dentro das conversas ----
  //
  // O painel já tinha a tela ("Procurando nas conversas…") e já emitia este
  // evento esperando resposta, mas o servidor nunca escutou: o retorno nunca
  // chegava e a busca ficava girando para sempre.
  //
  // Procura em dois lugares, nesta ordem:
  //  1. memória — o que o servidor tem carregado, resposta imediata;
  //  2. banco do CRM — o histórico antigo que já saiu da memória.
  // O resultado sai sem repetição, do mais novo para o mais velho.
  socket.on("panel:search-messages", async (p, cb) => {
    const responder = typeof cb === "function" ? cb : () => {};
    const termo = String(p?.query || "").trim();
    const soNesta = p?.chatId ? String(p.chatId) : null;
    const limite = Math.min(100, Math.max(1, Number(p?.limit) || 40));
    if (termo.length < 2) return responder({ ok: true, results: [] });

    const alvo = termo.toLowerCase();
    const achados = new Map();

    try {
      const mapas = soNesta
        ? [mensagensPorChat.get(soNesta)].filter(Boolean)
        : [...mensagensPorChat.values()];
      for (const mapa of mapas) {
        for (const m of mapa.values()) {
          const corpo = String(m?.body || "");
          if (!corpo || !corpo.toLowerCase().includes(alvo)) continue;
          if (estaOculta(m.chatId)) continue;
          achados.set(m.id, {
            id: m.id,
            chatId: m.chatId,
            body: corpo,
            timestamp: Number(m.timestamp) || 0,
            type: m.type || null,
            hasMedia: Boolean(m.hasMedia),
          });
        }
      }
    } catch (erro) {
      console.error("[busca] memória:", erro.message);
    }

    // O banco só entra quando a memória não encheu o limite — ele guarda o
    // histórico antigo, que é justamente o que o vendedor não acha na tela.
    if (crmServico && achados.size < limite) {
      try {
        const doBanco = await crmServico.buscarMensagens({ texto: termo, limite: limite * 2 });
        for (const x of doBanco) {
          if (achados.has(x.id)) continue;
          if (soNesta && x.chatId !== soNesta) continue;
          if (estaOculta(x.chatId)) continue;
          achados.set(x.id, {
            id: x.id,
            chatId: x.chatId,
            body: String(x.corpo || ""),
            timestamp: x.em ? Math.floor(new Date(x.em).getTime() / 1000) : 0,
            type: null,
            hasMedia: false,
          });
        }
      } catch (erro) {
        console.error("[busca] banco do CRM:", erro.message);
      }
    }

    const results = [...achados.values()]
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, limite);
    responder({ ok: true, results, total: achados.size });
  });

  // ---- transcrição de áudio (feita pelo site, guardada aqui) ----
  socket.on("panel:salvar-transcricao", (p) => {
    const id = String(p?.id || "").trim();
    const texto = String(p?.texto || "").trim().slice(0, 20_000);
    if (!id || !texto) return;
    // Mesmo caminho da transcrição feita aqui: memória, banco (com seq) e painéis.
    guardarTranscricao(id, texto, { provedor: "painel" }).catch(() => {});
  });

  // ---- status (o módulo completo vive em /api/status) ----
  // "Meu Status" rápido do painel antigo: passa pelo módulo, então fica no
  // histórico e recebe a assinatura como qualquer outro.
  socket.on("panel:post-status", async (p) => {
    try {
      if (!statusServico) throw new Error("módulo de Status indisponível");
      const texto = String(p?.text || "").trim();
      const temMidia = p?.base64 && p?.mimetype;
      if (!texto && !temMidia) return;
      const conteudo = await statusServico.salvarConteudo(
        {
          titulo: (texto.split("\n")[0] || "Status rápido").slice(0, 60),
          texto,
          midiaDataUrl: temMidia ? `data:${p.mimetype};base64,${N.separarDataUrl(p.base64).base64}` : null,
        },
        quem
      );
      const r = await statusServico.publicarAgora(conteudo.id, quem);
      emitirToast(r.situacao === "publicado" ? "Status publicado." : `Status: ${r.erro}`, socket);
    } catch (erro) {
      emitirToast(`Falha ao publicar status: ${erro.message}`, socket);
    }
  });

  socket.on("panel:sync-status", async () => {
    socket.emit("whatsapp:status-feed", store.statusFeed);
  });

  socket.on("panel:reply-status", async (p) => {
    try {
      const trecho = String(p?.statusSnippet || "").trim();
      const texto = String(p?.text || p?.comment || "").trim();
      const corpo = trecho
        ? `💬 *Respondendo ao seu status:*\n> "${trecho.slice(0, 100)}"\n\n${texto}`
        : `💬 *Respondendo ao seu status:*\n\n${texto}`;
      const rec = await enviarTexto({ destino: p.chatId || p.contactNumber || p.number, texto: corpo, signatureId: p.signatureId });
      registrarEnviada(rec);
      emitirToast("Resposta enviada.", socket);
    } catch (erro) {
      emitirToast(`Falha ao responder: ${erro.message}`, socket);
    }
  });

  // ---- disparo do painel antigo ----
  //
  // O painel novo usa o disparo por tema (/api/comando/campanhas). Este evento
  // fica só para navegador com a tela velha em cache, e não manda mais nada
  // sozinho: vira campanha e passa pelas mesmas travas (seg a sáb, 9h às 18h,
  // até 100 por dia, 40 a 120 s entre envios, SAIR conferido antes de cada
  // envio, {nome} trocado). Antes, o intervalo máximo chegava em segundos e
  // era usado como milissegundos, e o {nome} chegava ao cliente como "{nome}".
  socket.on("panel:send-segmented", async (p) => {
    const lista = Array.isArray(p?.recipients) ? p.recipients : [];
    // Até 100, como a tela antiga sempre fez: uma aba velha aberta não vira
    // campanha para a lista inteira de conversas.
    const chatIds = lista
      .map((item) => item?.chatId || (item?.number ? N.paraChatId(item.number, lidParaNumero) : null))
      .filter(Boolean)
      .slice(0, 100);
    // {promocao} era preenchido pela tela antiga e não existe na campanha.
    const texto = String(p?.text || "")
      .replace(/^[ \t]*\{promocao\}[ \t]*(\r?\n|$)/gim, "")
      .replace(/\{promocao\}/gi, "")
      .trim();
    // A tela antiga trava o botão até ouvir isto.
    socket.emit("whatsapp:disparo-status", { ativo: false });
    if (!chatIds.length || !texto) return;
    if (!campanhas) return emitirToast("O disparo depende do banco do CRM, que ainda está ligando. Tente de novo em instantes.", socket);
    try {
      const quem = socket.data.quem;
      const c = await campanhas.criar({
        nome: "Disparo do painel antigo",
        texto,
        filtro: { chatIds },
        por: quem?.vendedor?.nome || quem?.papel || null,
      });
      emitirToast(
        `O disparo virou campanha: ${c.total} contato(s), de seg a sáb das 9h às 18h, até 100 por dia. Acompanhe na aba Disparo.`,
        socket
      );
    } catch (erro) {
      emitirToast(`Disparo não iniciado: ${erro.message}`, socket);
    }
  });

  socket.on("panel:schedule-message", (p) => {
    const number = N.digitos(p?.number);
    const text = String(p?.text || "").trim();
    const sendAt = String(p?.sendAt || "").trim();
    if (!number || !text || !sendAt) return;
    const item = { id: crypto.randomUUID(), number, text, sendAt, signatureId: p.signatureId || null, status: "pending" };
    store.schedules.push(item);
    salvarStore();
    emitirConfiguracoes();
    agendar(item);
    emitirToast(`Mensagem agendada para ${N.formatarNumero(number)}.`, socket);
  });
});

// ------------------------------------------------------------------
// Agendamentos
// ------------------------------------------------------------------
const timers = new Map();
function agendar(item) {
  if (item.status !== "pending") return;
  const espera = Math.max(0, Date.parse(item.sendAt) - Date.now());
  if (!Number.isFinite(espera)) return;
  clearTimeout(timers.get(item.id));
  timers.set(
    item.id,
    setTimeout(async () => {
      try {
        registrarEnviada(await enviarTexto({ destino: item.number, texto: item.text, signatureId: item.signatureId }));
        item.status = "sent";
      } catch (erro) {
        item.status = "failed";
        item.erro = erro.message;
      }
      salvarStore();
      emitirConfiguracoes();
    }, Math.min(espera, 2_147_000_000))
  );
}
store.schedules.forEach(agendar);

// ------------------------------------------------------------------
async function ligarModuloDeStatus() {
  const url = process.env.STATUS_DB_URL;
  if (!url) {
    console.warn("[status] STATUS_DB_URL não configurada — módulo de Status desligado.");
    return;
  }
  for (let tentativa = 1; ; tentativa++) {
    try {
      const db = await abrirBanco({ url, urlAdmin: process.env.STATUS_DB_URL_ADMIN });
      statusServico = criarServicoDeStatus({
        db,
        evolution,
        instancia: INSTANCIA,
        pasta: path.join(DATA_DIR, "status"),
        urlInternaBase: process.env.URL_INTERNA_SERVIDOR || `http://balao-whats:${PORTA}`,
        segredoInterno: SEGREDO_STATUS,
        estaConectado: () => estado.connected,
        avisarPainel: (evento, dados) => paraPainel().emit(evento, dados),
      });
      await statusServico.iniciar();
      console.log("[status] Módulo de Status ligado.");
      return;
    } catch (e) {
      const espera = Math.min(60, 5 * tentativa);
      console.warn(`[status] Banco indisponível (${e.message}) — tento de novo em ${espera}s`);
      await new Promise((r) => setTimeout(r, espera * 1000));
    }
  }
}

// ------------------------------------------------------------------
async function ligarModuloDoCrm() {
  // Usa o mesmo Postgres do módulo de Status (banco "balao"), com tabelas
  // próprias. Sem banco configurado, o Centro de Comando simplesmente não
  // liga — e o atendimento segue igual, como sempre foi.
  const url = process.env.CRM_DB_URL || process.env.STATUS_DB_URL;
  if (!url) {
    console.warn("[comando] Sem banco configurado — Centro de Comando desligado.");
    return;
  }
  for (let tentativa = 1; ; tentativa++) {
    try {
      const db = await abrirBancoDoCrm({
        url,
        urlAdmin: process.env.CRM_DB_URL_ADMIN || process.env.STATUS_DB_URL_ADMIN,
      });
      crmServico = criarServicoDoCrm({ db });
      ligarDisparoPorTema(db);
      await ligarAgente(db);
      console.log("[comando] Centro de Comando ligado.");
      importarHistoricoParaOCrm().catch((e) => console.warn("[comando] importação:", e.message));
      return;
    } catch (e) {
      const espera = Math.min(60, 5 * tentativa);
      console.warn(`[comando] Banco indisponível (${e.message}) — tento de novo em ${espera}s`);
      await new Promise((r) => setTimeout(r, espera * 1000));
    }
  }
}

// ------------------------------------------------------------------
// Disparo por tema (crm/campanha.js). O laço de envio roda aqui, no processo
// do servidor, com o estado no banco: reiniciou, continua de onde parou.
// ------------------------------------------------------------------

/** A mesma conversa pelo número e pelo código interno (@lid). */
function equivalentesDaConversa(chatId) {
  const ids = new Set([String(chatId)]);
  if (N.ehLid(chatId)) {
    const numero = lidParaNumero(chatId);
    if (numero) ids.add(`${N.digitos(numero)}@c.us`);
  } else {
    const d = N.digitos(chatId);
    for (const [lid, numero] of Object.entries(store.lids)) if (N.digitos(numero) === d) ids.add(lid);
  }
  return [...ids];
}

function ligarDisparoPorTema(db) {
  if (campanhas) return;
  campanhas = criarCampanhas({
    db,
    ...opcoesDoAmbiente(process.env),
    conectado: () => estado.connected,
    enviar: async ({ chatId, texto }) => {
      agente?.lembrarAutomatica(chatId, texto);
      const final = registrarEnviada(await enviarTexto({ destino: chatId, texto }), { automatico: "campanha" });
      return { id: final.id };
    },
    // PARAR/SAIR e bloqueio também moram no store (valem mesmo com o banco fora).
    motivoDeFora: (chatId) => {
      for (const id of equivalentesDaConversa(chatId)) {
        if (store.optout[id]) return "pediu para sair";
        if (store.bloqueados[id]) return "bloqueado";
      }
      return null;
    },
    barrados: () => {
      const ids = new Set();
      for (const id of [...Object.keys(store.optout), ...Object.keys(store.bloqueados)]) {
        for (const eq of equivalentesDaConversa(id)) ids.add(eq);
      }
      return [...ids];
    },
    pessoaDe: (chatId) => {
      const numero = N.ehLid(chatId) ? lidParaNumero(chatId) : null;
      return numero ? `${N.digitos(numero)}@c.us` : chatId;
    },
    etiquetasDoPainel: (nomes) => {
      const alvo = new Set(nomes);
      return Object.entries(store.chatLabels)
        .filter(([, etiquetas]) => (etiquetas || []).some((e) => alvo.has(String(e).toLocaleLowerCase("pt-BR"))))
        .map(([chatId]) => chatId);
    },
    avisar: (dados) => {
      paraPainel().emit("whatsapp:campanha", dados);
      if (dados?.texto) emitirToast(dados.texto);
    },
  });
  campanhas.iniciar();
}

// ------------------------------------------------------------------
// Agente JUL.IA (agente/). Quem pensa é o PC do Thiago (scripts/agente-local),
// que puxa o trabalho por /api/agente/*. Aqui: quando ele pode falar, envio,
// sugestão do copiloto e avisos de orçamento/venda.
// ------------------------------------------------------------------

function numeroDaConversa(chatId) {
  if (N.ehLid(chatId)) return N.digitos(lidParaNumero(chatId) || "");
  return N.digitos(chatId);
}

function ultimaMensagemDaConversa(chatId) {
  const mapa = mensagensPorChat.get(chatId);
  if (!mapa || !mapa.size) return null;
  // O WhatsApp marca a hora em segundos: mensagem do cliente no mesmo segundo
  // que a resposta da loja é a mais nova (senão ficaria sem resposta).
  let ultima = null;
  for (const m of mapa.values()) {
    if (!ultima || m.timestamp > ultima.timestamp || (m.timestamp === ultima.timestamp && m.direction === "in")) ultima = m;
  }
  return ultima;
}

/** Histórico para o agente: o banco da loja mais o que acabou de chegar na memória. */
async function mensagensParaOAgente(chatId, limite = 30) {
  const porId = new Map();
  try {
    const h = await historicoDaConversa({ chatId, limite });
    for (const m of h.mensagens) porId.set(m.id, m);
  } catch (e) {
    console.warn("[agente] histórico do banco falhou, uso só a memória:", e.message);
  }
  for (const m of (mensagensPorChat.get(chatId) || new Map()).values()) porId.set(m.id, { ...porId.get(m.id), ...m });
  return [...porId.values()].sort((a, b) => a.timestamp - b.timestamp).slice(-limite);
}

function produtoDoEspelho(id) {
  const alvo = String(id || "").trim();
  if (!alvo) return null;
  return espelhoDoCatalogo.ler().produtos.find((p) => String(p.id) === alvo || String(p.slug || "") === alvo) || null;
}

/** Legenda do produto mandado pelo agente: tudo do catálogo do site, nada inventado. */
function legendaDoProdutoDoAgente(p) {
  const limpar = (v) => String(v || "").replace(/\s+/g, " ").trim();
  const preco = lerPreco(p.price);
  const link = `${SITE_URL}/product/${encodeURIComponent(p.slug || p.id)}`;
  return [
    `*${limpar(p.name)}*`,
    preco > 0 ? `💵 À vista no Pix: *R$ ${preco.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}*` : null,
    limpar(p.price_card) ? `💳 No cartão: ${/^r\$/i.test(limpar(p.price_card)) ? "" : "R$ "}${limpar(p.price_card)}` : null,
    limpar(p.installment) ? `🗓️ ${limpar(p.installment)}` : null,
    `🔗 ${link}`,
  ]
    .filter(Boolean)
    .join("\n");
}

async function enviarProdutoDoAgente({ chatId, produto, vendedorId, aoMontar }) {
  exigirConectado();
  const numero = N.paraDestino(chatId);
  if (!numero) throw new Error("Número de destino inválido.");
  const legenda = legendaDoProdutoDoAgente(produto);
  aoMontar?.(legenda);
  const imagem = produto.image && /^https?:\/\//i.test(String(produto.image)) ? produto.image : null;
  const r = await enviarOferta({
    destino: chatId,
    legenda,
    imagem,
    enviarTexto: (jid) => evolution.enviarTexto(INSTANCIA, jid, legenda),
    enviarMidia: (jid) =>
      evolution.enviarMidia(INSTANCIA, jid, {
        mediatype: "image",
        mimetype: "image/jpeg",
        media: imagem,
        fileName: "produto.jpg",
      }),
    marcarFoto: (id) => lembrarId(fotosDeOferta, id),
  });
  if (!r.comFoto && imagem) console.warn("[agente] foto do produto recusada; o texto da oferta permanece:", r.motivoSemFoto);
  const p = { id: produto.id, nome: produto.name, preco: lerPreco(produto.price), imagem: produto.image || null };
  return registrarEnviada(r.rec, { vendedorId, automatico: "agente", produto: p });
}

async function ligarAgente(db) {
  if (agente) return;
  try {
    agente = criarAgente({
      respostaImediata: true,
      db,
      ultimaDaConversa: ultimaMensagemDaConversa,
      mensagensDaConversa: mensagensParaOAgente,
      numeroDe: numeroDaConversa,
      nomeDe: (chatId) => store.nomes?.[chatId] || null,
      vendedorDe: (chatId) => store.chatAssignments?.[chatId] || null,
      atribuir: (chatId, vendedorId) => {
        if (vendedorId) store.chatAssignments[chatId] = vendedorId;
        else delete store.chatAssignments[chatId];
        salvarStore();
        crmServico?.definirVendedor(chatId, vendedorId || null).catch(() => {});
        agendarConversas([chatId]);
        emitirConfiguracoes();
      },
      // Bloqueado não fala com o robô. Quem pediu SAIR saiu do DISPARO, não do
      // atendimento: se perguntar algo depois, é respondido.
      barrado: (chatId) => (equivalentesDaConversa(chatId).some((id) => store.bloqueados[id]) ? "contato bloqueado" : null),
      produtoDoCatalogo: produtoDoEspelho,
      enviarTexto: async ({ chatId, texto, vendedorId }) =>
        registrarEnviada(await enviarTexto({ destino: chatId, texto }), { vendedorId: vendedorId || ID_DO_AGENTE, automatico: "agente" }),
      enviarProduto: enviarProdutoDoAgente,
      enviarDocumento: async ({ chatId, base64, nome, legenda, vendedorId }) =>
        registrarEnviada(await enviarMidia({ destino: chatId, base64, mimetype: "application/pdf",
          filename: nome, caption: legenda, comoDocumento: true }),
          { vendedorId: vendedorId || ID_DO_AGENTE, automatico: "agente" }),
      guardarTranscricao: (id, texto) => guardarTranscricao(id, texto, { provedor: "pc" }),
      // "digitando…" enquanto o PC pensa; o pedido segura 15 s e é renovado.
      digitando: (chatId) => evolution.presenca(INSTANCIA, N.paraDestino(chatId), "composing", 15_000),
      avisar: (dados) => {
        paraPainel().emit("whatsapp:agente", dados);
        if (dados?.texto) emitirToast(dados.texto);
      },
      telegram: avisarTelegram,
      nota: ({ chatId, texto }) => crmServico?.adicionarNota({ chatId, texto, autor: "JUL.IA" }),
      evento: (tipo, { chatId, detalhes }) => crmServico?.registrarEvento(tipo, { chatId, vendedorId: ID_DO_AGENTE, detalhes }),
    });
    await agente.iniciar();
    // Depois de reiniciar: cliente que escreveu nos últimos minutos e ficou sem resposta.
    for (const mapa of mensagensPorChat.values()) {
      for (const m of mapa.values()) if (m.direction === "in") agente.aoMensagem(m, { nova: false }).catch(() => {});
    }
  } catch (e) {
    console.warn("[agente] não liguei a JUL.IA:", e.message);
    agente = null;
  }
}

/**
 * Primeira carga: leva para o banco o que já está na memória e um pedaço do
 * histórico que a Evolution guarda. Roda uma vez por boot, devagar, e pode
 * repetir sem duplicar — a mensagem tem chave própria.
 */
let importandoHistorico = false;
async function importarHistoricoParaOCrm() {
  if (!crmServico || importandoHistorico) return;
  importandoHistorico = true;
  try {
    const jaTem = await crmServico.estado();
    // O que já está na memória vai primeiro: é o mais recente.
    let daMemoria = 0;
    for (const mapa of mensagensPorChat.values()) {
      for (const m of mapa.values()) {
        guardarNoCrm(m, "memoria");
        daMemoria++;
      }
    }
    for (const c of conversas.values()) guardarConversaNoCrm(c);

    // Depois o passado, em páginas, sem pressa (a Evolution e o Postgres
    // ficam no mesmo container pequeno — não vale travá-los por isto).
    // Por padrão NÃO importa o passado a cada reinício: são 500 mensagens por
    // página vindas da Evolution, com o JSON inteiro de cada uma. Para trazer o
    // histórico, ligue CRM_IMPORTAR_PAGINAS uma vez e desligue depois.
    const paginas = Number(process.env.CRM_IMPORTAR_PAGINAS || 0);
    let doHistorico = 0;
    for (let pagina = 1; pagina <= paginas; pagina++) {
      const r = await evolution
        .buscarMensagens(INSTANCIA, { where: {}, offset: 500, page: pagina })
        .catch(() => null);
      const registros = r?.messages?.records || [];
      if (!registros.length) break;
      for (const rec of registros) {
        const m = N.normalizarMensagem(rec, { lidParaNumero, numeroDaLoja: estado.phoneNumber });
        if (m) {
          guardarNoCrm(m, "historico");
          doHistorico++;
        }
      }
      await new Promise((r2) => setTimeout(r2, 1500));
    }
    console.log(
      `[comando] Importação: ${daMemoria} da memória + ${doHistorico} do histórico (o banco tinha ${jaTem.mensagens}).`
    );
  } finally {
    importandoHistorico = false;
  }
}

// Gestão da equipe pelo Centro de Comando. O dado continua no mesmo lugar de
// sempre (store.vendedores), então o atendimento e a página pessoal do
// vendedor não mudam em nada — só ganhamos edição, que não existia.
const equipe = {
  listar: () =>
    store.vendedores.map((v) => ({
      ...publicoVendedor(v),
      temPin: Boolean(v.pin),
      protegido: Boolean(v.protegido),
      conversas: Object.values(store.chatAssignments).filter((id) => String(id) === String(v.id)).length,
    })),
  salvar: (dados) => {
    const id = String(dados?.id || "").trim();
    const nome = String(dados?.nome || "").trim();
    if (!nome) throw Object.assign(new Error("O nome é obrigatório."), { status: 400 });
    const pin = dados?.pin === undefined || dados?.pin === null ? null : String(dados.pin).trim();
    if (pin && !/^\d{4,6}$/.test(pin)) {
      throw Object.assign(new Error("O PIN precisa ter de 4 a 6 números."), { status: 400 });
    }
    const emUso = store.vendedores.find((v) => pin && v.pin === pin && String(v.id) !== id);
    if (emUso) throw Object.assign(new Error(`Esse PIN já é do ${emUso.nome}.`), { status: 400 });

    let alvo = id ? store.vendedores.find((v) => String(v.id) === id) : null;
    if (id && !alvo) throw Object.assign(new Error("Vendedor não encontrado."), { status: 404 });
    if (!alvo) {
      if (!pin) throw Object.assign(new Error("Vendedor novo precisa de um PIN."), { status: 400 });
      alvo = { id: crypto.randomUUID(), pin };
      store.vendedores.push(alvo);
    }
    alvo.nome = nome;
    alvo.cargo = String(dados?.cargo ?? alvo.cargo ?? "");
    alvo.assinatura = String(dados?.assinatura ?? alvo.assinatura ?? "");
    // PIN em branco no formulário quer dizer "não mexer", não "apagar".
    if (pin) alvo.pin = pin;
    salvarStore();
    emitirVendedores();
    return publicoVendedor(alvo);
  },
  remover: (id) => {
    const alvo = store.vendedores.find((v) => String(v.id) === String(id));
    if (!alvo) throw Object.assign(new Error("Vendedor não encontrado."), { status: 404 });
    if (alvo.protegido) {
      throw Object.assign(
        new Error(`${alvo.nome} entra pela página pessoal do site e não pode ser removido por aqui.`),
        { status: 400 }
      );
    }
    store.vendedores = store.vendedores.filter((v) => String(v.id) !== String(id));
    delete store.kanbanPorVendedor[id];
    salvarStore();
    emitirVendedores();
  },
};

// As rotas existem desde o boot; enquanto o banco não liga, respondem 503.
// Trabalhador do agente JUL.IA no PC do Thiago (x-agente-segredo).
montarRotasDoAgente(app, {
  agente: () => agente,
  segredo: () => SEGREDO_AGENTE,
  abrirMidia: (id) => baixarMidia(String(id)),
  catalogo: () => espelhoDoCatalogo.ler(),
});

montarRotasDoCrm(app, {
  equipe,
  acesso,
  agente: () => agente,
  // Clique do cliente num e-mail de produtos: o vendedor é avisado na hora.
  avisarPainel: (texto) => emitirToast(texto),
  campanhas: new Proxy(
    {},
    {
      get: (_alvo, nome) => {
        if (!campanhas) {
          return () => {
            throw Object.assign(new Error("Disparo iniciando junto com o banco do CRM. Tente em alguns segundos."), { status: 503 });
          };
        }
        const v = campanhas[nome];
        return typeof v === "function" ? v.bind(campanhas) : v;
      },
    }
  ),
  servico: new Proxy(
    {},
    {
      get: (_alvo, nome) => {
        if (!crmServico) {
          return () => {
            throw Object.assign(new Error("Centro de Comando iniciando. Tente em alguns segundos."), { status: 503 });
          };
        }
        const v = crmServico[nome];
        return typeof v === "function" ? v.bind(crmServico) : v;
      },
    }
  ),
});

montarRotasDeStatus(app, {
  acesso,
  segredoInterno: SEGREDO_STATUS,
  servico: new Proxy(
    {},
    {
      get: (_alvo, nome) => {
        if (!statusServico) {
          return () => {
            throw Object.assign(new Error("Módulo de Status iniciando. Tente em alguns segundos."), { status: 503 });
          };
        }
        const v = statusServico[nome];
        return typeof v === "function" ? v.bind(statusServico) : v;
      },
    }
  ),
});

indexarFotos();

server.listen(PORTA, () => {
  console.log(`[servidor] WhatsApp (Evolution) no ar na porta ${PORTA} — versão ${VERSAO}`);
  iniciar();
  ligarModuloDeStatus();
  ligarModuloDoCrm();
});

module.exports = { app, server, store, estado };
