"use client";

import { useEffect, useState } from "react";
import { signInWithTeamsAction } from "../actions";

// Tempo para o Teams responder ao initialize/getAuthToken. Fora do Teams (outro iframe qualquer)
// ninguém responde, e a tela segue com o login normal.
const TEAMS_TIMEOUT_MS = 8000;

type Status = "idle" | "signing-in" | "failed";

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("teams-timeout")), TEAMS_TIMEOUT_MS)),
  ]);
}

function isFramed(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true; // acesso ao top bloqueado = está num iframe de outra origem
  }
}

// Login automático quando o Portal abre dentro da aba do Microsoft Teams (docs/teams-app.md): pega
// o token SSO do usuário já logado no Teams e entra pela action signInWithTeamsAction. Fora de
// iframe não faz nada (nem carrega o SDK). Qualquer falha deixa o login normal na tela.
export function TeamsSsoSignIn({ callbackUrl, skip }: { callbackUrl: string | null; skip: boolean }) {
  const [status, setStatus] = useState<Status>("idle");

  useEffect(() => {
    if (skip || !isFramed()) return;
    let cancelled = false;

    (async () => {
      try {
        const { app, authentication } = await import("@microsoft/teams-js");
        await withTimeout(app.initialize());
        if (cancelled) return;
        setStatus("signing-in");
        const token = await withTimeout(authentication.getAuthToken());
        if (cancelled) return;
        const formData = new FormData();
        formData.set("token", token);
        if (callbackUrl) formData.set("callbackUrl", callbackUrl);
        // Sucesso redireciona (a promise não resolve); resultado = falha.
        const result = await signInWithTeamsAction(formData);
        if (!cancelled && result?.error) setStatus("failed");
      } catch (error) {
        // redirect() do Next sobe como erro especial e precisa seguir adiante.
        if (error instanceof Error && "digest" in error && String(error.digest).startsWith("NEXT_REDIRECT")) throw error;
        if (!cancelled) setStatus((current) => (current === "signing-in" ? "failed" : current));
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
