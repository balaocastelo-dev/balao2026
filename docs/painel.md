# Painel — a administração em um lugar só

`www.balao.info/painel` é a única entrada da administração do Balão. Uma senha
(`PAINEL_PASSWORD`, na hospedagem) abre tudo; a sessão dura 12 horas por
navegador.

## O que tem dentro

| Grupo | Áreas |
|---|---|
| Vendas | Indicadores, Pedidos do site, Fechamento da assistência, Caixa (PDV)* |
| Produtos e preços | Produtos, Categorias, Preços por fonte, Importação em massa, Cupons |
| CRM e atendimento | Atendimento no WhatsApp, WhatsApp simples*, Números do atendimento, Clientes, Respostas e etiquetas |
| Equipe | Vendedores, Usuários e acessos, Arena de vendas |
| Site e conteúdo | Movimento do site, Carrossel, Blocos da home, Barra de avisos, Páginas de vitrine, Gerador de páginas, Mapa do site |
| Assistência técnica | Estoque de peças, Retirada de peças*, Senha de retirada* |
| Sistema | Assistente de IA, Teste de imagens |

\* Telas de balcão: ficam em endereço próprio, fora do `/painel`, e abrem em
outra aba (ver "As três portas"). O caixa (`/pdv`) hoje abre sem senha
nenhuma — ver "Ainda aberto".

## Como é montado

- `lib/painel/menu.ts` — **o mapa do painel**. O menu lateral, a tela de Início
  e a busca leem daqui. É a única lista do que existe.
- `app/painel/layout.tsx` — a porta: sem a senha, mostra a tela de entrada,
  qualquer que seja o endereço pedido.
- `app/painel/(shell)/` — as áreas que aparecem com o menu ao lado.
- `app/painel/(telacheia)/` — as áreas que usam o monitor inteiro (o
  atendimento do WhatsApp). Passam pela mesma porta, sem o menu; a volta ao
  painel fica no topo da tela.
- `components/painel/PainelShell.tsx` — a moldura (menu, gaveta do celular,
  busca, sair).
- `proxy.ts` — a tranca. Área de dentro do painel sem senha nem chega a ser
  montada: vai para `/painel?voltar=<área>` e volta para a área depois da senha.

### Acrescentar uma área

1. Crie `app/painel/(shell)/<pasta>/page.tsx`.
2. Acrescente o item no grupo certo de `lib/painel/menu.ts` (endereço, nome,
   uma linha de descrição, ícone, palavras de busca e a moldura: `folha` para
   conteúdo sobre folha branca, `livre` para tela que já traz o próprio fundo).
3. Rode `npm test`. O teste `__tests__/lib/painel-menu.test.ts` reprova item
   sem página e página fora do menu.

## Endereços antigos

Continuam valendo e levam para dentro do painel
(`lib/painel/enderecos-antigos.ts`, aplicado pelo `next.config.ts`):

| Antes | Agora |
|---|---|
| `/admin`, `/admin/<tela>` | `/painel`, `/painel/<tela>` |
| `/crm` | `/painel/crm` |
| `/arena/admin` | `/painel/arena` |
| `/gerador` | `/painel/gerador` |
| `/funcoes` | `/painel/mapa` |

`/dashboard` **não** é mais atalho dos indicadores. É a tela de movimento do
site (visitantes únicos, visualizações, pessoas online, páginas mais vistas e
cliques). Quem procura faturamento e pedidos vai em `/painel/indicadores`. As
duas usam a mesma senha (`PAINEL_PASSWORD`, cookie `balao_painel_session`).

### Movimento do site (`/dashboard`)

- A página fica `noindex` e o `robots.txt` já barra `/dashboard`. Não entra no sitemap.
- `GET /api/dashboard/trafego` e `GET /api/dashboard/online` só respondem com a sessão do painel.
- O rastreador (`VisitorTracker` + `GlobalConversionTracker`) grava visita, presença e clique no MySQL da loja. Presença é um `UPSERT` por visitante, a cada 30 segundos, só com a aba visível.
- Na primeira gravação ou leitura, o site cria `site_presence` primeiro. Nas tabelas que já existem ele só faz `ADD COLUMN` (`ts` DATETIME(3) e a origem da sessão). Não muda o tipo de `created_at` e não mexe em linha antiga. Os índices novos são em `ts`, para a consulta do período ser sargável. Índice em `created_at` texto não é mais criado (era o `ER_TOO_LONG_KEY`). Um índice que falha não marca o esquema inteiro; a instância tenta de novo em cinco minutos. Tabela com mais de ~2 milhões de linhas deixa o `ADD COLUMN` para o cron das 4h.
- A origem (anúncio do Google, busca, direto, Instagram, Facebook, WhatsApp e o resto) vai no mesmo `INSERT` da visita. O pulso é a cada 60 segundos. O “online agora” olha os últimos 2 minutos.
- `POST /api/ads-ingest` recebe os totais do Script do Google Ads (`docs/google-ads-script.js`). Exige `Authorization: Bearer` com `ADS_INGEST_TOKEN`. Sem a variável, responde 503. Sem o token, 401. O gtag da campanha é `AW-304683664`, junto com o `AW-18292094494` que já estava. As conversões de WhatsApp, ligação e rota usam os rótulos públicos da conta; `NEXT_PUBLIC_ADS_SEND_TO_*` só substitui se estiver preenchida.
- Visitas e cliques antigos estão em `site_visits` e `site_conversion_events`, nas mesmas colunas que o `/painel/indicadores` lê. Até o deploy do movimento, o `INSERT` não gravava `created_at` (coluna texto, sem default): essas linhas estão vazias e não entram em hoje, 7 ou 30 dias. O período **Desde o início** conta todas, sem inventar data e sem `UPDATE`. Linha que tem data entra nos outros períodos nos dois textos (`YYYY-MM-DD HH:MM:SS.mmm` ou ISO com `T`/`Z`). O "hoje" é a meia-noite de Brasília até agora. Uma falha em `site_presence` não zera o resto: cada bloco tem o próprio aviso, e o log traz o código do erro SQL sem a mensagem.
- O pulso e a visita saem por `sendBeacon` com `text/plain`. `application/json` nesse envio faz o Chrome trocar o tipo e o corpo chegar ilegível (400 em `/api/track-visit` e `/api/track-heartbeat`).
- A conversão de `created_at` para `DATETIME(3)` continua só no script manual: `node --env-file=.env.local scripts/migrar-trafego-site.mjs` (antes, `--conferir` só mostra o que faria). O site não faz esse `ALTER`: o código já lê a coluna texto. O MySQL de produção só aceita conexão vinda da Vercel, por isso o script não roda de fora.
- Um cron diário (`/api/cron/trafego-limpeza`, 4h de Brasília) apaga só a presença parada há mais de 24 horas. Visitas e cliques ficam guardados. Não mexe em pedido, produto nem cliente.

## As três portas

O sistema continua tendo três jeitos de entrar, cada um para um público:

| Porta | Quem usa | Abre |
|---|---|---|
| Senha do painel | Quem administra a loja | O `/painel` inteiro |
| Senha de cada vendedor | Vendedores | Só a página pessoal de atendimento (`/brendon`, `/julia`…) |
| Senha do dia | Técnicos da assistência | `/fechamento` e `/controle/admin` |

Quem já entrou no painel abre o fechamento e o estoque de peças pelo menu, sem
digitar a senha do dia. O contrário não vale: a senha do dia não abre o painel.

A tela **Usuários e acessos** mostra essa mesma tabela para quem administra, com
a situação de cada senha (definida ou não) — nunca a senha.

## O que passou a pedir senha junto com esta mudança

Estavam abertos na internet, para quem tivesse o endereço:

- **`/arena/admin`** e as ações por trás dela (lançar venda, apagar vendedor,
  zerar a temporada). Hoje é `/painel/arena`, e cada ação confere a sessão do
  painel dentro do próprio código (`app/arena/actions.ts`). O telão, `/arena`,
  continua sem login.
- **`/api/orders`** — a lista de todos os pedidos, com nome, e-mail, WhatsApp,
  endereço e CPF dos clientes — e `PATCH`/`DELETE` em `/api/orders/<id>`
  (mudar situação, que dispara e-mail ao cliente, e apagar pedido).
  `/api/orders/status`, que a página de "obrigado" consulta, segue pública.
- **`/api/dashboard/metrics`** — faturamento, pedidos e vendas por vendedor.
  A tela disso é `/painel/indicadores`. O endereço `/dashboard` voltou a ser
  página própria: o movimento do site, com a mesma senha.
- **`/gerador`** — hoje `/painel/gerador`.
- **`POST /api/arena/vendedores`** — criava competidor na Arena sem senha.

## Ainda aberto (não mexido nesta mudança)

Achados na conferência, fora do que foi pedido e com risco de parar o balcão
se forem trancados sem combinar antes:

- **O caixa (`/pdv`) não tem senha.** Qualquer pessoa com o endereço abre a
  tela e registra uma venda como paga (`app/pdv/actions.ts`), o que entra nos
  indicadores e dispara e-mail de confirmação.
- **`/api/pdv/orders/recent` e `/api/pdv/orders/<id>`** devolvem os últimos
  pedidos e, por pedido, e-mail, WhatsApp, endereço e CPF do cliente — sem
  senha. É o mesmo dado que `/api/orders` passou a proteger; o caixa depende
  dessas duas rotas para listar e reimprimir.
- **`GET /api/weekly/orders` e `/api/weekly/expenses`** (receita e despesa da
  assistência) respondem sem senha.
- **`GET /api/products`** devolve custo e fornecedor de cada produto junto com
  o resto do catálogo.
