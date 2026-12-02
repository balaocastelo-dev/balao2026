import type { Metadata } from "next";
import Header from "@/components/Header";
import QuizDoPc from "@/components/quiz/QuizDoPc";
import { getCachedCandidatosDoQuiz } from "@/lib/cache";
import { SITE_CONFIG } from "@/lib/config";

const titulo = "Qual PC é ideal pra você?";
const descricao =
  "Responda em 1 minuto e receba uma configuração de PC ou notebook na sua faixa. Loja física no Cambuí, Campinas. Fale com a Balão da Informática no WhatsApp.";

export const revalidate = 300;

export const metadata: Metadata = {
  title: titulo,
  description: descricao,
  alternates: { canonical: "https://www.balao.info/quiz" },
  keywords: [
    "qual PC comprar",
    "qual PC gamer é ideal",
    "qual notebook comprar em Campinas",
    "configuração de PC por orçamento",
    "PC para jogos ou trabalho Campinas",
    "Balão da Informática Anchieta",
  ],
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "https://www.balao.info/quiz",
    title: titulo,
    description: descricao,
    siteName: SITE_CONFIG.name,
    images: [{ url: "/logo.png", width: 1200, height: 630, alt: "Balão da Informática" }],
  },
  twitter: {
    card: "summary_large_image",
    title: titulo,
    description: descricao,
    images: ["/logo.png"],
  },
};

export default async function PaginaDoQuiz() {
  const candidatos = await getCachedCandidatosDoQuiz().catch(() => []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header />
      <main>
        <QuizDoPc candidatos={candidatos} />
      </main>
    </div>
  );
}
