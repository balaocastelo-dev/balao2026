import type { Metadata } from "next";
import Casca from "@/components/oquefazer/Casca";

export const metadata: Metadata = {
  title: "O que fazer em 2027",
  description: "Roteiro, placar e follow-up da Balão da Informática Anchieta.",
  robots: { index: false, follow: false },
};

export default function LayoutDoOqueFazer({ children }: { children: React.ReactNode }) {
  return <Casca>{children}</Casca>;
}
