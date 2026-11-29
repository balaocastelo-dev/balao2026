import type { Metadata } from "next";
import { SITE_CONFIG } from "@/lib/config";
import { archivoBlog as archivo, sourceSerif } from "@/lib/fontes/locais";
import "./blog.css";

function baseDoSite() {
  const url = process.env.NEXT_PUBLIC_SITE_URL || "https://www.balao.info";
  return new URL(url.startsWith("http") ? url : `https://${url}`);
}

export const metadata: Metadata = {
  metadataBase: baseDoSite(),
  title: {
    default: "Blog da Balão da Informática: guias, análises e assistência",
    template: "%s | Balão da Informática",
  },
  description:
    "Guias de compra, análises com números de teste e orientação de assistência técnica da Balão da Informática, loja de informática em Campinas.",
  alternates: {
    canonical: "/blog",
    types: { "application/rss+xml": "/blog/rss.xml" },
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "/blog",
    siteName: SITE_CONFIG.name,
  },
  robots: { index: true, follow: true },
};

export default function LayoutDoBlog({ children }: { children: React.ReactNode }) {
  return <div className={`blog-raiz ${archivo.variable} ${sourceSerif.variable} min-h-screen`}>{children}</div>;
}
