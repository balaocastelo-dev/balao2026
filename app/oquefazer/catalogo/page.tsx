import { carregarCatalogo, ROTULO_CATEGORIA, ROTULO_CONFIG, urlDaImagem, type PcDoCatalogo } from "@/lib/oquefazer/catalogo";
import { reais } from "@/lib/oquefazer/datas";
import { urlDoWhatsApp } from "@/lib/contato";

export const metadata = { title: "Catálogo de PCs" };

export default function PaginaDoCatalogo() {
  const pcs = carregarCatalogo();
  const exemplo = pcs.some((pc) => pc.exemplo);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Catálogo de PCs</h1>
        <p className="mt-1 text-sm text-slate-400">
          {exemplo
            ? "Estes cards são EXEMPLO. O catálogo dos 12 PCs entra em data/oquefazer/catalogo-pcs.json e as fotos em public/oquefazer/."
            : `${pcs.length} computadores publicados.`}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {pcs.map((pc) => (
          <Card key={pc.id} pc={pc} />
        ))}
      </div>
    </div>
  );
}

function Card({ pc }: { pc: PcDoCatalogo }) {
  const foto = urlDaImagem(pc);
  const preco = reais(pc.preco);
  const mensagem = `Olá! Vim pelo site da Balão da Informática Anchieta e quero saber do ${pc.nome} (${preco}).`;
  return (
    <article className="overflow-hidden rounded-2xl border border-white/10 bg-[#10182b]">
      {foto ? <img src={foto} alt={pc.nome} className="h-44 w-full object-cover" /> : <div className="h-44 bg-[#E60012]/20" />}
      <div className="space-y-3 p-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">{ROTULO_CATEGORIA[pc.categoria] || pc.categoria}</p>
          <h2 className="text-lg font-semibold">{pc.nome}</h2>
          {pc.vendas2026 > 0 ? <p className="text-xs text-slate-500">{pc.vendas2026} vendas em 2026</p> : null}
          <p className="mt-1 text-sm text-slate-300">{pc.descricao}</p>
        </div>
        <dl className="space-y-1 text-sm">
          {(Object.keys(ROTULO_CONFIG) as (keyof typeof ROTULO_CONFIG)[]).map((campo) =>
            pc.config[campo] ? (
              <div key={campo} className="flex justify-between gap-3">
                <dt className="text-slate-500">{ROTULO_CONFIG[campo]}</dt>
                <dd className="text-right">{pc.config[campo]}</dd>
              </div>
            ) : null
          )}
        </dl>
        <div>
          <p className="text-xl font-semibold text-[#E60012]">{preco}</p>
          {pc.precoParcelado ? <p className="text-xs text-slate-400">{pc.precoParcelado}</p> : null}
        </div>
        <a
          href={urlDoWhatsApp(mensagem)}
          className="flex min-h-11 items-center justify-center rounded-full bg-[#16a34a] px-4 text-sm font-medium text-white"
        >
          Chamar no WhatsApp
        </a>
      </div>
    </article>
  );
}
