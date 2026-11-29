"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AVISO_VISITAS_SEM_DATA, type AvisosDoTrafego, type PeriodoTrafego, type ResumoDeTrafego } from "@/lib/trafego";
import type { ResumoAds } from "@/lib/ads-metrics";
import type { ResumoDeOrigem } from "@/lib/trafego-origem-metrics";
import { BlocoGoogleAds } from "@/components/dashboard/BlocoGoogleAds";
import { OrigemDoTrafego } from "@/components/dashboard/OrigemDoTrafego";

const PERIODOS: { id: PeriodoTrafego; rotulo: string }[] = [
  { id: "hoje", rotulo: "Hoje" },
  { id: "ontem", rotulo: "Ontem" },
  { id: "7d", rotulo: "7 dias" },
  { id: "30d", rotulo: "30 dias" },
  { id: "tudo", rotulo: "Desde o início" },
];

const VAZIO: ResumoDeTrafego = {
  periodo: "hoje",
  desde: "",
  ate: "",
  visitantesUnicos: 0,
  pageviews: 0,
  onlineAgora: 0,
  cliques: 0,
  whatsapp: 0,
  paginas: [],
  cliquesPorTipo: [],
  aviso: null,
  avisos: { resumo: null, online: null, paginas: null, cliques: null },
  avisoHistorico: null,
};

function formatar(n: number) {
  return n.toLocaleString("pt-BR");
}

function horaDeBrasilia(iso: string) {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "";
  return data.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
}

function caminhoDoSite(path: string) {
  return path.startsWith("/") && !path.includes(":") && !path.startsWith("//");
}

export default function MovimentoDoSite() {
  const [periodo, setPeriodo] = useState<PeriodoTrafego>("hoje");
  const [dados, setDados] = useState<ResumoDeTrafego>(VAZIO);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [onlineEm, setOnlineEm] = useState("");
  const [origem, setOrigem] = useState<ResumoDeOrigem | null>(null);
  const [ads, setAds] = useState<ResumoAds | null>(null);

  const carregar = useCallback(async (proximo: PeriodoTrafego, silencioso = false) => {
    if (!silencioso) setCarregando(true);
    setErro("");
    try {
      const resposta = await fetch(`/api/dashboard/trafego?periodo=${proximo}`, { cache: "no-store" });
      if (resposta.status === 401) {
        setErro("A sessão do painel venceu. Atualize a página e entre de novo.");
        return;
      }
      if (!resposta.ok) {
        setErro("Não foi possível carregar o movimento agora.");
        return;
      }
      const json = (await resposta.json()) as ResumoDeTrafego;
      setDados(json);
      setOnlineEm(json.ate);
      const [origemRes, adsRes] = await Promise.all([
        fetch(`/api/dashboard/origem?periodo=${proximo}`, { cache: "no-store" }),
        fetch(`/api/dashboard/ads?periodo=${proximo}`, { cache: "no-store" }),
      ]);
      if (origemRes.ok) setOrigem((await origemRes.json()) as ResumoDeOrigem);
      if (adsRes.ok) setAds((await adsRes.json()) as ResumoAds);
    } catch {
      setErro("Não foi possível carregar o movimento agora.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar(periodo);
  }, [periodo, carregar]);

  useEffect(() => {
    if (periodo !== "hoje") return;
    const id = window.setInterval(() => void carregar("hoje", true), 60_000);
    return () => window.clearInterval(id);
  }, [periodo, carregar]);

  useEffect(() => {
    const id = window.setInterval(async () => {
      try {
        const resposta = await fetch("/api/dashboard/online", { cache: "no-store" });
        if (!resposta.ok) return;
        const json = (await resposta.json()) as { onlineAgora?: number; atualizadoEm?: string; aviso?: string | null };
        if (typeof json.onlineAgora === "number") {
          setDados((atual) => ({
            ...atual,
            onlineAgora: json.onlineAgora ?? 0,
            avisos: {
              resumo: atual.avisos?.resumo ?? null,
              paginas: atual.avisos?.paginas ?? null,
              cliques: atual.avisos?.cliques ?? null,
              online: json.aviso ?? null,
            },
          }));
          if (json.atualizadoEm) setOnlineEm(json.atualizadoEm);
        }
      } catch {
        // O próximo ciclo tenta de novo. A página não quebra.
      }
    }, 20_000);
    return () => window.clearInterval(id);
  }, []);

  const online = dados.onlineAgora;
  const avisos: AvisosDoTrafego = dados.avisos ?? { resumo: null, online: null, paginas: null, cliques: null };
  const semMovimento =
    !carregando && dados.pageviews === 0 && dados.cliques === 0 && dados.paginas.length === 0 && dados.cliquesPorTipo.length === 0;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 text-white sm:px-6 sm:py-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E60012]">balao.info</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">Movimento do site</h1>
          <p className="mt-2 max-w-xl text-sm text-slate-300">
            Visitantes, páginas e cliques do balao.info. O relógio é o de Brasília.
          </p>
        </div>
        <Link
          href="/painel/indicadores"
          prefetch={false}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/10 bg-[#161f32] px-4 text-sm font-semibold text-slate-200 hover:border-[#E60012] hover:text-white"
        >
          Ver vendas e pedidos
        </Link>
      </header>

      {dados.exemplo ? (
        <p className="mt-4 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          Dados de exemplo — não são o movimento real da loja.
        </p>
      ) : null}

      {dados.aviso ? (
        <p className="mt-4 rounded-xl border border-white/10 bg-[#161f32] px-4 py-3 text-sm text-slate-300">{dados.aviso}</p>
      ) : null}

      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" role="group" aria-label="Período">
        {PERIODOS.map((item) => {
          const ativo = periodo === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={ativo}
              onClick={() => setPeriodo(item.id)}
              className={`min-h-12 rounded-xl text-sm font-bold transition sm:text-base ${
                ativo ? "bg-[#E60012] text-white" : "bg-[#161f32] text-slate-300 hover:text-white"
              }`}
            >
              {item.rotulo}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Hoje começa à meia-noite. 7 e 30 dias contam os dias de calendário até agora. {AVISO_VISITAS_SEM_DATA}
      </p>

      {erro ? (
        <div className="mt-4 rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-100">
          {erro}{" "}
          <button type="button" className="font-semibold underline" onClick={() => void carregar(periodo)}>
            Tentar de novo
          </button>
        </div>
      ) : null}

      {carregando && dados.desde === "" ? (
        <p className="mt-8 text-sm text-slate-400">Carregando o movimento…</p>
      ) : (
        <>
          <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Resumo">
            <Cartao
              titulo="Visitantes únicos"
              valor={formatar(dados.visitantesUnicos)}
              detalhe={avisos.resumo || "Pessoas diferentes no período"}
            />
            <Cartao titulo="Visualizações de página" valor={formatar(dados.pageviews)} detalhe={avisos.resumo || "Cada página aberta conta"} />
            <article className="rounded-2xl border border-white/5 bg-[#161f32] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                <span className="relative flex h-2.5 w-2.5" aria-hidden>
                  {online > 0 ? (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  ) : null}
                  <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${online > 0 ? "bg-emerald-400" : "bg-slate-600"}`} />
                </span>
                Online agora
              </div>
              <p className="mt-2 text-3xl font-black text-[#E60012]" aria-live="polite">
                {formatar(online)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {avisos.online
                  ? avisos.online
                  : online === 1
                    ? "pessoa nos últimos 2 minutos"
                    : "pessoas nos últimos 2 minutos"}
                {!avisos.online && onlineEm ? ` · ${horaDeBrasilia(onlineEm)}` : ""}
              </p>
            </article>
            <Cartao
              titulo="Cliques no período"
              valor={formatar(dados.cliques)}
              detalhe={avisos.cliques || `${formatar(dados.whatsapp)} no WhatsApp`}
              destaque
            />
          </section>

          <OrigemDoTrafego dados={origem} />
          <BlocoGoogleAds ads={ads} origem={origem} />

          {semMovimento ? (
            <p className="mt-8 rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-slate-300">
              Ainda não há movimento neste período.
            </p>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Lista titulo="Páginas mais visitadas">
                {dados.paginas.length === 0 ? (
                  <ItemVazio>{avisos.paginas || "Nenhuma página neste período."}</ItemVazio>
                ) : (
                  dados.paginas.map((pagina) => (
                    <li key={pagina.path} className="flex items-center justify-between gap-3 border-b border-white/5 py-3 last:border-0">
                      {caminhoDoSite(pagina.path) ? (
                        <a href={pagina.path} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate text-sm font-medium text-white hover:text-[#E60012]">
                          {pagina.path}
                        </a>
                      ) : (
                        <span className="min-w-0 truncate text-sm text-slate-300">{pagina.path}</span>
                      )}
                      <span className="shrink-0 text-right text-xs text-slate-400">
                        <span className="block font-bold text-white">{formatar(pagina.pageviews)} views</span>
                        {formatar(pagina.visitantes)} únicos
                      </span>
                    </li>
                  ))
                )}
              </Lista>
              <Lista titulo="Cliques nos botões">
                {dados.cliquesPorTipo.length === 0 ? (
                  <ItemVazio>{avisos.cliques || "Nenhum clique neste período."}</ItemVazio>
                ) : (
                  dados.cliquesPorTipo.map((item) => (
                    <li key={item.tipo} className="flex items-center justify-between gap-3 border-b border-white/5 py-3 last:border-0">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white">{item.rotulo}</p>
                        {item.paginaMaisComum && caminhoDoSite(item.paginaMaisComum) ? (
                          <a href={item.paginaMaisComum} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-slate-400 hover:text-[#E60012]">
                            {item.paginaMaisComum}
                          </a>
                        ) : (
                          <p className="text-xs text-slate-500">Sem página de origem</p>
                        )}
                      </div>
                      <span className="shrink-0 text-lg font-black text-[#E60012]">{formatar(item.cliques)}</span>
                    </li>
                  ))
                )}
              </Lista>
            </div>
          )}
        </>
      )}

      <p className="mt-8 text-xs leading-relaxed text-slate-500">
        Sem IP, sem nome e sem e-mail. O visitante é um código anônimo guardado só no navegador dele. Esta página não
        entra no Google.
      </p>
    </div>
  );
}

function Cartao({
  titulo,
  valor,
  detalhe,
  destaque = false,
}: {
  titulo: string;
  valor: string;
  detalhe: string;
  destaque?: boolean;
}) {
  return (
    <article className="rounded-2xl border border-white/5 bg-[#161f32] p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{titulo}</p>
      <p className={`mt-2 text-3xl font-black ${destaque ? "text-[#E60012]" : "text-white"}`}>{valor}</p>
      <p className="mt-1 text-xs text-slate-400">{detalhe}</p>
    </article>
  );
}

function Lista({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/5 bg-[#161f32] p-4 sm:p-5">
      <h2 className="text-base font-bold">{titulo}</h2>
      <ol className="mt-2">{children}</ol>
    </section>
  );
}

function ItemVazio({ children }: { children: React.ReactNode }) {
  return <li className="py-6 text-sm text-slate-400">{children}</li>;
}
