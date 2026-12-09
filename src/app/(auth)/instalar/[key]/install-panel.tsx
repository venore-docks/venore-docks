"use client";

import { useEffect, useRef, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type RelatedApp = { platform: string; url?: string; id?: string };
type NavigatorWithApps = Navigator & { standalone?: boolean; getInstalledRelatedApps?: () => Promise<RelatedApp[]> };

// APK Android publicado em /admin/settings/apps: no Android é a forma principal de instalar.
export type InstallPanelApk = { href: string; versionLabel: string; sizeLabel: string };
// `android` vem do user agent da requisição: o botão do APK já sai no HTML, sem piscar.
type Props = {
  appKey: string;
  name: string;
  description: string | null;
  startUrl: string;
  iconSrc: string;
  apk?: InstallPanelApk | null;
  android?: boolean;
};
type Channel = "checking" | "native" | "installed" | "ios" | "manual";
type UpdateState = "idle" | "running" | "done";

function isStandalone(): boolean {
  const nav = window.navigator as NavigatorWithApps;
  return nav.standalone === true || ["standalone", "minimal-ui"].some((mode) => window.matchMedia(`(display-mode: ${mode})`).matches);
}

// O manifest de cada app se declara em `related_applications` (platform "webapp"); o Chrome só responde para a página
// que está no escopo do app — por isso esta página é servida em `<escopo>?instalar=<key>`.
async function isAlreadyInstalled(): Promise<boolean> {
  const nav = window.navigator as NavigatorWithApps;
  if (typeof nav.getInstalledRelatedApps !== "function") return false;
  try {
    const apps = await nav.getInstalledRelatedApps();
    return apps.some((app) => app.platform === "webapp");
  } catch {
    return false;
  }
}

// "Atualizar": troca o service worker por um novo (reinstala o cache offline) e apaga o cache do navegador. Nome e
// ícone novos o próprio Chrome aplica quando o app é aberto (ele confere o manifest, no máximo uma vez por dia).
async function refreshAppCaches(): Promise<void> {
  if ("serviceWorker" in navigator) {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.unregister();
  }
  if ("caches" in window) {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
  }
  if ("serviceWorker" in navigator) {
    await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  }
}

// Instalação de um app. Com APK publicado, no Android o botão principal baixa o APK e o app pelo navegador (PWA) vira a
// alternativa. Sem APK (ou fora do Android): botão nativo quando o navegador entrega `beforeinstallprompt`; app já
// instalado → atualizar; senão, o passo a passo do navegador (iOS: Compartilhar; Android/Chrome: menu ⋮). Sem aviso
// flutuante: só esta página convida.
export function InstallPanel({ appKey, name, description, startUrl, iconSrc, apk = null, android = false }: Props) {
  const [channel, setChannel] = useState<Channel>("checking");
  const [standalone, setStandalone] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);
  const [update, setUpdate] = useState<UpdateState>("idle");
  const deferred = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    let active = true;
    function onBefore(event: Event) {
      event.preventDefault();
      deferred.current = event as BeforeInstallPromptEvent;
      setChannel("native");
    }
    function onInstalled() {
      deferred.current = null;
      setJustInstalled(true);
      setChannel("installed");
    }
    window.addEventListener("beforeinstallprompt", onBefore);
    window.addEventListener("appinstalled", onInstalled);
    void isAlreadyInstalled().then((installed) => {
      if (active && installed) setChannel((current) => (current === "native" ? current : "installed"));
    });
    // Dá um instante ao Chrome para disparar o evento antes de cair no passo a passo.
    const ios = /iphone|ipad|ipod/i.test(window.navigator.userAgent) && !("MSStream" in window);
    const timer = window.setTimeout(() => {
      setStandalone(isStandalone());
      setChannel((current) => (current === "checking" ? (ios ? "ios" : "manual") : current));
    }, 1500);
    return () => {
      active = false;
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
      if (choice.outcome === "accepted") {
        setJustInstalled(true);
        setChannel("installed");
      }
    } catch {
      // o navegador recusou abrir o diálogo: o passo a passo manual continua na tela
    }
  }

  async function runUpdate() {
    setUpdate("running");
    try {
      await refreshAppCaches();
    } catch {
      // sem service worker/cache para trocar: nada a limpar
    }
    setUpdate("done");
  }

  const updateStatus =
    update === "done" ? (
      <p className="text-sm text-foreground" role="status">
        App atualizado. Feche e abra o app pela tela inicial.
      </p>
    ) : null;

  const apkFirst = apk !== null && android;

  const pwa = standalone ? (
        <p className="text-sm text-muted-foreground" role="status">
          Você já está usando o app.
        </p>
      ) : channel === "installed" ? (
        <div className="flex flex-col items-center gap-3">
          <p className="text-sm text-muted-foreground" role="status">
            {justInstalled ? "App instalado. Procure o ícone na tela inicial." : "Este app já está instalado neste aparelho."}
          </p>
          {updateStatus ?? (
            <Button type="button" size="lg" onClick={runUpdate} disabled={update === "running"} className="min-h-11">
              <RefreshCw aria-hidden="true" className={update === "running" ? "animate-spin" : undefined} />
              {update === "running" ? "Atualizando…" : "Atualizar app"}
            </Button>
          )}
        </div>
      ) : channel === "native" ? (
        <Button type="button" size="lg" variant={apkFirst ? "outline" : "default"} onClick={install} className="min-h-11">
          <Download aria-hidden="true" />
          {apkFirst ? "Instalar pelo navegador" : "Instalar app"}
        </Button>
      ) : channel === "checking" ? (
        <p className="text-sm text-muted-foreground" role="status">
          Verificando se este navegador permite instalar…
        </p>
      ) : (
        <div className="flex flex-col items-center gap-3">
          {channel === "ios" ? (
            <p className="text-sm text-muted-foreground">
              Toque em <strong className="text-foreground">Compartilhar</strong> e depois em{" "}
              <strong className="text-foreground">Adicionar à Tela de Início</strong>.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Abra o menu <strong className="text-foreground">⋮</strong> do Chrome e toque em{" "}
              <strong className="text-foreground">Instalar app</strong> (ou{" "}
              <strong className="text-foreground">Adicionar à tela inicial</strong>).
            </p>
          )}
          {updateStatus ?? (
            <button
              type="button"
              onClick={runUpdate}
              disabled={update === "running"}
              className="min-h-11 text-sm text-muted-foreground hover:underline"
            >
              {update === "running" ? "Atualizando…" : "Já tem o app instalado? Atualizar"}
            </button>
          )}
        </div>
      );

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- ícone PNG gerado pelo core, tamanho fixo */}
      <img src={iconSrc} alt="" width={96} height={96} className="size-24 rounded-2xl border border-border bg-card" data-app-key={appKey} />
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{name}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>

      {apkFirst && apk ? (
        <>
          <div className="flex flex-col items-center gap-3">
            <Button asChild size="lg" className="min-h-11">
              <a href={apk.href} download>
                <Download aria-hidden="true" />
                Baixar o app · {apk.versionLabel}
              </a>
            </Button>
            <p className="text-sm text-muted-foreground">
              Arquivo de {apk.sizeLabel}. Abra o arquivo baixado e toque em <strong className="text-foreground">Instalar</strong>. Se o
              Android pedir, permita instalar apps do navegador. Quem já tem o app instala por cima, sem perder o login.
            </p>
          </div>
          <details className="w-full text-sm">
            <summary className="min-h-11 cursor-pointer py-3 text-muted-foreground">Prefere não baixar? Instalar pelo navegador</summary>
            <div className="flex flex-col items-center gap-3 pt-2">{pwa}</div>
          </details>
        </>
      ) : (
        <>
          {pwa}
          {apk ? (
            <a href={apk.href} download className="text-sm text-muted-foreground hover:underline">
              Baixar o app para Android (APK · {apk.versionLabel})
            </a>
          ) : null}
        </>
      )}

      <a href={startUrl} className="text-sm text-muted-foreground underline hover:text-foreground">
        {channel === "installed" ? "Abrir no navegador" : "Abrir sem instalar"}
      </a>
    </>
  );
}
