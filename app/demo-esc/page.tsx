import type { Metadata } from "next";
import localFont from "next/font/local";
import Escritorio from "./escritorio";

// Arquivo local, não next/font/google. No build da Vercel o Turbopack quebra
// quando a Baloo 2 chega em vários arquivos (um por peso e por alfabeto):
// "next/font/google queries have exactly one entry". O woff2 é o recorte
// latino variável, o mesmo que o Google entrega para 700 e 800. Licença em
// ./fonte/OFL.txt.
const fonte = localFont({
  src: "./fonte/baloo-2-latin.woff2",
  weight: "700 800",
  display: "swap",
});

export const metadata: Metadata = {
  title: { absolute: "Escritório Digital | Balão da Informática" },
  description:
    "Equipe Digital Balão em um escritório virtual da Balão da Informática Anchieta, em Campinas.",
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};

export default function PaginaEscritorioDigital() {
  return <Escritorio fonte={fonte.className} />;
}
