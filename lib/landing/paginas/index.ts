import type { PaginaDeCaptacao } from "../tipos";
import { android } from "./android";
import { assistencia } from "./assistencia";
import { assistenciagames } from "./assistenciagames";
import { carregadores } from "./carregadores";
import { comoComprar } from "./como-comprar";
import { consignacao } from "./consignacao";
import { empresas } from "./empresas";
import { envioEEntrega } from "./envio-e-entrega";
import { formatacao } from "./formatacao";
import { imac } from "./imac";
import { iphone } from "./iphone";
import { macbook } from "./macbook";
import { manutencao } from "./manutencao";
import { notebookAcer, notebookAsus, notebookDell, notebookHp, notebookLenovo, notebookSamsung } from "./marcas-notebook";
import { microsoft } from "./microsoft";
import { microsoftOffice365 } from "./microsoft-office-365";
import { microsoftWindows } from "./microsoft-windows";
import { microsoftWindowsServer } from "./microsoft-windows-server";
import { montagempc } from "./montagempc";
import { notebooks } from "./notebooks";
import { pcgamer } from "./pcgamer";
import { pcgamer3d } from "./pcgamer3d";
import { promocao } from "./promocao";
import { qualPcGamer } from "./qual-pc-gamer";
import { recuperacaodados } from "./recuperacaodados";
import { reparoapple } from "./reparoapple";
import { sistemas } from "./sistemas";
import { sobreAEmpresa } from "./sobre-a-empresa";
import { sobreNos } from "./sobre-nos";
import { tonner } from "./tonner";
import { trocasEDevolucoes } from "./trocas-e-devolucoes";
import { upgradeSsd } from "./upgrade-ssd";
import { wendellApple } from "./wendell-apple";

/**
 * Todas as páginas de captação, por endereço. A /servicos-e-ofertas ficou de
 * fora: outra conversa a refez no mesmo dia (PR #60, lib/servicos-e-ofertas/). É daqui que sai a rede de links
 * ("Também resolvemos") e o mapa do site; cada `app/<slug>/page.tsx` lê a sua.
 * Página nova: crie o arquivo de conteúdo, acrescente aqui e no teste.
 */
export const PAGINAS: Record<string, PaginaDeCaptacao> = Object.fromEntries(
  [
    empresas,
    assistencia,
    manutencao,
    upgradeSsd,
    android,
    macbook,
    imac,
    iphone,
    formatacao,
    notebookDell,
    notebookLenovo,
    notebookAcer,
    notebookHp,
    notebookAsus,
    notebookSamsung,
    qualPcGamer,
    recuperacaodados,
    reparoapple,
    wendellApple,
    assistenciagames,
    montagempc,
    pcgamer,
    pcgamer3d,
    notebooks,
    carregadores,
    tonner,
    microsoft,
    microsoftWindows,
    microsoftWindowsServer,
    microsoftOffice365,
    consignacao,
    sistemas,
    promocao,
    envioEEntrega,
    trocasEDevolucoes,
    comoComprar,
    sobreAEmpresa,
    sobreNos,
  ].map((p) => [p.slug, p])
);

export function urlDaPagina(slug: string): string {
  return `https://www.balao.info/${slug}`;
}

export function paginaPorSlug(slug: string): PaginaDeCaptacao {
  const pagina = PAGINAS[slug];
  if (!pagina) throw new Error(`Página de captação sem conteúdo: ${slug}`);
  return pagina;
}
