"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/oquefazer", rotulo: "Roteiro" },
  { href: "/oquefazer/placar", rotulo: "Placar" },
  { href: "/oquefazer/catalogo", rotulo: "Catálogo" },
  { href: "/oquefazer/followup", rotulo: "Follow-up" },
];

export default function Casca({ children }: { children: React.ReactNode }) {
  const caminho = usePathname();
  return (
    <div className="min-h-dvh bg-[#070b14] text-slate-100">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0c1220]/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="" className="h-9 w-9 rounded-full bg-white object-contain" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">Balão da Informática Anchieta</p>
              <p className="text-xs text-slate-400">O que fazer em 2027 · meta de 1.000 PCs</p>
            </div>
            <Link href="/" className="ml-auto shrink-0 text-xs text-slate-400 underline">
              Loja
            </Link>
          </div>
          <nav className="flex gap-2 overflow-x-auto pb-1">
            {LINKS.map((link) => {
              const ativo = link.href === "/oquefazer" ? caminho === "/oquefazer" : caminho.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`shrink-0 rounded-full px-3 py-2 text-sm ${ativo ? "bg-[#E60012] text-white" : "bg-white/5 text-slate-300"}`}
                >
                  {link.rotulo}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
      <div className="mx-auto w-full max-w-5xl px-4 py-5">{children}</div>
    </div>
  );
}
