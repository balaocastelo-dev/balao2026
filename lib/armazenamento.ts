// Arquivos da loja (Arena, seminovos e o que mais usar a gaveta).
//
// A API interna continua a da gaveta: ler, gravar, lerArquivo, gravarArquivo.
// Onde grava, nesta ordem:
//   1. STORAGE_DRIVER=local (ou pasta) com STORAGE_DIR — disco do servidor;
//   2. STORAGE_DRIVER=blob, se BLOB_READ_WRITE_TOKEN ou BLOB_STORE_ID existir;
//   3. sem STORAGE_DRIVER: Blob se estiver configurado (produção na Vercel);
//      senão a pasta, se STORAGE_DIR ou ARENA_GAVETA_DIR existir;
//      senão a tabela arena_ajustes no MySQL; senão memória.
//
// JSON não sai por HTTP. Foto (chave fotos/…) o site serve em /arquivos/fotos/…
// e nas rotas que já existiam (/api/arena/foto e /api/seminovos/foto).

import { gravarArquivo, lerArquivo, tipoDaGaveta, type TipoDeGaveta } from "@/lib/arena/gaveta";

export type { TipoDeGaveta };

export function driverDeArquivos(): TipoDeGaveta {
  return tipoDaGaveta();
}

/** URL no próprio site. Null se a chave não for arquivo público. */
export function urlPublica(chave: string): string | null {
  if (!/^fotos\/[a-z0-9][a-z0-9._-]{0,160}\.(jpe?g|png|webp|gif)$/i.test(chave)) return null;
  return `/arquivos/${chave.split("/").map(encodeURIComponent).join("/")}`;
}

export async function gravarBytes(chave: string, corpo: Buffer, tipo: string) {
  await gravarArquivo(chave, corpo, tipo);
}

export async function lerBytes(chave: string) {
  return lerArquivo(chave);
}
