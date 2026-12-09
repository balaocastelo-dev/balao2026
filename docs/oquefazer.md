# O que fazer em 2027

Área aberta (decisão do dono, sem senha) em `www.balao.info/oquefazer`. Não entra no Google (`noindex` e `robots`).

Meta: 1.000 PCs em 2027. Thiago 300 (B2B), Julia 200, Brendom 200, Isabella 200, Assistência 100. Base de 2026: 234 PCs.

## Onde está cada coisa

| Endereço | O que é |
| --- | --- |
| `/oquefazer` | Roteiro. Abre no dia de hoje em São Paulo. Fora de 2027, abre em 1º de janeiro. Dia, semana e mês. Filtro por pessoa. |
| `/oquefazer/placar` | Meta do mês e do ano contra o que já foi lançado. |
| `/oquefazer/catalogo` | 12 PCs, com botão para o WhatsApp da loja. |
| `/oquefazer/followup` | Cadastro do cliente e a conversa que a IA conduz. |

Arquivos de dados:

- `data/oquefazer/planner-2027.json`
- `data/oquefazer/catalogo-pcs.json`
- `public/oquefazer/pc-01.jpg` … `pc-12.jpg`

O roteiro tem cerca de 3,5 MB. O servidor lê o arquivo uma vez e guarda na memória da instância. A tela só monta o período pedido (um dia, sete dias ou o mês). O JSON inteiro não vai para o navegador.

## Checkbox e placar

Os dois gravam no banco da loja, pelo cliente `lib/turso.ts`. O nome do módulo continua Turso; desde a troca de banco ele fala com o MySQL da Hostinger (`MYSQL_HOST`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`). É o mesmo banco do site, então a marcação aparece para quem abrir a página em outro celular.

As tabelas (`oq_tarefa_feita`, `oq_venda`, `oq_lead`, `oq_mensagem`, `oq_aviso`) são criadas na primeira gravação. Sem `MYSQL_*`, a tela abre e avisa que não gravou.

Lançamento manual no placar: pessoa, data em 2027, quantidade e valor.

MEU BLING: o botão "Puxar PCs do mês" usa a mesma porta do PDV (`MEU_BLING_CHAVE`, `MEU_BLING_URL`). A lista de vendas não traz os itens, então cada venda nova pede o detalhe, no máximo 20 por clique. Entra no placar o item que o nome identifica como PC (computador, desktop, PC gamer/office). Notebook e peça avulsa ficam de fora. O vendedor do ERP precisa bater com a equipe (Brendon no sistema conta como Brendom). Sem a chave, o placar fica só no lançamento manual. O cron das 9h (São Paulo) puxa ontem e hoje, também com esse teto.

## Follow-up

Regras no código (`lib/oquefazer/followup.ts`), não no texto da IA:

- No máximo 6 mensagens sem resposta, nos dias 0, 1, 3, 6, 10 e 15 a partir da primeira da sequência.
- Só de segunda a sábado, das 9h às 19h (São Paulo). Domingo e fora desse horário empurram para o próximo horário.
- "Parar", "sair", "não quero mais" e equivalentes: para na hora, marca **não contatar** e manda uma confirmação curta.
- "Quero fechar" ou "quero uma pessoa": a IA para, marca **quer fechar**, avisa na tela e, se houver número, manda WhatsApp para o vendedor.
- Pausar, retomar, marcar vendido e marcar perdido ficam na tela.

O cron é `/api/cron/oquefazer`, a cada 15 minutos (`vercel.json`).

### O que falta para o WhatsApp sair de verdade

A Evolution roda na VPS (`srv1963897.hstgr.cloud`), na rede do Docker, e **não fica aberta na internet**. O site já manda texto por ela quando o aviso de preço usa o servidor de WhatsApp (`POST /api/enviar`). O follow-up faz o mesmo caminho se estas variáveis da Vercel existirem:

- `NEXT_PUBLIC_WHATSAPP_PANEL_SERVER_URL` — endereço do `whatsapp-server`
- `PAINEL_PASSWORD` — o site assina o ingresso com ela

Para falar **direto** com a Evolution, em vez da VPS:

- `EVOLUTION_URL` — URL que a Vercel consegue chamar. `http://evolution:8080` só existe dentro do Docker.
- `EVOLUTION_API_KEY`
- `EVOLUTION_INSTANCIA` — opcional; vazio usa `loja`, que é o nome que o servidor da loja já usa

Não há valor inventado no código. Sem URL e sem o servidor da VPS, o lead é gravado e a tela mostra que a mensagem não saiu.

### Receber a resposta do cliente

O webhook da instância `loja` já é do CRM. Não troque esse endereço, senão o `/crm` para de receber mensagem.

1. Na Vercel, crie `OQUEFAZER_WEBHOOK_SEGREDO` (um texto longo, aleatório).
2. Na VPS, as mesmas variáveis e publique o `whatsapp-server` (o deploy da VPS é do Thiago):
   - `OQUEFAZER_WEBHOOK_URL=https://www.balao.info/api/oquefazer/whatsapp`
   - `OQUEFAZER_WEBHOOK_SEGREDO=` o mesmo texto
3. O servidor encaminha só mensagem nova de conversa individual. Grupo não entra.

Se um dia existir uma instância só do follow-up, o webhook dela pode apontar direto para `https://www.balao.info/api/oquefazer/whatsapp`, com o cabeçalho `x-oquefazer-segredo`. Corpo aceito: o evento `messages.upsert` da Evolution, ou `{ "evento": "mensagem", "de", "texto", "id" }`. Sem o segredo a rota responde 503.

### Texto da IA

- `GOOGLE_API_KEY` — Gemini, o mesmo que o site já usa. Modelo padrão `gemini-1.5-flash` (`OQUEFAZER_MODELO_GOOGLE` troca).
- ou `GROQ_API_KEY` — modelo padrão `llama-3.3-70b-versatile` (`OQUEFAZER_MODELO_GROQ` troca).

Sem as duas, sai um texto modelo com o nome do cliente, o interesse e a assinatura da Balão da Informática Anchieta. A cadência, o horário e o "não contatar" continuam valendo.

Aviso ao vendedor no WhatsApp (opcional), só dígitos com DDD:

- `OQUEFAZER_AVISO_THIAGO`
- `OQUEFAZER_AVISO_JULIA`
- `OQUEFAZER_AVISO_BRENDOM`
- `OQUEFAZER_AVISO_ISABELLA`
- `OQUEFAZER_AVISO_ASSISTENCIA`

Sem o número, o aviso fica na tela do follow-up.
