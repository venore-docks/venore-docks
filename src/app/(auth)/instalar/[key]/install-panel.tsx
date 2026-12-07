"use client";

import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Props = { appKey: string; name: string; description: string | null; startUrl: string; iconSrc: string };
type Channel = "checking" | "native" | "ios" | "manual";

function isStandalone(): boolean {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || ["standalone", "minimal-ui"].some((mode) => window.matchMedia(`(display-mode: ${mode})`).matches);
}

// Instalação de um app: botão nativo quando o navegador entrega `beforeinstallprompt`; senão, o passo a passo do
// navegador (iOS: Compartilhar; Android/Chrome: menu ⋮). Sem aviso flutuante: só esta página convida.
export function InstallPanel({ appKey, name, description, startUrl, iconSrc }: Props) {
  const [channel, setChannel] = useState<Channel>("checking");
  const [standalone, setStandalone] = useState(false);
  const [installed, setInstalled] = useState(false);
  const deferred = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    function onBefore(event: Event) {
      event.preventDefault();
      deferred.current = event as BeforeInstallPromptEvent;
      setChannel("native");
    }
    function onInstalled() {
      deferred.current = null;
      setInstalled(true);
    }
    window.addEventListener("beforeinstallprompt", onBefore);
    window.addEventListener("appinstalled", onInstalled);
    // Dá um instante ao Chrome para disparar o evento antes de cair no passo a passo.
    const ios = /iphone|ipad|ipod/i.test(window.navigator.userAgent) && !("MSStream" in window);
    const timer = window.setTimeout(() => {
      setStandalone(isStandalone());
      setChannel((current) => (current === "native" ? current : ios ? "ios" : "manual"));
    }, 1500);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onBefore);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    const event = deferred.current;
    if (!event) return;
    deferred.current = null; // o evento só serve uma vez
    setChannel("manual");
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
    } catch {
      // o navegador recusou abrir o diálogo: o passo a passo manual continua na tela
    }
  }

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- ícone PNG gerado pelo core, tamanho fixo */}
      <img src={iconSrc} alt="" width={96} height={96} className="size-24 rounded-2xl border border-border bg-card" data-app-key={appKey} />
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{name}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>

      {installed ? (
        <p className="text-sm text-foreground" role="status">
          App instalado. Procure o ícone na tela inicial.
        </p>
      ) : standalone ? (
        <p className="text-sm text-muted-foreground" role="status">
          Você já está usando o app.
        </p>
      ) : channel === "native" ? (
        <Button type="button" size="lg" onClick={install} className="min-h-11">
          <Download aria-hidden="true" />
          Instalar app
        </Button>
      ) : channel === "checking" ? (
        <p className="text-sm text-muted-foreground" role="status">
          Verificando se este navegador permite instalar…
        </p>
      ) : channel === "ios" ? (
        <p className="text-sm text-muted-foreground">
          Toque em <strong className="text-foreground">Compartilhar</strong> e depois em{" "}
          <strong className="text-foreground">Adicionar à Tela de Início</strong>.
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          Abra o menu <strong className="text-foreground">⋮</strong> do Chrome e toque em{" "}
          <strong className="text-foreground">Instalar app</strong> (ou <strong className="text-foreground">Adicionar à tela inicial</strong>). Se
          a opção estiver desativada, o app já está instalado neste aparelho.
        </p>
      )}

      <a href={startUrl} className="text-sm text-muted-foreground underline hover:text-foreground">
        Abrir sem instalar
      </a>
    </>
  );
}
