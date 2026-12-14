"use client";

import { useEffect, useState } from "react";
import { signInWithTeamsAction } from "../actions";

// Fora do Teams o initialize() falha na hora quando não há janela-mãe; dentro de um iframe que não
// é o Teams ninguém responde, e o tempo limite curto devolve a tela ao login normal.
const TEAMS_INIT_TIMEOUT_MS = 3000;
// O token pode demorar mais no celular (o Teams pode pedir consentimento na primeira vez).
const TEAMS_TOKEN_TIMEOUT_MS = 15000;

type Status = "idle" | "signing-in" | "failed";

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("teams-timeout")), ms)),
  ]);
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function isNextRedirect(error: unknown): boolean {
  return error instanceof Error && "digest" in error && String(error.digest).startsWith("NEXT_REDIRECT");
}

// Login automático quando o Portal abre no Microsoft Teams (docs/teams-app.md): pega o token SSO
// do usuário já logado no Teams e entra pela action signInWithTeamsAction. Sempre tenta, sem
// detectar iframe nem user agent: no celular o Teams abre o Portal numa tela própria do app
// (webview, sem iframe), e o SDK fala com ele pela ponte nativa. Fora do Teams o initialize()
// falha e nada aparece na tela. Falha do getAuthToken() vai para o log do servidor.
export function TeamsSsoSignIn({ callbackUrl, skip }: { callbackUrl: string | null; skip: boolean }) {
  const [status, setStatus] = useState<Status>("idle");

  useEffect(() => {
    if (skip) return;
    let cancelled = false;

    (async () => {
      let teams: typeof import("@microsoft/teams-js");
      try {
        teams = await import("@microsoft/teams-js");
        await withTimeout(teams.app.initialize(), TEAMS_INIT_TIMEOUT_MS);
      } catch {
        return; // fora do Teams: segue o login normal
      }
      if (cancelled) return;
      setStatus("signing-in");

      const formData = new FormData();
      if (callbackUrl) formData.set("callbackUrl", callbackUrl);
      try {
        formData.set("token", await withTimeout(teams.authentication.getAuthToken(), TEAMS_TOKEN_TIMEOUT_MS));
      } catch (error) {
        console.error("Falha no getAuthToken do Teams:", error);
        formData.set("clientError", errorText(error));
        const context = await withTimeout(teams.app.getContext(), TEAMS_INIT_TIMEOUT_MS).catch(() => null);
        if (context?.app.host.clientType) formData.set("clientType", String(context.app.host.clientType));
      }
      if (cancelled) return;

      try {
        // Com token, sucesso redireciona (a promise não resolve); resultado = falha. Sem token, a
        // action só registra o erro no log e devolve falha.
        const result = await signInWithTeamsAction(formData);
        if (!cancelled && result?.error) setStatus("failed");
      } catch (error) {
        // redirect() do Next sobe como erro especial e precisa seguir adiante.
        if (isNextRedirect(error)) throw error;
        if (!cancelled) setStatus("failed");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [callbackUrl, skip]);

  if (status === "signing-in") {
    return (
      <p role="status" className="rounded-control border border-border bg-accent/14 px-3 py-2 text-xs text-foreground">
        Entrando com sua conta do Microsoft Teams…
      </p>
    );
  }
  if (status === "failed") {
    return (
      <p role="status" className="rounded-control border border-border bg-muted px-3 py-2 text-xs text-muted-foreground">
        Não foi possível entrar automaticamente pelo Teams. Use uma das opções abaixo.
      </p>
    );
  }
  return null;
}
