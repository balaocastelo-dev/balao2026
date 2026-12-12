"use client";

import { useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowUpRight, Instagram, MessageCircle, Play, Youtube } from "lucide-react";

import {
  ENDERECO,
  CEP,
  CNPJ,
  GOOGLE_AVALIACOES,
  HORARIO,
  INSTAGRAM,
  INSTAGRAM_NOME,
  linkDoModelo,
  linkDoSetup,
  LOJA,
  MIDIA,
  MODELOS,
  PARCELA_FORMATADA,
  PARCELAS,
  PRECO_A_VISTA_FORMATADO,
  reais,
  TELEFONE_LOJA,
  TELEFONE_WHATSAPP,
  TEMPO_DE_CASA,
  VIDEOS_DIR,
  WHATSAPP,
  YOUTUBE,
  YOUTUBE_NOME,
  type ModeloPronto,
} from "./dados";
import estilos from "./kit-gamer.module.css";

const CTA =
  "inline-flex min-h-14 w-full items-center justify-center gap-2 bg-[#00E5FF] px-6 py-4 text-center text-base font-black text-[#041016] transition hover:bg-white hover:shadow-[0_0_32px_rgba(0,229,255,0.45)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF2BD6] sm:w-auto";

const MINI =
  "mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 bg-[#00E5FF] px-3 py-3 text-center text-sm font-black text-[#041016] transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF2BD6]";

const ENTREGA = [
  "Pronta entrega em estoque",
  "Retire hoje na loja — Av. Anchieta, 789, Cambuí",
  "Entrega no mesmo dia em Campinas e região — pague na entrega",
];

const PECAS = [
  {
    indice: "01",
    cor: "#00E5FF",
    brilho: "0 22px 50px -24px rgba(0,229,255,0.9)",
    titulo: "PC Gamer com Gabinete Aquário",
    texto:
      "Intel Core i5, 8GB de memória RAM, SSD 240GB, fonte 500W e gabinete aquário com vidro lateral e frontal. Windows 11 e Office 2021 Pro na versão trial.",
  },
  {
    indice: "02",
    cor: "#FF2BD6",
    brilho: "0 22px 50px -24px rgba(255,43,214,0.85)",
    titulo: "Monitor de 21\"",
    texto: "Monitor de 21 polegadas, incluso no kit, para ligar junto com o PC no dia da retirada.",
  },
  {
    indice: "03",
    cor: "#C084FC",
    brilho: "0 22px 50px -24px rgba(192,132,252,0.85)",
    titulo: "Kit Teclado e Mouse Gamer",
    texto: "Teclado e mouse gamer para usar no mesmo setup, sem comprar peça separada.",
  },
] as const;

const FICHA: [string, string][] = [
  ["Processador", "Intel Core i5"],
  ["Memória", "8GB de RAM"],
  ["Armazenamento", "SSD 240GB"],
  ["Fonte", "500W"],
  ["Gabinete", "Aquário, com vidro lateral e frontal"],
  ["Sistema", "Windows 11 e Office 2021 Pro (versão trial)"],
  ["Monitor", "21 polegadas"],
  ["Periféricos", "Kit teclado e mouse gamer"],
];

const VIDEOS = [
  {
    id: "enzo",
    src: `${VIDEOS_DIR}/enzo.mp4`,
    poster: `${VIDEOS_DIR}/enzo-poster.jpg`,
    titulo: "Enzo (filho do Thiago) — Vou comprar meu PC Gamer!",
    legenda: "Vídeo real gravado na loja",
  },
  {
    id: "cliente",
    src: `${VIDEOS_DIR}/cliente.mp4`,
    poster: `${VIDEOS_DIR}/cliente-poster.jpg`,
    titulo: "Cliente satisfeito na loja",
    legenda: "Quem compra no Balão volta mais vezes",
  },
  {
    id: "tour",
    src: `${VIDEOS_DIR}/tour.mp4`,
    poster: `${VIDEOS_DIR}/tour-poster.jpg`,
    titulo: "Tour pela loja no Cambuí",
    legenda: "Av. Anchieta, 789 — loja física em Campinas",
  },
  {
    id: "vitrine",
    src: `${VIDEOS_DIR}/vitrine.mp4`,
    poster: `${VIDEOS_DIR}/vitrine-poster.jpg`,
    titulo: "PCs Gamer reais em estoque",
    legenda: "Gabinetes com vidro e RGB prontos pra retirada hoje",
  },
] as const;

const REDES = [
  { nome: "Instagram", conta: INSTAGRAM_NOME, href: INSTAGRAM, icone: Instagram },
  { nome: "YouTube", conta: YOUTUBE_NOME, href: YOUTUBE, icone: Youtube },
  { nome: "Avaliações no Google", conta: "Ver no Google", href: GOOGLE_AVALIACOES, icone: ArrowUpRight },
] as const;

function BotaoWhats({ children, className }: { children: ReactNode; className: string }) {
  return (
    <a
      href={WHATSAPP}
      target="_blank"
      rel="noopener noreferrer"
      data-whatsapp-origem="Kit Gamer Completo"
      data-conversion-product="Kit Gamer Completo"
      className={className}
    >
      <MessageCircle className="h-5 w-5 shrink-0" aria-hidden />
      {children}
    </a>
  );
}

function FotoDoHero() {
  const quadro = useRef<HTMLDivElement>(null);
  const parado = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: quadro,
    offset: ["start start", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], [0, -28]);

  return (
    <figure ref={quadro} className="relative">
      <motion.div style={parado ? undefined : { y }}>
        <Image
          src={`${MIDIA}/hero.webp`}
          alt="Kit Gamer Completo na bancada: PC com gabinete aquário, monitor de 21 polegadas, teclado e mouse gamer"
          width={1280}
          height={720}
          priority
          sizes="(min-width: 1024px) 58vw, 100vw"
          className="h-auto w-full shadow-[0_30px_80px_-28px_rgba(0,0,0,0.85)]"
        />
      </motion.div>
      <figcaption className="mt-3 text-sm font-bold text-[#C5CEDB]">
        PC com gabinete aquário, monitor de 21&quot; e kit teclado e mouse.
      </figcaption>
    </figure>
  );
}

function Revela({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const parado = useReducedMotion();
  return (
    <motion.div
      className={`${estilos.revelar} ${className ?? ""}`}
      initial={parado ? false : { opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -40px 0px" }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

function PecaDoKit({
  item,
}: {
  item: (typeof PECAS)[number];
}) {
  const parado = useReducedMotion();
  return (
    <motion.article
      className={`${estilos.peca} border-t-2 pt-6`}
      style={{ borderColor: item.cor }}
      whileHover={parado ? undefined : { y: -4, boxShadow: item.brilho }}
      transition={{ type: "spring", stiffness: 320, damping: 24 }}
    >
      <p className="text-4xl font-black leading-none" style={{ color: item.cor }}>
        {item.indice}
      </p>
      <h3 className="mt-4 text-xl font-black leading-tight text-white">{item.titulo}</h3>
      <p className="mt-3 text-sm leading-relaxed text-[#D5DDE8] sm:text-base">{item.texto}</p>
    </motion.article>
  );
}

function LinhaDaFicha({ rotulo, valor }: { rotulo: string; valor: string }) {
  const parado = useReducedMotion();
  return (
    <motion.div
      className="border-b border-white/10 py-4"
      whileHover={parado ? undefined : { boxShadow: "0 0 28px rgba(0,229,255,0.22)" }}
    >
      <dt className="text-xs font-black uppercase tracking-[0.18em] text-[#9FB0C6]">{rotulo}</dt>
      <dd className="mt-1 text-lg font-black text-white">{valor}</dd>
    </motion.div>
  );
}

function Provas() {
  const trilho = useRef<HTMLDivElement>(null);
  const refs = useRef(new Map<string, HTMLVideoElement>());
  const [ativo, setAtivo] = useState<string | null>(null);
  const parado = useReducedMotion();

  function registrar(id: string, el: HTMLVideoElement | null) {
    if (el) refs.current.set(id, el);
    else refs.current.delete(id);
  }

  function reproduzir(id: string) {
    for (const [chave, el] of refs.current) {
      if (chave !== id) el.pause();
    }
    const video = refs.current.get(id);
    if (!video) return;
    setAtivo(id);
    video.muted = false;
    const promessa = video.play();
    if (promessa) {
      promessa.catch(() => setAtivo((atual) => (atual === id ? null : atual)));
    }
  }

  function rolar(direcao: number) {
    const el = trilho.current;
    if (!el) return;
    const card = el.querySelector("article");
    const passo = card ? card.getBoundingClientRect().width + 16 : el.clientWidth * 0.8;
    el.scrollBy({ left: direcao * passo, behavior: parado ? "auto" : "smooth" });
  }

  return (
    <div>
      <div
        ref={trilho}
        className={`${estilos.trilho} flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-4 lg:gap-5 lg:overflow-visible lg:pb-0`}
      >
        {VIDEOS.map((item) => {
          const tocando = ativo === item.id;
          return (
            <article key={item.id} className="w-[78%] shrink-0 snap-center lg:w-auto lg:min-w-0">
              <div className="relative aspect-[9/16] overflow-hidden bg-black ring-1 ring-white/15">
                <video
                  ref={(el) => registrar(item.id, el)}
                  src={item.src}
                  poster={item.poster}
                  playsInline
                  controls={tocando}
                  preload="none"
                  onEnded={() => setAtivo((atual) => (atual === item.id ? null : atual))}
                  className="h-full w-full object-cover"
                />
                {tocando ? null : (
                  <button
                    type="button"
                    onClick={() => reproduzir(item.id)}
                    className="absolute inset-0 flex items-center justify-center bg-black/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
                    aria-label={`Reproduzir: ${item.titulo}. O áudio entra ao dar play.`}
                  >
                    <span
                      className={`${estilos.play} flex h-16 w-16 items-center justify-center rounded-full bg-[#00E5FF] text-[#041016]`}
                    >
                      <Play className="ml-1 h-7 w-7" fill="currentColor" aria-hidden />
                    </span>
                  </button>
                )}
              </div>
              <p className="mt-4 text-xs font-black uppercase tracking-[0.16em] text-[#00E5FF]">{item.legenda}</p>
              <h3 className="mt-2 text-lg font-black leading-snug text-white">{item.titulo}</h3>
              <BotaoWhats className={MINI}>
                Quero um PC assim no WhatsApp
              </BotaoWhats>
            </article>
          );
        })}
      </div>

      <div className="mt-4 flex gap-3 lg:hidden">
        <button
          type="button"
          onClick={() => rolar(-1)}
          className="min-h-11 flex-1 border border-white/20 text-sm font-bold text-white"
        >
          Anterior
        </button>
        <button
          type="button"
          onClick={() => rolar(1)}
          className="min-h-11 flex-1 border border-white/20 text-sm font-bold text-white"
        >
          Próximo
        </button>
      </div>
    </div>
  );
}

const WHATS_VERDE =
  "mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 bg-[#25D366] px-4 py-3 text-center text-sm font-black text-[#04210f] transition hover:bg-[#1ebe5a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]";

const ABAS = [
  { id: "todos", rotulo: "Todos (8)" },
  { id: "gamer", rotulo: "PCs Gamer (6)" },
  { id: "office", rotulo: "PCs Office Completos (2)" },
] as const;

function CartaoModelo({ modelo }: { modelo: ModeloPronto }) {
  const cor = modelo.grupo === "gamer" ? "#00E5FF" : "#FF2BD6";
  return (
    <article className="flex h-full flex-col border-t-2 pt-5" style={{ borderColor: cor }}>
      <p className="text-[11px] font-black uppercase tracking-[0.14em]" style={{ color: cor }}>
        PRONTA ENTREGA HOJE • REVISADO COM GARANTIA
      </p>
      <h3 className="mt-3 text-2xl font-black leading-tight text-white">{modelo.nome}</h3>
      <ul className="mt-4 space-y-1.5">
        {modelo.specs.map((spec) => (
          <li key={spec} className="text-sm font-bold leading-snug text-[#D5DDE8]">
            {spec}
          </li>
        ))}
      </ul>
      {modelo.nota ? <p className="mt-4 text-sm font-bold leading-relaxed text-white">{modelo.nota}</p> : null}
      <p className="mt-5 text-3xl font-black leading-none tracking-tight text-white">{reais(modelo.aVista)}</p>
      <p className="mt-2 text-sm font-bold text-[#E7EDF5]">à vista ou 12x de {reais(modelo.parcela)} sem juros</p>
      {modelo.setup ? (
        <div className="mt-4 border-l-2 border-[#C084FC] pl-3">
          <p className="text-xs font-black uppercase tracking-[0.14em] text-[#C084FC]">+ Deixe seu Setup Completo</p>
          <p className="mt-1 text-sm font-bold leading-relaxed text-[#E7EDF5]">
            +{reais(modelo.setup.valor)} com 1 ano de garantia: {modelo.setup.itens}.
          </p>
          <a
            href={linkDoSetup(modelo)}
            target="_blank"
            rel="noopener noreferrer"
            data-whatsapp-origem="Kit Gamer Completo"
            data-conversion-product={`${modelo.nome} com setup`}
            className="mt-2 inline-flex text-sm font-black text-[#25D366] underline decoration-[#25D366]/50 underline-offset-2"
          >
            Pedir com o setup no WhatsApp
          </a>
        </div>
      ) : null}
      <a
        href={linkDoModelo(modelo.nome, modelo.aVista, modelo.parcela)}
        target="_blank"
        rel="noopener noreferrer"
        data-whatsapp-origem="Kit Gamer Completo"
        data-conversion-product={modelo.nome}
        aria-label={`Quero o ${modelo.nome} por ${reais(modelo.aVista)} no WhatsApp`}
        className={WHATS_VERDE}
      >
        <MessageCircle className="h-5 w-5 shrink-0" aria-hidden />
        Quero este no WhatsApp
      </a>
    </article>
  );
}

function VitrineProntaEntrega() {
  const [filtro, setFiltro] = useState<(typeof ABAS)[number]["id"]>("todos");
  const lista = MODELOS.filter((modelo) => filtro === "todos" || modelo.grupo === filtro);
  const gamer = lista.filter((modelo) => modelo.grupo === "gamer");
  const office = lista.filter((modelo) => modelo.grupo === "office");

  return (
    <section className="border-t border-white/10" aria-labelledby="titulo-modelos" id="modelos">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
        <h2 id="titulo-modelos" className="text-2xl font-black tracking-tight sm:text-4xl">
          Modelos Exatos à Pronta Entrega Hoje
        </h2>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-[#D5DDE8]">
          O anúncio do topo é o Kit Gamer Completo (PC, monitor de 21&quot; e teclado e mouse) por {PRECO_A_VISTA_FORMATADO}.
          Aqui estão as máquinas montadas na loja, cada uma com o preço dela.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row" role="tablist" aria-label="Filtrar modelos">
          {ABAS.map((aba) => {
            const ativa = filtro === aba.id;
            return (
              <button
                key={aba.id}
                type="button"
                role="tab"
                aria-selected={ativa}
                onClick={() => setFiltro(aba.id)}
                className={`min-h-11 px-4 text-sm font-black ${
                  ativa ? "bg-[#00E5FF] text-[#041016]" : "border border-white/20 text-white"
                }`}
              >
                {aba.rotulo}
              </button>
            );
          })}
        </div>

        {gamer.length > 0 ? (
          <div className="mt-10" id="pcs-gamer">
            <h3 className="text-lg font-black text-white">PCs Gamer ({gamer.length})</h3>
            <p className="mt-2 max-w-3xl text-sm font-bold leading-relaxed text-[#C5CEDB]">
              Gabinete aquário preto com vidro e fans RGB. Windows 11 Trial e Office 2019 Trial. O preço é do desktop.
              O setup completo é opcional.
            </p>
            <div className="mt-8 grid gap-10 lg:grid-cols-3 lg:gap-8">
              {gamer.map((modelo) => (
                <CartaoModelo key={modelo.id} modelo={modelo} />
              ))}
            </div>
          </div>
        ) : null}

        {office.length > 0 ? (
          <div className="mt-14" id="pcs-office">
            <h3 className="text-lg font-black text-white">PCs Office Completos ({office.length})</h3>
            <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:gap-8">
              {office.map((modelo) => (
                <CartaoModelo key={modelo.id} modelo={modelo} />
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export default function KitGamerLanding() {
  return (
    <div className="bg-[#05060c] pb-28 text-white antialiased md:pb-0">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <p className="min-w-0 text-[13px] font-black leading-tight sm:text-base">{LOJA}</p>
          <p className="shrink-0 whitespace-nowrap text-[13px] font-bold text-white sm:text-sm">{TELEFONE_WHATSAPP}</p>
        </div>
      </header>

      <section className="relative" aria-labelledby="titulo-kit">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
          <div className={`${estilos.orbe} absolute -left-16 top-8 h-72 w-72 rounded-full bg-[#00E5FF]/30 blur-3xl`} />
          <div
            className={`${estilos.orbe} absolute bottom-0 left-1/4 h-64 w-64 rounded-full bg-[#FF2BD6]/25 blur-3xl`}
            style={{ animationDelay: "-3.2s" }}
          />
        </div>

        <div className="relative mx-auto grid max-w-7xl gap-6 px-4 py-5 sm:gap-8 sm:px-6 sm:py-12 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:grid-rows-[auto_auto] lg:items-center lg:gap-x-12 lg:gap-y-6 lg:px-8 lg:py-14">
          <div className="lg:col-start-1 lg:row-start-1">
            <p className="text-xs font-black uppercase tracking-[0.22em] text-[#00E5FF]">
              Em estoque · Pronta entrega
            </p>
            <h1
              id="titulo-kit"
              className="mt-3 text-[2.7rem] font-black leading-[0.92] tracking-tight sm:text-6xl lg:text-7xl"
            >
              <span className={estilos.palavra}>Kit</span>
              <span className={estilos.palavra}>Gamer</span>
              <span className={`${estilos.palavra} text-[#00E5FF]`}>Completo</span>
            </h1>
            <p className="mt-4 max-w-xl text-base font-bold leading-relaxed text-[#D5DDE8] sm:text-lg">
              PC com gabinete aquário, monitor de 21&quot; e kit teclado e mouse. Na {LOJA}, para sair com ele hoje.
            </p>

            <div className="mt-6" id="preco">
              <p className="text-xs font-black uppercase tracking-[0.22em] text-[#FF2BD6]">À vista com desconto</p>
              <p className="mt-1 whitespace-nowrap text-[2.6rem] font-black leading-none tracking-tight sm:text-6xl lg:text-7xl">
                <span className="sr-only">Preço à vista com desconto: </span>
                {PRECO_A_VISTA_FORMATADO}
              </p>
              <span className="mt-3 block h-1 w-24 bg-[#FF2BD6]" aria-hidden />
              <p className="mt-3 text-base font-bold text-white sm:text-lg">
                ou {PARCELAS}x de {PARCELA_FORMATADA} sem juros
              </p>
            </div>

            <BotaoWhats className={`${CTA} mt-6`}>
              Quero garantir o meu hoje
              <ArrowUpRight className="h-5 w-5 shrink-0" aria-hidden />
            </BotaoWhats>
            <p className="mt-3 text-sm font-bold text-[#C5CEDB]">
              Abre o WhatsApp {TELEFONE_WHATSAPP}
            </p>
          </div>

          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <FotoDoHero />
          </div>

          <ul className="space-y-2.5 lg:col-start-1 lg:row-start-2">
            {ENTREGA.map((linha) => (
              <li key={linha} className="flex gap-3 text-sm font-bold leading-snug text-[#E7EDF5] sm:text-base">
                <span className="mt-1.5 h-2 w-2 shrink-0 bg-[#00E5FF]" aria-hidden />
                {linha}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-white/10" aria-labelledby="titulo-kit-itens">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <Revela>
            <h2 id="titulo-kit-itens" className="text-2xl font-black tracking-tight sm:text-4xl">
              O que vem no kit
            </h2>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#D5DDE8]">
              Três peças, um preço. Nada além do que está escrito aqui.
            </p>
          </Revela>
          <div className="mt-10 grid gap-10 lg:grid-cols-3 lg:gap-8">
            {PECAS.map((item) => (
              <PecaDoKit key={item.indice} item={item} />
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-white/10" aria-labelledby="titulo-ficha" id="ficha">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <Revela>
            <h2 id="titulo-ficha" className="text-2xl font-black tracking-tight sm:text-4xl">
              Ficha do kit
            </h2>
          </Revela>
          <dl className="mt-8 grid sm:grid-cols-2 sm:gap-x-12">
            {FICHA.map(([rotulo, valor]) => (
              <LinhaDaFicha key={rotulo} rotulo={rotulo} valor={valor} />
            ))}
          </dl>
          <p className="mt-6 max-w-3xl border-l-2 border-[#FF2BD6] pl-4 text-base font-bold leading-relaxed text-white">
            Windows 11 e Office 2021 Pro (versão trial). Não é licença definitiva.
          </p>
          <BotaoWhats className={`${CTA} mt-8`}>
            Reservar este kit no WhatsApp
            <ArrowUpRight className="h-5 w-5 shrink-0" aria-hidden />
          </BotaoWhats>
        </div>
      </section>

      <section className="border-t border-[#00E5FF]/40 bg-[#080a12]" aria-labelledby="titulo-preco">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-12 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div>
            <h2 id="titulo-preco" className="text-2xl font-black tracking-tight sm:text-3xl">
              {PRECO_A_VISTA_FORMATADO} à vista com desconto
            </h2>
            <p className="mt-2 text-base font-bold text-[#D5DDE8] sm:text-lg">
              ou {PARCELAS}x de {PARCELA_FORMATADA} sem juros. Pronta entrega em estoque.
            </p>
          </div>
          <BotaoWhats className={CTA}>
            Garantir por {PRECO_A_VISTA_FORMATADO}
            <ArrowUpRight className="h-5 w-5 shrink-0" aria-hidden />
          </BotaoWhats>
        </div>
      </section>

      <VitrineProntaEntrega />

      <section className="border-t border-white/10" aria-labelledby="titulo-videos" id="videos">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <Revela>
            <h2 id="titulo-videos" className="text-2xl font-black tracking-tight sm:text-4xl">
              Loja Real em Campinas — Veja Nossos Vídeos
            </h2>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#D5DDE8]">
              Gravados na loja da Anchieta. No celular, deslize para o lado.
            </p>
          </Revela>
          <div className="mt-8">
            <Provas />
          </div>

          <div className="mt-12">
            <h3 className="text-lg font-black sm:text-xl">Siga e confira nossas redes oficiais</h3>
            <ul className="mt-4 flex flex-col divide-y divide-white/10 border-y border-white/10 sm:flex-row sm:divide-x sm:divide-y-0">
              {REDES.map(({ nome, conta, href, icone: Icone }) => (
                <li key={nome} className="min-w-0 flex-1">
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-14 items-center justify-between gap-3 px-1 py-3 text-left transition hover:text-[#00E5FF] sm:justify-center sm:px-4"
                  >
                    <span>
                      <span className="block text-sm font-black text-white">{nome}</span>
                      <span className="block text-sm font-bold text-[#C5CEDB]">{conta}</span>
                    </span>
                    <Icone className="h-5 w-5 shrink-0 text-[#00E5FF]" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-10 border-t border-[#00E5FF]/40 pt-8">
            <p className="text-xl font-black sm:text-2xl">Viu a loja. Agora garante o kit.</p>
            <p className="mt-2 text-base font-bold text-[#D5DDE8]">
              {PRECO_A_VISTA_FORMATADO} à vista com desconto ou {PARCELAS}x de {PARCELA_FORMATADA} sem juros.
            </p>
            <BotaoWhats className={`${CTA} mt-6`}>
              Chamar no WhatsApp e reservar
              <ArrowUpRight className="h-5 w-5 shrink-0" aria-hidden />
            </BotaoWhats>
          </div>
        </div>
      </section>

      <section className="border-t border-white/10" aria-labelledby="titulo-loja" id="loja">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <h2 id="titulo-loja" className="text-2xl font-black tracking-tight sm:text-4xl">
            {LOJA}
          </h2>
          <p className="mt-3 text-base font-bold text-[#D5DDE8]">{TEMPO_DE_CASA}.</p>
          <address className="mt-6 space-y-2 text-base font-bold not-italic text-white">
            <p>{ENDERECO}</p>
            <p>CEP {CEP}</p>
            <p>Telefone {TELEFONE_LOJA}</p>
            <p>WhatsApp {TELEFONE_WHATSAPP}</p>
            <p className="text-[#C5CEDB]">{HORARIO}</p>
            <p className="text-sm text-[#C5CEDB]">CNPJ {CNPJ}</p>
          </address>
          <ul className="mt-6 space-y-2">
            {ENTREGA.map((linha) => (
              <li key={linha} className="text-base font-bold text-white">
                {linha}
              </li>
            ))}
          </ul>
          <BotaoWhats className={`${CTA} mt-8`}>
            Quero retirar hoje
            <ArrowUpRight className="h-5 w-5 shrink-0" aria-hidden />
          </BotaoWhats>
        </div>
      </section>

      <div
        className="fixed inset-x-0 bottom-0 z-50 border-t border-[#00E5FF]/50 bg-[#05060c]/95 px-3 pt-3 backdrop-blur-md md:hidden"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        <BotaoWhats className={`${estilos.pulso} ${CTA}`}>
          Garantir o meu hoje · {PRECO_A_VISTA_FORMATADO}
        </BotaoWhats>
      </div>
    </div>
  );
}
