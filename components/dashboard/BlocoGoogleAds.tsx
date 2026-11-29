"use client";

import type { ResumoAds } from "@/lib/ads-metrics";
import type { ResumoDeOrigem } from "@/lib/trafego-origem-metrics";

function formatar(n: number) {
  return n.toLocaleString("pt-BR");
}

function dinheiro(n: number) {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function porcento(n: number) {
  return `${(n * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

const COR: Record<string, string> = {
  ok: "border-emerald-400/40 bg-emerald-400/10 text-emerald-100",
  atencao: "border-amber-400/40 bg-amber-400/10 text-amber-100",
  critico: "border-red-400/40 bg-red-950/40 text-red-100",
};

export function BlocoGoogleAds({ ads, origem }: { ads: ResumoAds | null; origem: ResumoDeOrigem | null }) {
  if (!ads || ads.aviso === "Sem dados do Google Ads ainda") {
    return (
      <section className="mt-6 rounded-2xl border border-dashed border-white/15 p-4 text-sm text-slate-300">
        Conecte o Script do Google Ads — o passo a passo está em docs/google-ads-script.js. Enquanto isso, a origem
        do site continua valendo.
      </section>
    );
  }

  const leadsSite = (origem?.total.whatsapp || 0) + (origem?.total.telefone || 0) + (origem?.total.email || 0);
  const leadsAnuncio = ads.contatosDiretosDoAnuncio.ligacoes + ads.contatosDiretosDoAnuncio.mensagens;
  const cobertura = ads.conferencia;
  const faixa = cobertura.nivel ? COR[cobertura.nivel] : "border-white/10 bg-[#121826] text-slate-200";

  return (
    <section className="mt-6" aria-label="Google Ads">
      <div className={`rounded-2xl border px-4 py-3 text-sm ${faixa}`}>
        <p className="font-semibold">
          Cliques do Ads: {formatar(cobertura.cliquesAds)} · Visitas do Ads registradas no site:{" "}
          {formatar(cobertura.sessoesAdsNoSite)}
          {cobertura.nivel ? ` · Cobertura ${porcento(cobertura.cobertura)}` : " · Cobertura de hoje vale depois das 10h"}
        </p>
        <p className="mt-1 text-xs opacity-90">
          Os cliques do Google contam quem clicou no anúncio; as visitas do site contam quem chegou a carregar a página. A
          diferença normal é de 10–30%.
        </p>
        {ads.aviso ? <p className="mt-1 text-xs">{ads.aviso}</p> : null}
      </div>

      <div className="mt-4 rounded-2xl border border-white/5 bg-[#161f32] p-4 sm:p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base font-bold">Google Ads</h2>
          {ads.atualizadoEm ? <p className="text-xs text-slate-400">Atualizado às {ads.atualizadoEm.slice(11, 16)}</p> : null}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-6">
          <Mini titulo="Cliques" valor={formatar(ads.total.cliques)} />
          <Mini titulo="Impressões" valor={formatar(ads.total.impressoes)} />
          <Mini titulo="CTR" valor={porcento(ads.total.ctr)} />
          <Mini titulo="Custo" valor={dinheiro(ads.total.custoBRL)} />
          <Mini titulo="CPC médio" valor={dinheiro(ads.total.cpcMedio)} />
          <Mini titulo="Conversões" valor={formatar(ads.total.conversoes)} />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs uppercase text-slate-400">
              <tr>
                <th className="py-2 pr-3">Campanha</th>
                <th className="py-2 pr-3">Cliques</th>
                <th className="py-2 pr-3">Custo</th>
                <th className="py-2">Conversões</th>
              </tr>
            </thead>
            <tbody>
              {ads.campanhas.slice(0, 5).map((linha) => (
                <tr key={linha.id} className="border-t border-white/5">
                  <td className="py-2 pr-3">{linha.nome}</td>
                  <td className="py-2 pr-3">{formatar(linha.cliques)}</td>
                  <td className="py-2 pr-3">{dinheiro(linha.custoBRL)}</td>
                  <td className="py-2">{formatar(linha.conversoes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {ads.conversoesPorAcao.length > 0 ? (
          <div className="mt-4 overflow-x-auto">
            <h3 className="text-sm font-semibold">Conversões por ação</h3>
            <table className="mt-2 w-full min-w-[480px] text-left text-sm">
              <tbody>
                {ads.conversoesPorAcao.map((linha) => (
                  <tr key={linha.acao} className="border-t border-white/5">
                    <td className="py-2 pr-3">{linha.acao}</td>
                    <td className="py-2">{formatar(linha.conversoes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        <p className="mt-4 text-sm text-slate-200">
          Contatos feitos direto no anúncio: {formatar(ads.contatosDiretosDoAnuncio.ligacoes)} ligações ·{" "}
          {formatar(ads.contatosDiretosDoAnuncio.mensagens)} mensagens (não passam pelo site)
        </p>

        <article className="mt-4 rounded-xl border border-[#E60012]/40 bg-[#E60012]/10 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#ffb4b8]">Leads (estimativa)</p>
          <p className="mt-1 text-3xl font-black text-white">{formatar(leadsSite + leadsAnuncio)}</p>
          <p className="mt-1 text-xs text-slate-300">
            {formatar(origem?.total.whatsapp || 0)} WhatsApp do site · {formatar(origem?.total.telefone || 0)} ligações do site ·{" "}
            {formatar(origem?.total.email || 0)} e-mails do site · {formatar(ads.contatosDiretosDoAnuncio.ligacoes)} ligações do anúncio ·{" "}
            {formatar(ads.contatosDiretosDoAnuncio.mensagens)} mensagens do anúncio
          </p>
        </article>
      </div>
    </section>
  );
}

function Mini({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div>
      <p className="text-xs uppercase text-slate-400">{titulo}</p>
      <p className="text-lg font-black">{valor}</p>
    </div>
  );
}
