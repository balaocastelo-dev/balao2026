"use client";

import React from "react";

export default function HomeHeroFullWidth() {
  return (
    <section
      data-track="banner"
      data-track-label="banner-iphone"
      className="w-full relative overflow-hidden rounded-[2.5rem] border border-slate-700/80 bg-black shadow-2xl"
    >
      <video
        autoPlay
        muted
        loop
        playsInline
        width={3840}
        height={1548}
        poster="/banner-home-poster.jpg"
        // 3840×1548 é o quadro do banner. Sem aspect-ratio, o celular deixa o
        // <video> com altura 0 enquanto o arquivo não carrega (ou se ele falhar).
        style={{ aspectRatio: "3840 / 1548" }}
        className="block h-auto min-h-32 w-full bg-black object-contain"
      >
        <source src="/banner-home.mp4" type="video/mp4" />
      </video>
    </section>
  );
}
