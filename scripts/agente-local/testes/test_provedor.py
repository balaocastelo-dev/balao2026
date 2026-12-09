"""Conversão da conversa da JUL.IA para a Groq e a escolha da reserva."""
import json
import os
import unittest
from unittest import mock

import provedor


class Conversao(unittest.TestCase):
    def test_ferramenta_vira_chamada_da_openai_e_volta(self):
        mensagens = [
            {"role": "system", "content": "você é a JUL.IA"},
            {"role": "user", "content": "quero um notebook"},
            {"role": "assistant", "content": "", "tool_calls": [
                {"function": {"name": "buscar_produtos", "arguments": {"busca": "notebook"}}}
            ]},
            {"role": "tool", "tool_name": "buscar_produtos", "content": json.dumps({"produtos": []})},
        ]
        convertido = provedor.para_openai(mensagens)
        self.assertEqual(convertido[2]["tool_calls"][0]["function"]["name"], "buscar_produtos")
        self.assertEqual(json.loads(convertido[2]["tool_calls"][0]["function"]["arguments"])["busca"], "notebook")
        self.assertEqual(convertido[3]["role"], "tool")
        self.assertEqual(convertido[3]["tool_call_id"], convertido[2]["tool_calls"][0]["id"])
        devolta = provedor.de_openai(
            {"content": "", "tool_calls": convertido[2]["tool_calls"]},
            "groq",
            "llama-3.3-70b-versatile",
            10,
        )
        self.assertEqual(devolta["tool_calls"][0]["function"]["arguments"]["busca"], "notebook")

    def test_sem_chave_nao_chama_ninguem(self):
        with mock.patch.dict(os.environ, {"GROQ_API_KEY": "", "GOOGLE_API_KEY": ""}, clear=False):
            os.environ.pop("GROQ_API_KEY", None)
            os.environ.pop("GOOGLE_API_KEY", None)
            self.assertIsNone(provedor.completar([{"role": "user", "content": "oi"}]))


if __name__ == "__main__":
    unittest.main()
