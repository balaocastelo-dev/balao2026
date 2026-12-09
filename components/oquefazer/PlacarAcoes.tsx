"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PESSOAS } from "@/lib/oquefazer/pessoas";

function dinheiro(valor: string): number {
  const texto = valor.trim();
  if (texto.includes(",")) return Number(texto.replace(/\./g, "").replace(",", "."));
  return Number(texto);
}

export function LancarVenda() {
  const router = useRouter();
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");

  async function enviar(form: FormData) {
    setErro("");
    setOk("");
    const resposta = await fetch("/api/oquefazer/vendas", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pessoa: form.get("pessoa"),
        dia: form.get("dia"),
        qtd: Number(form.get("qtd")),
        valor: dinheiro(String(form.get("valor") || "")),
      }),
    });
    const corpo = (await resposta.json().catch(() => ({}))) as { erro?: string };
    if (!resposta.ok) {
      setErro(corpo.erro || "Não gravou.");
      return;
    }
    setOk("Venda lançada.");
    router.refresh();
  }

  return (
    <form action={enviar} className="grid gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
      <h2 className="text-base font-medium">Lançar venda de PC</h2>
      <label className="text-sm">
        Pessoa
        <select name="pessoa" className="mt-1 w-full rounded-lg bg-[#10182b] px-3 py-3" defaultValue="julia">
          {PESSOAS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        Data
        <input type="date" name="dia" required min="2027-01-01" max="2027-12-31" defaultValue="2027-01-02" className="mt-1 w-full rounded-lg bg-[#10182b] px-3 py-3" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          PCs
          <input name="qtd" type="number" min={1} max={99} defaultValue={1} required className="mt-1 w-full rounded-lg bg-[#10182b] px-3 py-3" />
        </label>
        <label className="text-sm">
          Valor (R$)
          <input name="valor" inputMode="decimal" required placeholder="3299,00" className="mt-1 w-full rounded-lg bg-[#10182b] px-3 py-3" />
        </label>
      </div>
      <button type="submit" className="min-h-11 rounded-full bg-[#E60012] text-sm font-medium">
        Lançar
      </button>
      {erro ? <p className="text-sm text-red-300">{erro}</p> : null}
      {ok ? <p className="text-sm text-emerald-300">{ok}</p> : null}
    </form>
  );
}

export function PuxarSistema({ de, ate }: { de: string; ate: string }) {
  const router = useRouter();
  const [texto, setTexto] = useState("");

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <h2 className="text-base font-medium">MEU BLING</h2>
      <p className="mt-1 text-sm text-slate-400">Lê as vendas do mês e soma só o que for PC, no nome de quem está na equipe.</p>
      <button
        type="button"
        className="mt-3 min-h-11 rounded-full bg-white px-4 text-sm font-medium text-[#070b14]"
        onClick={async () => {
          setTexto("Lendo…");
          const resposta = await fetch("/api/oquefazer/sistema", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ de, ate }),
          });
          const corpo = (await resposta.json().catch(() => ({}))) as {
            ok?: boolean;
            motivo?: string | null;
            gravadas?: number;
            semPessoa?: number;
            semPc?: number;
            faltam?: number;
          };
          if (!resposta.ok || corpo.ok === false) {
            setTexto(corpo.motivo || "Não consegui ler o MEU BLING.");
            return;
          }
          setTexto(
            `Gravadas: ${corpo.gravadas ?? 0}. Sem pessoa na equipe: ${corpo.semPessoa ?? 0}. Sem PC: ${corpo.semPc ?? 0}. Faltam: ${corpo.faltam ?? 0}.`
          );
          router.refresh();
        }}
      >
        Puxar PCs do mês
      </button>
      {texto ? <p className="mt-2 text-sm text-slate-300">{texto}</p> : null}
    </div>
  );
}

export function ApagarVenda({ id }: { id: number }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="text-xs text-slate-400 underline"
      onClick={async () => {
        await fetch(`/api/oquefazer/vendas?id=${id}`, { method: "DELETE" });
        router.refresh();
      }}
    >
      Apagar
    </button>
  );
}
