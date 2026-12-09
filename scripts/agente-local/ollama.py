"""Cliente do Ollama (na placa da rede ou em 127.0.0.1:11434).

Se a conexão não abre (PC desligado, timeout curto), conversar() cai na
reserva de provedor.py (Groq, depois Gemini). A geração que começa e
estoura o prazo continua sendo TimeoutError: quem chamou desiste da rodada,
como antes. ver() não usa a nuvem — a foto precisa do modelo de visão local.
"""
from __future__ import annotations

import base64
import os
import socket
import time
import urllib.error
from urllib.parse import urlparse

from rede import ErroHttp, pedir
import provedor


class Ollama:
    def __init__(self, url: str = "http://127.0.0.1:11434"):
        self.url = url.rstrip("/")

    def modelos(self) -> list[str]:
        return [m["name"] for m in pedir(f"{self.url}/api/tags", espera=15).get("models", [])]

    def carregados(self) -> list[str]:
        return [m["name"] for m in pedir(f"{self.url}/api/ps", espera=10).get("models", [])]

    def _no_ar(self) -> bool:
        u = urlparse(self.url)
        host = u.hostname or "127.0.0.1"
        port = u.port or (443 if u.scheme == "https" else 80)
        espera = float(os.environ.get("OLLAMA_CONNECT_TIMEOUT_MS") or 2500) / 1000
        try:
            with socket.create_connection((host, port), timeout=espera):
                return True
        except OSError:
            return False

    def _reserva(self, mensagens, ferramentas, temperatura, max_saida) -> dict | None:
        return provedor.completar(mensagens, ferramentas=ferramentas, temperatura=temperatura, max_saida=max_saida)

    def conversar(self, modelo: str, mensagens: list[dict], *, ferramentas=None, contexto=8192,
                  temperatura=0.3, manter="30m", formato=None, pensar=False, espera=60, max_saida=384,
                  reserva=True) -> dict:
        """Uma chamada ao modelo. Devolve a mensagem dele, com "_medida" (só números: tokens e tempos).

        - `contexto` tem de ser o MESMO de quem divide o modelo (URA, fábrica): o Ollama
          recarrega o modelo (4 a 8 s) toda vez que muda. O padrão da casa é 8192.
        - `max_saida` corta resposta que desanda (uma resposta de WhatsApp tem ~100 tokens).
        - `espera`: passou disso, desiste (quem chamou decide o que fazer, nunca o cliente esperando).
        """
        corpo = {
            "model": modelo,
            "messages": mensagens,
            "stream": False,
            "keep_alive": manter,
            "options": {"num_ctx": contexto, "temperature": temperatura, "num_predict": max_saida},
        }
        if ferramentas:
            corpo["tools"] = ferramentas
        if formato:
            corpo["format"] = formato
        # qwen3 "pensa" antes de responder (mais lento, e às vezes devolve
        # content vazio). gpt-oss aceita "low|medium|high".
        if "gpt-oss" in modelo:
            corpo["think"] = "low"
        elif pensar is not None:
            corpo["think"] = bool(pensar)
        if reserva and not self._no_ar():
            print(f"[ia] ollama não respondeu (sem conexão em {self.url}); tentando reserva", flush=True)
            nuvem = self._reserva(mensagens, ferramentas, temperatura, max_saida)
            if nuvem is not None:
                return nuvem
            raise TimeoutError(f"Ollama sem conexão em {self.url}")
        inicio = time.time()
        try:
            r = pedir(f"{self.url}/api/chat", metodo="POST", dados=corpo, espera=espera)
        except urllib.error.URLError as e:
            if not reserva:
                raise
            print(f"[ia] ollama não respondeu ({e}); tentando reserva", flush=True)
            nuvem = self._reserva(mensagens, ferramentas, temperatura, max_saida)
            if nuvem is not None:
                return nuvem
            raise
        except ErroHttp as e:
            if not reserva or not (e.status == 404 or e.status >= 500):
                raise
            print(f"[ia] ollama respondeu {e.status}; tentando reserva", flush=True)
            nuvem = self._reserva(mensagens, ferramentas, temperatura, max_saida)
            if nuvem is not None:
                return nuvem
            raise
        print(f"[ia] provedor=ollama modelo={modelo}", flush=True)
        msg = dict(r.get("message") or {})
        msg["_medida"] = {
            "ms": int((time.time() - inicio) * 1000),
            "carga_ms": int((r.get("load_duration") or 0) / 1e6),
            "entrada": r.get("prompt_eval_count") or 0,
            "entrada_ms": int((r.get("prompt_eval_duration") or 0) / 1e6),
            "saida": r.get("eval_count") or 0,
            "saida_ms": int((r.get("eval_duration") or 0) / 1e6),
        }
        return msg

    def ver(self, modelo: str, imagem, pergunta: str, *, espera=180) -> str:
        """Modelo de visão: descreve a imagem (ou as imagens). Sai da placa logo depois (keep_alive 0)."""
        imagens = imagem if isinstance(imagem, (list, tuple)) else [imagem]
        msg = self.conversar(
            modelo,
            [{"role": "user", "content": pergunta, "images": [base64.b64encode(i).decode() for i in imagens]}],
            manter=0,
            contexto=4096,
            max_saida=200,
            temperatura=0.1,
            pensar=None,
            espera=espera,
            reserva=False,
        )
        return (msg.get("content") or "").strip()
