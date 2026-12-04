import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgePercent,
  Bot,
  Clock,
  MapPin,
  MessageCircle,
  MonitorSmartphone,
  Phone,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
} from "lucide-react";
import Header from "@/components/Header";
import MimoInterativo from "@/components/mimo/MimoInterativo";
import { SITE_CONFIG } from "@/lib/config";

const titulo = "Mimo | Agente pessoal da Balão da Informática";
const descricao =
  "Oi, eu sou o Mimo — o agente pessoal do Thiago e da Balão da Informática, em Campinas. Resumo de pedidos, pagamentos, KaBuM! e entregas, todos os dias. Conheça a loja no Cambuí.";

export const revalidate = 300;

export const metadata: Metadata = {
  title: { absolute: titulo },
  description: descricao,
  alternates: { canonical: "https://www.balao.info/mimo" },
  keywords: [
    "Mimo agente pessoal",
    "agente de IA Balão da Informática",
    "Balão da Informática Anchieta",
    "loja de informática Campinas",
    "assistente virtual loja Campinas",
  ],
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "https://www.balao.info/mimo",
    title: titulo,
    description: descricao,
    siteName: SITE_CONFIG.name,
    images: [{ url: "/logo.png", width: 1200, height: 630, alt: "Balão da Informática" }],
  },
  twitter: {
    card: "summary_large_image",
    title: titulo,
    description: descricao,
    images: ["/logo.png"],
  },
};

const linkWhatsApp = `https://wa.me/${SITE_CONFIG.whatsapp.number}?text=${encodeURIComponent(
  "Olá! Conheci o Mimo no site e quero atendimento da Balão da Informática.",
)}`;

const HORARIOS = [
  { dias: "Segunda a quinta", horas: "8h – 18h" },
  { dias: "Sexta-feira", horas: "8h – 17h" },
  { dias: "Sábado", horas: "8h – 13h" },
  { dias: "Domingo", horas: "Fechado" },
];

const PASSOS = [
  {
    numero: "1",
    titulo: "Você pede",
    texto:
      "No WhatsApp, por e-mail ou por aqui mesmo: um resumo, uma pesquisa, um orçamento para acompanhar ou um código para revisar.",
  },
  {
    numero: "2",
    titulo: "Eu organizo e preparo",
    texto:
      "Eu leio, confiro as fontes, comparo as opções e deixo tudo pronto — pedidos, pagamentos, prazos e entregas em um só lugar.",
  },
  {
    numero: "3",
    titulo: "Você aprova",
    texto:
      "Nada sai sem a aprovação do Thiago: nenhum e-mail é enviado, nenhum pedido é fechado e nada é publicado sem ele conferir antes.",
  },
];

export default function PaginaDoMimo() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header />
      <main>
        {/* ------------------------------ Hero ------------------------------ */}
        <section className="relative overflow-hidden px-4 pb-14 pt-14 sm:px-6 sm:pt-20">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(230,0,18,0.22),transparent_55%)]"
          />
          <div className="relative mx-auto max-w-4xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-red-500/40 bg-red-500/10 px-4 py-1.5 text-xs font-semibold text-red-300 sm:text-sm">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Agente pessoal do Thiago
            </span>
            <div className="mx-auto mt-8 flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-[#E60012] to-red-800 shadow-2xl shadow-red-900/50 ring-4 ring-red-500/20">
              <Bot className="h-12 w-12 text-white" aria-hidden="true" />
            </div>
            <h1 className="mt-6 text-4xl font-bold leading-tight tracking-tight text-white sm:text-6xl">
              Oi, eu sou o <span className="text-red-500">Mimo</span>.
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-xl">
              Não sou só um chatbot: sou o agente pessoal do Thiago, da Balão da
              Informática. Eu trabalho nos bastidores da loja todos os dias — e aqui
              você pode me conhecer e me testar.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a
                href={linkWhatsApp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#E60012] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 sm:w-auto sm:text-base"
              >
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
                Falar com a loja no WhatsApp
              </a>
              <Link
                href="/"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-6 py-3.5 text-sm font-bold text-white transition hover:border-red-500/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 sm:w-auto sm:text-base"
              >
                <Store className="h-5 w-5" aria-hidden="true" />
                Ver a loja
              </Link>
            </div>
            <ul className="mt-10 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold sm:text-sm">
              {["10% off no Pix", "Até 12x sem juros", "Retirada no balcão", "Loja no Cambuí, Campinas"].map(
                (selo) => (
                  <li
                    key={selo}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-slate-300"
                  >
                    <BadgePercent className="h-4 w-4 text-red-400" aria-hidden="true" />
                    {selo}
                  </li>
                ),
              )}
            </ul>
          </div>
        </section>

        {/* -------- Demonstração interativa + capacidades (cliente) -------- */}
        <MimoInterativo />

        {/* ------------------------- Como funciona ------------------------- */}
        <section aria-labelledby="titulo-como-funciona" className="mx-auto w-full max-w-6xl px-4 pb-4 sm:px-6">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-red-500">Como funciona</p>
          <h2
            id="titulo-como-funciona"
            className="mt-2 max-w-2xl text-3xl font-bold tracking-tight text-white sm:text-4xl"
          >
            Pediu, organizei, você aprovou
          </h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {PASSOS.map((passo) => (
              <li key={passo.numero} className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#E60012] text-lg font-bold text-white">
                  {passo.numero}
                </span>
                <h3 className="mt-4 text-lg font-bold text-white">{passo.titulo}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{passo.texto}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ------------------- Eu conheço a loja de verdade ------------------- */}
        <section
          aria-labelledby="titulo-conheco-a-loja"
          className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20"
        >
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-red-500">Prova de que eu conheço a loja</p>
          <h2
            id="titulo-conheco-a-loja"
            className="mt-2 max-w-2xl text-3xl font-bold tracking-tight text-white sm:text-4xl"
          >
            Eu conheço a Balão de verdade
          </h2>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-400">
            Endereço, horário, telefone e formas de pagamento — tudo o que eu uso
            todos os dias para ajudar o Thiago e atender quem chega na loja.
          </p>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <article className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6">
              <h3 className="flex items-center gap-2 text-lg font-bold text-white">
                <MapPin className="h-5 w-5 text-red-400" aria-hidden="true" />
                Onde estamos
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
                Av. Anchieta, 789 — Cambuí, Campinas/SP
                <br />
                CEP 13015-101
              </p>
              <p className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-slate-400">
                <Truck className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
                Retire seu pedido no balcão ou receba por entrega — a loja usa a Lalamove.
              </p>
              <a
                href={SITE_CONFIG.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-red-400 hover:text-red-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
              >
                Como chegar no Google Maps
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </article>

            <article className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6">
              <h3 className="flex items-center gap-2 text-lg font-bold text-white">
                <Clock className="h-5 w-5 text-red-400" aria-hidden="true" />
                Horário de funcionamento
              </h3>
              <dl className="mt-3 space-y-2 text-sm sm:text-base">
                {HORARIOS.map((faixa) => (
                  <div key={faixa.dias} className="flex items-center justify-between gap-4 border-b border-slate-800/70 pb-2 last:border-0 last:pb-0">
                    <dt className="text-slate-300">{faixa.dias}</dt>
                    <dd className="font-semibold text-white">{faixa.horas}</dd>
                  </div>
                ))}
              </dl>
            </article>

            <article className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6">
              <h3 className="flex items-center gap-2 text-lg font-bold text-white">
                <Phone className="h-5 w-5 text-red-400" aria-hidden="true" />
                Fale com a loja
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
                Telefone:{" "}
                <a href={`tel:+${SITE_CONFIG.phone.number}`} className="font-semibold text-white hover:text-red-300">
                  {SITE_CONFIG.phone.display}
                </a>
                <br />
                WhatsApp:{" "}
                <a
                  href={linkWhatsApp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-white hover:text-red-300"
                >
                  {SITE_CONFIG.whatsapp.display}
                </a>
              </p>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Atendimento no WhatsApp com a equipe de vendas da loja.
              </p>
            </article>

            <article className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6">
              <h3 className="flex items-center gap-2 text-lg font-bold text-white">
                <BadgePercent className="h-5 w-5 text-red-400" aria-hidden="true" />
                Pagamento e produtos
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
                10% de desconto no Pix ou até 12x sem juros no cartão.
              </p>
              <p className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-slate-400">
                <MonitorSmartphone className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
                PC Gamer, notebooks, hardware, periféricos e máquinas seminovas — com
                assistência técnica e montagem sob medida.
              </p>
              <Link
                href="/quiz"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-red-400 hover:text-red-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
              >
                Descobrir qual PC é ideal pra você
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </article>
          </div>
        </section>

        {/* ------------------------------ CTA final ------------------------------ */}
        <section aria-labelledby="titulo-cta" className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
          <div className="rounded-3xl border border-red-500/30 bg-gradient-to-br from-red-600/20 via-slate-900 to-slate-900 p-8 text-center sm:p-12">
            <ShieldCheck className="mx-auto h-10 w-10 text-red-400" aria-hidden="true" />
            <h2 id="titulo-cta" className="mx-auto mt-4 max-w-xl text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Quer o Mimo trabalhando para você também?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Comece falando com a Balão da Informática no WhatsApp. A equipe te atende,
              e o Mimo deixa tudo organizado por trás.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a
                href={linkWhatsApp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#E60012] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 sm:w-auto sm:text-base"
              >
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
                Chamar no WhatsApp — {SITE_CONFIG.whatsapp.display}
              </a>
              <Link
                href="/"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-slate-600 bg-slate-950/60 px-6 py-3.5 text-sm font-bold text-white transition hover:border-red-500/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 sm:w-auto sm:text-base"
              >
                <Store className="h-5 w-5" aria-hidden="true" />
                Explorar a loja
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
