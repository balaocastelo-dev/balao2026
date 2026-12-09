// Equipe da meta de 1.000 PCs em 2027.
// Os ids são os do arquivo planner-2027.json. "brendom" é o nome pedido
// pelo dono (a página pessoal antiga do CRM continua em /brendon).

export const PESSOAS = [
  { id: "thiago", nome: "Thiago", papel: "B2B e empresas" },
  { id: "julia", nome: "Julia", papel: "Loja e WhatsApp" },
  { id: "brendom", nome: "Brendom", papel: "Loja e WhatsApp" },
  { id: "isabella", nome: "Isabella", papel: "Loja e WhatsApp" },
  { id: "assistencia", nome: "Assistência", papel: "Assistência técnica" },
] as const;

export type PessoaId = (typeof PESSOAS)[number]["id"];

export const IDS_PESSOA: PessoaId[] = PESSOAS.map((p) => p.id);

export function ehPessoa(valor: string): valor is PessoaId {
  return (IDS_PESSOA as string[]).includes(valor);
}

export function nomeDaPessoa(id: string): string {
  return PESSOAS.find((p) => p.id === id)?.nome ?? id;
}

export type Metas = Record<PessoaId, number>;

export function metasZeradas(): Metas {
  return { thiago: 0, julia: 0, brendom: 0, isabella: 0, assistencia: 0 };
}

export function lerMetas(bruto: Record<string, unknown> | undefined): Metas {
  const base = metasZeradas();
  if (!bruto) return base;
  for (const id of IDS_PESSOA) {
    const n = Number(bruto[id]);
    if (Number.isFinite(n) && n >= 0) base[id] = n;
  }
  return base;
}
