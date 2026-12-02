import "server-only";
import { appUrl } from "@/lib/env";
function isLoopback(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  try {
    const requestUrl = new URL(origin);
    const appUrlValue = new URL(appUrl());
    if (requestUrl.origin === appUrlValue.origin) return true;

    // Local development may be opened as either localhost or 127.0.0.1.
    // Only allow those equivalent loopback hosts outside production.
    return process.env.NODE_ENV !== "production"
      && requestUrl.protocol === appUrlValue.protocol
      && requestUrl.port === appUrlValue.port
      && isLoopback(requestUrl.hostname)
      && isLoopback(appUrlValue.hostname);
  } catch {
    return false;
  }
}
export function safeError(error: { message?: string } | null) {
  const message = error?.message || "";
  if (message.includes("STALE_REVISION")) return "Seu perfil foi alterado em outra janela. Atualize a página antes de salvar.";
  if (message.includes("INCOMPLETE")) return "Complete os dados obrigatórios e adicione um serviço antes de enviar.";
  if (message.includes("SELF_MODERATION")) return "Outro administrador deve revisar seu perfil.";
  if (message.includes("INACTIVE_CATEGORY")) return "Selecione uma categoria ativa.";
  return "Não foi possível concluir. Verifique os dados e tente novamente.";
}
