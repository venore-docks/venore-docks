"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, Share, X } from "lucide-react";
import {
  installStorageKey,
  PWA_DISMISSED_AT_KEY,
  PWA_INSTALLED_KEY,
  PWA_VISITS_KEY,
  shouldShowInstall,
  type InstallEnv,
  type PwaInstallSetting,
} from "@/platform/pwa/install-policy";
import { findAppForPath } from "@/platform/installable-apps/apps-policy";

// Apps instaláveis ligados (platform/installable-apps), só o que o convite precisa.
export type InstallPromptApp = { key: string; name: string; paths: string[] };

// Convite de instalação, discreto (pílula no canto), sem render no servidor nem antes da hidratação.
//  - Chrome/Android/desktop: guarda o `beforeinstallprompt` desta sessão (preventDefault) e oferece "Instalar".
//  - iOS/Safari: sem evento; só a instrução "Compartilhar > Adicionar à Tela de Início".
// A decisão é de `shouldShowInstall` (platform/pwa/install-policy.ts). Dispensar grava
// `pwa-install-dismissed-at`; instalar/aceitar grava `pwa-installed` e nunca mais mostra.
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // localStorage indisponível: o convite pode reaparecer, mas nada quebra.
  }
}

// Conta 1 visita por sessão do navegador (sessionStorage evita contar recargas).
function countVisit(): number {
  let counted = false;
  try {
    counted = window.sessionStorage.getItem(PWA_VISITS_KEY) === "1";
    if (!counted) window.sessionStorage.setItem(PWA_VISITS_KEY, "1");
  } catch {
    counted = true;
  }
  const current = Number(readStorage(PWA_VISITS_KEY)) || 0;
  if (counted) return current;
  writeStorage(PWA_VISITS_KEY, String(current + 1));
  return current + 1;
}

function isStandalone(): boolean {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    ["standalone", "minimal-ui", "window-controls-overlay"].some((mode) => window.matchMedia(`(display-mode: ${mode})`).matches)
  );
}

export function InstallPrompt({ setting, apps }: { setting: PwaInstallSetting; apps: InstallPromptApp[] }) {
  const pathname = usePathname();
  const app = findAppForPath(
    apps.map((item) => ({ ...item, enabled: true })),
    pathname,
  );
  const appKey = app?.key ?? null;
  const dismissedKey = appKey ? installStorageKey(PWA_DISMISSED_AT_KEY, appKey) : PWA_DISMISSED_AT_KEY;
  const installedKey = appKey ? installStorageKey(PWA_INSTALLED_KEY, appKey) : PWA_INSTALLED_KEY;
  const [visible, setVisible] = useState(false);
  const [channel, setChannel] = useState<InstallEnv["channel"]>("none");
  const [ready, setReady] = useState(false);
  const deferred = useRef<BeforeInstallPromptEvent | null>(null);
  const visits = useRef(0);
  // O listener de `appinstalled` é registrado uma vez; lê a chave do app da página atual por ref.
  const installedKeyRef = useRef(installedKey);
  useEffect(() => {
    installedKeyRef.current = installedKey;
  }, [installedKey]);

  useEffect(() => {
    visits.current = countVisit();
    const ios = /iphone|ipad|ipod/i.test(window.navigator.userAgent) && !("MSStream" in window);
    const timer = window.setTimeout(() => {
      if (ios) setChannel("ios");
      setReady(true);
    }, 0);
    function onBefore(event: Event) {
      event.preventDefault();
      deferred.current = event as BeforeInstallPromptEvent;
      setChannel("native");
    }
    function onInstalled() {
      writeStorage(installedKeyRef.current, "1");
      deferred.current = null;
      setChannel("none");
      setVisible(false);
    }
    window.addEventListener("beforeinstallprompt", onBefore);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onBefore);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const dismissedRaw = Number(readStorage(dismissedKey));
    const show = shouldShowInstall({
      setting,
      appKey,
      pathname,
      isMobileViewport: window.matchMedia("(max-width: 1023px)").matches,
      standalone: isStandalone(),
      installed: readStorage(installedKey) === "1",
      dismissedAt: Number.isFinite(dismissedRaw) && dismissedRaw > 0 ? dismissedRaw : null,
      now: Date.now(),
      visitCount: visits.current,
      channel,
    });
    setVisible(show);
  }, [ready, channel, pathname, setting, appKey, dismissedKey, installedKey]);

  useEffect(() => {
    if (!visible) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        writeStorage(dismissedKey, String(Date.now()));
        setVisible(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, dismissedKey]);

  if (!visible) return null;

  function dismiss() {
    writeStorage(dismissedKey, String(Date.now()));
    setVisible(false);
  }

  async function install() {
    const event = deferred.current;
    if (!event) return;
    deferred.current = null; // o evento só serve uma vez
    setVisible(false);
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === "accepted") writeStorage(installedKey, "1");
      else writeStorage(dismissedKey, String(Date.now()));
    } catch {
      writeStorage(dismissedKey, String(Date.now()));
    }
    setChannel("none");
  }

  const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <div
      role="region"
      aria-label="Instalar aplicativo"
      className="fixed bottom-3 right-3 z-50 flex max-w-[calc(100vw-1.5rem)] items-center gap-1 rounded-panel border border-border bg-card p-1 text-sm text-foreground shadow-float [margin-bottom:env(safe-area-inset-bottom)]"
    >
      {channel === "native" ? (
        <button
          type="button"
          onClick={install}
          aria-label="Instalar aplicativo na tela inicial"
          className={`inline-flex h-11 items-center gap-2 rounded-md px-3 font-medium text-primary ${focusRing}`}
        >
          <Download className="size-4 shrink-0" aria-hidden="true" />
          Instalar app
        </button>
      ) : (
        <p className="flex min-h-11 items-center gap-2 px-3 text-xs">
          <Share className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <span>
            Toque em <strong>Compartilhar</strong> &gt; <strong>Adicionar à Tela de Início</strong>
          </span>
        </p>
      )}
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dispensar convite de instalação"
        className={`inline-flex size-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground ${focusRing}`}
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
