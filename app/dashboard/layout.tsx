import type { Metadata } from "next";
import PainelLoginForm from "@/components/PainelLoginForm";
import { isPainelAuthenticated } from "@/lib/painel-auth";

export const metadata: Metadata = {
  title: "Movimento do site",
  description: "Visitantes, páginas e cliques do balao.info. Acesso com a senha do painel.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false },
  },
};

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const autenticado = await isPainelAuthenticated();

  if (!autenticado) {
    return (
      <div className="relative h-full overflow-y-auto bg-[#090d16]">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(circle_at_top,_rgba(230,0,18,0.22),_transparent_60%)]"
        />
        <div className="relative z-10 mx-auto flex min-h-full w-full max-w-5xl flex-col items-center justify-center gap-10 px-4 py-12 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl text-white">
            <p className="mb-3 text-sm font-semibold text-red-300">www.balao.info/dashboard</p>
            <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Movimento do site.</h1>
            <p className="mt-4 text-base text-slate-300">
              Quem está online, as páginas mais vistas e os cliques nos botões. A mesma senha do painel abre esta
              tela. Vendas e pedidos continuam em Indicadores.
            </p>
          </div>
          <PainelLoginForm
            redirectTo="/dashboard"
            badgeLabel="Movimento do site"
            title="Entrar"
            description="Digite a senha do painel para ver o movimento do balao.info."
            submitLabel="Ver o movimento"
          />
        </div>
      </div>
    );
  }

  return <div className="h-full overflow-y-auto bg-[#090d16]">{children}</div>;
}
