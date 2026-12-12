# Landing `/kit-gamer`

Página de anúncio (Google Ads), separada do molde de `components/landing/PaginaDeCaptacao.tsx`.
O menu, o rodapé e o WhatsApp genérico da loja não entram aqui (`components/LayoutWrapper.tsx`).

## Visual

Fundo branco (`#FFFFFF`, faixas `#F8FAFC`), texto `#0F172A` / `#475569`, toques ciano `#06B6D4` e roxo `#7C3AED`.
Logo da loja em `/logo.png`. Sem bloco preto e sem a foto roxa antiga (`hero.webp` / `hero-og.jpg`).

Fotos reais, copiadas da branch `kit-gamer-fotos-reais` (sem merge dela), em `public/images/kit-gamer/real/`:

- `hero.jpg` (1280×800) — setup na bancada, também é a imagem de Open Graph
- `zyon.jpg`, `noel.jpg`, `flash.jpg`, `kayn.jpg`, `saturno.jpg`, `yone.jpg` (900×900)
- `office-i5.jpg`, `office-i7.jpg` (900×900)

Nos cards a foto é quadrada (`aspect-square` + `object-cover`).

## Preço

Os números não moram no JSX. O kit do topo sai de `PRECO_A_VISTA` / `VALOR_DA_PARCELA` em `app/kit-gamer/dados.ts`
(R$ 1.999 à vista ou 12x de R$ 199). Os 8 modelos, o setup opcional e o texto do WhatsApp também saem de lá.
Não arredondar e não inventar peça.

Vídeos reais continuam em `public/kit-gamer/videos/` (`enzo`, `cliente`, `tour`, `vitrine`), com poster e play com som.
