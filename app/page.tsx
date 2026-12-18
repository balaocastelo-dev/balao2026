import Header from "@/components/Header";
import ProductList from "@/components/ProductList";
import SeoContent from "@/components/SeoContent";
import JsonLd, { generateHomeAiAndGoogleSchema } from "@/components/JsonLd";
import QuickLeadSection from "@/components/QuickLeadSection";
import HomeLocalStoreInfo from "@/components/HomeLocalStoreInfo";
import HomeHeroFullWidth from "@/components/HomeHeroFullWidth";
import HomeRogStrixRtx3080Destaque from "@/components/HomeRogStrixRtx3080Destaque";
import HomeDesktopGamerSupremeDestaque from "@/components/HomeDesktopGamerSupremeDestaque";
import HomeTrustPillars from "@/components/HomeTrustPillars";
import HomeBlogSection from "@/components/HomeBlogSection";
import FaixaDoQuiz from "@/components/home/FaixaDoQuiz";

import Paginacao from "@/components/catalogo/Paginacao";
import { BotaoDeFiltros, FiltrosLaterais } from "@/components/catalogo/FiltrosDoCatalogo";
import HomeVitrines, { type Variante } from "@/components/home/HomeVitrines";
import HomeQuedaDePreco from "@/components/home/HomeQuedaDePreco";
import FaixaDeConsignados from "@/components/consignados/FaixaDeConsignados";
import { produtosEmQueda } from "@/lib/precos/queda";
import { aplicarFiltros, contarFiltros, lerFiltros, montarFacetas, ordenar, paraQuery, termosDaBusca } from "@/lib/catalogo/filtros";

import { getCachedProducts, getCachedProductsByExactCategories, getCachedBuscaCompleta, getCachedQuedasDePreco } from "@/lib/cache";
import { listarNoFormatoAntigo } from "@/lib/blog/repositorio";
import { Product } from "@/lib/utils";
import type { Metadata } from "next";
import { SITE_CONFIG } from "@/lib/config";
import Link from "next/link";

export const revalidate = 60;

type SearchParams = Promise<{
  category?: string;
  search?: string;
  cat?: string;
  marca?: string;
  min?: string;
  max?: string;
  tags?: string;
  ordem?: string;
  page?: string;
  pronta?: string;
  versao?: string;
}>;

const PRODUTOS_POR_PAGINA = 24;

type HomeBlogPost = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  cover_image: string | null;
  published_at: string;
  created_at: string;
};

const homeBrands = [
  "Balão.info", "Apple", "Dell", "Lenovo", "HP", "ASUS", "Acer", "Samsung", 
  "Microsoft", "Intel", "AMD", "NVIDIA", "Kingston", "Logitech", "Corsair", 
  "Gigabyte", "MSI", "Western Digital", "Seagate", "Crucial", "SanDisk", 
  "TP-Link", "D-Link", "Razer", "HyperX", "Cooler Master", "Thermaltake", 
  "EVGA", "ASRock", "Epson", "Canon", "Husky"
];

const homeBrandCarousel = [...homeBrands, ...homeBrands];

export async function generateMetadata(props: { searchParams: SearchParams }): Promise<Metadata> {
  const sp = await props.searchParams;
  const hasFacet = Boolean((sp?.category || "").trim() || (sp?.search || "").trim());
  const title = "Loja de Informática em Campinas (Cambuí) | Balão Anchieta";
  const description =
    "Loja de informática em Campinas, no Cambuí: computadores, notebooks e assistência técnica. Chame no WhatsApp (19) 98751-0267. Parcela em até 12x na loja.";
  const canonical = "https://www.balao.info/";

  return {
    title: { absolute: title },
    description,
    metadataBase: new URL("https://www.balao.info"),
    alternates: { canonical },
    keywords: [
      "loja de informática campinas",
      "pc gamer campinas",
      "notebook campinas",
      "monitores gamer campinas",
      "smartphones campinas",
      "hardware e peças campinas",
      "assistência técnica cambuí",
      "placa de vídeo rtx",
      "processador ryzen intel",
      "balão da informática anchieta",
      "loja de computador campinas"
    ],
    openGraph: {
      type: "website",
      locale: "pt_BR",
      url: canonical,
      title,
      description,
      siteName: SITE_CONFIG.name,
      images: [{ url: "/logo.png", width: 1200, height: 630, alt: "Balão da Informática" }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/logo.png"],
    },
    robots: hasFacet
      ? { index: false, follow: true }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-video-preview": -1,
            "max-image-preview": "large",
            "max-snippet": -1,
          },
        },
  };
}

export default async function Home(props: {
  searchParams: SearchParams;
}) {
  const searchParams = await props.searchParams;
  const category = searchParams?.category;
  const search = searchParams?.search;

  let products: Product[] = [];
  const blogPosts = (await listarNoFormatoAntigo(6)) as HomeBlogPost[];

  if (search) {
    // Todos os termos precisam bater (nome, categoria ou marca). Vem o
    // resultado inteiro, não só os 50 primeiros: é ele que o painel de filtros
    // usa para contar categorias, marcas e faixa de preço.
    const rawSearchProducts = await getCachedBuscaCompleta(termosDaBusca(search));

    const seenNames = new Set();
    products = rawSearchProducts.filter(p => {
      const nameKey = p.name.trim().toLowerCase();
      if (seenNames.has(nameKey)) return false;
      seenNames.add(nameKey);
      return true;
    });
  } else if (category && category !== "Todos os Produtos") {
    products = await getCachedProductsByExactCategories([category]);
  } else {
    products = await getCachedProducts();
  }

  // Queda de preço: consulta pequena e em cache, só na página inicial.
  const quedasDePreco: Product[] = search || category ? [] : await getCachedQuedasDePreco();

  // --- Navegação do catálogo (busca ou ?category=): filtros laterais ---
  const filtros = lerFiltros(searchParams || {});
  // ?pronta=1 sozinho também abre a lista: todos os produtos de pronta entrega.
  const navegando = Boolean(search || category || filtros.pronta);
  // Desenho da parte de produtos: B (escolhido pelo Thiago em 11/10). A e C
  // continuam abrindo com ?versao=a e ?versao=c, para comparar.
  const versaoPedida = String(searchParams?.versao || "").toLowerCase();
  const versao: Variante | null = versaoPedida === "a" || versaoPedida === "b" || versaoPedida === "c" ? versaoPedida : null;
  const facetas = navegando ? montarFacetas(products, filtros) : null;
  const filtrosLigados = contarFiltros(filtros);
  const ordemPadrao = search ? "relevancia" : "menor";
  const filtrados = navegando
    ? ordenar(aplicarFiltros(products, filtros), filtros.ordem || ordemPadrao, search ? termosDaBusca(search) : [])
    : [];
  const totalDePaginas = Math.max(1, Math.ceil(filtrados.length / PRODUTOS_POR_PAGINA));
  const paginaAtual = Math.min(filtros.pagina, totalDePaginas);
  const daPagina = filtrados.slice((paginaAtual - 1) * PRODUTOS_POR_PAGINA, paginaAtual * PRODUTOS_POR_PAGINA);
  const hrefDaPagina = (pagina: number) => `/?${paraQuery({ ...filtros, pagina }, { search, category })}`;

  return (
    <div className="home-shell min-h-screen flex flex-col font-sans transition-colors duration-300 bg-slate-950 text-slate-100 selection:bg-[#E60012] selection:text-white">
      <JsonLd data={generateHomeAiAndGoogleSchema()} />
      <Header />

      {!navegando && (
        <h1 className="w-full max-w-[1920px] mx-auto px-4 pt-6 text-xl font-black tracking-tight text-white sm:px-6 sm:text-2xl md:px-8 lg:px-12 xl:px-16 2xl:px-20">
          Loja de informática no Cambuí: PC gamer, notebook e assistência técnica em Campinas
        </h1>
      )}

      {/* Marcas Parceiras Marquee */}
      {!navegando && (
        <section className="w-full max-w-[1920px] mx-auto px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 2xl:px-20 pt-4 lg:pt-6">
          <div className="home-panel brand-carousel rounded-2xl px-4 py-3 sm:px-6 border border-slate-800 bg-slate-900/90 shadow-xl backdrop-blur">
            <div className="flex items-center gap-3">
              <span className="shrink-0 rounded-full bg-[#E60012] px-4 py-1.5 text-[10px] font-black uppercase tracking-widest text-white shadow-sm sm:text-[11px]">
                Marcas Oficiais
              </span>
              <div className="relative min-w-0 flex-1 overflow-hidden">
                <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-slate-900 to-transparent" />
                <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-slate-900 to-transparent" />
                <div className="brand-carousel-track flex w-max min-w-full items-center gap-3 py-1 pr-2">
                  {homeBrandCarousel.map((brand, index) => (
                    <Link
                      key={`${brand}-${index}`}
                      href={`/?search=${encodeURIComponent(brand)}`}
                      className="flex-none whitespace-nowrap rounded-full border border-slate-700/80 bg-slate-800/80 px-4 py-1.5 text-xs font-bold text-slate-200 transition hover:border-[#E60012] hover:text-white sm:text-sm hover:bg-slate-800"
                    >
                      {brand}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Main Content Container - Impeccable Redesign */}
      <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 2xl:px-20 space-y-12 sm:space-y-16 py-8">
        {!navegando && <FaixaDoQuiz />}

        {/* 1. Full-Width Stretched Hero Banner */}
        {!navegando && (
          <HomeHeroFullWidth />
        )}

        {/* 1.05 Queda de preço: produtos cujo preço baixou nos últimos 7 dias (some quando não há nenhum) */}
        {!navegando && (
          <HomeQuedaDePreco quedas={produtosEmQueda(quedasDePreco)} />
        )}

        {/* 1.07 Consignados em destaque: usados da consignação, vindos do MEU BLING (some quando não há nenhum ou o MEU BLING não responde) */}
        {!navegando && (
          <FaixaDeConsignados />
        )}

        {/* 1.1 Destaque: ASUS ROG Strix RTX 3080 OC 12GB, peça única (R$ 3.999 à vista ou 12x de R$ 399) */}
        {!navegando && (
          <HomeRogStrixRtx3080Destaque />
        )}

        {/* 1.2 Destaque: Desktop Gamer Supreme (R$ 4.999 à vista ou 12x de R$ 499 sem juros) */}
        {!navegando && (
          <HomeDesktopGamerSupremeDestaque />
        )}

        {/* 2. Trust Pillars (4 interactive cards) */}
        {!navegando && (
          <HomeTrustPillars />
        )}

        {/* 3. Main Body: Left Column (Department Menu) + Right Roomy Center Feed */}
        {!navegando ? (
          <>
            <HomeVitrines variante={versao || "b"} produtos={products} />
            <div className="w-full">
              <HomeBlogSection blogPosts={blogPosts} />
            </div>
          </>
        ) : (
          <section className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6 md:p-10 shadow-2xl backdrop-blur">
            <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <div className="text-xs font-black uppercase tracking-widest text-[#E60012]">
                  Navegação do Catálogo
                </div>
                <h1 className="mt-1 text-2xl font-black tracking-tight text-white md:text-4xl">
                  {category || (search ? `Resultados para: "${search}"` : "Pronta entrega")}
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-bold text-slate-300">
                  {filtrados.length.toLocaleString("pt-BR")} {filtrados.length === 1 ? "produto" : "produtos"}
                  {filtrosLigados > 0 ? ` de ${products.length.toLocaleString("pt-BR")}` : ""}
                </span>
                {facetas && products.length > 0 && (
                  <BotaoDeFiltros facetas={facetas} filtros={filtros} ligados={filtrosLigados} total={filtrados.length} ordemPadrao={ordemPadrao} />
                )}
              </div>
            </div>

            {products.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-950 px-6 py-20 text-center text-slate-400">
                <p className="text-xl font-medium">Nenhum produto encontrado para esta busca.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
                {facetas && (
                  <FiltrosLaterais facetas={facetas} filtros={filtros} ligados={filtrosLigados} total={filtrados.length} ordemPadrao={ordemPadrao} />
                )}
                <div className="min-w-0 flex-1">
                  {daPagina.length === 0 ? (
                    <div className="rounded-2xl border border-slate-800 bg-slate-950 px-6 py-20 text-center text-slate-400">
                      <p className="text-xl font-medium">Nenhum produto bate com esses filtros.</p>
                      <p className="mt-2 text-sm">Tire algum filtro para ver mais resultados.</p>
                    </div>
                  ) : (
                    <>
                      <ProductList products={daPagina} semOrdenacao />
                      <Paginacao atual={paginaAtual} total={totalDePaginas} href={hrefDaPagina} rotulo="Paginação dos resultados" />
                    </>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {!navegando && <HomeLocalStoreInfo />}

        {!navegando && (
          <div className="mt-8">
            <QuickLeadSection
              title="Quer comprar ou consertar hoje?"
              description="Fale com a equipe da Balão da Informática pelo WhatsApp para confirmar estoque, retirada no Cambuí, entrega express ou assistência técnica."
              messageTemplate="Olá! Quero atendimento rápido da Balão da Informática para compra ou assistência técnica em Campinas e região."
              source="home"
              cityLabel="Campinas e Região"
              serviceLabel="Venda, Upgrade e Assistência Técnica"
              formTitle="Pedir retorno rápido"
            />
          </div>
        )}

        {!navegando && (
          <SeoContent title="LOJA DE INFORMATICA EM CAMPINAS COM WHATSAPP, RETIRADA E ASSISTENCIA TECNICA">
            <p className="mb-4 text-slate-300">
              A <strong>Balão da Informática Anchieta</strong> é a principal <strong>loja de informática em Campinas</strong> para quem busca
              <Link href="/pcgamer" className="underline decoration-[#E60012] underline-offset-2 hover:text-white"><strong>PC Gamer em Campinas</strong></Link>, <strong>notebooks</strong>, <strong>monitores gamer</strong>, <strong>smartphones</strong> e peças de hardware para upgrade (placas de vídeo RTX/Radeon,
              processadores Intel e AMD Ryzen, memórias RAM DDR4/DDR5, SSDs NVMe e fontes selo 80 Plus), periféricos gamer e <strong>assistência técnica especializada em Campinas</strong> com atendimento imediato no balcão e no WhatsApp.
              Compre online com desconto progressivo no PIX ou em até 12x sem juros no cartão de crédito e consulte nossa equipe no WhatsApp para conferir a disponibilidade imediata para retirada no balcão no Cambuí ou entrega express.
            </p>
            <ul className="list-none space-y-3 pl-0 text-slate-300">
              <li className="flex items-start gap-2">
                <span className="text-xl">📍</span>
                <span><strong>Loja física em Campinas:</strong> {SITE_CONFIG.address}. Presença local e balcão aberto para quem deseja comprar computador, notebook, peças e acessórios com total procedência, nota fiscal e garantia.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-xl">💬</span>
                <span><strong>Atendimento consultivo e ágil:</strong> converse diretamente com nossa equipe técnica pelo WhatsApp para esclarecer dúvidas de compatibilidade, solicitar orçamento de montagem e fechar seu pedido com rapidez.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-xl">🚀</span>
                <span><strong>Bancada técnica própria:</strong> montagem profissional de PC Gamer com cable management, testes de estresse, manutenção preventiva, formatação e conserto de computadores e notebooks.</span>
              </li>
            </ul>
          </SeoContent>
        )}
      </div>
    </div>
  );
}
