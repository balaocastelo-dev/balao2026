"""Configuração do trabalhador da JUL.IA no PC do Thiago.

Tudo tem padrão; o que mudar vai em `config.json` ao lado deste arquivo (sem
segredo nenhum) ou em variável de ambiente. Segredos ficam fora da pasta:

- o segredo da VPS em %USERPROFILE%\\.balao-agente\\segredo.txt, gravado pelo
  `deploy-evo.ps1 -Agente` (vem da VPS por ssh, sem aparecer na tela);
- o orçamento e o pedido vão para o MEU BLING (/sistema) pelo site, com a
  "chave do PC da loja": a mesma do vigia da Arena, gravada pelo
  `python vigia.py --parear` em %USERPROFILE%\\.balao-arena\\chave.txt. Aqui só
  LEMOS a chave (sistema.py); ela nunca vai para a tela nem para o log.
  O Bling saiu de tudo em 25/10/2026: o token da sentinela não é mais lido.
"""
from __future__ import annotations

import json
import os
from pathlib import Path

AQUI = Path(__file__).resolve().parent
CASA = Path(os.environ.get("USERPROFILE") or os.environ.get("HOME") or ".")

PADRAO = {
    # VPS onde mora o WhatsApp da loja.
    "vps_url": "https://srv1963897.hstgr.cloud",
    "arquivo_segredo": str(CASA / ".balao-agente" / "segredo.txt"),
    # Ollama local. O qwen3:14b é o mesmo que a URA deixa carregado no horário
    # da loja: uma cópia só na placa serve os dois.
    "ollama_url": "http://127.0.0.1:11434",
    "modelo": "qwen3:14b",
    "modelo_visao": "",  # vazio = o primeiro instalado de MODELOS_DE_VISAO
    # Contexto do modelo: o MESMO da URA e da fábrica. Se cada um pede um, o
    # Ollama recarrega o modelo (4 a 8 s) a cada troca. O padrão do Ollama no PC
    # fica em 8192 (OLLAMA_CONTEXT_LENGTH) e as rotinas da fábrica já usam 8192.
    "contexto": 8192,
    # Conversas atendidas ao mesmo tempo. Fica sempre uma vaga do Ollama para a
    # URA: com OLLAMA_NUM_PARALLEL=3, são 2 da JUL.IA (com 2, só 1).
    "paralelo": 2,
    # Tempo máximo de uma resposta. Passou, o cliente recebe "um vendedor vai
    # continuar" em vez de ficar esperando.
    "prazo_s": 70,
    # Whisper: o mesmo modelo da URA (já baixado no cache do PC).
    "whisper_modelo": "deepdml/faster-whisper-large-v3-turbo-ct2",
    "whisper_dispositivo": "cuda",
    # MEU BLING (/sistema), pelo site.
    "site_url": "https://www.balao.info",
    # Vazio = a chave do vigia da Arena (%USERPROFILE%\.balao-arena\chave.txt,
    # ou o "arquivo_chave" do config.json do vigia). Só o CAMINHO, nunca a chave.
    "arquivo_chave_pc": "",
    "vendedor_id_sistema": None,  # id do vendedor no MEU BLING para a JUL.IA (opcional)
    # No modo teste (só os números do Thiago) o MEU BLING é SIMULADO, para teste
    # não virar venda de verdade no relatório. true = gravar de verdade também no teste.
    "sistema_no_teste": False,
    # Placa de vídeo (Thiago, 12/10/2026): das 8h às 18h a JUL.IA vem primeiro (não
    # espera URA nem render; a fábrica cede); de madrugada a criação de conteúdo vem
    # primeiro e a JUL.IA espera (placa.py). true = espera o dia todo.
    "respeitar_placa": False,
    "prioridade_das": 8,
    "prioridade_ate": 18,
    "pasta_dados": str(AQUI / "dados"),
    "intervalo_s": 2.0,
}

MODELOS_DE_VISAO = ["qwen2.5vl", "qwen3-vl", "llama3.2-vision", "gemma3", "minicpm-v", "llava"]


def carregar() -> dict:
    cfg = dict(PADRAO)
    arq = AQUI / "config.json"
    if arq.exists():
        try:
            cfg.update(json.loads(arq.read_text(encoding="utf-8")))
        except Exception as e:  # config quebrada não pode derrubar o agente
            print(f"[config] config.json ignorado: {e}")
    for chave in list(cfg):
        v = os.environ.get("JULIA_" + chave.upper())
        if v is not None:
            if isinstance(PADRAO.get(chave), bool):
                cfg[chave] = v.strip().lower() in ("1", "true", "sim", "yes")
            elif isinstance(PADRAO.get(chave), (int, float)) and not isinstance(PADRAO.get(chave), bool):
                cfg[chave] = type(PADRAO[chave])(v)
            else:
                cfg[chave] = v
    # Os mesmos nomes do site e do whatsapp-server. JULIA_OLLAMA_URL e
    # JULIA_MODELO já foram aplicados no laço acima e continuam ganhando.
    if os.environ.get("OLLAMA_BASE_URL") and not os.environ.get("JULIA_OLLAMA_URL"):
        cfg["ollama_url"] = os.environ["OLLAMA_BASE_URL"].strip()
    if os.environ.get("OLLAMA_MODEL") and not os.environ.get("JULIA_MODELO"):
        cfg["modelo"] = os.environ["OLLAMA_MODEL"].strip()
    Path(cfg["pasta_dados"]).mkdir(parents=True, exist_ok=True)
    return cfg


def ler_segredo(cfg: dict) -> str:
    caminho = Path(cfg["arquivo_segredo"])
    if not caminho.exists():
        raise SystemExit(
            f"Falta o segredo da VPS em {caminho}.\n"
            "Rode na pasta do projeto: .\\whatsapp-server\\deploy-evo.ps1 -Agente  (pede a senha de root)."
        )
    return caminho.read_text(encoding="utf-8").strip()
