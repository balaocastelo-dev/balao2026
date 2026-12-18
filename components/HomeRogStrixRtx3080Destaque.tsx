import Image from "next/image";
import { barlowCondensada as display } from "@/lib/fontes/locais";
import { ArrowRight, BadgeCheck, Fan, Gauge, Gpu, MemoryStick, ShieldCheck, Sparkles } from "lucide-react";
import JsonLd from "@/components/JsonLd";
import { SITE_CONFIG } from "@/lib/config";

/**
 * Destaque da home: placa ASUS ROG Strix GeForce RTX 3080 OC Edition 12GB.
 * Modelo ROG-STRIX-RTX3080-O12G-GAMING. Peça única, chegou na loja Anchieta.
 *
 * Fica no lugar dos destaques vendidos (Predator Helios 300 e PC Gamer
 * Ryzen 5 5500 + RTX 2060). Não aponta para página de produto: a placa
 * não tem anúncio no catálogo. O botão abre o WhatsApp da loja.
 *
 * Texto comercial, só o que o Thiago passou: peça única, R$ 4.999 à vista
 * ou 12x de R$ 499, acompanha caixa, 6 meses de garantia. Sem estado do
 * produto, sem entrega e sem cortesia além da caixa.
 *
 * Especificações: página oficial ASUS/ROG
 * https://rog.asus.com/graphics-cards/graphics-cards/rog-strix/rog-strix-rtx3080-o12g-gaming-model/spec/
 *
 * Fotos oficiais da mesma página de produto:
 * - quadro: imagem de capa
 *   https://dlcdnwebimgs.asus.com/gain/5290E8ED-AADA-422D-A33D-67FD0C4E583A
 * - fundo: key visual kv-cover.png do media da página
 *   https://dlcdnwebimgs.asus.com/files/media/E5207750-662D-4C2F-B975-E91EC7996E3E/v1/img/kv-cover.png
 */

const MENSAGEM =
  "Olá! Quero a placa ASUS ROG Strix GeForce RTX 3080 OC Edition 12GB (ROG-STRIX-RTX3080-O12G-GAMING), peça única, por R$ 4.999 à vista ou 12x de R$ 499. Acompanha caixa, com 6 meses de garantia.";

const WHATSAPP = `https://wa.me/${SITE_CONFIG.whatsapp.number}?text=${encodeURIComponent(MENSAGEM)}`;

const FOTO = "/images/destaque-rtx3080/rog-strix-rtx3080-o12g.webp";
const FUNDO = "/images/destaque-rtx3080/fundo-rog-strix-rtx3080.webp";
const PRECO_A_VISTA = "4999.00";
const URL_DA_OFERTA = "https://www.balao.info/";

const especificacoes = [
  { icon: MemoryStick, texto: "12 GB GDDR6X" },
  { icon: Gauge, texto: "Boost 1890 MHz" },
  { icon: Fan, texto: "3 ventoinhas Axial-tech" },
  { icon: Sparkles, texto: "Ray Tracing e DLSS" },
  { icon: Gpu, texto: "Aura Sync" },
];

const schemaDaOferta = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: "ASUS ROG Strix GeForce RTX 3080 OC Edition 12GB",
  sku: "ROG-STRIX-RTX3080-O12G-GAMING",
  description:
    "Placa de vídeo ASUS ROG Strix GeForce RTX 3080 OC Edition 12GB GDDR6X LHR (ROG-STRIX-RTX3080-O12G-GAMING), peça única, na Balão da Informática Anchieta, em Campinas. R$ 4.999 à vista ou 12x de R$ 499. Acompanha caixa. 6 meses de garantia da loja.",
  image: `${URL_DA_OFERTA.replace(/\/$/, "")}${FOTO}`,
  brand: { "@type": "Brand", name: "ASUS" },
  category: "Placa de vídeo",
  offers: {
    "@type": "Offer",
    url: URL_DA_OFERTA,
    priceCurrency: "BRL",
    price: PRECO_A_VISTA,
    availability: "https://schema.org/InStock",
    seller: {
      "@type": "Organization",
      name: "Balão da Informática Anchieta",
      url: URL_DA_OFERTA,
    },
  },
};

export default function HomeRogStrixRtx3080Destaque() {
  return (
    <div className="rounded-[2.5rem] bg-gradient-to-r from-[#E60012] via-[#2A2A2A] to-[#C8C8C8] p-[3px] shadow-2xl shadow-red-950/50">
      <JsonLd data={schemaDaOferta} />
      <section
        aria-labelledby="destaque-rtx3080"
        className="group relative isolate overflow-hidden rounded-[2.3rem] bg-[#0A0A0A]"
      >
        <Image
          src={FUNDO}
          alt=""
          fill
          sizes="100vw"
          className="object-cover object-center"
          priority={false}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#E60012]/30 via-black/20 to-[#1a1a1a]/40 mix-blend-soft-light"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-black/55 to-black/85 lg:bg-gradient-to-r lg:from-black/85 lg:via-black/65 lg:to-black/45"
        />

        <div className="relative z-10 grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
          <div className="relative min-h-[280px] sm:min-h-[380px] lg:order-last lg:min-h-[560px]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-[52%] h-[72%] w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(230,0,18,0.45)_0%,rgba(80,80,80,0.25)_46%,transparent_72%)] blur-2xl"
            />
            <Image
              src={FOTO}
              alt="Placa de vídeo ASUS ROG Strix GeForce RTX 3080 OC Edition 12GB, na Balão da Informática Anchieta"
              fill
              sizes="(max-width: 1023px) 100vw, 55vw"
              className="z-10 object-contain object-center p-4 drop-shadow-[0_26px_30px_rgba(0,0,0,0.55)] sm:p-8 lg:p-10"
            />
            <div
              className={`${display.className} absolute right-4 top-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-black/70 px-3 py-1.5 text-sm font-bold uppercase italic tracking-[0.14em] text-white shadow-[0_0_18px_rgba(230,0,18,0.35)] backdrop-blur-sm sm:right-6 sm:top-6 sm:text-base`}
            >
              <span className="h-2 w-2 rounded-full bg-[#E60012] shadow-[0_0_10px_#E60012]" aria-hidden="true" />
              RTX 3080 12GB
            </div>
          </div>

          <div className="flex flex-col justify-center p-4 sm:p-6 lg:p-8 xl:p-10">
            <div className="rounded-3xl bg-black/75 p-5 text-center shadow-2xl sm:p-7 lg:bg-black/60">
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E60012] px-3.5 py-1.5 text-[11px] font-black uppercase tracking-widest text-white shadow-md">
                  <BadgeCheck size={14} aria-hidden="true" />
                  Peça única
                </span>
                <span className="text-[11px] font-black uppercase tracking-widest text-white">
                  Destaque da loja
                </span>
              </div>

              <h2
                id="destaque-rtx3080"
                className={`${display.className} mt-4 text-center text-[2.35rem] font-extrabold uppercase italic leading-[0.88] tracking-tight text-white sm:text-6xl lg:text-5xl xl:text-6xl`}
              >
                <span className="block drop-shadow-[0_4px_16px_rgba(0,0,0,0.65)]">ROG Strix</span>
                <span className="mt-1 block">
                  <span className="box-decoration-clone bg-gradient-to-r from-[#E60012] to-[#3A3A3A] px-2 py-0.5 text-white">
                    RTX 3080 12GB
                  </span>
                </span>
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-center text-base font-bold leading-snug text-white sm:text-lg">
                ASUS GeForce RTX 3080 OC Edition, peça única, na Balão da Informática Anchieta.
              </p>
              <p className="mt-1 text-center text-[11px] font-bold uppercase tracking-widest text-slate-300">
                ROG-STRIX-RTX3080-O12G-GAMING
              </p>

              <ul className="mt-5 flex flex-wrap justify-center gap-2">
                {especificacoes.map(({ icon: Icon, texto }) => (
                  <li
                    key={texto}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/55 px-3 py-1.5 text-xs font-bold text-white sm:gap-2 sm:px-3.5 sm:py-2 sm:text-sm"
                  >
                    <Icon size={15} className="shrink-0 text-[#F2F2F2]" aria-hidden="true" />
                    {texto}
                  </li>
                ))}
              </ul>

              <div className="mt-5 border-t border-white/15 pt-5">
                <p className={`${display.className} text-5xl font-extrabold italic leading-none tracking-tight text-white sm:text-6xl`}>
                  <span className="sr-only">Preço à vista </span>
                  R$ 4.999
                </p>
                <p className="mt-1 text-[11px] font-black uppercase tracking-widest text-white">à vista</p>
                <p className="mt-1 text-lg font-bold text-[#F5C2C2] sm:text-xl">ou 12x de R$ 499</p>
              </div>

              <div className="mt-5 flex flex-col items-center gap-2 border-t border-white/15 pt-5 text-center">
                <ShieldCheck size={26} className="shrink-0 text-[#E60012]" aria-hidden="true" />
                <div>
                  <p className="text-base font-black text-white sm:text-lg">6 meses de garantia</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-100">
                    Peça única, acompanha caixa. Na vitrine da Balão da Informática Anchieta, Av. Anchieta,
                    789, Cambuí, Campinas. Venha ver ou chame no WhatsApp{" "}
                    <span className="whitespace-nowrap">(19) 98751-0267</span>.
                  </p>
                </div>
              </div>

              <a
                href={WHATSAPP}
                target="_blank"
                rel="noopener noreferrer"
                data-track="banner"
                data-track-label="destaque-rtx3080"
                className="mx-auto mt-6 inline-flex w-auto max-w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#E60012] px-4 py-4 text-sm font-black uppercase tracking-wider text-white shadow-lg shadow-red-950/60 transition-colors after:absolute after:inset-0 after:z-30 after:content-[''] hover:bg-red-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/80 group-hover:bg-red-700 sm:gap-2.5 sm:px-8 sm:py-5 sm:text-lg"
              >
                <span className="relative h-7 w-[23px] shrink-0 overflow-hidden sm:h-8 sm:w-[26px]" aria-hidden="true">
                  <Image
                    src="/logo.png"
                    alt=""
                    width={500}
                    height={154}
                    className="absolute left-0 top-1/2 h-7 w-auto max-w-none -translate-y-1/2 brightness-0 invert sm:h-8"
                  />
                </span>
                Chamar no WhatsApp
                <ArrowRight
                  size={20}
                  aria-hidden="true"
                  className="transition-transform motion-safe:group-hover:translate-x-1"
                />
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
