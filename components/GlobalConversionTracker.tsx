"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ehLinkDeMapa } from "@/lib/ads-conversoes";
import {
  conversaoMarcadaNestaInteracao,
  trackClique,
  trackEvent,
  trackMailClick,
  trackPhoneClick,
  trackRotaClick,
  trackWhatsAppClick,
} from "@/lib/tracking";
import { classificarClique, ehRotaInterna } from "@/lib/trafego";
import { comOrigem, origemDaPagina } from "@/lib/whatsapp/origem";

function hrefAbsoluto(href: string) {
  try {
    return new URL(href, window.location.origin);
  } catch {
    return null;
  }
}

const CONVERSAO = new Set(["whatsapp_click", "phone_click", "email_click"]);

export default function GlobalConversionTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    const search = searchParams?.toString();
    trackEvent("route_context", {
      page_path: pathname,
      page_query: search || undefined,
    });
  }, [pathname, searchParams]);

  useEffect(() => {
    const aoClicar = (event: MouseEvent) => {
      if (ehRotaInterna(pathname)) return;
      const alvo = event.target;
      if (!(alvo instanceof Element)) return;

      const el = alvo.closest("a, button, [data-track]");
      if (!(el instanceof HTMLElement)) return;

      const ancora = el.closest("a");
      let href = el.getAttribute("href") || ancora?.getAttribute("href") || "";

      if (ancora && (href.includes("wa.me") || href.includes("api.whatsapp.com"))) {
        const origem = ancora.getAttribute("data-whatsapp-origem") || origemDaPagina(pathname);
        const original = hrefAbsoluto(href)?.toString() || href;
        const comAOrigem = comOrigem(original, origem);
        if (comAOrigem !== original) ancora.setAttribute("href", comAOrigem);
        href = comAOrigem;
      }

      const produto =
        el.getAttribute("data-conversion-product") ||
        ancora?.getAttribute("data-conversion-product") ||
        el.getAttribute("data-track-label") ||
        null;
      if (href && ehLinkDeMapa(href)) trackRotaClick({ page_path: pathname });

      const eventos = classificarClique({
        href,
        dataTrack: el.getAttribute("data-track") || ancora?.getAttribute("data-track") || null,
        dataTrackLabel: el.getAttribute("data-track-label") || ancora?.getAttribute("data-track-label") || null,
        texto: el.getAttribute("data-conversion-label") || el.textContent,
        produto,
      });
      if (eventos.length === 0) return;

      const fonte =
        el.getAttribute("data-conversion-source") ||
        el.getAttribute("data-track-source") ||
        ancora?.getAttribute("data-conversion-source") ||
        ancora?.getAttribute("data-track-source") ||
        pathname;
      const cidade = el.getAttribute("data-conversion-city") || undefined;
      const servico = el.getAttribute("data-conversion-service") || undefined;
      const jaRastreada = conversaoMarcadaNestaInteracao();

      for (const item of eventos) {
        if (jaRastreada && CONVERSAO.has(item.event)) continue;
        const payload = {
          page_path: pathname,
          source: fonte,
          label: item.label,
          city: cidade,
          service: servico,
          product_name: item.product_name,
          destination: item.destination,
        };
        if (item.event === "whatsapp_click") trackWhatsAppClick(payload);
        else if (item.event === "phone_click") trackPhoneClick(payload);
        else if (item.event === "email_click") trackMailClick(payload);
        else trackClique(item.event, payload);
      }
    };

    document.addEventListener("click", aoClicar);
    return () => document.removeEventListener("click", aoClicar);
  }, [pathname]);

  return null;
}
