import Link from "next/link";
import { ArrowRight } from "lucide-react";

/** Chamada da home para o quiz /quiz. O clique entra no painel como banner. */
export default function FaixaDoQuiz() {
  return (
    <Link
      href="/quiz"
      data-track="banner"
      data-track-label="Quiz qual PC"
      className="flex items-center justify-between gap-4 rounded-2xl border border-[#E60012]/50 bg-gradient-to-r from-[#E60012] to-red-800 px-4 py-4 text-white shadow-xl sm:px-6"
    >
      <span>
        <span className="block text-[11px] font-black uppercase tracking-widest text-white/80">1 minuto</span>
        <span className="mt-0.5 block text-base font-black leading-snug sm:text-lg">
          Não sabe qual PC escolher? Faça o quiz em 1 minuto
        </span>
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-2 text-sm font-black text-[#E60012] sm:px-4">
        Começar
        <ArrowRight className="h-4 w-4" aria-hidden />
      </span>
    </Link>
  );
}
