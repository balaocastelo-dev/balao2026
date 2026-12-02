# Quiz — Qual PC é ideal pra você?

Página `/quiz` (atalho `/qual-pc`, que responde 301 para `/quiz`). Feita para trazer lead: a pessoa responde no celular, vê uma configuração e chama a loja no WhatsApp com as respostas já escritas. Não tem paywall e não pede e-mail nem telefone.

Loja: Balão da Informática Anchieta, Av. Anchieta, 789, Cambuí, Campinas. WhatsApp (19) 98751-0267.

## O que a pessoa vê

Oito perguntas, uma por tela, com avanço sozinho na escolha. Barra de progresso e botão Voltar. No meio, três telas de confiança (loja no Cambuí, montagem e teste na bancada, retirada ou envio para o Brasil e as mais de 700 avaliações no Google — o mesmo dado já publicado em `/sobre-nos`). O nome é opcional e fica só o primeiro. Depois, a tela "Montando sua configuração ideal…" (cerca de 3,4 s; some quase na hora se o celular estiver com reduzir movimento).

Perguntas:

1. Pra que você vai usar?
2. Prefere desktop ou notebook?
3. Detalhe do uso (jogos, IA, trabalho, estudo, edição ou outro)
4. Quanto pretende investir? (até R$ 2.500, 2.500–4.000, 4.000–7.000, 7.000–12.000, acima de R$ 12.000)
5. Já tem monitor e periféricos?
6. Pra quando você precisa?
7. Onde você está?
8. Forma de pagamento preferida

## De onde sai a máquina

`lib/quiz/catalogo.ts` lê os computadores do catálogo (a mesma consulta de `/premium` e `/ia-local`, com a cópia do catálogo se o banco falhar) e manda para a página uma amostra por faixa, formato e placa dedicada. O preço é o do catálogo, em `lib/quiz/recomendar.ts`.

- Jogo só indica máquina com placa de vídeo dedicada.
- IA pesada só indica máquina que entra na regra de `/ia-local`.
- Se não houver máquina na faixa (com uma folga de até R$ 1.500), o resultado descreve o perfil e não escreve preço.

## WhatsApp e o painel

O botão "Falar com um vendedor no WhatsApp" abre `https://wa.me/5519987510267` com as respostas e, se houver, o produto e o preço. A origem no fim da mensagem é "Quiz de PC". O clique dispara a mesma conversão de WhatsApp dos outros botões (`trackWhatsAppClick`, conta AW-304683664).

No `/dashboard` entram três eventos, além do WhatsApp comum:

- `quiz_pc_inicio` — Quiz de PC (início)
- `quiz_pc_concluido` — Quiz de PC (conclusão)
- `quiz_pc_whatsapp` — Quiz de PC (WhatsApp)

O banner da home ("Não sabe qual PC escolher? Faça o quiz em 1 minuto") entra como clique de banner. O link também está no menu (Serviços) e no rodapé (Departamentos). O endereço está no sitemap e no `llms.txt`.

## Onde mexer

- Textos e perguntas: `lib/quiz/fluxo.ts`
- Escolha da máquina: `lib/quiz/recomendar.ts`
- Mensagem: `lib/quiz/mensagem.ts`
- Tela: `components/quiz/QuizDoPc.tsx`
- Página: `app/quiz/page.tsx`
