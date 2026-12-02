import { unstable_cache, revalidateTag } from "next/cache";
import {
  getCategories,
  getCarouselImages,
  getHomeBlocks,
  getProducts,
  getProductsPaginated,
  getProductByIdentifier,
  getProductsByExactCategories,
  getProductsByCategoryFullPath,
  searchProductsByKeywords,
  buscarProdutosPorTermos,
  getComputadoresDaVitrine,
  getCandidatosANotebook,
  getProdutosComQueda,
  getCandidatosPorOrigens,
} from "./db";
import { listVitrinePagesPublic } from "./vitrine/db";
import {
  comEspelho,
  espelhoPaginado,
  espelhoTodos,
  espelhoPorIdentificador,
  espelhoPorCategoriasExatas,
  espelhoPorCaminhoDeCategoria,
  espelhoPorPalavrasChave,
  espelhoPorTodosOsTermos,
  lerCategoriasDoEspelho,
  lerBannersDoEspelho,
} from "./catalogo-espelho";
import { casaComTermos } from "./catalogo/filtros";
import { montarVitrine, RAIZ_DESKTOPS, RAIZ_NOTEBOOKS, type VitrinePremium } from "./catalogo/vitrine-premium";
import { selecionarCandidatosDoQuiz, type CandidatoDoQuiz } from "./quiz/catalogo";
import { selecionarNotebooks, type VitrineDeNotebooks } from "./catalogo/notebooks";
import { montarFileiras, type VitrineDePcGamer } from "./catalogo/pc-gamer";
import type { Product } from "./utils";
import { DIAS_NA_VITRINE } from "./precos/queda";
import {
  montarFileiras as montarFileirasDaPagina,
  naCategoria,
  normalizar,
  origensDasRegras,
  type FileiraPronta,
} from "./landing/vitrine";
import type { RegraDeVitrine } from "./landing/tipos";
import {
  caminhosDoPlano,
  montarBase,
  planoDeSugestoes,
  type BaseDeSugestoes,
} from "./catalogo/sugestoes";

const listaVazia = (itens: unknown[]) => !Array.isArray(itens) || itens.length === 0;

/**
 * Etiqueta única do catálogo. Toda leitura de produto é marcada com ela, e
 * qualquer alteração no admin a invalida — é assim que o CRM enxerga na hora
 * o que foi mudado no site.
 */
export const TAG_PRODUTOS = "products";

/**
 * Produtos com queda de preço nos últimos dias (container da página inicial e
 * /queda-de-preco). Sem espelho: se o banco não responder, o container some.
 */
export const getCachedQuedasDePreco = unstable_cache(
  async () => getProdutosComQueda(new Date(Date.now() - DIAS_NA_VITRINE * 86_400_000).toISOString()),
  ["quedas-de-preco"],
  { revalidate: 120, tags: [TAG_PRODUTOS] }
);

/**
 * Catálogo com cache e espelho de contingência.
 */
export const getCachedProducts = unstable_cache(
  async () => comEspelho(() => getProducts(), espelhoTodos, listaVazia),
  ["products-all-v2"],
  { revalidate: 120, tags: [TAG_PRODUTOS] }
);

export function getCachedProductsPaginated(opts: {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  sort?: "price_asc" | "recent";
}) {
  const chave = [
    "products-paginated",
    String(opts.page ?? 1),
    String(opts.limit ?? 50),
    opts.search ?? "",
    opts.category ?? "",
    opts.sort ?? "",
  ];

  return unstable_cache(
    async () =>
      comEspelho(
        () => getProductsPaginated(opts),
        (produtos) => espelhoPaginado(produtos, opts),
        (resultado) => !resultado || !Array.isArray(resultado.products) || resultado.total === 0
      ),
    chave,
    { revalidate: 120, tags: [TAG_PRODUTOS] }
  )();
}

/**
 * Derruba o cache do catálogo e avisa a VPS para sincronizar.
 */
export function invalidarCacheProdutos() {
  const servidor = (
    process.env.WHATSAPP_PANEL_SERVER_URL ||
    process.env.NEXT_PUBLIC_WHATSAPP_PANEL_SERVER_URL ||
    "https://srv1963897.hstgr.cloud"
  ).replace(/\/$/, "");

  if (servidor) {
    fetch(`${servidor}/api/crm/catalogo/atualizar`, {
      method: "POST",
      signal: AbortSignal.timeout(5000),
    }).catch(() => {});
  }

  try {
    revalidateTag(TAG_PRODUTOS, { expire: 0 });
  } catch (error) {
    console.warn("[cache] Não consegui invalidar o catálogo:", error);
  }
}

/**
 * As consultas de catálogo que faltavam ter contingência.
 *
 * Por que isto existe: quando o banco da Hostinger estoura a cota de 500
 * conexões por hora, `lib/db.ts` engole o erro e devolve lista vazia em
 * silêncio. O resultado é a LOJA INTEIRA aparecendo sem produto para o
 * cliente — home, categoria e página de produto — mesmo com a cópia da VPS
 * cheia, com os 4.100 produtos. Cada função abaixo tenta o banco e, se vier
 * vazio ou falhar, responde pela cópia.
 */

/** Página de produto. Devolve null de verdade quando o produto não existe. */
export function getCachedProductByIdentifier(identificador: string) {
  const chave = ["product-by-id", String(identificador || "")];
  return unstable_cache(
    async () =>
      comEspelho<Product | null>(
        () => getProductByIdentifier(identificador),
        (produtos) => espelhoPorIdentificador(produtos, identificador),
        (achado) => !achado
      ),
    chave,
    { revalidate: 120, tags: [TAG_PRODUTOS] }
  )();
}

/** Blocos da home montados por categoria exata. */
export function getCachedProductsByExactCategories(nomes: string[]) {
  const chave = ["products-exact-categories", nomes.join("|")];
  return unstable_cache(
    async () =>
      comEspelho<Product[]>(
        () => getProductsByExactCategories(nomes),
        (produtos) => espelhoPorCategoriasExatas(produtos, nomes),
        listaVazia
      ),
    chave,
    { revalidate: 120, tags: [TAG_PRODUTOS] }
  )();
}

/** Página /categoria/<caminho>, incluindo as subcategorias. */
export function getCachedProductsByCategoryFullPath(caminho: string) {
  const chave = ["products-category-path-v2", String(caminho || "")];
  return unstable_cache(
    async () =>
      comEspelho<Product[]>(
        () => getProductsByCategoryFullPath(caminho),
        (produtos) => espelhoPorCaminhoDeCategoria(produtos, caminho),
        listaVazia
      ),
    chave,
    { revalidate: 120, tags: [TAG_PRODUTOS] }
  )();
}

/** As páginas de serviço (PC gamer, notebooks, assistência…). */
export function getCachedProductsByKeywords(palavras: string[], limite = 24) {
  const chave = ["products-keywords", palavras.join("|"), String(limite)];
  return unstable_cache(
    async () =>
      comEspelho<Product[]>(
        () => searchProductsByKeywords(palavras, limite),
        (produtos) => espelhoPorPalavrasChave(produtos, palavras, limite),
        listaVazia
      ),
    chave,
    { revalidate: 120, tags: [TAG_PRODUTOS] }
  )();
}

/** Caixa de busca do site: todos os termos precisam bater. */
export function getCachedSearchByTerms(termos: string[], limite = 10) {
  const chave = ["products-search-terms", termos.join("|"), String(limite)];
  return unstable_cache(
    async () =>
      comEspelho<Product[]>(
        async () => searchProductsByKeywords(termos, limite),
        (produtos) => produtos.filter((p) => casaComTermos(p, termos)).slice(0, limite),
        listaVazia
      ),
    chave,
    { revalidate: 120, tags: [TAG_PRODUTOS] }
  )();
}

/**
 * Página de resultados da busca: todos os termos, sem o teto de 10 da caixa de
 * pesquisa. O resultado inteiro alimenta o painel de filtros.
 */
export function getCachedBuscaCompleta(termos: string[], limite = 1500) {
  const chave = ["products-busca-completa", termos.join("|"), String(limite)];
  return unstable_cache(
    async () =>
      comEspelho<Product[]>(
        () => buscarProdutosPorTermos(termos, limite),
        (produtos) => produtos.filter((p) => casaComTermos(p, termos)).slice(0, limite),
        listaVazia
      ),
    chave,
    { revalidate: 120, tags: [TAG_PRODUTOS] }
  )();
}

/**
 * Seleção das páginas /premium e /ia-local: os computadores mais caros da loja
 * e as máquinas que atendem ao critério de IA local.
 *
 * As duas páginas dividem esta mesma leitura — uma consulta ao banco a cada
 * cinco minutos, no máximo, por causa do teto de 500 conexões por hora. O que
 * fica guardado é a seleção pronta (uns duzentos itens enxutos), não os quase
 * três mil computadores do catálogo: o cache do Next recusa entrada com mais
 * de 2 MB.
 */
export const getCachedVitrinePremium = unstable_cache(
  async (): Promise<VitrinePremium> => {
    const computadores = await comEspelho<Product[]>(
      () => getComputadoresDaVitrine(),
      (produtos) => [
        ...espelhoPorCaminhoDeCategoria(produtos, RAIZ_DESKTOPS),
        ...espelhoPorCaminhoDeCategoria(produtos, RAIZ_NOTEBOOKS),
      ],
      listaVazia
    );
    return montarVitrine(computadores);
  },
  ["vitrine-premium-v1"],
  { revalidate: 300, tags: [TAG_PRODUTOS] }
);

/**
 * Vitrine da página /notebooks: só notebooks, do mais barato para o mais caro.
 *
 * A consulta traz a categoria de notebooks e os produtos cujo nome começa por
 * "Notebook"/"MacBook"; `selecionarNotebooks` tira acessório, indisponível e
 * repetido. Se o banco falhar ou vier vazio, a mesma seleção é feita sobre a
 * cópia do catálogo.
 */
export const getCachedNotebooks = unstable_cache(
  async (): Promise<VitrineDeNotebooks<Product>> =>
    comEspelho<VitrineDeNotebooks<Product>>(
      async () => selecionarNotebooks(await getCandidatosANotebook()),
      (produtos) => selecionarNotebooks(produtos),
      (vitrine) => !vitrine || vitrine.total === 0
    ),
  ["notebooks-vitrine-v1"],
  { revalidate: 300, tags: [TAG_PRODUTOS] }
);

/**
 * Fileiras da página /pcgamer: só PC gamer, separado por memória da placa de
 * vídeo, setups com monitor, linha do Ryzen e PCs de elite.
 *
 * Lê os computadores do catálogo uma vez a cada cinco minutos (a mesma
 * consulta enxuta das páginas /premium e /ia-local) e guarda só as fileiras
 * prontas, uns cem produtos: os dois mil e tantos PCs não cabem no cache do
 * Next. Se o banco falhar ou vier vazio, as fileiras saem da cópia do catálogo.
 */
export const getCachedVitrinePcGamer = unstable_cache(
  async (): Promise<VitrineDePcGamer<Product>> =>
    comEspelho<VitrineDePcGamer<Product>>(
      async () => montarFileiras(await getComputadoresDaVitrine()),
      (produtos) => montarFileiras(espelhoPorCaminhoDeCategoria(produtos, RAIZ_DESKTOPS)),
      (vitrine) => !vitrine || vitrine.total === 0
    ),
  ["pcgamer-fileiras-v2"],
  { revalidate: 300, tags: [TAG_PRODUTOS] }
);

/**
 * Amostra do catálogo para o quiz /quiz. Uma leitura a cada cinco minutos,
 * igual às vitrines: guarda só as dezenas de máquinas que o quiz compara,
 * não os milhares de computadores. Sem banco, sai da cópia do catálogo.
 */
export const getCachedCandidatosDoQuiz = unstable_cache(
  async (): Promise<CandidatoDoQuiz[]> => {
    const lista = await comEspelho<CandidatoDoQuiz[]>(
      async () => selecionarCandidatosDoQuiz(await getComputadoresDaVitrine()),
      (produtos) =>
        selecionarCandidatosDoQuiz([
          ...espelhoPorCaminhoDeCategoria(produtos, RAIZ_DESKTOPS),
          ...espelhoPorCaminhoDeCategoria(produtos, RAIZ_NOTEBOOKS),
        ]),
      (lista) => !Array.isArray(lista) || lista.length === 0
    );
    return lista;
  },
  ["quiz-pc-candidatos-v2"],
  { revalidate: 300, tags: [TAG_PRODUTOS] }
);

/**
 * Fileiras das páginas de captação (/manutencao, /toner, /reparoapple...).
 *
 * Pede ao banco só as categorias e os começos de nome que as regras da página
 * usam, monta as fileiras (lib/landing/vitrine.ts) e guarda só o resultado —
 * algumas dezenas de produtos, bem abaixo do limite de 2 MB do cache do Next.
 * Sem banco, a mesma seleção sai da cópia do catálogo.
 */
export function getCachedFileirasDaPagina(slug: string, regras: RegraDeVitrine[]) {
  const origens = origensDasRegras(regras);
  const chave = ["landing-fileiras-v1", slug, JSON.stringify(regras)];
  return unstable_cache(
    async (): Promise<FileiraPronta<Product>[]> =>
      comEspelho<FileiraPronta<Product>[]>(
        async () => montarFileirasDaPagina(await getCandidatosPorOrigens(origens), regras),
        (produtos) =>
          montarFileirasDaPagina(
            produtos.filter(
              (p) =>
                naCategoria(p.category, origens.categorias) ||
                origens.nomes.some((n) => normalizar(p.name).startsWith(n))
            ),
            regras
          ),
        (fileiras) => !Array.isArray(fileiras) || fileiras.length === 0
      ),
    chave,
    { revalidate: 300, tags: [TAG_PRODUTOS] }
  )();
}

/**
 * Base das sugestões da página do produto (lib/catalogo/sugestoes.ts), por
 * categoria: os parecidos da categoria e os candidatos de cada grupo "combina
 * com". Uma consulta enxuta por categoria a cada 30 minutos, no máximo (cota
 * de 500 conexões/hora do banco); a escolha para cada produto é feita na hora,
 * sem banco. Guarda só os campos do card, no máximo ~1.500 itens.
 */
export function getCachedBaseDeSugestoes(categoria: string) {
  const plano = planoDeSugestoes(categoria);
  const caminhos = caminhosDoPlano(plano);
  return unstable_cache(
    async (): Promise<BaseDeSugestoes> =>
      comEspelho<BaseDeSugestoes>(
        async () => montarBase(await getCandidatosPorOrigens({ categorias: caminhos, nomes: [] }), plano),
        (produtos) => montarBase(produtos.filter((p) => naCategoria(p.category, caminhos)), plano),
        (base) => !base || (base.parecidos.length === 0 && base.combina.every((g) => g.length === 0))
      ),
    ["sugestoes-v1", plano.categoria],
    { revalidate: 1800, tags: [TAG_PRODUTOS] }
  )();
}

export const TAG_CATEGORIAS = "categories";

export const getCachedCategories = unstable_cache(
  async () => {
    try {
      const doBanco = await getCategories();
      if (Array.isArray(doBanco) && doBanco.length > 0) return doBanco;
    } catch {}
    return lerCategoriasDoEspelho();
  },
  ["categories"],
  { revalidate: 300, tags: [TAG_CATEGORIAS] }
);

export function invalidarCacheCategorias() {
  try {
    revalidateTag(TAG_CATEGORIAS, { expire: 0 });
  } catch (error) {
    console.warn("[cache] Não consegui invalidar as categorias:", error);
  }
}

export const getCachedCarouselImages = unstable_cache(
  async () => {
    try {
      const doBanco = await getCarouselImages(true);
      if (Array.isArray(doBanco) && doBanco.length > 0) return doBanco;
    } catch {}
    const daCopia = await lerBannersDoEspelho();
    return daCopia.filter((b) => b.active !== false);
  },
  ["carousel-images"],
  { revalidate: 300, tags: ["carousel"] }
);

export const getCachedHomeBlocks = unstable_cache(
  async () => getHomeBlocks(true),
  ["home-blocks"],
  { revalidate: 300, tags: ["home-blocks"] }
);

export const getCachedVitrinePages = unstable_cache(
  async () => listVitrinePagesPublic(),
  ["vitrine-pages-public"],
  { revalidate: 300, tags: ["vitrine"] }
);
