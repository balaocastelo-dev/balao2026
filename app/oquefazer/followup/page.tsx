import FollowupPainel from "@/components/oquefazer/FollowupPainel";
import { integracoes } from "@/lib/oquefazer/motor";

export const dynamic = "force-dynamic";

export const metadata = { title: "Follow-up" };

export default function PaginaDoFollowup() {
  const info = integracoes();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Follow-up no WhatsApp</h1>
        <p className="mt-1 text-sm text-slate-400">
          A IA manda a primeira mensagem, responde com o catálogo e cobra de novo no dia 0, 1, 3, 6, 10 e 15. Só de segunda a sábado, das 9h às 19h. Para se o cliente pedir para sair.
        </p>
      </div>
      <ul className="grid gap-2 text-sm sm:grid-cols-2">
        <Item ok={info.banco} texto={info.banco ? "Banco da loja ligado" : "Falta MYSQL_* — nada grava"} />
        <Item
          ok={info.envio !== "nenhum"}
          texto={
            info.envio === "evolution"
              ? "Envio direto pela Evolution"
              : info.envio === "vps"
                ? "Envio pelo servidor da VPS (ele chama a Evolution)"
                : "Envio desligado: faltam EVOLUTION_URL e EVOLUTION_API_KEY, ou o servidor da VPS"
          }
        />
        <Item
          ok={Boolean(info.ia)}
          texto={
            info.ia === "ollama"
              ? "Texto pelo Ollama da rede (Groq/Gemini só se a placa não responder)"
              : info.ia
                ? `Texto pela IA (${info.ia})`
                : "Sem OLLAMA_BASE_URL, GOOGLE_API_KEY nem GROQ_API_KEY: sai o texto modelo"
          }
        />
        <Item
          ok={info.webhook}
          texto={info.webhook ? "Segredo do webhook configurado" : "Falta OQUEFAZER_WEBHOOK_SEGREDO — a resposta do cliente não entra"}
        />
      </ul>
      <FollowupPainel />
    </div>
  );
}

function Item({ ok, texto }: { ok: boolean; texto: string }) {
  return (
    <li className={`rounded-xl border px-3 py-2 ${ok ? "border-emerald-400/30 text-emerald-100" : "border-amber-400/40 text-amber-100"}`}>
      {texto}
    </li>
  );
}
