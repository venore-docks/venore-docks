import type { InboxNotificationInput } from "../contracts/types";

// Limpeza de um aviso antes de gravar. Puro (clean.test.ts).

export const INBOX_TITLE_MAX = 120;
export const INBOX_BODY_MAX = 300;
const KEY_MAX = 200;

function oneLine(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** Só caminho interno: "/x". Nada de "//host", "/\host", esquema ou caractere de controle. */
export function internalPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 500) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  for (const char of value) if (char.charCodeAt(0) <= 0x1f) return null;
  return value;
}

export type CleanInboxNotification = { source: string; actorId: string; title: string; body: string; url: string | null; groupKey: string | null };

export function cleanInboxNotification(input: InboxNotificationInput): CleanInboxNotification | null {
  const source = oneLine(input.source, 80);
  const actorId = oneLine(input.actorId, KEY_MAX);
  const title = oneLine(input.title, INBOX_TITLE_MAX);
  if (!source || !actorId || !title) return null;
  return { source, actorId, title, body: oneLine(input.body, INBOX_BODY_MAX), url: internalPath(input.url), groupKey: oneLine(input.groupKey, KEY_MAX) || null };
}
