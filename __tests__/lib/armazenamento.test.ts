// @vitest-environment node
import { mkdtemp, readFile, rm } from "fs/promises";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@vercel/blob", () => ({
  get: vi.fn(),
  head: vi.fn(),
  put: vi.fn(),
  BlobNotFoundError: class BlobNotFoundError extends Error {},
  BlobPreconditionFailedError: class BlobPreconditionFailedError extends Error {},
}));

import { gravar, gravarArquivo, ler, lerArquivo, tipoDaGaveta } from "@/lib/arena/gaveta";
import { urlPublica } from "@/lib/armazenamento";

let dir = "";

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "balao-gaveta-"));
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.BLOB_STORE_ID;
  delete process.env.STORAGE_DRIVER;
  delete process.env.ARENA_GAVETA_DIR;
  delete process.env.MYSQL_HOST;
  process.env.STORAGE_DIR = dir;
});

afterEach(async () => {
  delete process.env.STORAGE_DIR;
  delete process.env.STORAGE_DRIVER;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  if (dir) await rm(dir, { recursive: true, force: true });
});

describe("gaveta no disco", () => {
  it("grava JSON com versão e foto com o tipo certo", async () => {
    expect(tipoDaGaveta()).toBe("pasta");
    const v1 = await gravar("config", { a: 1 }, null);
    await expect(gravar("config", { a: 2 }, null)).rejects.toThrow(/mudou/);
    await gravar("config", { a: 2 }, v1);
    expect((await ler<{ a: number }>("config")).dados).toEqual({ a: 2 });

    await gravarArquivo("fotos/piloto.png", Buffer.from("png"), "image/png");
    const arq = await lerArquivo("fotos/piloto.png");
    expect(arq?.corpo.toString()).toBe("png");
    expect(arq?.tipo).toBe("image/png");
    expect(urlPublica("fotos/piloto.png")).toBe("/arquivos/fotos/piloto.png");
    expect(urlPublica("config")).toBeNull();
    const tipo = await readFile(path.join(dir, "arena", "fotos", "piloto.png.tipo"), "utf8");
    expect(tipo).toBe("image/png");
  });

  it("com Blob configurado e sem STORAGE_DRIVER, o Blob continua", () => {
    process.env.BLOB_STORE_ID = "store_teste";
    expect(tipoDaGaveta()).toBe("blob");
  });

  it("STORAGE_DRIVER=local ganha do Blob", () => {
    process.env.BLOB_READ_WRITE_TOKEN = "token";
    process.env.STORAGE_DRIVER = "local";
    expect(tipoDaGaveta()).toBe("pasta");
  });

  it("recusa chave que sai da pasta", async () => {
    await expect(ler("../segredo")).rejects.toThrow();
  });
});
