import Link from "next/link";
import { ApagarVenda, LancarVenda, PuxarSistema } from "@/components/oquefazer/PlacarAcoes";
import { bancoLigado, listarVendas } from "@/lib/oquefazer/banco";
import { carregarPlanner, metaNoPeriodo } from "@/lib/oquefazer/planner";
import { diasDoMes, ehData, reais } from "@/lib/oquefazer/datas";
import { IDS_PESSOA, nomeDaPessoa } from "@/lib/oquefazer/pessoas";

export const dynamic = "force-dynamic";

function somar(vendas: { pessoa: string; qtd: number; valor: number }[], pessoa: string): { qtd: number; valor: number } {
  return vendas.filter((v) => v.pessoa === pessoa).reduce(
    (acc, v) => ({ qtd: acc.qtd + v.qtd, valor: acc.valor + v.valor }),
    { qtd: 0, valor: 0 }
  );
}

export default async function PaginaDoPlacar({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sp = await searchParams;
  const pedido = typeof sp.mes === "string" && /^2027-(0[1-9]|1[0-2])$/.test(sp.mes) ? sp.mes : "2027-01";
  const mes = Number(pedido.slice(5, 7));
  const dias = diasDoMes(2027, mes);
  const de = dias[0];
  const ate = dias[dias.length - 1];
  const planner = carregarPlanner();
  const metaMes = metaNoPeriodo(de, ate, planner);
  const metaAno = planner.metas;
  let vendas: Awaited<ReturnType<typeof listarVendas>> = [];
  let aviso = "";
  if (!bancoLigado()) aviso = "Banco da loja sem configuração (MYSQL_*). O placar mostra a meta, mas o realizado não grava.";
  else {
    try {
      vendas = await listarVendas("2027-01-01", "2027-12-31");
    } catch {
      aviso = "Não consegui ler as vendas agora.";
    }
  }
  const doMes = vendas.filter((v) => v.dia >= de && v.dia <= ate);
  const totalAno = IDS_PESSOA.reduce((n, id) => n + somar(vendas, id).qtd, 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Placar de 1.000 PCs</h1>
        <p className="mt-1 text-sm text-slate-400">
          Realizado no ano: {totalAno} de 1.000. Meta do mês soma o roteiro; dia que ainda não está no arquivo usa a meta anual dividida por 365.
        </p>
      </div>
      {aviso ? <p className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">{aviso}</p> : null}
      {planner.exemplo ? (
        <p className="text-sm text-slate-500">As metas diárias de exemplo cobrem poucos dias. O resto do mês entra como cota prevista até o arquivo completo chegar.</p>
      ) : null}

      <div className="flex gap-2 overflow-x-auto">
        {Array.from({ length: 12 }, (_, i) => {
          const id = `2027-${String(i + 1).padStart(2, "0")}`;
          return (
            <Link key={id} href={`/oquefazer/placar?mes=${id}`} className={`shrink-0 rounded-full px-3 py-2 text-sm ${id === pedido ? "bg-[#E60012]" : "bg-white/5"}`}>
              {id.slice(5)}
            </Link>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-white/5 text-xs uppercase text-slate-400">
            <tr>
              <th className="px-3 py-2">Pessoa</th>
              <th className="px-3 py-2">Meta mês</th>
              <th className="px-3 py-2">PCs mês</th>
              <th className="px-3 py-2">Valor mês</th>
              <th className="px-3 py-2">Meta ano</th>
              <th className="px-3 py-2">PCs ano</th>
            </tr>
          </thead>
          <tbody>
            {IDS_PESSOA.map((id) => {
              const mesFeito = somar(doMes, id);
              const anoFeito = somar(vendas, id);
              return (
                <tr key={id} className="border-t border-white/10">
                  <td className="px-3 py-3 font-medium">{nomeDaPessoa(id)}</td>
                  <td className="px-3 py-3">{metaMes[id]}</td>
                  <td className="px-3 py-3">{mesFeito.qtd}</td>
                  <td className="px-3 py-3">{reais(mesFeito.valor)}</td>
                  <td className="px-3 py-3">{metaAno[id]}</td>
                  <td className="px-3 py-3">
                    {anoFeito.qtd}
                    <span className="ml-1 text-xs text-slate-500">{pct(anoFeito.qtd, metaAno[id])}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <LancarVenda />
        <PuxarSistema de={de} ate={ate} />
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-medium">Lançamentos do mês</h2>
        {doMes.length === 0 ? <p className="text-sm text-slate-500">Nenhuma venda neste mês.</p> : null}
        {doMes.map((venda) => (
          <article key={venda.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 px-3 py-2 text-sm">
            <div>
              <p>
                {nomeDaPessoa(venda.pessoa)} · {venda.qtd} PC{venda.qtd > 1 ? "s" : ""} · {reais(venda.valor)}
              </p>
              <p className="text-xs text-slate-500">
                {ehData(venda.dia) ? venda.dia.split("-").reverse().join("/") : venda.dia} · {venda.origem === "sistema" ? "MEU BLING" : "manual"}
                {venda.item ? ` · ${venda.item}` : ""}
              </p>
            </div>
            {venda.origem === "manual" ? <ApagarVenda id={venda.id} /> : null}
          </article>
        ))}
      </section>
    </div>
  );
}

function pct(feito: number, meta: number): string {
  if (!meta) return "";
  return `${Math.round((feito / meta) * 100)}%`;
}
