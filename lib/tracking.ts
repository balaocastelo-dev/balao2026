"use client";

import { eventoDeConversao, type ConversaoDeAnuncio } from "@/lib/ads-conversoes";

type TrackingPayload = Record<string, unknown>;
const TRACKING_ENDPOINT = "/api/track-event";

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown> | IArguments>;
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

function cleanPayload(payload: TrackingPayload) {
  return Object.fromEntries(
    Object.entries(payload).filter(([, value]) => value !== undefined && value !== null && value !== "")
  );
}

let conversaoMarcadaEm = 0;

/** O clique já chamou trackWhatsAppClick / telefone / e-mail neste instante. */
export function conversaoMarcadaNestaInteracao() {
  return Date.now() - conversaoMarcadaEm < 120;
}

function marcarConversaoPropria() {
  conversaoMarcadaEm = Date.now();
}

export function lerOuCriarVisitanteId() {
  if (typeof window === "undefined") return undefined;

  try {
    const existing = localStorage.getItem("visitor_id");
    if (existing) return existing;

    const created = `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    localStorage.setItem("visitor_id", created);
    return created;
  } catch {
    return undefined;
  }
}

function getOrCreateVisitorId() {
  return lerOuCriarVisitanteId();
}

/**
 * text/plain é tipo simples. Com application/json o Chrome troca o cabeçalho
 * para text/plain e, em parte dos envios, o corpo deixa de ser JSON — a rota
 * respondia 400 (visita rejeitada / presença rejeitada).
 */
export const TIPO_DO_ENVIO = "text/plain;charset=UTF-8";

export function pacoteDeEnvio(body: unknown) {
  return { payload: JSON.stringify(body), tipo: TIPO_DO_ENVIO };
}

export function enviarSilencioso(url: string, body: unknown) {
  const { payload, tipo } = pacoteDeEnvio(body);
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const aceitou = navigator.sendBeacon(url, new Blob([payload], { type: tipo }));
      if (aceitou) return;
    }
  } catch {
    // O fetch abaixo ainda tenta.
  }
  try {
    void fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    });
  } catch {
    // A navegação segue mesmo se o rastreio falhar.
  }
}

function camposDaSessao() {
  try {
    const bruto = sessionStorage.getItem("balao_sessao");
    if (!bruto) return {};
    const json = JSON.parse(bruto) as { id?: string; origem?: { tipo?: string; utm?: { campaign?: string }; clickId?: { tipo?: string } } };
    return {
      session_id: json.id,
      origem: json.origem?.tipo ? { tipo: json.origem.tipo } : undefined,
      utm_campaign: json.origem?.utm?.campaign,
      click_id_tipo: json.origem?.clickId?.tipo,
    };
  } catch {
    return {};
  }
}

function dispararConversao(tipo: ConversaoDeAnuncio) {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  window.gtag("event", "conversion", eventoDeConversao(tipo));
}

/** Dispara a conversão do Ads sem segurar o clique. O transporte é beacon. */
export function dispararConversaoDeAnuncio(tipo: ConversaoDeAnuncio) {
  try {
    dispararConversao(tipo);
  } catch {
    // O link abre mesmo assim.
  }
}

function persistTrackingEvent(event: string, payload: TrackingPayload = {}) {
  if (typeof window === "undefined") return;

  try {
    enviarSilencioso(TRACKING_ENDPOINT, {
      event,
      payload: {
        ...camposDaSessao(),
        ...payload,
        visitor_id: payload.visitor_id || getOrCreateVisitorId(),
      },
    });
  } catch {
    // Silently fail to avoid affecting user actions.
  }
}

export function trackEvent(event: string, payload: TrackingPayload = {}) {
  if (typeof window === "undefined") return;

  const clean = cleanPayload(payload);

  if (Array.isArray(window.dataLayer)) {
    window.dataLayer.push({ event, ...clean });
  }

  if (typeof window.gtag === "function") {
    window.gtag("event", event, clean);
  }

  if (typeof window.fbq === "function") {
    window.fbq("trackCustom", event, clean);
  }
}

export function trackLeadEvent(
  event: string,
  payload: TrackingPayload = {},
  value = 1
) {
  const eventPayload = {
    ...payload,
    event_category: "lead",
    value,
  };

  trackEvent(event, eventPayload);

  // Eventos recomendados do GA4/Google Ads. O rastreador interno continua
  // recebendo os nomes detalhados acima, enquanto o Google recebe sinais
  // padronizados que podem ser importados como conversões.
  const standardEvent =
    event === "lead_form_success"
      ? "generate_lead"
      : event === "whatsapp_click" || event === "phone_click" || event === "email_click"
        ? "contact"
        : null;

  if (standardEvent) {
    const standardPayload = cleanPayload({
      ...payload,
      event_category: "lead",
      method:
        event === "whatsapp_click"
          ? "WhatsApp"
          : event === "phone_click"
            ? "Telefone"
            : event === "email_click"
              ? "E-mail"
              : "Formulário",
      value,
      currency: "BRL",
    });

    if (Array.isArray(window.dataLayer)) {
      window.dataLayer.push({ event: standardEvent, ...standardPayload });
    }

    if (typeof window.gtag === "function") {
      window.gtag("event", standardEvent, standardPayload);
    }

    // Eventos padrão do Meta Pixel, para otimizar campanha por contato/lead.
    // Só dispara se o Pixel estiver configurado (NEXT_PUBLIC_META_PIXEL_ID);
    // sem ele, window.fbq não existe e nada acontece.
    if (typeof window.fbq === "function") {
      window.fbq("track", standardEvent === "generate_lead" ? "Lead" : "Contact", standardPayload);
    }
  }

  persistTrackingEvent(event, cleanPayload(eventPayload));
}

export function trackClique(event: string, payload: TrackingPayload = {}) {
  const clean = cleanPayload(payload);
  trackEvent(event, clean);
  persistTrackingEvent(event, clean);
}

export function trackCartAdd(payload: TrackingPayload = {}) {
  trackClique("cart_add", {
    channel: "cart",
    ...payload,
  });
}

export function trackWhatsAppClick(payload: TrackingPayload = {}) {
  marcarConversaoPropria();
  dispararConversaoDeAnuncio("whatsapp");
  trackLeadEvent("whatsapp_click", {
    channel: "whatsapp",
    ...payload,
  });
}

export function trackPhoneClick(payload: TrackingPayload = {}) {
  marcarConversaoPropria();
  dispararConversaoDeAnuncio("ligacao");
  trackLeadEvent("phone_click", {
    channel: "phone",
    ...payload,
  });
}

export function trackRotaClick(payload: TrackingPayload = {}) {
  dispararConversaoDeAnuncio("rota");
  trackEvent("ver_rota", payload);
}

export function trackMailClick(payload: TrackingPayload = {}) {
  marcarConversaoPropria();
  trackLeadEvent("email_click", {
    channel: "email",
    ...payload,
  });
}

export function trackFormAttempt(payload: TrackingPayload = {}) {
  trackLeadEvent("lead_form_attempt", payload);
}

export function trackFormSuccess(payload: TrackingPayload = {}) {
  trackLeadEvent("lead_form_success", payload);
}

export function trackFormError(payload: TrackingPayload = {}) {
  trackLeadEvent("lead_form_error", payload);
}

export function trackPageLeadView(payload: TrackingPayload = {}) {
  trackLeadEvent("lead_section_view", payload, 0);
}
