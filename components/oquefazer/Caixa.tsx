"use client";

import { useState } from "react";

export default function Caixa({
  id,
  feito,
  titulo,
  detalhe,
  pessoa,
}: {
  id: string;
  feito: boolean;
  titulo: string;
  detalhe: string;
  pessoa: string;
}) {
  const [marcado, setMarcado] = useState(feito);
  const [erro, setErro] = useState("");

  async function alternar() {
    const proximo = !marcado;
    setMarcado(proximo);
    setErro("");
    const resposta = await fetch("/api/oquefazer/tarefas", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, feito: proximo }),
    });
    if (!resposta.ok) {
      setMarcado(!proximo);
      const corpo = (await resposta.json().catch(() => ({}))) as { erro?: string };
      setErro(corpo.erro || "Não gravou. Tente de novo.");
    }
  }

  return (
    <label className="flex min-h-11 cursor-pointer gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
      <input type="checkbox" checked={marcado} onChange={alternar} className="mt-1 h-5 w-5 accent-[#E60012]" />
      <span className="min-w-0">
        <span className={`block text-sm ${marcado ? "text-slate-500 line-through" : "text-white"}`}>{titulo}</span>
        <span className="mt-0.5 block text-xs text-slate-400">
          {pessoa}
          {detalhe ? ` · ${detalhe}` : ""}
        </span>
        {erro ? <span className="mt-1 block text-xs text-red-300">{erro}</span> : null}
      </span>
    </label>
  );
}
