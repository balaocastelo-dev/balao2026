import Image from "next/image";
import { barlowCondensada as display } from "@/lib/fontes/locais";
import { AppWindow, ArrowRight, BadgeCheck, Cpu, Gpu, HardDrive, MemoryStick, ShieldCheck } from "lucide-react";
import JsonLd from "@/components/JsonLd";
import { SITE_CONFIG } from "@/lib/config";

/**
 * Destaque da home: PC Gamer AMD Ryzen 5 5500 + RTX 2060 12 GB.
 *
 * Histórico do bloco: MacBook Pro M5 → MacBook M2 → Avell Storm 480 →
 * Acer Aspire Go 15 → PC gamer → kit PlayStation 5 + jogo GTA 6 → este PC.
 *
 * Preço R$ 2.999,00 à vista (2999.00 BRL) ou 12x de R$ 299 no cartão de
 * crédito (a mesma regra das promoções da loja: parcela = preço ÷ 10, como
 * o Desktop Office de R$ 2.999 do /kit-gamer). Com garantia da loja.
 * O botão abre o WhatsApp da loja com a mensagem do PC.
 *
 * O fundo é a arte de Vice City já usada neste destaque
 * (public/images/pc-gamer-gta6/fundo-vice-city.webp). A foto é a do gabinete
 * gamer da loja, já usada neste bloco em novembro
 * (public/images/pc-gamer-gta6/gabinete.webp): é ilustrativa, porque o
 * gabinete deste PC não foi informado.
 */

const MENSAGEM =
  "Olá! Quero o PC Gamer Ryzen 5 5500 (16 GB, RTX 2060 12 GB, SSD 480 GB, Windows 11 Pro), por R$ 2.999,00 à vista ou 12x de R$ 299 no cartão de crédito, com garantia.";

const WHATSAPP = `https://wa.me/${SITE_CONFIG.whatsapp.number}?text=${encodeURIComponent(MENSAGEM)}`;

const FOTO = "/images/pc-gamer-gta6/gabinete.webp";
const PRECO_A_VISTA = "2999.00";
const URL_DA_OFERTA = "https://www.balao.info/";

const especificacoes = [
  { icon: Cpu, texto: "AMD Ryzen 5 5500" },
  { icon: MemoryStick, texto: "16 GB DDR4 3200" },
  { icon: Gpu, texto: "RTX 2060 12 GB" },
  { icon: HardDrive, texto: "SSD 480 GB" },
  { icon: AppWindow, texto: "Windows 11 Pro" },
];

const schemaDaOferta = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: "PC Gamer Ryzen 5 5500 + RTX 2060 12 GB",
  description:
    "PC gamer com AMD Ryzen 5 5500, 16 GB de RAM DDR4, NVIDIA GeForce RTX 2060 12 GB, SSD de 480 GB e Windows 11 Pro na Balão da Informática Anchieta, em Campinas. R$ 2.999,00 à vista ou 12x de R$ 299 no cartão de crédito, com garantia da loja.",
  image: `${URL_DA_OFERTA.replace(/\/$/, "")}${FOTO}`,
  brand: { "@type": "Brand", name: "Balão da Informática" },
  category: "PC gamer",
  offers: {
    "@type": "Offer",
    url: URL_DA_OFERTA,
    priceCurrency: "BRL",
    price: PRECO_A_VISTA,
    priceValidUntil: "2026-12-31",
    availability: "https://schema.org/InStock",
    itemCondition: "https://schema.org/NewCondition",
    seller: {
      "@type": "Organization",
      name: "Balão da Informática Anchieta",
      url: URL_DA_OFERTA,
    },
  },
};

export default function HomePcGamerRyzen5Destaque() {
  return (
    <div className="rounded-[2.5rem] bg-gradient-to-r from-[#FF3D8B] via-[#7B2CBF] to-[#FF8A3D] p-[3px] shadow-2xl shadow-[#7B2CBF]/40">
      <JsonLd data={schemaDaOferta} />
      <section
        aria-labelledby="destaque-pc-gamer-ryzen5"
        className="group relative isolate overflow-hidden rounded-[2.3rem] bg-[#140816]"
      >
        <Image
          src="/images/pc-gamer-gta6/fundo-vice-city.webp"
          alt=""
          fill
          sizes="100vw"
          className="object-cover object-[center_40%]"
          priority={false}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#FF3D8B]/35 via-[#7B2CBF]/25 to-[#FF8A3D]/30 mix-blend-soft-light"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/15 via-black/35 to-black/80 lg:bg-gradient-to-r lg:from-black/80 lg:via-black/45 lg:to-black/10"
        />

        <div className="relative z-10 grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
          <div className="relative min-h-[340px] sm:min-h-[460px] lg:order-last lg:min-h-[620px]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-[52%] h-[72%] w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,61,139,0.62)_0%,rgba(123,44,191,0.42)_46%,transparent_72%)] blur-2xl"
            />
            <Image
              src={FOTO}
              alt="PC gamer com gabinete de vidro e fans RGB, montado pela Balão da Informática Anchieta (foto ilustrativa)"
              fill
              sizes="(max-width: 1023px) 100vw, 55vw"
              className="z-10 object-contain object-bottom p-1 drop-shadow-[0_26px_30px_rgba(0,0,0,0.55)] sm:p-2 lg:object-center lg:p-3"
            />
            <div
              className={`${display.className} absolute right-4 top-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-[#2EE6D6]/80 bg-black/70 px-3 py-1.5 text-sm font-bold uppercase italic tracking-[0.14em] text-[#2EE6D6] shadow-[0_0_18px_rgba(46,230,214,0.35)] backdrop-blur-sm sm:right-6 sm:top-6 sm:text-base`}
            >
              <span className="h-2 w-2 rounded-full bg-[#FF3D8B] shadow-[0_0_10px_#FF3D8B]" aria-hidden="true" />
              PC Gamer RTX 2060
            </div>
          </div>

          <div className="flex flex-col justify-center p-4 sm:p-6 lg:p-8 xl:p-10">
            <div className="rounded-3xl bg-black/75 p-5 text-center shadow-2xl sm:p-7 lg:bg-black/60">
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF3D8B] px-3.5 py-1.5 text-[11px] font-black uppercase tracking-widest text-white shadow-md">
                  <BadgeCheck size={14} aria-hidden="true" />
                  Na vitrine
                </span>
                <span className="text-[11px] font-black uppercase tracking-widest text-[#2EE6D6]">
                  Destaque da loja
                </span>
              </div>

              <h2
                id="destaque-pc-gamer-ryzen5"
                className={`${display.className} mt-4 text-center text-[2.35rem] font-extrabold uppercase italic leading-[0.88] tracking-tight text-white sm:text-6xl lg:text-5xl xl:text-6xl`}
              >
                <span className="block drop-shadow-[0_4px_16px_rgba(0,0,0,0.65)]">PC Gamer</span>
                <span className="mt-1 block">
                  <span className="box-decoration-clone bg-gradient-to-r from-[#FF3D8B] via-[#7B2CBF] to-[#FF8A3D] px-2 py-0.5 text-white">
                    Ryzen 5 5500 + RTX 2060
                  </span>
                </span>
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-center text-base font-bold leading-snug text-white sm:text-lg">
                PC gamer com AMD Ryzen 5 5500, 16 GB de RAM, RTX 2060 12 GB e SSD de 480 GB, na Balão da
                Informática Anchieta.
              </p>

              <ul className="mt-5 flex flex-wrap justify-center gap-2">
                {especificacoes.map(({ icon: Icon, texto }) => (
                  <li
                    key={texto}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/55 px-3 py-1.5 text-xs font-bold text-white sm:gap-2 sm:px-3.5 sm:py-2 sm:text-sm"
                  >
                    <Icon size={15} className="shrink-0 text-[#2EE6D6]" aria-hidden="true" />
                    {texto}
                  </li>
                ))}
              </ul>

              <div className="mt-5 border-t border-white/15 pt-5">
                <p className={`${display.className} text-5xl font-extrabold italic leading-none tracking-tight text-white sm:text-6xl`}>
                  <span className="sr-only">Preço à vista </span>
                  R$ 2.999,00
                </p>
                <p className="mt-1 text-[11px] font-black uppercase tracking-widest text-[#2EE6D6]">à vista</p>
                <p className="mt-1 text-lg font-bold text-[#FFB088] sm:text-xl">
                  ou 12x de R$ 299 no cartão de crédito
                </p>
              </div>

              <div className="mt-5 flex flex-col items-center gap-2 border-t border-white/15 pt-5 text-center">
                <ShieldCheck size={26} className="shrink-0 text-[#FF8A3D]" aria-hidden="true" />
                <div>
                  <p className="text-base font-black text-white sm:text-lg">Com garantia da loja</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-100">
                    O PC está na vitrine da Balão da Informática Anchieta, na Av. Anchieta, 789, Cambuí,
                    Campinas. Venha ver ou chame no WhatsApp{" "}
                    <span className="whitespace-nowrap">(19) 98751-0267</span>.
                  </p>
                </div>
              </div>

              <a
                href={WHATSAPP}
                target="_blank"
                rel="noopener noreferrer"
                data-track="banner"
                data-track-label="destaque-pc-gamer-ryzen5"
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
