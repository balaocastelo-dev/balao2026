-- Movimento do site (www.balao.info/dashboard).
--
-- Só acrescenta. Não apaga tabela, não apaga linha e não mexe em pedido,
-- produto ou cliente. Quem for aplicar no MySQL da loja deve usar o script,
-- que confere o que já existe antes de alterar:
--
--   node --env-file=.env.local scripts/migrar-trafego-site.mjs --conferir
--   node --env-file=.env.local scripts/migrar-trafego-site.mjs
--
-- As variáveis são as mesmas do site (MYSQL_HOST, MYSQL_PORT, MYSQL_USER,
-- MYSQL_PASSWORD, MYSQL_DATABASE). Não cole a senha no comando.
--
-- Sem a tabela site_presence a página abre mesmo assim: os números ficam
-- zerados e a tela mostra o aviso. O site cria essa tabela e os índices
-- sozinho, na primeira gravação de pulso ou leitura do dashboard, porque o
-- MySQL de produção só aceita conexão vinda da Vercel. A conversão de
-- created_at para DATETIME(3) continua só neste script, manual.

CREATE TABLE IF NOT EXISTS site_presence (
  visitor_id VARCHAR(64) NOT NULL PRIMARY KEY,
  last_seen DATETIME(3) NOT NULL,
  page VARCHAR(512) NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY idx_site_presence_last_seen (last_seen)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- created_at hoje é TEXT, sem default. O script converte para DATETIME(3)
-- só se a coluna ainda não for datetime, e antes preenche o que estiver vazio
-- com 2000-01-01 para a restrição NOT NULL não falhar e essas linhas não
-- aparecerem como visita de hoje.
--
-- ALTER TABLE site_visits
--   MODIFY created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);
-- ALTER TABLE site_conversion_events
--   MODIFY created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);
--
-- Índices (o script só cria o que ainda não existe):
--   idx_site_visits_created_at (created_at)
--   idx_site_visits_visitor_created (visitor_id(64), created_at)
--   idx_site_visits_page_created (page(191), created_at)
--   idx_site_conversion_created (created_at)
--   idx_site_conversion_event_created (event_name(64), created_at)
--   idx_site_conversion_visitor (visitor_id(64), created_at)
