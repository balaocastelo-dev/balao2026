"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { enviarSilencioso, lerOuCriarVisitanteId } from "@/lib/tracking";
import { ehRotaInterna } from "@/lib/trafego";

const PULSO_MS = 30_000;

export default function VisitorTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || ehRotaInterna(pathname)) return;

    let timer: number | null = null;

    const visitante = () => lerOuCriarVisitanteId();

    const registrarVisita = () => {
      const visitorId = visitante();
      if (!visitorId) return;
      enviarSilencioso("/api/track-visit", { page: pathname, visitorId });
    };

    const pulsar = () => {
      if (document.visibilityState !== "visible") return;
      const visitorId = visitante();
      if (!visitorId) return;
      enviarSilencioso("/api/track-heartbeat", { page: pathname, visitorId });
    };

    const parar = () => {
      if (timer !== null) window.clearInterval(timer);
      timer = null;
    };

    const ligar = () => {
      parar();
      if (document.visibilityState !== "visible") return;
      pulsar();
      timer = window.setInterval(pulsar, PULSO_MS);
    };

    registrarVisita();
    ligar();

    const aoMudarAba = () => {
      if (document.visibilityState === "visible") ligar();
      else parar();
    };

    document.addEventListener("visibilitychange", aoMudarAba);
    return () => {
      parar();
      document.removeEventListener("visibilitychange", aoMudarAba);
    };
  }, [pathname]);

  return null;
}
