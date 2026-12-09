# Dados do /oquefazer

O site lê estes arquivos no servidor. O navegador só recebe o dia, a semana ou o mês que está na tela.

- `data/oquefazer/planner-2027.json` — os 365 dias de 2027 (tema, post, buscas, tarefas e metas).
- `data/oquefazer/catalogo-pcs.json` — os 12 PCs.
- `public/oquefazer/` — as fotos. O campo `imagem` é o nome do arquivo (`pc-01.jpg` abre em `/oquefazer/pc-01.jpg`).

Para trocar o conteúdo, substitua o arquivo e publique de novo. O checkbox grava o `id` da tarefa: se o id mudar, a marcação antiga deixa de aparecer na tarefa nova.

Doc da área, variáveis e webhook: `docs/oquefazer.md`.
