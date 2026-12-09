"""Reserva de nuvem da JUL.IA quando o Ollama da rede não responde.

O principal continua sendo o Ollama (OLLAMA_BASE_URL ou ollama_url).
Esta reserva só entra se a conexão falha, o PC está desligado ou o Ollama
devolve erro. Sem GROQ_API_KEY e sem GOOGLE_API_KEY, devolve None e a
JUL.IA se comporta como antes (a rodada estoura e um vendedor assume).

A mensagem volta no formato do Ollama: content + tool_calls[{function:{name, arguments}}].
"""
from __future__ import annotations

import json
import os

from rede import ErroHttp, pedir

GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"


def _modelo_groq() -> str:
    return (os.environ.get("GROQ_MODEL") or "llama-3.3-70b-versatile").strip()


def _modelo_gemini() -> str:
    return (os.environ.get("GEMINI_MODEL") or "gemini-1.5-flash").strip()


def para_openai(mensagens: list[dict]) -> list[dict]:
    saida = []
    pendentes: list[str] = []
    for m in mensagens:
        papel = m.get("role") or "user"
        if papel == "assistant" and m.get("tool_calls"):
            chamadas = []
            for c in m["tool_calls"]:
                fn = c.get("function") or {}
                ident = f"call_{len(saida)}_{len(chamadas)}"
                args = fn.get("arguments")
                if not isinstance(args, str):
                    args = json.dumps(args or {}, ensure_ascii=False)
                chamadas.append({
                    "id": ident,
                    "type": "function",
                    "function": {"name": fn.get("name") or "", "arguments": args},
                })
                pendentes.append(ident)
            saida.append({"role": "assistant", "content": m.get("content") or None, "tool_calls": chamadas})
        elif papel == "tool":
            ident = pendentes.pop(0) if pendentes else "call_solta"
            saida.append({"role": "tool", "tool_call_id": ident, "content": m.get("content") or ""})
        else:
            saida.append({"role": papel, "content": m.get("content") or ""})
    return saida


def de_openai(msg: dict, provedor: str, modelo: str, ms: int) -> dict:
    chamadas = []
    for c in msg.get("tool_calls") or []:
        fn = c.get("function") or {}
        args = fn.get("arguments")
        if isinstance(args, str):
            try:
                args = json.loads(args or "{}")
            except json.JSONDecodeError:
                args = {"_bruto": args}
        chamadas.append({"function": {"name": fn.get("name") or "", "arguments": args or {}}})
    out = {"content": msg.get("content") or ""}
    if chamadas:
        out["tool_calls"] = chamadas
    out["_medida"] = {"ms": ms, "carga_ms": 0, "entrada": 0, "entrada_ms": 0, "saida": 0, "saida_ms": 0, "provedor": provedor, "modelo": modelo}
    return out


def _para_gemini(mensagens: list[dict]) -> tuple[str, list[dict]]:
    sistema = []
    contents = []
    for m in mensagens:
        papel = m.get("role") or "user"
        if papel == "system":
            if m.get("content"):
                sistema.append(m["content"])
            continue
        if papel == "assistant":
            parts = []
            if m.get("content"):
                parts.append({"text": m["content"]})
            for c in m.get("tool_calls") or []:
                fn = c.get("function") or {}
                args = fn.get("arguments")
                if isinstance(args, str):
                    try:
                        args = json.loads(args or "{}")
                    except json.JSONDecodeError:
                        args = {}
                parts.append({"functionCall": {"name": fn.get("name") or "", "args": args or {}}})
            if parts:
                contents.append({"role": "model", "parts": parts})
            continue
        if papel == "tool":
            nome = m.get("tool_name") or "ferramenta"
            try:
                resposta = json.loads(m.get("content") or "{}")
                if not isinstance(resposta, dict):
                    resposta = {"resultado": resposta}
            except json.JSONDecodeError:
                resposta = {"resultado": m.get("content") or ""}
            contents.append({"role": "user", "parts": [{"functionResponse": {"name": nome, "response": resposta}}]})
            continue
        contents.append({"role": "user", "parts": [{"text": m.get("content") or ""}]})
    return "\n".join(sistema), contents


def _decl(ferramenta: dict) -> dict:
    fn = ferramenta.get("function") or ferramenta
    return {
        "name": fn.get("name") or "",
        "description": fn.get("description") or "",
        "parameters": fn.get("parameters") or {"type": "object", "properties": {}},
    }


def _groq(mensagens, ferramentas, temperatura, max_saida, espera) -> dict:
    import time

    modelo = _modelo_groq()
    corpo = {
        "model": modelo,
        "temperature": temperatura,
        "max_tokens": max_saida,
        "messages": para_openai(mensagens),
    }
    if ferramentas:
        corpo["tools"] = ferramentas
        corpo["tool_choice"] = "auto"
    inicio = time.time()
    r = pedir(
        GROQ_URL,
        metodo="POST",
        dados=corpo,
        cabecalhos={"authorization": f"Bearer {os.environ['GROQ_API_KEY'].strip()}"},
        espera=espera,
    )
    msg = ((r.get("choices") or [{}])[0].get("message")) or {}
    print(f"[ia] provedor=groq modelo={modelo}", flush=True)
    return de_openai(msg, "groq", modelo, int((time.time() - inicio) * 1000))


def _gemini(mensagens, ferramentas, temperatura, max_saida, espera) -> dict:
    import time

    modelo = _modelo_gemini()
    sistema, contents = _para_gemini(mensagens)
    corpo = {
        "contents": contents or [{"role": "user", "parts": [{"text": ""}]}],
        "generationConfig": {"temperature": temperatura, "maxOutputTokens": max_saida},
    }
    if sistema:
        corpo["systemInstruction"] = {"parts": [{"text": sistema}]}
    if ferramentas:
        corpo["tools"] = [{"functionDeclarations": [_decl(f) for f in ferramentas]}]
    chave = os.environ["GOOGLE_API_KEY"].strip()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent?key={chave}"
    inicio = time.time()
    r = pedir(url, metodo="POST", dados=corpo, espera=espera)
    parts = (((r.get("candidates") or [{}])[0].get("content") or {}).get("parts")) or []
    texto = []
    chamadas = []
    for p in parts:
        if p.get("text"):
            texto.append(p["text"])
        if p.get("functionCall"):
            fc = p["functionCall"]
            chamadas.append({"function": {"name": fc.get("name") or "", "arguments": fc.get("args") or {}}})
    out = {"content": "\n".join(texto).strip()}
    if chamadas:
        out["tool_calls"] = chamadas
    out["_medida"] = {"ms": int((time.time() - inicio) * 1000), "carga_ms": 0, "entrada": 0, "entrada_ms": 0, "saida": 0, "saida_ms": 0, "provedor": "google", "modelo": modelo}
    print(f"[ia] provedor=google modelo={modelo}", flush=True)
    return out


def completar(mensagens, *, ferramentas=None, temperatura=0.3, max_saida=384, espera=25) -> dict | None:
    """Groq, depois Gemini. None se não houver chave ou os dois falharem."""
    if (os.environ.get("GROQ_API_KEY") or "").strip():
        try:
            return _groq(mensagens, ferramentas, temperatura, max_saida, espera)
        except (ErroHttp, TimeoutError, OSError) as e:
            print(f"[ia] groq falhou ({e})", flush=True)
    if (os.environ.get("GOOGLE_API_KEY") or "").strip():
        try:
            return _gemini(mensagens, ferramentas, temperatura, max_saida, espera)
        except (ErroHttp, TimeoutError, OSError) as e:
            print(f"[ia] google falhou ({e})", flush=True)
    return None
