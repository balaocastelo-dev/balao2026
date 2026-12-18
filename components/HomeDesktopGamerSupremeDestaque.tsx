import Image from "next/image";
import { barlowCondensada as display } from "@/lib/fontes/locais";
import { AppWindow, ArrowRight, Cpu, Fan, Gpu, HardDrive, MemoryStick, Monitor, ShieldCheck } from "lucide-react";
import JsonLd from "@/components/JsonLd";
import { SITE_CONFIG } from "@/lib/config";

/**
 * Destaque da home: Desktop Gamer Supreme, logo abaixo da ROG Strix RTX 3080.
 *
 * Texto só do cartaz da loja. A foto não é a máquina da loja: é ilustrativa
 * do gabinete (aquário, water cooler de mangueiras brancas e LED azul).
 * Fonte: Alexandre P. Junior, Pexels
 * https://www.pexels.com/photo/modern-gaming-pc-with-led-lighting-33798627/
 * O fundo é a mesma foto, escurecida.
 */

const MENSAGEM =
  "Olá! Quero o Desktop Gamer Supreme (Intel Core i7-10700K, 16GB DDR4, SSD 128GB NVMe, water cooler 360mm, GeForce GTX 1650 4GB, Windows 11 trial e Office 2019 trial), por R$ 4.999 à vista ou 12x de R$ 499 sem juros. Produto revisado, com garantia de 1 ano contra defeitos. Quero saber do kit Deixe seu setup completo (monitor LED 24\", teclado RGB, mouse, headset e mousepad) por R$ 999 a mais.";

const WHATSAPP = `https://wa.me/${SITE_CONFIG.whatsapp.number}?text=${encodeURIComponent(MENSAGEM)}`;

const FOTO = "/images/destaque-desktop-supreme/gabinete-aquario.webp";
const FUNDO = "/images/destaque-desktop-supreme/fundo-aquario.webp";
const PRECO_A_VISTA = "4999.00";
const URL_DA_OFERTA = "https://www.balao.info/";

const especificacoes = [
  { icon: Cpu, texto: "Intel Core i7-10700K" },
  { icon: MemoryStick, texto: "16GB DDR4" },
  { icon: HardDrive, texto: "SSD 128GB NVMe" },
  { icon: Fan, texto: "Water cooler 360mm" },
  { icon: Gpu, texto: "GeForce GTX 1650 4GB" },
  { icon: AppWindow, texto: "Windows 11 trial e Office 2019 trial" },
];

const schemaDaOferta = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: "Desktop Gamer Supreme",
  description:
    "Desktop Gamer Supreme na Balão da Informática Anchieta, em Campinas. Intel Core i7-10700K, 16GB DDR4, SSD 128GB NVMe, water cooler 360mm, GeForce GTX 1650 4GB, Windows 11 trial e Office 2019 trial. R$ 4.999 à vista ou 12x de R$ 499 sem juros. Produto revisado, com garantia de 1 ano contra defeitos. Kit Deixe seu setup completo (monitor LED 24 polegadas, teclado RGB, mouse, headset e mousepad) por R$ 999 a mais. Ideal para games e entretenimento. Ótimo para estudos e trabalho.",
  image: `${URL_DA_OFERTA.replace(/\/$/, "")}${FOTO}`,
  brand: { "@type": "Brand", name: "Balão da Informática" },
  category: "PC gamer",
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

export default function HomeDesktopGamerSupremeDestaque() {
  return (
    <div className="rounded-[2.5rem] bg-gradient-to-r from-[#2E6BFF] via-[#9FD0FF] to-[#F4F8FF] p-[3px] shadow-2xl shadow-[#2E6BFF]/30">
      <JsonLd data={schemaDaOferta} />
      <section
        aria-labelledby="destaque-desktop-supreme"
        className="group relative isolate overflow-hidden rounded-[2.3rem] bg-[#07111F]"
      >
        <Image src={FUNDO} alt="" fill sizes="100vw" className="object-cover object-center" priority={false} />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#2E6BFF]/35 via-[#07111F]/30 to-[#9FD0FF]/20 mix-blend-soft-light"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/30 via-black/55 to-black/85 lg:bg-gradient-to-r lg:from-black/85 lg:via-black/60 lg:to-black/35"
        />

        <div className="relative z-10 grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
          <div className="relative min-h-[340px] sm:min-h-[460px] lg:order-last lg:min-h-[640px]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-[52%] h-[72%] w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(46,107,255,0.55)_0%,rgba(159,208,255,0.25)_46%,transparent_72%)] blur-2xl"
            />
            <Image
              src={FOTO}
              alt="Gabinete branco tipo aquário, com water cooler de mangueiras brancas e ventoinhas em LED azul, ilustração do Desktop Gamer Supreme na Balão da Informática Anchieta"
              fill
              sizes="(max-width: 1023px) 100vw, 55vw"
              className="z-10 object-contain object-center p-3 drop-shadow-[0_26px_30px_rgba(0,0,0,0.55)] sm:p-6"
            />
            <div
              className={`${display.className} absolute right-4 top-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-[#9FD0FF]/80 bg-black/70 px-3 py-1.5 text-sm font-bold uppercase italic tracking-[0.14em] text-[#D6ECFF] shadow-[0_0_18px_rgba(46,107,255,0.35)] backdrop-blur-sm sm:right-6 sm:top-6 sm:text-base`}
            >
              <span className="h-2 w-2 rounded-full bg-[#2E6BFF] shadow-[0_0_10px_#2E6BFF]" aria-hidden="true" />
              Foto ilustrativa
            </div>
          </div>

          <div className="flex flex-col justify-center p-4 sm:p-6 lg:p-8 xl:p-10">
            <div className="rounded-3xl bg-black/75 p-5 text-center shadow-2xl sm:p-7 lg:bg-black/60">
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2E6BFF] px-3.5 py-1.5 text-[11px] font-black uppercase tracking-widest text-white shadow-md">
                  Ideal para games e entretenimento
                </span>
                <span className="text-[11px] font-black uppercase tracking-widest text-[#9FD0FF]">
                  Ótimo para estudos e trabalho
                </span>
              </div>

              <h2
                id="destaque-desktop-supreme"
                className={`${display.className} mt-4 text-center text-[2.35rem] font-extrabold uppercase italic leading-[0.88] tracking-tight text-white sm:text-6xl lg:text-5xl xl:text-6xl`}
              >
                <span className="block drop-shadow-[0_4px_16px_rgba(0,0,0,0.65)]">Desktop Gamer</span>
                <span className="mt-1 block">
                  <span className="box-decoration-clone bg-gradient-to-r from-[#2E6BFF] to-[#12306E] px-2 py-0.5 text-white">
                    Supreme
                  </span>
                </span>
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-center text-base font-bold leading-snug text-white sm:text-lg">
                Intel Core i7-10700K e GeForce GTX 1650 4GB, na Balão da Informática Anchieta.
              </p>

              <ul className="mt-5 flex flex-wrap justify-center gap-2">
                {especificacoes.map(({ icon: Icon, texto }) => (
                  <li
                    key={texto}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/55 px-3 py-1.5 text-xs font-bold text-white sm:gap-2 sm:px-3.5 sm:py-2 sm:text-sm"
                  >
                    <Icon size={15} className="shrink-0 text-[#9FD0FF]" aria-hidden="true" />
                    {texto}
                  </li>
                ))}
              </ul>

              <div className="mt-5 border-t border-white/15 pt-5">
                <p className={`${display.className} text-5xl font-extrabold italic leading-none tracking-tight text-white sm:text-6xl`}>
                  <span className="sr-only">Preço à vista </span>
                  R$ 4.999
                </p>
                <p className="mt-1 text-[11px] font-black uppercase tracking-widest text-[#9FD0FF]">à vista</p>
                <p className="mt-1 text-lg font-bold text-[#D6ECFF] sm:text-xl">ou 12x de R$ 499 sem juros</p>
              </div>

              <div className="mt-5 border-t border-white/15 pt-5 text-center">
                <p className="inline-flex items-center justify-center gap-1.5 text-sm font-black text-white">
                  <Monitor size={16} className="shrink-0 text-[#9FD0FF]" aria-hidden="true" />
                  Deixe seu setup completo
                </p>
                <p className="mx-auto mt-1 max-w-xl text-sm leading-relaxed text-slate-100">
                  Monitor LED 24&quot;, teclado RGB, mouse, headset e mousepad, tudo por R$ 999 a mais.
                </p>
              </div>

              <div className="mt-5 flex flex-col items-center gap-2 border-t border-white/15 pt-5 text-center">
                <ShieldCheck size={26} className="shrink-0 text-[#2E6BFF]" aria-hidden="true" />
                <div>
                  <p className="text-base font-black text-white sm:text-lg">Garantia de 1 ano contra defeitos</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-100">
                    Produto revisado e com garantia. A foto ilustra o gabinete aquário, com water cooler de
                    mangueiras brancas e LED azul. Na vitrine da Balão da Informática Anchieta, Av. Anchieta, 789,
                    Cambuí, Campinas. Venha ver ou chame no WhatsApp{" "}
                    <span className="whitespace-nowrap">(19) 98751-0267</span>.
                  </p>
                </div>
              </div>

              <a
                href={WHATSAPP}
                target="_blank"
                rel="noopener noreferrer"
                data-track="banner"
                data-track-label="destaque-desktop-supreme"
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
