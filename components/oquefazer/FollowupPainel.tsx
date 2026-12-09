"use client";

import { useCallback, useEffect, useState } from "react";
import { formatarInstante } from "@/lib/oquefazer/datas";
import { PESSOAS } from "@/lib/oquefazer/pessoas";
import { ROTULO_STATUS, type StatusLead } from "@/lib/oquefazer/regras";

interface Lead {
  id: string;
  nome: string;
  whatsapp: string;
  vendedor: string;
  interesse: string;
  observacoes: string;
  status: StatusLead;
  motivo: string;
  semResposta: number;
  proximoEnvio: string | null;
  atualizadoEm: string;
}

interface Mensagem {
  id: number;
  direcao: string;
  texto: string;
  origem: string;
  criadaEm: string;
}

interface Aviso {
  id: number;
  leadId: string;
  texto: string;
}

const FILTROS: (StatusLead | "todos")[] = ["todos", "ativo", "respondeu", "quer_fechar", "vendido", "perdido", "parado", "nao_contatar"];

export default function FollowupPainel() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [filtro, setFiltro] = useState<StatusLead | "todos">("todos");
  const [escolhido, setEscolhido] = useState<string>("");
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [erro, setErro] = useState("");
  const [avisoForm, setAvisoForm] = useState("");

  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/oquefazer/leads", { cache: "no-store" });
    const corpo = (await resposta.json().catch(() => ({}))) as { leads?: Lead[]; avisos?: Aviso[]; erro?: string };
    if (!resposta.ok) {
      setErro(corpo.erro || "Não carregou os leads.");
      return;
    }
    setLeads(corpo.leads || []);
    setAvisos(corpo.avisos || []);
    setErro("");
  }, []);

  const abrir = useCallback(async (id: string) => {
    setEscolhido(id);
    const resposta = await fetch(`/api/oquefazer/leads/${id}`, { cache: "no-store" });
    const corpo = (await resposta.json().catch(() => ({}))) as { mensagens?: Mensagem[] };
    setMensagens(corpo.mensagens || []);
  }, []);

  useEffect(() => {
    void carregar();
    const timer = setInterval(() => void carregar(), 20_000);
    return () => clearInterval(timer);
  }, [carregar]);

  useEffect(() => {
    if (!escolhido) return;
    const timer = setInterval(() => void abrir(escolhido), 20_000);
    return () => clearInterval(timer);
  }, [escolhido, abrir]);

  const visiveis = leads.filter((lead) => filtro === "todos" || lead.status === filtro);
  const atual = leads.find((lead) => lead.id === escolhido) || null;

  async function criar(form: FormData) {
    setAvisoForm("");
    const resposta = await fetch("/api/oquefazer/leads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        nome: form.get("nome"),
        whatsapp: form.get("whatsapp"),
        vendedor: form.get("vendedor"),
        interesse: form.get("interesse"),
        observacoes: form.get("observacoes"),
      }),
    });
    const corpo = (await resposta.json().catch(() => ({}))) as { erro?: string; id?: string };
    if (!resposta.ok) {
      setAvisoForm(corpo.erro || "Não cadastrou.");
      return;
    }
    await carregar();
    if (corpo.id) await abrir(corpo.id);
  }

  async function agir(acao: string, extra: Record<string, unknown> = {}) {
    if (!escolhido) return;
    const resposta = await fetch(`/api/oquefazer/leads/${escolhido}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ acao, ...extra }),
    });
    const corpo = (await resposta.json().catch(() => ({}))) as { erro?: string };
    if (!resposta.ok) setErro(corpo.erro || "Não atualizou.");
    await carregar();
    await abrir(escolhido);
  }

  return (
    <div className="space-y-4">
      {avisos.map((aviso) => (
        <div key={aviso.id} className="flex items-start justify-between gap-3 rounded-xl border border-[#E60012]/50 bg-[#E60012]/15 px-3 py-3 text-sm">
          <p>{aviso.texto}</p>
          <button
            type="button"
            className="shrink-0 underline"
            onClick={async () => {
              await fetch("/api/oquefazer/avisos", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ id: aviso.id }),
              });
              await carregar();
            }}
          >
            Ok
          </button>
        </div>
      ))}

      <form action={criar} className="grid gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
        <h2 className="text-base font-medium">Novo cliente</h2>
        <input name="nome" required placeholder="Nome do cliente" className="min-h-11 rounded-lg bg-[#10182b] px-3" />
        <input name="whatsapp" required placeholder="WhatsApp com DDD" className="min-h-11 rounded-lg bg-[#10182b] px-3" />
        <select name="vendedor" className="min-h-11 rounded-lg bg-[#10182b] px-3" defaultValue="julia">
          {PESSOAS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
        <textarea name="interesse" required placeholder="O que quer e o orçamento" className="min-h-20 rounded-lg bg-[#10182b] px-3 py-2" />
        <textarea name="observacoes" placeholder="Observações" className="min-h-16 rounded-lg bg-[#10182b] px-3 py-2" />
        <button type="submit" className="min-h-11 rounded-full bg-[#E60012] text-sm font-medium">
          Cadastrar e começar
        </button>
        {avisoForm ? <p className="text-sm text-red-300">{avisoForm}</p> : null}
      </form>

      {erro ? <p className="text-sm text-red-300">{erro}</p> : null}

      <div className="flex gap-2 overflow-x-auto">
        {FILTROS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFiltro(item)}
            className={`shrink-0 rounded-full px-3 py-2 text-sm ${filtro === item ? "bg-white text-[#070b14]" : "bg-white/5"}`}
          >
            {item === "todos" ? "Todos" : ROTULO_STATUS[item]}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="space-y-2">
          {visiveis.length === 0 ? <p className="text-sm text-slate-500">Nenhum lead neste filtro.</p> : null}
          {visiveis.map((lead) => (
            <button
              key={lead.id}
              type="button"
              onClick={() => void abrir(lead.id)}
              className={`w-full rounded-xl border px-3 py-3 text-left ${escolhido === lead.id ? "border-[#E60012]" : "border-white/10"}`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-medium">{lead.nome}</span>
                <span className="text-xs text-slate-400">{ROTULO_STATUS[lead.status] || lead.status}</span>
              </span>
              <span className="mt-1 block text-xs text-slate-500">
                {PESSOAS.find((p) => p.id === lead.vendedor)?.nome || lead.vendedor} · {lead.whatsapp}
              </span>
            </button>
          ))}
        </div>

        {atual ? (
          <section className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
            <div>
              <h2 className="text-lg font-semibold">{atual.nome}</h2>
              <p className="text-sm text-slate-400">
                {ROTULO_STATUS[atual.status] || atual.status}
                {atual.motivo ? ` · ${atual.motivo}` : ""} · {atual.semResposta} sem resposta
              </p>
              <p className="text-sm text-slate-300">{atual.interesse}</p>
              {atual.proximoEnvio ? (
                <p className="text-xs text-slate-500">Próxima: {formatarInstante(new Date(atual.proximoEnvio.replace(" ", "T") + "Z"))}</p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="min-h-11 rounded-full bg-white/10 px-3 text-sm" onClick={() => void agir("pausar")}>
                Pausar
              </button>
              <button type="button" className="min-h-11 rounded-full bg-white/10 px-3 text-sm" onClick={() => void agir("retomar")}>
                Retomar
              </button>
              <button
                type="button"
                className="min-h-11 rounded-full bg-emerald-700 px-3 text-sm"
                onClick={() => {
                  const qtd = Number(window.prompt("Quantos PCs?", "1") || "");
                  const valor = Number(String(window.prompt("Valor total (use ponto)", "0") || "").replace(",", "."));
                  if (!qtd) return;
                  void agir("vendido", { qtd, valor });
                }}
              >
                Marcar vendido
              </button>
              <button type="button" className="min-h-11 rounded-full bg-white/10 px-3 text-sm" onClick={() => void agir("perdido")}>
                Marcar perdido
              </button>
            </div>
            <div className="max-h-[28rem] space-y-2 overflow-y-auto">
              {mensagens.map((mensagem) => (
                <p
                  key={mensagem.id}
                  className={`rounded-xl px-3 py-2 text-sm ${
                    mensagem.direcao === "entrada"
                      ? "bg-[#10182b]"
                      : mensagem.direcao === "sistema"
                        ? "bg-transparent text-xs text-slate-500"
                        : "bg-[#E60012]/15"
                  }`}
                >
                  {mensagem.texto}
                </p>
              ))}
            </div>
          </section>
        ) : (
          <p className="text-sm text-slate-500">Escolha um cliente para ver a conversa.</p>
        )}
      </div>
    </div>
  );
}
