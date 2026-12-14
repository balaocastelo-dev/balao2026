import type { Metadata, Viewport } from "next";

import { archivoPremium } from "@/lib/fontes/locais";
import KitGamerLanding from "./KitGamerLanding";
import {
  ENDERECO,
  LOJA,
  PARCELA_FORMATADA,
  PARCELAS,
  PRECO_A_VISTA,
  PRECO_A_VISTA_FORMATADO,
} from "./dados";

const canonical = "https://www.balao.info/kit-gamer";
const imagem = "https://www.balao.info/images/kit-gamer/real/hero.jpg";

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
};

export const metadata: Metadata = {
  title: {
    absolute: `Kit Gamer Completo por ${PRECO_A_VISTA_FORMATADO} à vista | ${LOJA}`,
  },
  description: `Desktop Gamer ZYON à pronta entrega na ${LOJA}: Intel Core i5 3ª geração, 8GB DDR3, SSD 240GB e GT 730 4GB. ${PRECO_A_VISTA_FORMATADO} à vista ou ${PARCELAS}x de ${PARCELA_FORMATADA} sem juros. Setup completo opcional por mais R$ 999,00. Retire hoje na ${ENDERECO}.`,
  keywords: [
    "kit gamer completo",
    "kit gamer campinas",
    "pc gamer campinas",
    "pc gamer com monitor",
    "gabinete aquário",
    "balão da informática anchieta",
  ],
  alternates: { canonical },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: canonical,
    siteName: LOJA,
    title: `Kit Gamer Completo · ${PRECO_A_VISTA_FORMATADO} à vista ou ${PARCELAS}x de ${PARCELA_FORMATADA}`,
    description: `Desktop Gamer ZYON à pronta entrega na ${LOJA}: i5 3ª geração, 8GB DDR3, SSD 240GB e GT 730 4GB. Setup completo opcional por mais R$ 999,00. Retire hoje no Cambuí ou receba no mesmo dia em Campinas e região.`,
    images: [{ url: imagem, width: 1280, height: 800, alt: "PCs gamer reais à pronta entrega na Balão da Informática Anchieta" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `Kit Gamer Completo | ${PRECO_A_VISTA_FORMATADO} | ${LOJA}`,
    description: `Desktop Gamer ZYON: Intel Core i5 3ª geração, 8GB DDR3, SSD 240GB e GT 730 4GB. ${PRECO_A_VISTA_FORMATADO} à vista ou ${PARCELAS}x de ${PARCELA_FORMATADA} sem juros. Setup completo opcional por mais R$ 999,00.`,
    images: [imagem],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Product",
      "@id": `${canonical}#produto`,
      name: "Kit Gamer Completo",
      description:
        "Desktop Gamer ZYON à pronta entrega na Balão da Informática Anchieta: Intel Core i5 3ª geração, 8GB DDR3, SSD 240GB, placa de vídeo GT 730 4GB, Windows 11 e Office 2019 na versão trial. Produto revisado e com garantia de 1 ano contra defeitos. Setup completo opcional por mais R$ 999,00 (monitor LED 24 polegadas, teclado RGB, mouse, headset e mousepad).",
      image: imagem,
      sku: "KIT-GAMER-COMPLETO",
      offers: {
        "@type": "Offer",
        url: canonical,
        priceCurrency: "BRL",
        price: PRECO_A_VISTA.toFixed(2),
        availability: "https://schema.org/InStock",
        seller: {
          "@type": "ComputerStore",
          name: LOJA,
          url: "https://www.balao.info",
          telephone: "+551932551661",
          address: {
            "@type": "PostalAddress",
            streetAddress: "Av. Anchieta, 789",
            addressLocality: "Campinas",
            addressRegion: "SP",
            postalCode: "13015-101",
            addressCountry: "BR",
          },
        },
      },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: LOJA, item: "https://www.balao.info" },
        { "@type": "ListItem", position: 2, name: "Kit Gamer Completo", item: canonical },
      ],
    },
  ],
};

export default function KitGamerPage() {
  return (
    <div
      className={archivoPremium.variable}
      style={{ fontFamily: "var(--font-archivo), Arial, sans-serif" }}
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <KitGamerLanding />
    </div>
  );
}
