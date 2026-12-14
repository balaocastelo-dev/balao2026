"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { MessageCircle, Play } from "lucide-react";

import {
  ENDERECO,
  INSTAGRAM,
  INSTAGRAM_NOME,
  linkDoModelo,
  linkDoSetup,
  LOJA,
  MODELOS,
  PARCELAS,
  PRECO_A_VISTA,
  TELEFONE_LOJA,
  TELEFONE_WHATSAPP,
  VALOR_DA_PARCELA,
  VIDEOS_DIR,
  WHATSAPP,
  YOUTUBE,
  YOUTUBE_NOME,
  type ModeloPronto,
} from "./dados";
import estilos from "./kit-gamer.module.css";

const HERO = "/images/kit-gamer/real/hero.jpg";

const NAV = [
  { href: "#gamer", rotulo: "PCs Gamer" },
  { href: "#office", rotulo: "Office" },
  { href: "#videos", rotulo: "Vídeos" },
  { href: "#loja", rotulo: "Loja" },
] as const;

const CHIPS = [
  "Intel i5 • 8GB • SSD 240GB",
  "Gabinete Aquário RGB",
  "Produto revisado • Garantia de 1 ano",
] as const;

const VIDEOS = [
  {
    id: "enzo",
    src: `${VIDEOS_DIR}/enzo.mp4`,
    poster: `${VIDEOS_DIR}/enzo-poster.jpg`,
    titulo: "Enzo",
    fala: "Enzo na loja, vídeo real",
  },
  {
    id: "cliente",
    src: `${VIDEOS_DIR}/cliente.mp4`,
    poster: `${VIDEOS_DIR}/cliente-poster.jpg`,
    titulo: "Cliente",
    fala: "Cliente na loja, vídeo real",
  },
  {
    id: "tour",
    src: `${VIDEOS_DIR}/tour.mp4`,
    poster: `${VIDEOS_DIR}/tour-poster.jpg`,
    titulo: "Tour da loja",
    fala: "Tour pelo Balão no Cambuí, vídeo real",
  },
  {
    id: "vitrine",
    src: `${VIDEOS_DIR}/vitrine.mp4`,
    poster: `${VIDEOS_DIR}/vitrine-poster.jpg`,
    titulo: "Vitrine",
    fala: "PCs gamer na vitrine da loja, vídeo real",
  },
] as const;

type Filtro = "todos" | "gamer" | "office";

const VERDE =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 text-sm font-bold text-[#04210f] shadow-[0_10px_24px_-14px_rgba(22,163,74,0.95)] transition hover:bg-[#1ebe5a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]";

function precoCheio(valor: number) {
  const numero = valor.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
  return `R$ ${numero}`;
}

function pecasVisiveis(modelo: ModeloPronto) {
  return modelo.specs.filter(
    (spec) => !spec.startsWith("Gabinete") && !spec.startsWith("Windows") && !spec.startsWith("Fonte"),
  );
}

function BotaoWhats({
  children,
  href,
  produto,
  className,
  ariaLabel,
}: {
  children: ReactNode;
  href: string;
  produto: string;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-whatsapp-origem="Kit Gamer Completo"
      data-conversion-product={produto}
      aria-label={ariaLabel}
      className={className ?? VERDE}
    >
      <MessageCircle className="h-5 w-5 shrink-0" aria-hidden />
      {children}
    </a>
  );
}

function Menu({ className }: { className: string }) {
  return (
    <nav className={className} aria-label="Seções da página">
      {NAV.map((item) => (
        <a
          key={item.href}
          href={item.href}
          className="whitespace-nowrap text-[#475569] transition hover:text-[#0F172A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C3AED]"
        >
          {item.rotulo}
        </a>
      ))}
    </nav>
  );
}

function VideosReais() {
  const refs = useRef(new Map<string, HTMLVideoElement>());
  const [ativo, setAtivo] = useState<string | null>(null);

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

  return (
    <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
      {VIDEOS.map((item) => {
        const tocando = ativo === item.id;
        return (
          <article key={item.id} className="min-w-0">
            <div className="relative aspect-[9/16] overflow-hidden rounded-2xl bg-[#F8FAFC] ring-1 ring-slate-200">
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
                  className="absolute inset-0 flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#06B6D4]"
                  aria-label={`Reproduzir: ${item.fala}. O áudio entra ao dar play.`}
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#0F172A] shadow-[0_10px_30px_-12px_rgba(15,23,42,0.45)] ring-2 ring-[#06B6D4]/30">
                    <Play className="ml-0.5 h-6 w-6" fill="currentColor" aria-hidden />
                  </span>
                </button>
              )}
            </div>
            <h3 className="mt-2.5 text-sm font-semibold leading-snug text-[#0F172A]">{item.titulo}</h3>
          </article>
        );
      })}
    </div>
  );
}

function CartaoModelo({ modelo }: { modelo: ModeloPronto }) {
  const [fotoAtiva, setFotoAtiva] = useState(0);
  const foto = modelo.fotos[fotoAtiva] ?? modelo.fotos[0];
  const oferta = modelo.id === "zyon";
  const sistema = modelo.specs.find((spec) => spec.startsWith("Windows"));
  const resumo = pecasVisiveis(modelo).slice(0, 4).join(" · ");

  return (
    <article
      className={`flex h-full flex-col overflow-hidden rounded-2xl bg-white ${
        oferta
          ? "shadow-[0_18px_40px_-28px_rgba(124,58,237,0.65)] ring-2 ring-[#7C3AED]/30"
          : "shadow-sm ring-1 ring-slate-200"
      }`}
    >
      <div className="relative aspect-square bg-[#F8FAFC]">
        <Image
          src={foto}
          alt={`${modelo.nome} na loja Balão da Informática`}
          fill
          sizes="(min-width: 1024px) 280px, (min-width: 640px) 45vw, 92vw"
          className="object-cover"
        />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {oferta ? (
            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#7C3AED] shadow-sm whitespace-nowrap">
              OFERTA
            </span>
          ) : null}
          <span className="rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#0F172A] shadow-sm whitespace-nowrap">
            {modelo.grupo === "gamer" ? "Gamer" : "Office"}
          </span>
        </div>
      </div>

      {modelo.fotos.length > 1 ? (
        <div
          className="flex gap-2 overflow-x-auto px-4 pt-3"
          role="group"
          aria-label={`Fotos reais do ${modelo.nome}`}
        >
          {modelo.fotos.map((src, indice) => (
            <button
              key={src}
              type="button"
              onClick={() => setFotoAtiva(indice)}
              aria-label={`Ver foto ${indice + 1} de ${modelo.fotos.length} do ${modelo.nome}`}
              aria-pressed={indice === fotoAtiva}
              className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C3AED] ${
                indice === fotoAtiva ? "ring-2 ring-[#7C3AED]" : "opacity-70 ring-1 ring-slate-200 hover:opacity-100"
              }`}
            >
              <Image src={src} alt="" fill sizes="56px" className="object-cover" />
            </button>
          ))}
          <span className="self-center whitespace-nowrap text-[11px] font-semibold text-[#64748B]">
            {modelo.fotos.length} fotos reais
          </span>
        </div>
      ) : null}

      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-base font-bold leading-tight text-[#0F172A]">{modelo.nome}</h3>
        <p className="mt-2 text-sm leading-relaxed text-[#475569]" title={modelo.specs.join(" · ")}>
          {resumo}
        </p>
        {sistema ? <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">{sistema}</p> : null}
        {modelo.setup ? (
          <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]" title={modelo.setup.itens}>
            Setup opcional{" "}
            <a
              href={linkDoSetup(modelo)}
              target="_blank"
              rel="noopener noreferrer"
              data-whatsapp-origem="Kit Gamer Completo"
              data-conversion-product={`${modelo.nome} com setup`}
              className="font-semibold text-[#6D28D9] underline-offset-2 hover:underline"
            >
              +{precoCheio(modelo.setup.valor)}
            </a>
          </p>
        ) : null}
        {modelo.nota ? <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">{modelo.nota}</p> : null}

        <div className="mt-auto pt-4">
          <p className="text-2xl font-black leading-none tracking-tight text-[#0F172A]">
            {precoCheio(modelo.aVista)}
            <span className="ml-1.5 text-sm font-semibold text-[#475569]">à vista</span>
          </p>
          <p className="mt-1.5 text-sm font-semibold text-[#6D28D9]">
            12x de {precoCheio(modelo.parcela)}
          </p>
          <BotaoWhats
            href={linkDoModelo(modelo.nome, modelo.aVista, modelo.parcela)}
            produto={modelo.nome}
            ariaLabel={`Quero o ${modelo.nome} por ${precoCheio(modelo.aVista)} no WhatsApp`}
            className={`${VERDE} mt-3 w-full`}
          >
            WhatsApp
          </BotaoWhats>
        </div>
      </div>
    </article>
  );
}

function Vitrine() {
  const [filtro, setFiltro] = useState<Filtro>("todos");

  useEffect(() => {
    function ler() {
      const hash = window.location.hash;
      if (hash === "#gamer" || hash === "#office") setFiltro(hash.slice(1) as Filtro);
      else if (hash === "#modelos") setFiltro("todos");
    }
    ler();
    window.addEventListener("hashchange", ler);
    return () => window.removeEventListener("hashchange", ler);
  }, []);

  function escolher(id: Filtro) {
    setFiltro(id);
    const hash = id === "todos" ? "#modelos" : `#${id}`;
    if (window.location.hash !== hash) history.replaceState(null, "", hash);
  }

  const lista = MODELOS.filter((modelo) => filtro === "todos" || modelo.grupo === filtro);
  const nGamer = MODELOS.filter((modelo) => modelo.grupo === "gamer").length;
  const nOffice = MODELOS.filter((modelo) => modelo.grupo === "office").length;
  const abas: { id: Filtro; rotulo: string }[] = [
    { id: "todos", rotulo: `Todos (${MODELOS.length})` },
    { id: "gamer", rotulo: `PCs Gamer (${nGamer})` },
    { id: "office", rotulo: `Office (${nOffice})` },
  ];

  return (
    <section id="modelos" className="scroll-mt-36 bg-[#F8FAFC]" aria-labelledby="titulo-modelos">
      <div id="gamer" className="scroll-mt-36" />
      <div id="office" className="scroll-mt-36" />
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 id="titulo-modelos" className="text-3xl font-black tracking-tight text-[#0F172A] sm:text-4xl">
              Modelos à pronta entrega
            </h2>
            <p className="mt-2 text-base text-[#475569]">Montados e testados na nossa loja.</p>
          </div>
          <div className="flex flex-wrap gap-2 lg:justify-end" role="tablist" aria-label="Filtrar modelos">
            {abas.map((aba) => {
              const ativa = filtro === aba.id;
              return (
                <button
                  key={aba.id}
                  type="button"
                  role="tab"
                  aria-selected={ativa}
                  onClick={() => escolher(aba.id)}
                  className={`min-h-10 rounded-full px-3.5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C3AED] ${
                    ativa
                      ? "bg-white text-[#5B21B6] ring-2 ring-[#7C3AED]"
                      : "bg-white text-[#475569] ring-1 ring-slate-200 hover:text-[#0F172A]"
                  }`}
                >
                  {aba.rotulo}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {lista.map((modelo) => (
            <CartaoModelo key={modelo.id} modelo={modelo} />
          ))}
        </div>

        <p className="mt-6 text-xs leading-relaxed text-[#64748B]">
          * Fotos reais das máquinas e das placas na nossa loja. Produto revisado e com garantia de 1 ano contra defeitos.
        </p>
      </div>
    </section>
  );
}

export default function KitGamerLanding() {
  const aVista = precoCheio(PRECO_A_VISTA);
  const parcela = precoCheio(VALOR_DA_PARCELA);

  return (
    <div className={`${estilos.pagina} kitLimpo antialiased [color-scheme:light]`}>
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="relative mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5">
          <Link href="/" className="shrink-0" title="Balão da Informática">
            <Image
              src="/logo.png"
              alt="Balão da Informática"
              width={500}
              height={154}
              priority
              className="h-9 w-auto min-[370px]:h-10 sm:h-11"
            />
          </Link>
          <Menu className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-6 text-sm font-semibold lg:flex" />
          <BotaoWhats
            href={WHATSAPP}
            produto="Kit Gamer Completo"
            ariaLabel="Chamar no WhatsApp"
            className={`${VERDE} shrink-0 whitespace-nowrap px-2.5 text-xs min-[400px]:px-3 sm:px-5 sm:text-sm`}
          >
            <span className="hidden min-[360px]:inline">Chamar no </span>
            WhatsApp
          </BotaoWhats>
        </div>
        <Menu className="flex items-center justify-center gap-5 border-t border-slate-100 px-4 py-2 text-[13px] font-semibold lg:hidden" />
      </header>

      <section className="relative overflow-hidden bg-white" aria-labelledby="titulo-kit">
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute -right-16 top-0 h-72 w-72 rounded-full bg-[#06B6D4]/15 blur-3xl" />
          <div className="absolute right-[12%] top-32 h-64 w-64 rounded-full bg-[#7C3AED]/10 blur-3xl" />
        </div>

        <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-2 lg:gap-x-12 lg:py-16">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full border border-[#7C3AED]/25 bg-white px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-[#475569] shadow-[0_0_0_4px_rgba(6,182,212,0.06)]">
              <span aria-hidden>⚡</span>
              OFERTA DE HOJE • PRONTA ENTREGA
            </p>
            <h1
              id="titulo-kit"
              className="mt-4 text-[2.55rem] font-black leading-[0.95] tracking-tight text-[#0F172A] sm:text-6xl"
            >
              Kit Gamer{" "}
              <span className="inline-block bg-gradient-to-r from-[#06B6D4] to-[#7C3AED] bg-clip-text text-transparent">
                Completo
              </span>
            </h1>

            <p className="mt-5 flex flex-wrap items-end gap-x-3 gap-y-1">
              <span className="text-5xl font-black leading-none tracking-tight text-[#0F172A] sm:text-6xl">
                <span className="sr-only">Preço à vista: </span>
                {aVista}
              </span>
              <span className="pb-1 text-lg font-semibold text-[#475569]">à vista</span>
            </p>
            <p className="mt-2 text-base font-semibold text-[#6D28D9] sm:text-lg">
              ou {PARCELAS}x de {parcela} sem juros
            </p>

            <ul className="mt-5 flex flex-wrap gap-2">
              {CHIPS.map((chip) => (
                <li
                  key={chip}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-[#0F172A]"
                >
                  {chip}
                </li>
              ))}
            </ul>

            <BotaoWhats href={WHATSAPP} produto="Kit Gamer Completo" className={`${VERDE} mt-6 w-full sm:w-auto`}>
              Quero o meu no WhatsApp
            </BotaoWhats>
            <p className="mt-3 text-sm text-[#475569]">
              Av. Anchieta, 789 – Cambuí • Retire hoje ou receba no mesmo dia em Campinas
            </p>
          </div>

          <figure className="relative">
            <div className="rounded-2xl bg-gradient-to-br from-[#06B6D4]/70 via-white to-[#7C3AED]/60 p-[2px] shadow-[0_24px_50px_-28px_rgba(124,58,237,0.55)]">
              <div className="overflow-hidden rounded-[14px] bg-white">
                <Image
                  src={HERO}
                  alt="PCs gamer reais à pronta entrega na loja Balão da Informática Anchieta, com as placas de cada modelo"
                  width={1280}
                  height={800}
                  priority
                  sizes="(min-width: 1024px) 540px, 100vw"
                  className="h-auto w-full"
                />
              </div>
            </div>
            <figcaption className="absolute bottom-3 left-3 max-w-[85%] rounded-full border border-slate-200/80 bg-white/95 px-3 py-1.5 text-[13px] font-bold text-[#0F172A] shadow-[0_10px_24px_-12px_rgba(15,23,42,0.45)]">
              12x sem juros de {parcela} no cartão
            </figcaption>
          </figure>
        </div>
      </section>

      <Vitrine />

      <section id="videos" className="scroll-mt-36 bg-white" aria-labelledby="titulo-videos">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <h2 id="titulo-videos" className="text-3xl font-black tracking-tight text-[#0F172A] sm:text-4xl">
            Direto da loja: vídeos reais
          </h2>
          <p className="mt-2 text-base text-[#475569]">Enzo, clientes e o tour pelo Balão no Cambuí.</p>
          <VideosReais />
          <div className="mt-8 flex justify-center">
            <BotaoWhats href={WHATSAPP} produto="Kit Gamer Completo">
              Falar com a loja no WhatsApp
            </BotaoWhats>
          </div>
        </div>
      </section>

      <footer id="loja" className="scroll-mt-36 border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <p className="text-sm leading-relaxed text-[#475569] sm:text-base">
            <span className="font-semibold text-[#0F172A]">{LOJA}</span>
            {" • "}
            {ENDERECO}
            {" • "}
            {TELEFONE_LOJA}
            {" • WhatsApp "}
            {TELEFONE_WHATSAPP}
          </p>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
            <a
              href={INSTAGRAM}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#0F172A] underline-offset-2 hover:underline"
            >
              Instagram {INSTAGRAM_NOME}
            </a>
            <a
              href={YOUTUBE}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#0F172A] underline-offset-2 hover:underline"
            >
              YouTube {YOUTUBE_NOME}
            </a>
          </p>
        </div>
      </footer>

    </div>
  );
}
