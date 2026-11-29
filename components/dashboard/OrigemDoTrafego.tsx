"use client";

import type { ResumoDeOrigem } from "@/lib/trafego-origem-metrics";

function formatar(n: number) {
  return n.toLocaleString("pt-BR");
}

function porcento(valor: number) {
  return `${Math.round(valor * 100).toLocaleString("pt-BR")}%`;
}

export function OrigemDoTrafego({ dados }: { dados: ResumoDeOrigem | null }) {
  if (!dados) return null;
  const maior = Math.max(1, ...dados.origens.map((linha) => linha.sessoes));
  return (
    <section className="mt-6 rounded-2xl border border-white/5 bg-[#161f32] p-4 sm:p-5" aria-label="Origem do tráfego">
      <h2 className="text-base font-bold">Origem do tráfego</h2>
      <p className="mt-1 text-xs text-slate-400">Sessão = uma visita de até 30 min sem parar.</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="py-2 pr-3 font-semibold">Origem</th>
              <th className="py-2 pr-3 font-semibold">Sessões</th>
              <th className="py-2 pr-3 font-semibold">Visitantes</th>
              <th className="py-2 pr-3 font-semibold">Páginas</th>
              <th className="py-2 pr-3 font-semibold">WhatsApp</th>
              <th className="py-2 font-semibold">% que clicou</th>
            </tr>
          </thead>
          <tbody>
            {dados.origens.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-4 text-slate-400">
                  Ainda não há origem neste período.
                </td>
              </tr>
            ) : (
              dados.origens.map((linha) => (
                <tr key={linha.tipo} className="border-t border-white/5">
                  <td className="py-3 pr-3">
                    <div className="font-semibold text-white">{linha.rotulo}</div>
                    <div className="mt-1 h-1.5 w-full max-w-[180px] rounded-full bg-white/10">
                      <div
                        className={`h-1.5 rounded-full ${linha.tipo === "google_ads" ? "bg-[#E60012]" : "bg-slate-300"}`}
                        style={{ width: `${Math.max(4, (linha.sessoes / maior) * 100)}%` }}
                      />
                    </div>
                  </td>
                  <td className="py-3 pr-3 font-bold">{formatar(linha.sessoes)}</td>
                  <td className="py-3 pr-3">{formatar(linha.visitantes)}</td>
                  <td className="py-3 pr-3">{formatar(linha.pageviews)}</td>
                  <td className="py-3 pr-3">{formatar(linha.whatsapp)}</td>
                  <td className="py-3">{porcento(linha.taxaWhatsApp)}</td>
                </tr>
              ))
            )}
            <tr className="border-t border-white/10 text-slate-300">
              <td className="py-3 pr-3">Sem origem registrada</td>
              <td colSpan={5} className="py-3">
                {formatar(dados.semOrigem.pageviews)} páginas (dados antigos ou navegador sem a origem)
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {dados.campanhas.length > 0 ? (
        <div className="mt-4">
          <h3 className="text-sm font-semibold">Campanhas do Ads (pelo link)</h3>
          <ul className="mt-2 space-y-1 text-sm text-slate-300">
            {dados.campanhas.map((linha) => (
              <li key={linha.utmCampaign}>
                {linha.utmCampaign}: {formatar(linha.sessoes)} sessões
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
