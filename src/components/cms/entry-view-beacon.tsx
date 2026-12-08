"use client";

import { useEffect } from "react";

// Conta a visualização de uma entrada a partir do navegador (app/api/entry-views/route.ts). Não
// desenha nada. sendBeacon não atrasa a navegação e sobrevive ao fechamento da aba; fetch keepalive
// é o plano B.
export function EntryViewBeacon({ entryId }: { entryId: string }) {
  useEffect(() => {
    const url = "/api/entry-views";
    if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon(url, entryId)) return;
    void fetch(url, { method: "POST", body: entryId, keepalive: true }).catch(() => undefined);
  }, [entryId]);
  return null;
}
