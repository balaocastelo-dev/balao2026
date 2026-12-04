"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Building2,
  CalendarDays,
  Code2,
  CreditCard,
  FileText,
  Github,
  Inbox,
  Mail,
  MessageCircle,
  Plane,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
  Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

/* ------------------------------------------------------------------ */
/*  Demonstração interativa: converse com o Mimo (respostas de exemplo) */
/* ------------------------------------------------------------------ */

type Autor = "voce" | "mimo";

type Mensagem = {
  id: number;
  autor: Autor;
  texto: string;
};

const HORAS_POR_DIA: Record<number, string> = {
  0: "hoje é domingo, então a loja está fechada. Voltamos na segunda, às 8h.",
  1: "hoje é segunda-feira, a loja abre das 8h às 18h.",
  2: "hoje é terça-feira, a loja abre das 8h às 18h.",
  3: "hoje é quarta-feira, a loja abre das 8h às 18h.",
  4: "hoje é quinta-feira, a loja abre das 8h às 18h.",
  5: "hoje é sexta-feira, a loja abre das 8h às 17h.",
  6: "hoje é sábado, a loja abre das 8h às 13h.",
};

function respostaHorario(): string {
  const agora = new Date();
  const dia = HORAS_POR_DIA[agora.getDay()] ?? "a loja abre de segunda a quinta das 8h às 18h.";
  return `A loja fica na Av. Anchieta, 789, no Cambuí, em Campinas — e ${dia} O horário completo é: seg. a qui. 8h–18h, sex. 8h–17h, sáb. 8h–13h e domingo fechado.`;
}

const RESPOSTAS: Record<string, string> = {
  pix: "Sim! Pagando no Pix você ganha 10% de desconto. E se preferir, dá para parcelar em até 12x sem juros no cartão — no site ou no balcão da loja, no Cambuí.",
  endereco:
    "A Balão da Informática Anchieta fica na Av. Anchieta, 789 — Cambuí, Campinas/SP, CEP 13015-101. Dá para retirar o pedido no balcão e o telefone é (19) 3255-1661. O WhatsApp é (19) 98751-0267.",
  mimo: "Eu sou o Mimo, o agente pessoal do Thiago. Todos os dias eu resumo os pedidos novos da loja, confiro os pagamentos no SumUp e no Asaas, acompanho os prazos da KaBuM! e as entregas da Lalamove — e ainda ajudo com e-mails, agenda, pesquisas e programação.",
  kabum:
    "A Balão também vende no Marketplace da KaBuM!. Eu acompanho os repasses, o faturamento e os prazos de envio para nada atrasar — e aviso o Thiago quando alguma coisa precisa de atenção.",
  entrega:
    "Os pedidos podem ser retirados no balcão da loja, no Cambuí, ou enviados por entrega — a Balão usa a Lalamove para as entregas. Quer o status de um pedido? Chama no WhatsApp (19) 98751-0267.",
};

const RESPOSTA_PADRAO =
  "Aqui na demonstração eu respondo sobre a loja, os horários, o Pix e o que eu faço pela Balão. Para falar de um pedido, um orçamento ou uma montagem, chama a equipe no WhatsApp (19) 98751-0267 — ou toca em uma das perguntas prontas abaixo.";

function respostaPara(pergunta: string): string {
  const texto = pergunta
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (/(hora|abre|fecha|aberto|funciona|horario)/.test(texto)) return respostaHorario();
  if (/(pix|desconto|parcela|12x|pagamento)/.test(texto)) return RESPOSTAS.pix;
  if (/(onde|endereco|local|fica|como chegar|mapa)/.test(texto)) return RESPOSTAS.endereco;
  if (/(kabum|marketplace|repasse)/.test(texto)) return RESPOSTAS.kabum;
  if (/(entrega|pedido|rastreio|retirada|envio)/.test(texto)) return RESPOSTAS.entrega;
  if (/(mimo|voce faz|o que voce|quem e voce)/.test(texto)) return RESPOSTAS.mimo;
  if (/(pc|gamer|notebook|computador|montar|preco|seminovo)/.test(texto))
    return "Boa! Para PC Gamer, notebook ou seminovo, o melhor caminho é ver o catálogo da loja ou fazer o quiz “Qual PC é ideal pra você?” no site. E no Pix tem 10% de desconto — ou até 12x sem juros no cartão.";
  return RESPOSTA_PADRAO;
}

const PERGUNTAS_PRONTAS = [
  { rotulo: "A loja abre hoje?", chave: "horario" },
  { rotulo: "Tem desconto no Pix?", chave: "pix" },
  { rotulo: "Onde fica a loja?", chave: "endereco" },
  { rotulo: "O que o Mimo faz pela loja?", chave: "mimo" },
] as const;

const RESPOSTA_INICIAL =
  "Oi! Eu sou o Mimo, agente pessoal do Thiago e da Balão da Informática. Pergunta aí embaixo — posso falar da loja, dos horários, do Pix e do que eu faço por aqui todos os dias.";

function DemonstracaoDoMimo() {
  const [mensagens, setMensagens] = useState<Mensagem[]>([
    { id: 0, autor: "mimo", texto: RESPOSTA_INICIAL },
  ]);
  const [entrada, setEntrada] = useState("");
  const [digitando, setDigitando] = useState(false);
  const [textoDigitado, setTextoDigitado] = useState("");
  const proximoId = useRef(1);
  const caixaRef = useRef<HTMLDivElement | null>(null);
  const temporizadoresRef = useRef<number[]>([]);

  useEffect(() => {
    const temporizadores = temporizadoresRef.current;
    return () => {
      temporizadores.forEach((id) => window.clearTimeout(id));
      temporizadores.forEach((id) => window.clearInterval(id));
    };
  }, []);

  useEffect(() => {
    const caixa = caixaRef.current;
    if (caixa) caixa.scrollTop = caixa.scrollHeight;
  }, [mensagens, textoDigitado, digitando]);

  function agendar(fn: () => void, ms: number): void {
    const id = window.setTimeout(fn, ms);
    temporizadoresRef.current.push(id);
  }

  function perguntar(pergunta: string, resposta: string): void {
    if (digitando) return;
    const texto = pergunta.trim();
    if (!texto) return;
    const idUsuario = proximoId.current;
    proximoId.current += 1;
    setMensagens((atual) => [...atual, { id: idUsuario, autor: "voce", texto }]);
    setEntrada("");
    setDigitando(true);
    setTextoDigitado("");
    const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    agendar(() => {
      if (reduzirMovimento) {
        const idMimo = proximoId.current;
        proximoId.current += 1;
        setMensagens((atual) => [...atual, { id: idMimo, autor: "mimo", texto: resposta }]);
        setDigitando(false);
        return;
      }
      let indice = 0;
      const intervalo = window.setInterval(() => {
        indice += 1;
        setTextoDigitado(resposta.slice(0, indice));
        if (indice >= resposta.length) {
          window.clearInterval(intervalo);
          const idMimo = proximoId.current;
          proximoId.current += 1;
          setMensagens((atual) => [...atual, { id: idMimo, autor: "mimo", texto: resposta }]);
          setTextoDigitado("");
          setDigitando(false);
        }
      }, 14);
      temporizadoresRef.current.push(intervalo);
    }, 650);
  }

  return (
    <section aria-labelledby="titulo-demo" className="mx-auto w-full max-w-5xl px-4 sm:px-6">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5 shadow-2xl shadow-black/40 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="titulo-demo" className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Teste o Mimo agora
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
              Uma demonstração com respostas prontas sobre a loja. Pergunte sobre horários,
              Pix, endereço ou o trabalho do Mimo — a resposta aparece digitada, como numa
              conversa de verdade.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            Online — demonstração
          </span>
        </div>

        <div
          ref={caixaRef}
          aria-live="polite"
          className="mt-6 h-80 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-950/80 p-4 sm:h-96 sm:p-5"
        >
          <ul className="flex flex-col gap-3">
            {mensagens.map((mensagem) => (
              <li
                key={mensagem.id}
                className={`flex ${mensagem.autor === "voce" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[75%] sm:text-[15px] ${
                    mensagem.autor === "voce"
                      ? "rounded-br-sm bg-[#E60012] text-white"
                      : "rounded-bl-sm border border-slate-800 bg-slate-900 text-slate-200"
                  }`}
                >
                  {mensagem.autor === "mimo" && (
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-red-400">
                      <Bot className="h-3.5 w-3.5" aria-hidden="true" /> Mimo
                    </p>
                  )}
                  {mensagem.texto}
                </div>
              </li>
            ))}
            {digitando && (
              <li className="flex justify-start" aria-label="Mimo está digitando">
                <div className="rounded-2xl rounded-bl-sm border border-slate-800 bg-slate-900 px-4 py-3 text-sm leading-relaxed text-slate-200">
                  {textoDigitado ? (
                    textoDigitado
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-slate-400">
                      <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.3s]" />
                      <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.15s]" />
                      <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400" />
                      digitando…
                    </span>
                  )}
                </div>
              </li>
            )}
          </ul>
        </div>

        <form
          className="mt-4 flex gap-2"
          onSubmit={(evento) => {
            evento.preventDefault();
            perguntar(entrada, respostaPara(entrada));
          }}
        >
          <label htmlFor="pergunta-mimo" className="sr-only">
            Pergunte ao Mimo
          </label>
          <input
            id="pergunta-mimo"
            type="text"
            value={entrada}
            onChange={(evento) => setEntrada(evento.target.value)}
            placeholder="Pergunte sobre horários, Pix, endereço…"
            autoComplete="off"
            disabled={digitando}
            className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/40 disabled:opacity-60 sm:text-base"
          />
          <button
            type="submit"
            disabled={digitando || !entrada.trim()}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#E60012] px-4 py-3 text-sm font-semibold text-white transition hover:bg-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-50 sm:px-5"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Enviar</span>
            <span className="sr-only">Enviar pergunta ao Mimo</span>
          </button>
        </form>

        <div className="mt-4 flex flex-wrap gap-2" aria-label="Perguntas prontas">
          {PERGUNTAS_PRONTAS.map((pergunta) => (
            <button
              key={pergunta.chave}
              type="button"
              disabled={digitando}
              onClick={() =>
                perguntar(
                  pergunta.rotulo,
                  pergunta.chave === "horario" ? respostaHorario() : RESPOSTAS[pergunta.chave],
                )
              }
              className="rounded-full border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:border-red-500/60 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
            >
              {pergunta.rotulo}
            </button>
          ))}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          Demonstração: as respostas são exemplos prontos sobre a Balão da Informática.
          O Mimo de verdade trabalha com os e-mails, os pedidos e a agenda do Thiago.
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Capacidades com filtro                                            */
/* ------------------------------------------------------------------ */

type Filtro = "todas" | "loja" | "dia" | "criacao";

type Capacidade = {
  titulo: string;
  descricao: string;
  icone: LucideIcon;
  filtro: Exclude<Filtro, "todas">;
  selo: string;
};

const CAPACIDADES: Capacidade[] = [
  {
    titulo: "Resumo diário de pedidos",
    descricao:
      "Todo dia, um resumo limpo dos pedidos novos da loja — sem precisar abrir e-mail por e-mail.",
    icone: Inbox,
    filtro: "loja",
    selo: "Pedidos",
  },
  {
    titulo: "Pagamentos no radar",
    descricao:
      "Confere as confirmações do SumUp e do Asaas e sinaliza o que parece atrasado ou sem resolução.",
    icone: CreditCard,
    filtro: "loja",
    selo: "Pagamentos",
  },
  {
    titulo: "KaBuM! Marketplace",
    descricao:
      "Acompanha repasses, faturamento, integração com o ERP e os prazos de envio do marketplace.",
    icone: ShoppingBag,
    filtro: "loja",
    selo: "Marketplace",
  },
  {
    titulo: "Orçamentos institucionais",
    descricao:
      "Segue os pedidos de orçamento de UNICAMP, UNESP e FAPUNIFESP e cobra os que ficaram sem resposta.",
    icone: Building2,
    filtro: "loja",
    selo: "Institucional",
  },
  {
    titulo: "Entregas acompanhadas",
    descricao:
      "Confere os comprovantes de entrega da Lalamove e rastreia as entregas que ainda estão pendentes.",
    icone: Truck,
    filtro: "loja",
    selo: "Entregas",
  },
  {
    titulo: "CRM no WhatsApp",
    descricao:
      "Ajuda a organizar o atendimento da loja no WhatsApp, para nenhum cliente ficar sem resposta.",
    icone: MessageCircle,
    filtro: "loja",
    selo: "Atendimento",
  },
  {
    titulo: "E-mails triados e respondidos",
    descricao:
      "Lê, organiza e prepara rascunhos de resposta — nada é enviado sem a aprovação do Thiago.",
    icone: Mail,
    filtro: "dia",
    selo: "E-mail",
  },
  {
    titulo: "Agenda e lembretes",
    descricao: "Marca compromissos, cria lembretes e ajuda a não deixar nenhum prazo passar.",
    icone: CalendarDays,
    filtro: "dia",
    selo: "Agenda",
  },
  {
    titulo: "Pesquisa e comparação",
    descricao:
      "Pesquisa produtos, compara preços e fornecedores e traz a informação pronta para decidir.",
    icone: Search,
    filtro: "dia",
    selo: "Pesquisa",
  },
  {
    titulo: "Viagens e documentos",
    descricao:
      "Ajuda a planejar viagens e a criar documentos, planilhas e apresentações quando precisar.",
    icone: Plane,
    filtro: "dia",
    selo: "Dia a dia",
  },
  {
    titulo: "Programação e GitHub",
    descricao:
      "Escreve e revisa código, analisa repositórios e ajuda a evoluir os projetos do Thiago.",
    icone: Code2,
    filtro: "criacao",
    selo: "Código",
  },
  {
    titulo: "Projetos da Balão",
    descricao:
      "Conhece o balao2026 — o site novo da loja em Next.js e TypeScript — e os CRMs e SaaS da Balão.",
    icone: Github,
    filtro: "criacao",
    selo: "GitHub",
  },
];

const FILTROS: { id: Filtro; rotulo: string; icone: LucideIcon }[] = [
  { id: "todas", rotulo: "Tudo", icone: Sparkles },
  { id: "loja", rotulo: "Pela loja", icone: Store },
  { id: "dia", rotulo: "No dia a dia", icone: CalendarDays },
  { id: "criacao", rotulo: "Criação e código", icone: Code2 },
];

function CapacidadesDoMimo() {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const visiveis = filtro === "todas" ? CAPACIDADES : CAPACIDADES.filter((c) => c.filtro === filtro);

  return (
    <section aria-labelledby="titulo-capacidades" className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-red-500">O que eu faço</p>
      <h2
        id="titulo-capacidades"
        className="mt-2 max-w-2xl text-3xl font-bold tracking-tight text-white sm:text-4xl"
      >
        Um agente que já trabalha pela Balão todos os dias
      </h2>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-400">
        Não é uma lista de promessas: é a rotina que o Mimo já acompanha para o Thiago e
        para a loja. Toque em um filtro para ver por área.
      </p>

      <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Filtrar capacidades">
        {FILTROS.map((opcao) => {
          const Icone = opcao.icone;
          const ativo = filtro === opcao.id;
          return (
            <button
              key={opcao.id}
              type="button"
              aria-pressed={ativo}
              onClick={() => setFiltro(opcao.id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 ${
                ativo
                  ? "bg-[#E60012] text-white"
                  : "border border-slate-700 bg-slate-900 text-slate-300 hover:border-red-500/60 hover:text-white"
              }`}
            >
              <Icone className="h-4 w-4" aria-hidden="true" />
              {opcao.rotulo}
            </button>
          );
        })}
      </div>

      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
        {visiveis.map((capacidade) => {
          const Icone = capacidade.icone;
          return (
            <li
              key={capacidade.titulo}
              className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 transition hover:border-red-500/40"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="inline-flex rounded-2xl bg-[#E60012]/15 p-3 text-red-400">
                  <Icone className="h-6 w-6" aria-hidden="true" />
                </span>
                <span className="rounded-full border border-slate-700 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  {capacidade.selo}
                </span>
              </div>
              <h3 className="mt-4 text-lg font-bold text-white">{capacidade.titulo}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{capacidade.descricao}</p>
            </li>
          );
        })}
      </ul>

      <p className="mt-6 flex items-start gap-2 text-sm leading-relaxed text-slate-400">
        <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
        E quando a loja precisa de reparo, upgrade ou montagem sob medida, é a equipe da
        Balão que resolve — eu deixo tudo organizado para o atendimento ser rápido.
      </p>
      <p className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-slate-400">
        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
        <span>
          <span className="font-semibold text-slate-200">Documentos, planilhas e viagens:</span>{" "}
          o Mimo também prepara materiais e roteiros — é só pedir.
        </span>
      </p>
    </section>
  );
}

export default function MimoInterativo() {
  return (
    <>
      <DemonstracaoDoMimo />
      <CapacidadesDoMimo />
    </>
  );
}
