import Link from "next/link";
import Caixa from "@/components/oquefazer/Caixa";
import Copiar from "@/components/oquefazer/Copiar";
import { bancoLigado, listarFeitas } from "@/lib/oquefazer/banco";
import {
  CHAVE_DO_DIA,
  diaDaSemana,
  diaInicial,
  diasDaSemana,
  diasDoMes,
  dentroDoPlano,
  ehData,
  formatarDia,
  hojeNoFuso,
  NOME_DO_DIA,
  NOME_DO_MES,
  somarDias,
} from "@/lib/oquefazer/datas";
import {
  acumuladaDoDia,
  buscasVisiveis,
  carregarPlanner,
  cotaDoDia,
  diaPorData,
  resumoDoPlanner,
  tarefasVisiveis,
  textoDoPost,
  type DiaDoPlano,
} from "@/lib/oquefazer/planner";
import { ehPessoa, IDS_PESSOA, nomeDaPessoa, PESSOAS, type PessoaId } from "@/lib/oquefazer/pessoas";

export const dynamic = "force-dynamic";

type Visao = "dia" | "semana" | "mes";

function mover(iso: string, visao: Visao, sentido: 1 | -1): string {
  if (visao === "mes") {
    const ano = Number(iso.slice(0, 4));
    const mes = Number(iso.slice(5, 7)) - 1 + sentido;
    const data = new Date(Date.UTC(ano, mes, Math.min(28, Number(iso.slice(8, 10)))));
    const proxima = data.toISOString().slice(0, 10);
    if (proxima < "2027-01-01") return "2027-01-01";
    if (proxima > "2027-12-31") return "2027-12-31";
    return proxima;
  }
  const proxima = somarDias(iso, visao === "semana" ? 7 * sentido : sentido);
  if (proxima < "2027-01-01") return "2027-01-01";
  if (proxima > "2027-12-31") return "2027-12-31";
  return proxima;
}

function mostrar(valor: number, prevista: boolean): string {
  return valor.toLocaleString("pt-BR", { maximumFractionDigits: prevista ? 1 : 0 });
}

export default async function PaginaDoRoteiro({
  searchParams,
}: {
  searchParams: Promise<{ data?: string; visao?: string; pessoa?: string }>;
}) {
  const sp = await searchParams;
  const planner = carregarPlanner();
  const resumo = resumoDoPlanner(planner);
  const hoje = hojeNoFuso();
  const pedida = typeof sp.data === "string" && dentroDoPlano(sp.data) ? sp.data : diaInicial();
  const visao: Visao = sp.visao === "semana" || sp.visao === "mes" ? sp.visao : "dia";
  const pessoa: PessoaId | "todas" = typeof sp.pessoa === "string" && ehPessoa(sp.pessoa) ? sp.pessoa : "todas";
  const dia = diaPorData(pedida, planner);
  const cota = cotaDoDia(pedida, planner);
  const acumulada = acumuladaDoDia(pedida, planner);
  const pessoas = pessoa === "todas" ? IDS_PESSOA : [pessoa];
  const tarefas = dia ? tarefasVisiveis(dia, pessoa) : [];
  let feitas = new Set<string>();
  let avisoBanco = "";
  if (!bancoLigado()) {
    avisoBanco = "O banco da loja não está configurado neste ambiente (MYSQL_*). Dá para ler o roteiro, mas o checkbox não grava.";
  } else if (tarefas.length) {
    try {
      feitas = await listarFeitas(tarefas.map((t) => t.tarefa.id));
    } catch {
      avisoBanco = "Não consegui ler os checkboxes agora. A marcação pode falhar até o banco responder.";
    }
  }

  const qs = (extra: Record<string, string>) => {
    const q = new URLSearchParams({ data: pedida, visao, pessoa });
    for (const [chave, valor] of Object.entries(extra)) q.set(chave, valor);
    return `/oquefazer?${q}`;
  };

  const grade = visao === "semana" ? diasDaSemana(pedida) : visao === "mes" ? diasDoMes(Number(pedida.slice(0, 4)), Number(pedida.slice(5, 7))) : [];
  const folga = visao === "mes" && grade.length ? (diaDaSemana(grade[0]) + 6) % 7 : 0;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Roteiro de 2027</h1>
        <p className="mt-1 text-sm text-slate-400">
          {resumo.exemplo
            ? `Conteúdo de EXEMPLO (${resumo.dias} dias no arquivo). O ano real entra em data/oquefazer/planner-2027.json.`
            : `${resumo.dias} dias publicados no roteiro.`}
          {!dentroDoPlano(hoje) ? ` Hoje, no horário de São Paulo, ainda não é 2027 — abri em ${formatarDia(diaInicial())}.` : ""}
        </p>
      </div>

      {avisoBanco ? <p className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">{avisoBanco}</p> : null}

      <div className="flex gap-2 overflow-x-auto">
        {(["dia", "semana", "mes"] as Visao[]).map((item) => (
          <Link key={item} href={qs({ visao: item })} className={`shrink-0 rounded-full px-3 py-2 text-sm ${visao === item ? "bg-white text-[#070b14]" : "bg-white/5"}`}>
            {item === "dia" ? "Dia" : item === "semana" ? "Semana" : "Mês"}
          </Link>
        ))}
      </div>

      <div className="flex gap-2 overflow-x-auto">
        <Link href={qs({ pessoa: "todas" })} className={`shrink-0 rounded-full px-3 py-2 text-sm ${pessoa === "todas" ? "bg-[#E60012]" : "bg-white/5"}`}>
          Todos
        </Link>
        {PESSOAS.map((p) => (
          <Link key={p.id} href={qs({ pessoa: p.id })} className={`shrink-0 rounded-full px-3 py-2 text-sm ${pessoa === p.id ? "bg-[#E60012]" : "bg-white/5"}`}>
            {p.nome}
          </Link>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2">
        <Link href={qs({ data: mover(pedida, visao, -1) })} className="min-h-11 rounded-full bg-white/10 px-4 py-2 text-sm">
          Anterior
        </Link>
        <p className="text-center text-sm font-medium">{formatarDia(pedida)}</p>
        <Link href={qs({ data: mover(pedida, visao, 1) })} className="min-h-11 rounded-full bg-white/10 px-4 py-2 text-sm">
          Próximo
        </Link>
      </div>

      {visao !== "dia" ? (
        <div className={visao === "mes" ? "grid grid-cols-7 gap-1" : "flex gap-2 overflow-x-auto"}>
          {visao === "mes"
            ? ["S", "T", "Q", "Q", "S", "S", "D"].map((letra, i) => (
                <div key={`${letra}-${i}`} className="pb-1 text-center text-[10px] text-slate-500">
                  {letra}
                </div>
              ))
            : null}
          {visao === "mes" ? Array.from({ length: folga }, (_, i) => <div key={`vazio-${i}`} />) : null}
          {grade.map((data) => {
            const item = diaPorData(data, planner);
            const selecionado = data === pedida;
            const classe = `${visao === "semana" ? "min-w-16 shrink-0" : ""} rounded-lg border px-1 py-2 text-center text-xs ${
              selecionado ? "border-[#E60012] bg-[#E60012]/20" : "border-white/10 bg-white/5"
            } ${dentroDoPlano(data) ? "" : "opacity-30"}`;
            const miolo = (
              <>
                <span className="block">{visao === "semana" ? NOME_DO_DIA[diaDaSemana(data)].slice(0, 3) : Number(data.slice(8))}</span>
                {item?.tema ? <span className="mx-auto mt-1 block h-1.5 w-1.5 rounded-full bg-[#E60012]" /> : null}
              </>
            );
            return dentroDoPlano(data) ? (
              <Link key={data} href={qs({ data })} className={classe}>
                {miolo}
              </Link>
            ) : (
              <div key={data} className={classe}>
                {miolo}
              </div>
            );
          })}
        </div>
      ) : null}

      {visao === "mes" ? (
        <p className="text-xs text-slate-500">
          {NOME_DO_MES[Number(pedida.slice(5, 7)) - 1]} de 2027. O ponto vermelho é dia que já está no arquivo.
        </p>
      ) : null}

      <Detalhe dia={dia} data={pedida} pessoas={pessoas} pessoa={pessoa} cota={cota} acumulada={acumulada} feitas={feitas} />
      <p className="text-[11px] text-slate-600">Semana começa na segunda. Dia da semana calculado: {CHAVE_DO_DIA[diaDaSemana(pedida)]}.</p>
    </div>
  );
}

function Detalhe({
  dia,
  data,
  pessoas,
  pessoa,
  cota,
  acumulada,
  feitas,
}: {
  dia: DiaDoPlano | null;
  data: string;
  pessoas: PessoaId[];
  pessoa: PessoaId | "todas";
  cota: ReturnType<typeof cotaDoDia>;
  acumulada: ReturnType<typeof acumuladaDoDia>;
  feitas: Set<string>;
}) {
  if (!ehData(data) || !dentroDoPlano(data)) {
    return <p className="text-sm text-slate-400">Esse dia está fora de 2027.</p>;
  }
  const tarefas = dia ? tarefasVisiveis(dia, pessoa) : [];
  const buscas = dia ? buscasVisiveis(dia, pessoa) : [];
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-white/10 bg-white/5 p-4">
        <p className="text-xs uppercase tracking-wide text-slate-500">{NOME_DO_DIA[diaDaSemana(data)]}</p>
        <h2 className="mt-1 text-lg font-semibold">{dia?.tema || "Sem roteiro neste dia"}</h2>
        <p className="mt-2 text-sm text-slate-300">{dia?.promocao || "Quando esta data entrar no arquivo, a promoção aparece aqui."}</p>
      </section>

      <section className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {pessoas.map((id) => (
          <article key={id} className="rounded-xl border border-white/10 bg-[#10182b] p-3">
            <p className="text-sm font-medium">{nomeDaPessoa(id)}</p>
            <p className="mt-1 text-xs text-slate-400">
              Dia: {mostrar(cota.metas[id], cota.prevista)}
              {cota.prevista ? " (previsto)" : ""}
            </p>
            <p className="text-xs text-slate-400">
              Acumulada: {mostrar(acumulada.metas[id], acumulada.prevista)}
              {acumulada.prevista ? " (prevista)" : ""}
            </p>
          </article>
        ))}
      </section>

      {dia?.post ? (
        <section className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-slate-400">
                {dia.post.rede} · {dia.post.formato}
              </p>
              <h3 className="text-base font-medium">{dia.post.titulo}</h3>
            </div>
            <Copiar texto={textoDoPost(dia.post)} />
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm text-slate-200">{dia.post.legenda}</p>
          <p className="mt-2 text-sm text-[#fb7185]">{dia.post.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")}</p>
        </section>
      ) : (
        <p className="text-sm text-slate-500">Sem post neste dia.</p>
      )}

      <section className="space-y-2">
        <h3 className="text-sm font-medium">Buscas de clientes</h3>
        {buscas.length === 0 ? <p className="text-sm text-slate-500">Nenhuma busca para este filtro.</p> : null}
        {buscas.map((busca) => (
          <article key={`${busca.onde}-${busca.termo}`} className="rounded-xl border border-white/10 p-3 text-sm">
            <p className="font-medium">{busca.onde}</p>
            <p className="text-slate-300">{busca.termo}</p>
            <p className="text-xs text-slate-500">
              {busca.objetivo}
              {busca.responsavel ? ` · ${nomeDaPessoa(busca.responsavel)}` : ""}
            </p>
          </article>
        ))}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-medium">Tarefas</h3>
        {tarefas.length === 0 ? <p className="text-sm text-slate-500">Nenhuma tarefa neste dia para este filtro.</p> : null}
        {tarefas.map(({ pessoa: id, tarefa }) => (
          <Caixa
            key={tarefa.id}
            id={tarefa.id}
            feito={feitas.has(tarefa.id)}
            titulo={tarefa.titulo}
            detalhe={tarefa.detalhe}
            pessoa={nomeDaPessoa(id)}
          />
        ))}
      </section>
    </div>
  );
}
