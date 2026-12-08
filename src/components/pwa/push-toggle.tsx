"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { savePushSubscriptionAction, deletePushSubscriptionAction } from "./push-actions";

// Toggle opt-in de notificações push. Nada de pedir permissão automático — só quando o usuário
// clica em "Ativar". Depende de:
//  - service worker registrado (public/sw.js — ServiceWorkerRegistrar, só em produção)
//  - NEXT_PUBLIC_VAPID_PUBLIC_KEY no ambiente
//  - navegador com PushManager (todos os modernos; iOS só quando instalado na tela inicial)
const VAPID_PUBLIC = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(normalized);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

type State = "unsupported" | "loading" | "off" | "on" | "denied" | "ios-install";

// "card": bloco com texto e botão (padrão). "nav": linha no formato de item do menu principal (main-nav / gaveta do
// celular). "icon": só o sino, para cabeçalho de app.
// "prompt": convite dispensável no topo da página; só aparece enquanto o aparelho não ativou (e não bloqueou), some ao
// ativar ou ao dispensar (lembra por aparelho). No iPhone fora do app instalado, explica como instalar.
export type PushToggleVariant = "card" | "nav" | "icon" | "prompt";

const DISMISS_KEY = "push-prompt-dismissed";

// `enabled=false` (liga/desliga global do admin, /admin/settings/notifications, lido por quem monta o
// toggle via `isNotificationsEnabled` de sdk/notifications) esconde o toggle.
export function PushToggle({ variant = "card", enabled = true }: { variant?: PushToggleVariant; enabled?: boolean } = {}) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    // Detecção depende de APIs do browser — roda fora do corpo do efeito (setTimeout) pra não ser
    // um setState síncrono.
    const id = window.setTimeout(() => {
      const supported =
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window &&
        Boolean(VAPID_PUBLIC);
      setDismissed(window.localStorage.getItem(DISMISS_KEY) === "1");
      if (!supported) {
        const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
        setState(ios && Boolean(VAPID_PUBLIC) ? "ios-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        setState("denied");
        return;
      }
      navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => setState(sub ? "on" : "off"))
        .catch(() => setState("off"));
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  async function enable() {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC!),
      });
      const json = sub.toJSON();
      const result = await savePushSubscriptionAction({
        endpoint: json.endpoint ?? sub.endpoint,
        keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
        userAgent: navigator.userAgent,
      });
      if (result.error) {
        await sub.unsubscribe().catch(() => undefined);
        toast.error(result.error);
        setState("off");
        return;
      }
      setState("on");
      toast.success("Avisos ativados neste aparelho.");
    } catch {
      toast.error("Não consegui ativar os avisos neste navegador.");
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await deletePushSubscriptionAction(sub.endpoint);
        await sub.unsubscribe().catch(() => undefined);
      }
      setState("off");
    } catch {
      toast.error("Não consegui desativar os avisos.");
    } finally {
      setBusy(false);
    }
  }

  function dismiss() {
    window.localStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  }

  if (!enabled || state === "loading" || state === "unsupported") return null;

  if (variant === "prompt") {
    if (dismissed || state === "on" || state === "denied") return null;
    return (
      <div role="region" aria-label="Ativar avisos" className="flex items-start gap-3 rounded-panel border border-border bg-card p-3 text-sm">
        <Bell className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-foreground">
            {state === "ios-install"
              ? "Para receber avisos no iPhone, instale o app: toque em Compartilhar e depois em Adicionar à Tela de Início."
              : "Receba um aviso neste aparelho quando houver novidade, mesmo com o site fechado."}
          </p>
          {state === "off" && (
            <Button type="button" size="sm" disabled={busy} onClick={enable}>
              Ativar avisos
            </Button>
          )}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dispensar"
          className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  if (state === "ios-install") return null;

  const label = state === "on" ? "Avisos ativados" : state === "denied" ? "Avisos bloqueados" : "Ativar avisos";
  const hint =
    state === "on"
      ? "Avisos ativados neste aparelho. Toque para desativar."
      : state === "denied"
        ? "Avisos bloqueados nas configurações do navegador."
        : "Receber avisos neste aparelho.";
  const onClick = state === "on" ? disable : state === "off" ? enable : undefined;
  const Icon = state === "on" ? Bell : BellOff;

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={busy || !onClick}
        aria-label={hint}
        title={hint}
        aria-pressed={state === "on"}
        className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        <Icon className={state === "on" ? "size-5 text-primary" : "size-5"} aria-hidden="true" />
      </button>
    );
  }

  if (variant === "nav") {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={busy || !onClick}
        title={hint}
        aria-pressed={state === "on"}
        className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-start text-sm text-muted-foreground outline-none ui-motion-base hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        <Icon className={state === "on" ? "size-4 shrink-0 text-primary" : "size-4 shrink-0"} aria-hidden="true" />
        <span className="truncate">{label}</span>
      </button>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-panel border border-border bg-card p-3 text-sm">
      <div className="flex items-center gap-2.5 text-foreground">
        {state === "on" ? (
          <Bell className="size-4 shrink-0 text-primary" aria-hidden="true" />
        ) : (
          <BellOff className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        <span>
          {state === "on"
            ? "Avisos de mensagem ativados neste aparelho."
            : state === "denied"
              ? "Avisos bloqueados nas configurações do navegador."
              : "Receber aviso quando houver mensagem nova."}
        </span>
      </div>
      {state === "on" ? (
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={disable}>
          Desativar
        </Button>
      ) : state === "off" ? (
        <Button type="button" size="sm" disabled={busy} onClick={enable}>
          Ativar
        </Button>
      ) : null}
    </div>
  );
}
