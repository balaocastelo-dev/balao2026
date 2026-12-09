"use client";

import { useState } from "react";

export default function Copiar({ texto }: { texto: string }) {
  const [rotulo, setRotulo] = useState("Copiar");

  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setRotulo("Copiado");
        } catch {
          setRotulo("Selecione e copie");
        }
        setTimeout(() => setRotulo("Copiar"), 2000);
      }}
      className="min-h-11 rounded-full bg-[#E60012] px-4 text-sm font-medium text-white"
    >
      {rotulo}
    </button>
  );
}
