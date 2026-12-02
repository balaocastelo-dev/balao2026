"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, MapPin, MessageCircle, MonitorSmartphone, ShieldCheck, Store, Truck } from "lucide-react";
import { SITE_CONFIG } from "@/lib/config";
import type { CandidatoDoQuiz } from "@/lib/quiz/catalogo";
import {
  PASSOS,
  PERGUNTAS,
  opcoesDaPergunta,
  primeiroNome,
  progresso,
  tituloDaPergunta,
  rotuloDaResposta,
  type IdDaPergunta,
  type RespostasDoQuiz,
  type Uso,
} from "@/lib/quiz/fluxo";
import { linkDoWhatsApp, textoDoWhatsApp } from "@/lib/quiz/mensagem";
import { recomendar } from "@/lib/quiz/recomendar";
import { trackClique, trackWhatsAppClick } from "@/lib/tracking";

const ESPERA_DA_MONTAGEM_MS = 3400;

type Rascunho = Partial<Omit<RespostasDoQuiz, "nome">>;

function respostasCompletas(r: Rascunho, nome: string): RespostasDoQuiz | null {
  if (!r.uso || !r.formato || !r.detalhe || !r.faixa || !r.perifericos || !r.prazo || !r.onde || !r.pagamento) return null;
  return { ...(r as Omit<RespostasDoQuiz, "nome">), nome };
}

export default function QuizDoPc({ candidatos }: { candidatos: CandidatoDoQuiz[] }) {
  const [indice, setIndice] = useState(0);
  const [rascunho, setRascunho] = useState<Rascunho>({});
  const [nome, setNome] = useState("");
  const [fase, setFase] = useState<"fluxo" | "montando" | "resultado">("fluxo");
  const [escolhida, setEscolhida] = useState<string | null>(null);

  useEffect(() => {
    trackClique("quiz_pc_inicio", { page_path: window.location.pathname, source: "quiz_pc", label: "Quiz iniciado" });
  }, []);

  useEffect(() => {
    if (fase !== "montando") return;
    const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = window.setTimeout(() => setFase("resultado"), reduzir ? 400 : ESPERA_DA_MONTAGEM_MS);
    return () => window.clearTimeout(t);
  }, [fase]);

  const passo = PASSOS[indice];
  const completas = respostasCompletas(rascunho, primeiroNome(nome));
  const recomendacao = fase === "resultado" && completas ? recomendar(completas, candidatos) : null;

  useEffect(() => {
    if (fase !== "resultado" || !completas || !recomendacao) return;
    trackClique("quiz_pc_concluido", {
      page_path: window.location.pathname,
      source: "quiz_pc",
      label: recomendacao.titulo,
      uso: completas.uso,
      formato: completas.formato,
      detalhe: completas.detalhe,
      faixa: completas.faixa,
      product_name: recomendacao.produto?.nome,
    });
  }, [fase]); // o resultado nasce uma vez por chegada; refazer zera a fase

  function escolher(id: IdDaPergunta, valor: string) {
    setEscolhida(valor);
    window.setTimeout(() => {
      setRascunho((atual) => {
        const proximo: Rascunho = { ...atual, [id]: valor };
        if (id === "uso" && valor !== atual.uso) delete proximo.detalhe;
        return proximo;
      });
      setEscolhida(null);
      setIndice((i) => Math.min(PASSOS.length - 1, i + 1));
    }, 160);
  }

  function voltar() {
    if (fase !== "fluxo") {
      setFase("fluxo");
      setIndice(PASSOS.length - 1);
      return;
    }
    setEscolhida(null);
    setIndice((i) => Math.max(0, i - 1));
  }

  function verResultado() {
    if (!respostasCompletas(rascunho, primeiroNome(nome))) return;
    setNome((atual) => primeiroNome(atual));
    setFase("montando");
  }

  function refazer() {
    setIndice(0);
    setRascunho({});
    setNome("");
    setEscolhida(null);
    setFase("fluxo");
  }

  const fracao = fase === "fluxo" ? progresso(indice) : 1;
  const numeroDaPergunta =
    passo?.tipo === "pergunta" ? PASSOS.slice(0, indice + 1).filter((p) => p.tipo === "pergunta").length : null;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col px-4 py-6 sm:py-10">
      <div className="mb-4 flex items-center justify-between gap-3">
        {indice > 0 || fase !== "fluxo" ? (
          <button
            type="button"
            onClick={voltar}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-bold text-slate-300 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Voltar
          </button>
        ) : (
          <span />
        )}
        <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
          {fase === "fluxo" && numeroDaPergunta ? `Pergunta ${numeroDaPergunta} de ${PERGUNTAS.length}` : "Quiz da loja"}
        </p>
      </div>

      <div
        className="mb-6 h-2 overflow-hidden rounded-full bg-slate-800"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fracao * 100)}
        aria-label="Progresso do quiz"
      >
        <div className="h-full rounded-full bg-[#E60012] transition-[width] duration-300" style={{ width: `${Math.round(fracao * 100)}%` }} />
      </div>

      {fase === "montando" && <TelaMontando />}
      {fase === "resultado" && completas && recomendacao && (
        <TelaResultado respostas={completas} rec={recomendacao} aoRefazer={refazer} />
      )}
      {fase === "fluxo" && passo?.tipo === "confianca" && (
        <TelaConfianca id={passo.id} aoContinuar={() => setIndice((i) => i + 1)} />
      )}
      {fase === "fluxo" && passo?.tipo === "nome" && <TelaNome nome={nome} aoMudar={setNome} aoSeguir={verResultado} />}
      {fase === "fluxo" && passo?.tipo === "pergunta" && (
        <Pergunta
          id={passo.id}
          uso={rascunho.uso}
          escolhida={escolhida}
          aoEscolher={(valor) => escolher(passo.id, valor)}
        />
      )}
    </div>
  );
}

function Pergunta({
  id,
  uso,
  escolhida,
  aoEscolher,
}: {
  id: IdDaPergunta;
  uso?: Uso;
  escolhida: string | null;
  aoEscolher: (valor: string) => void;
}) {
  const opcoes = opcoesDaPergunta(id, uso);
  return (
    <div>
      {id === "uso" && (
        <div className="mb-6">
          <p className="text-sm font-semibold text-[#E60012]">Balão da Informática Anchieta</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-white sm:text-4xl">Qual PC é ideal pra você?</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Um minuto de perguntas. No final, a loja do Cambuí te chama no WhatsApp com a configuração da sua faixa.
          </p>
        </div>
      )}
    <fieldset>
      <legend className="text-2xl font-black text-white sm:text-3xl">{tituloDaPergunta(id, uso)}</legend>
      <div className="mt-5 grid gap-3">
        {opcoes.map((opcao) => {
          const ativa = escolhida === opcao.valor;
          return (
            <button
              key={opcao.valor}
              type="button"
              onClick={() => aoEscolher(opcao.valor)}
              className={`min-h-16 rounded-2xl border px-4 py-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E60012] ${
                ativa ? "border-[#E60012] bg-[#E60012]/15" : "border-slate-700 bg-[#111827] hover:border-slate-500"
              }`}
            >
              <span className="block text-lg font-bold text-white">{opcao.rotulo}</span>
              {opcao.apoio && <span className="mt-0.5 block text-sm text-slate-400">{opcao.apoio}</span>}
            </button>
          );
        })}
      </div>
    </fieldset>
    </div>
  );
}

function TelaConfianca({ id, aoContinuar }: { id: "loja" | "bancada" | "envio"; aoContinuar: () => void }) {
  const telas = {
    loja: {
      icone: Store,
      titulo: "Loja de verdade, no Cambuí",
      texto: "A Balão da Informática Anchieta é loja física em Campinas, com mais de 25 anos de marca. Você pode ver a máquina na loja antes de fechar.",
      itens: [SITE_CONFIG.address, SITE_CONFIG.openingHoursDisplay, "Nota fiscal na compra"],
    },
    bancada: {
      icone: ShieldCheck,
      titulo: "Montagem e teste na bancada da loja",
      texto: "O PC sob medida sai das peças do estoque, com os cabos organizados. A equipe liga e testa a máquina antes de você pagar. A bancada fica no mesmo endereço do balcão.",
      itens: ["Você vê o computador ligado", "Garantia de loja", "A mesma equipe atende depois"],
    },
    envio: {
      icone: Truck,
      titulo: "Retira no Cambuí ou recebe em casa",
      texto: "Campinas e região combinam a entrega no WhatsApp. Para outra cidade, o frete sai pelo CEP e a loja envia para todo o Brasil. No Google, a loja tem mais de 700 avaliações públicas.",
      itens: ["Retirada no balcão quando o produto está na loja", "10% no Pix ou até 12x sem juros", "Mais de 700 avaliações no Google"],
    },
  } as const;
  const tela = telas[id];
  const Icone = tela.icone;

  return (
    <section>
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E60012]/15 text-[#E60012]">
        <Icone className="h-7 w-7" aria-hidden />
      </div>
      <h2 className="mt-5 text-2xl font-black tracking-tight text-white sm:text-3xl">{tela.titulo}</h2>
      <p className="mt-3 text-base leading-relaxed text-slate-300">{tela.texto}</p>
      <ul className="mt-5 space-y-3">
        {tela.itens.map((item) => (
          <li key={item} className="flex items-start gap-3 text-slate-100">
            <Check className="mt-0.5 h-5 w-5 shrink-0 text-[#E60012]" aria-hidden />
            <span>{item}</span>
          </li>
        ))}
      </ul>
      {id === "loja" && (
        <a href={SITE_CONFIG.mapsUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-slate-300 underline-offset-2 hover:text-white hover:underline">
          <MapPin className="h-4 w-4" aria-hidden />
          Ver a loja no mapa
        </a>
      )}
      <button
        type="button"
        onClick={aoContinuar}
        className="mt-8 flex min-h-14 w-full items-center justify-center rounded-2xl bg-[#E60012] text-lg font-black text-white hover:bg-red-700"
      >
        Continuar
      </button>
    </section>
  );
}

function TelaNome({ nome, aoMudar, aoSeguir }: { nome: string; aoMudar: (v: string) => void; aoSeguir: () => void }) {
  return (
    <section>
      <h2 className="text-2xl font-black tracking-tight text-white sm:text-3xl">Como a gente te chama?</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-300">Só o primeiro nome, se quiser. Sem e-mail e sem telefone — o contato é no WhatsApp, no próximo passo.</p>
      <label className="mt-6 block">
        <span className="text-sm font-bold text-slate-300">Primeiro nome (opcional)</span>
        <input
          value={nome}
          onChange={(e) => aoMudar(e.target.value)}
          autoComplete="given-name"
          maxLength={40}
          enterKeyHint="done"
          className="mt-2 w-full rounded-2xl border border-slate-700 bg-[#0c1220] px-4 py-4 text-lg text-white outline-none focus:border-[#E60012]"
          placeholder="Ex.: Ana"
        />
      </label>
      <button
        type="button"
        onClick={aoSeguir}
        className="mt-6 flex min-h-14 w-full items-center justify-center rounded-2xl bg-[#E60012] text-lg font-black text-white hover:bg-red-700"
      >
        Ver minha configuração
      </button>
      <button type="button" onClick={aoSeguir} className="mt-3 min-h-11 w-full text-sm font-bold text-slate-400 hover:text-white">
        Pular e ver o resultado
      </button>
    </section>
  );
}

function TelaMontando() {
  return (
    <section className="flex flex-col items-center py-16 text-center" aria-live="polite">
      <MonitorSmartphone className="h-12 w-12 text-[#E60012]" aria-hidden />
      <h2 className="mt-6 text-2xl font-black text-white sm:text-3xl">Montando sua configuração ideal…</h2>
      <p className="mt-2 max-w-sm text-sm text-slate-400">Cruzando o uso, o formato e a faixa com o catálogo da loja.</p>
      <div className="mt-8 h-2 w-full max-w-xs overflow-hidden rounded-full bg-slate-800">
        <div className="quiz-barra h-full w-full origin-left bg-[#E60012]" />
      </div>
      <style>{`
        .quiz-barra { animation: quiz-enche ${ESPERA_DA_MONTAGEM_MS}ms linear forwards; transform: scaleX(0); }
        @keyframes quiz-enche { to { transform: scaleX(1); } }
        @media (prefers-reduced-motion: reduce) {
          .quiz-barra { animation: none; transform: scaleX(1); }
        }
      `}</style>
    </section>
  );
}

function TelaResultado({
  respostas,
  rec,
  aoRefazer,
}: {
  respostas: RespostasDoQuiz;
  rec: ReturnType<typeof recomendar>;
  aoRefazer: () => void;
}) {
  const texto = textoDoWhatsApp(respostas, rec);
  const href = linkDoWhatsApp(texto);
  const resumo = [
    rotuloDaResposta(respostas.uso),
    rotuloDaResposta(respostas.formato),
    rotuloDaResposta(respostas.detalhe),
    rotuloDaResposta(respostas.faixa),
    rotuloDaResposta(respostas.onde),
    rotuloDaResposta(respostas.pagamento),
  ];

  return (
    <section>
      <p className="text-sm font-semibold text-[#E60012]">{respostas.nome ? `${respostas.nome}, esta é a indicação` : "Sua configuração"}</p>
      <h2 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl">{rec.titulo}</h2>
      <p className="mt-3 text-sm leading-relaxed text-slate-300">{rec.resumo}</p>

      {rec.produto && (
        <article className="mt-5 overflow-hidden rounded-3xl border border-slate-700 bg-[#111827]">
          <div className="flex gap-4 p-4">
            {rec.produto.imagem ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={rec.produto.imagem}
                alt={rec.produto.nome}
                className="h-24 w-24 shrink-0 rounded-2xl bg-white object-contain"
                onError={(evento) => {
                  evento.currentTarget.style.display = "none";
                }}
              />
            ) : null}
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">No catálogo agora</p>
              {rec.preco && <p className="mt-1 text-2xl font-black text-white">{rec.preco}</p>}
              {rec.produto.parcelas && <p className="text-sm text-slate-400">{rec.produto.parcelas}</p>}
              <Link href={rec.produto.href} className="mt-2 inline-block text-sm font-bold text-[#E60012] hover:underline">
                Ver essa máquina
              </Link>
            </div>
          </div>
        </article>
      )}

      <ul className="mt-4 space-y-1.5">
        {rec.pontos.map((ponto) => (
          <li key={ponto} className="flex gap-2.5 text-sm text-slate-100">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#E60012]" aria-hidden />
            {ponto}
          </li>
        ))}
      </ul>

      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        data-whatsapp-origem="Quiz de PC"
        onClick={() => {
          trackWhatsAppClick({
            page_path: window.location.pathname,
            source: "quiz_pc",
            label: "Falar com um vendedor no WhatsApp",
            product_name: rec.produto?.nome || rec.titulo,
          });
          trackClique("quiz_pc_whatsapp", {
            page_path: window.location.pathname,
            source: "quiz_pc",
            label: "Falar com um vendedor no WhatsApp",
            product_name: rec.produto?.nome || rec.titulo,
          });
        }}
        className="mt-6 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-4 text-center text-lg font-black text-white hover:bg-[#128C7E]"
      >
        <MessageCircle className="h-5 w-5 shrink-0" aria-hidden />
        Falar com um vendedor no WhatsApp
      </a>
      <div className="mt-4 flex flex-wrap gap-2">
        {resumo.map((item) => (
          <span key={item} className="rounded-full border border-slate-700 bg-[#111827] px-3 py-1.5 text-xs font-semibold text-slate-200">
            {item}
          </span>
        ))}
      </div>
      <p className="mt-3 text-center text-xs leading-relaxed text-slate-400">
        A mensagem já vai com as suas respostas{rec.preco ? " e o preço do site" : ""}. WhatsApp {SITE_CONFIG.whatsapp.display}.
      </p>
      <button type="button" onClick={aoRefazer} className="mt-4 min-h-11 w-full text-sm font-bold text-slate-400 hover:text-white">
        Refazer o quiz
      </button>
    </section>
  );
}
