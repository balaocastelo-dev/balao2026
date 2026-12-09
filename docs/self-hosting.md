# Servidor próprio (ProLiant)

O site (Next.js), o CRM (`whatsapp-server`) e o banco da loja sobem com Docker Compose numa VM Ubuntu, sem Vercel e sem Supabase. Enquanto o DNS de www.balao.info apontar para a Vercel, o mesmo código continua publicado lá: nada disto liga sozinho.

Arquivos deste repositório:

- `Dockerfile` — site em `output: "standalone"`, só quando `BUILD_STANDALONE=1` (o Dockerfile define; a Vercel não).
- `whatsapp-server/Dockerfile.evo` — CRM em produção (Evolution, sem Chromium). `whatsapp-server/Dockerfile` é o servidor antigo com whatsapp-web.js.
- `docker-compose.exemplo.yml` e `Caddyfile.exemplo`.
- `scripts/cron-selfhost.mjs` — os 4 agendamentos do `vercel.json`.

```bash
cp .env.example .env
# preencha as senhas no .env. Não commite esse arquivo.
docker compose -f docker-compose.exemplo.yml up -d --build
```

O MariaDB começa vazio. Importe o dump do MySQL da loja para o volume `mariadb_data` antes de abrir o site ao público. O Postgres é só da Evolution e do CRM (banco `balao` criado na primeira subida do servidor de WhatsApp, como no `deploy-evo.sh`).

## O que usava a Vercel e o que ficou no lugar

| Peça | Onde estava | No servidor próprio |
|---|---|---|
| Arquivos da Arena e dos seminovos | Vercel Blob privado `balao-arena` (`BLOB_STORE_ID` com login OIDC, ou `BLOB_READ_WRITE_TOKEN`) em `lib/arena/gaveta.ts` | Pasta `STORAGE_DIR`, driver `local`. A API interna é a mesma (`ler`, `gravar`, `lerArquivo`, `gravarArquivo`). Foto pública sai em `/arquivos/fotos/…` e nas rotas que já existiam (`/api/arena/foto`, `/api/seminovos/foto`). JSON da gaveta não é servido. |
| Escolha do disco | Blob ganhava sempre que a variável existia | Continua assim se `STORAGE_DRIVER` estiver vazio, para a produção na Vercel não mudar. `STORAGE_DRIVER=local` com `STORAGE_DIR` força o disco mesmo que `BLOB_*` exista. Sem Blob e com `STORAGE_DIR` (ou `ARENA_GAVETA_DIR`), usa a pasta. Sem pasta, cai na tabela `arena_ajustes` e, por último, na memória. |
| 4 crons do `vercel.json` | `x-vercel-cron` e user-agent `vercel-cron/` | `scripts/cron-selfhost.mjs` chama o site com `Authorization: Bearer CRON_SECRET`. As rotas continuam aceitando o agendador da Vercel. |
| Analytics / Speed Insights | não estão no `package.json` | nada a desligar |
| OIDC | só o Blob, quando há `BLOB_STORE_ID` e não há token | não defina `BLOB_*` no ProLiant |
| `VERCEL_REGION` | log `[db] conexão nova` | sem a variável o log diz `self-host` |
| Imagem (`next/image`) | otimização da Vercel | o `sharp` já é dependência; o servidor standalone otimiza sozinho |
| Edge Config, `@vercel/functions` | não são usados | — |
| `/sistema` (MEU BLING) | rewrite para `srv1963897.hstgr.cloud` | o mesmo destino, a menos que o build receba `SISTEMA_UPSTREAM` |
| Cache (`unstable_cache`) | por instância na Vercel | por processo neste Node único |

Crons (relógio UTC, igual ao `vercel.json`):

| Caminho | Quando |
|---|---|
| `/api/cron/arena-sistema` | a cada 5 minutos |
| `/api/cron/precos` | a cada 10 minutos |
| `/api/cron/oquefazer` | a cada 15 minutos |
| `/api/cron/trafego-limpeza` | todo dia às 07:00 UTC (04:00 em Brasília) |

`/api/cron/blog-purge` não está no `vercel.json`. Continua manual, com a senha do painel ou o mesmo `CRON_SECRET`.

Conferir uma vez: `node scripts/cron-selfhost.mjs --uma-vez` (precisa de `SITE_URL` e `CRON_SECRET`).

## O que usava o Supabase

Não há cliente Supabase no código que roda (`@supabase` não está nas dependências; não existe `lib/supabase`). As variáveis `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` só apareciam no exemplo de ambiente e no README. Podem ficar vazias. Não há dado para copiar: o catálogo, o painel e o tráfego já estão no MySQL/MariaDB (`lib/turso.ts` é o adaptador; o nome do arquivo é antigo).

O que o Supabase chegou a ser, e onde isso ficou escrito:

- **Login.** `docs/AUTH_IMPLEMENTATION.md`, `docs/GOOGLE_AUTH_SETUP.md` e `docs/VALIDATION_FLOW.md` descrevem um plano de Supabase Auth com Google. O painel que está no ar entra com `PAINEL_PASSWORD` (`lib/painel-auth.ts`).
- **SQL.** `SETUP_DB.md` mandava colar `supabase/*.sql` no editor do Supabase. A pasta continua no repositório porque scripts (`scripts/apply-schema.mjs`, `scripts/precos-teste-banco.ts`) e um teste leem esses arquivos. O esquema vivo é o do MariaDB.
- **Arquivos públicos.** Fotos e capas antigas ainda têm URL `*.supabase.co/storage/...` em `content/blog/soro/snapshot.json` (cópia de reserva do Soro) e nos scripts `scripts/download-storage-files.mjs` e `scripts/import-backup-turso.mjs`. O site não baixa isso na hora de atender. A gaveta da Arena nunca foi bucket do Supabase; foi Blob da Vercel e agora pode ser disco.
- **Rótulo na tela de IA do admin.** A opção de fallback chamada "supabase" era o banco da loja (antes Turso, hoje MySQL). O valor gravado no navegador continua `supabase` para não quebrar configuração antiga; o texto da tela diz MySQL.

## Volumes

| Volume | Para quê |
|---|---|
| `mariadb_data` | banco do site (dump do MySQL atual) |
| `arquivos` | `STORAGE_DIR=/dados/arquivos` (Arena, seminovos) |
| `postgres_data`, `redis_data`, `evolution_data` | Evolution API |
| `whatsapp_data` | `DATA_ROOT` do CRM (mídia, etiquetas, kanban) |
| `caddy_data` | certificados, quando o Caddyfile tiver o domínio |

O entrypoint do site cria `STORAGE_DIR` e entrega o processo ao usuário `nextjs` (uid 1001).

## Variáveis

Obrigatórias para o Compose de exemplo: `MYSQL_PASSWORD`, `MARIADB_ROOT_PASSWORD`, `PAINEL_PASSWORD`, `CRON_SECRET`, `POSTGRES_SENHA`, `EVOLUTION_CHAVE`. As senhas de vendedor (`VENDEDOR_*_SENHA`) continuam obrigatórias para cada pessoa entrar na página dela.

Novas neste trabalho:

| Variável | Onde | Função |
|---|---|---|
| `STORAGE_DIR` | site | pasta da gaveta |
| `STORAGE_DRIVER` | site | `local`, `blob` ou `banco`. Vazio = Blob se existir, senão pasta, senão banco |
| `MYSQL_CONNECTION_LIMIT` | site | padrão `1` (cota da Hostinger na Vercel). No Docker use `10` |
| `OLLAMA_BASE_URL` | site, CRM, JUL.IA | ex.: `http://192.168.15.20:11434`. Vazio = não muda o comportamento atual |
| `OLLAMA_MODEL` | os três | padrão `qwen3:14b` |
| `OLLAMA_CONNECT_TIMEOUT_MS` | os três | sondagem de conexão, padrão 2500. PC desligado cai na nuvem nesse prazo |
| `OLLAMA_TIMEOUT_MS` | site (geração) | padrão 45000, depois da sondagem |
| `WHISPER_BASE_URL` | site e CRM | Whisper compatível com a OpenAI (`/v1/audio/transcriptions`). O CRM também aceita o nome antigo `TRANSCRICAO_URL` |
| `WHISPER_MODEL`, `WHISPER_API_KEY` | site | modelo e chave opcional do Whisper |
| `GROQ_MODEL`, `GEMINI_MODEL` | reserva | padrões `llama-3.3-70b-versatile` e `gemini-1.5-flash` |
| `BUILD_STANDALONE` | build da imagem | não definir na Vercel |
| `SISTEMA_UPSTREAM` | build da imagem | troca o destino de `/sistema` |
| `SITE_URL` | container de cron | padrão `http://site:3000` |

`JULIA_OLLAMA_URL` e `JULIA_MODELO`, se existirem no PC da JUL.IA, continuam ganhando de `OLLAMA_BASE_URL` e `OLLAMA_MODEL`.

### Serviços de fora que continuam necessários

Não dá para hospedar isto no ProLiant:

- **WhatsApp**, pela Evolution API (o container é nosso; a rede do WhatsApp não).
- **IA de reserva:** Groq (`GROQ_API_KEY`) e Gemini (`GOOGLE_API_KEY`). Sem `OLLAMA_BASE_URL`, são o caminho principal, como hoje.
- **E-mail:** SMTP (Gmail, `SMTP_USER` / `SMTP_PASS`) ou Brevo (`BREVO_API_KEY`). O pacote `resend` está no projeto, mas o envio do site passa por `lib/mail.ts` (SMTP e Brevo).
- **MEU BLING**, enquanto o ERP estiver na outra VPS: `MEU_BLING_URL` e `MEU_BLING_CHAVE`. O rewrite `/sistema` aponta para lá até o build usar outro `SISTEMA_UPSTREAM`.
- **Opcionais:** Replicate (imagem de vitrine), token Hugging Face da reescrita de anúncio, token da 99 (`ENTREGA99_TOKEN`), Google Ads (`ADS_INGEST_TOKEN`), Soro do blog (`BLOG_SORO_TOKEN`), GTM/GA/pixel (`NEXT_PUBLIC_GTM_ID` e vizinhas).

## IA: Ollama na RTX 4090, nuvem só de reserva

Um adaptador por aplicativo:

- Site: `lib/ia/adaptador.ts` (`completarTexto` e `transcreverAudio`). Passam por ele o follow-up do `/oquefazer`, o enriquecimento de produto, a análise do fechamento semanal, a classificação e a comparação de anúncio, a reescrita de descrição e a transcrição do CRM.
- WhatsApp: `whatsapp-server/ia.js` (texto). O áudio continua em `transcricao.js`: `WHISPER_BASE_URL` ou `TRANSCRICAO_URL`, depois Groq.
- JUL.IA: `scripts/agente-local/ollama.py` chama o Ollama; se a conexão não abre, `scripts/agente-local/provedor.py` manda a conversa (com as ferramentas) para a Groq e, se essa falhar, para o Gemini. Foto e vídeo (`ver()`) não vão para a nuvem: o modelo de visão é local. Se a geração começa e estoura o prazo, a rodada desiste como antes (não troca de provedor no meio).

Cada resposta que sai deixa uma linha de log: `[ia] provedor=ollama modelo=qwen3:14b` ou `provedor=groq` / `provedor=google` / `provedor=whisper`. Falha de conexão: `[ia] ollama não respondeu (...); tentando reserva`.

Sem `OLLAMA_BASE_URL`, o adaptador do site não sonda o Ollama. Quem só tinha Gemini continua só no Gemini (se o Gemini falhar, não pula para a Groq). A Groq entra como segunda reserva só depois que o Ollama foi tentado e falhou. A JUL.IA sem as chaves de nuvem também fica como estava: Ollama fora, a rodada estoura.

O blog publicado no site não chama modelo na hora de abrir a página. A fábrica de capa (`scripts/fabrica/capa_blog.py`) já fala com o Ollama do PC; aponte `OLLAMA_URL` dela para o mesmo endereço, se quiser.

### Modelos sugeridos para 24 GB (RTX 4090)

Um modelo só residente, em português:

- **Uso do dia:** `qwen3:14b` (é o da JUL.IA e da URA). Em Q4 ocupa cerca de 9 a 12 GB, sobra memória para contexto 8192 e duas ou três conversas ao mesmo tempo. Defina `OLLAMA_MODEL=qwen3:14b`.
- **Se a placa ficar só no chat:** `qwen2.5:32b` em Q4 (cerca de 20 GB). Não deixe o Whisper carregado junto.
- **Não use** modelo de 70B em 24 GB.
- **Foto do cliente:** `qwen2.5vl:7b`, carregado na hora e solto em seguida (a JUL.IA já faz isso). Não deixe o modelo de visão residente com o 14B se a VRAM apertar.
- **Áudio:** o Ollama não transcreve. Use o faster-whisper large-v3-turbo em CUDA (o mesmo cache da JUL.IA, `deepdml/faster-whisper-large-v3-turbo-ct2`) atrás de um servidor no formato da OpenAI e ponha a URL em `WHISPER_BASE_URL`. Cabe ao lado do 14B; ao lado do 32B, não.
- `llama3.1:8b` é mais leve e pior em português. `gemma2:9b` serve; o Qwen escreve melhor em pt-BR.
- Mantenha o contexto em 8192 em todo mundo (`OLLAMA_CONTEXT_LENGTH`). Se cada um pede um número diferente, o Ollama recarrega o modelo (vários segundos) a cada troca.

```bash
ollama pull qwen3:14b
ollama pull qwen2.5vl:7b
```

## Subir sem derrubar a Vercel

- Não defina `BUILD_STANDALONE` no projeto da Vercel. O `next.config.ts` só pede `output: "standalone"` quando essa variável é `1`.
- Não defina `STORAGE_DRIVER=local` na Vercel. Com `BLOB_STORE_ID` ou `BLOB_READ_WRITE_TOKEN`, a gaveta continua no Blob.
- Não apague `BLOB_*` até o DNS mudar e a pasta do ProLiant ter os arquivos. Este repositório não copia o Blob sozinho: exporte o store `balao-arena` (documentos `arena/*.json` e `arena/fotos/`) para `STORAGE_DIR/arena/` antes da virada, senão a Arena começa vazia no disco.
- Os crons da Vercel seguem no `vercel.json`. O container de cron é outro processo, no outro servidor, com o mesmo `CRON_SECRET`.
- `MYSQL_CONNECTION_LIMIT` vazio ou `1` preserva a cota da Hostinger. Só aumente no processo único do Docker.
