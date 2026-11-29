/** @vitest-environment jsdom */
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { conversoesDoClique, eventoDeConversao } from "@/lib/ads-conversoes";
import { trackPhoneClick, trackRotaClick, trackWhatsAppClick } from "@/lib/tracking";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

describe("conversões do anúncio", () => {
  beforeEach(() => {
    window.gtag = vi.fn();
    navigator.sendBeacon = () => true;
  });

  it("cada clique manda o send_to certo, com beacon, sem Compra", () => {
    expect(conversoesDoClique("https://wa.me/5519987510267")).toEqual(["whatsapp"]);
    expect(conversoesDoClique("https://api.whatsapp.com/send?phone=5519")).toEqual(["whatsapp"]);
    expect(conversoesDoClique("tel:+5519987510267")).toEqual(["ligacao"]);
    expect(conversoesDoClique("https://www.google.com/maps/search/?api=1&query=Balao")).toEqual(["rota"]);
    expect(conversoesDoClique("https://www.balao.info/checkout")).toEqual([]);

    expect(eventoDeConversao("whatsapp", {})).toMatchObject({
      send_to: "AW-304683664/IHB4CNOAu8QaEJC1pJEB",
      transport_type: "beacon",
    });
    expect(eventoDeConversao("ligacao", {})).toMatchObject({
      send_to: "AW-304683664/f05gCIDz9OEaEJC1pJEB",
      value: 1,
      currency: "BRL",
      transport_type: "beacon",
    });
    expect(eventoDeConversao("rota", {})).toMatchObject({ send_to: "AW-304683664/RHRLCNCAu8QaEJC1pJEB" });
    expect(eventoDeConversao("whatsapp", { NEXT_PUBLIC_ADS_SEND_TO_WHATSAPP: "AW-OUTRO/abc" }).send_to).toBe("AW-OUTRO/abc");

    trackWhatsAppClick({ page_path: "/" });
    trackPhoneClick({ page_path: "/" });
    trackRotaClick({ page_path: "/" });
    const chamadas = (window.gtag as ReturnType<typeof vi.fn>).mock.calls.filter((c) => c[1] === "conversion");
    expect(chamadas.map((c) => (c[2] as { send_to: string }).send_to)).toEqual([
      "AW-304683664/IHB4CNOAu8QaEJC1pJEB",
      "AW-304683664/f05gCIDz9OEaEJC1pJEB",
      "AW-304683664/RHRLCNCAu8QaEJC1pJEB",
    ]);
    expect(JSON.stringify(chamadas)).not.toContain("Compra");
  });

  it("o clique no link dispara cada conversão e não cancela a navegação", async () => {
    const { default: Rastreador } = await import("@/components/GlobalConversionTracker");
    render(<Rastreador />);
    const esperar = () => new Promise((resolve) => setTimeout(resolve, 150));
    const clicar = async (href: string) => {
      await esperar();
      const ancora = document.createElement("a");
      ancora.setAttribute("href", href);
      document.body.appendChild(ancora);
      const evento = new MouseEvent("click", { bubbles: true, cancelable: true });
      ancora.dispatchEvent(evento);
      expect(evento.defaultPrevented).toBe(false);
    };
    await clicar("https://wa.me/5519987510267");
    await clicar("tel:+5519987510267");
    await clicar("https://www.google.com/maps/search/?api=1&query=Balao");
    const enviados = (window.gtag as ReturnType<typeof vi.fn>).mock.calls
      .filter((c) => c[1] === "conversion")
      .map((c) => (c[2] as { send_to: string }).send_to);
    expect(enviados).toEqual([
      "AW-304683664/IHB4CNOAu8QaEJC1pJEB",
      "AW-304683664/f05gCIDz9OEaEJC1pJEB",
      "AW-304683664/RHRLCNCAu8QaEJC1pJEB",
    ]);
  });
});
