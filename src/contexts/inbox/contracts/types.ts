import type { OperationResult } from "@/shared/types";

export type InboxNotificationInput = {
  /** "core" ou a key do plugin. */
  source: string;
  /** Id do usuário (auth) que recebe. */
  actorId: string;
  title: string;
  body: string;
  /** Caminho interno ("/..."). Outro valor é descartado. */
  url?: string | null;
  /** Avisos com a mesma chave, enquanto não lidos, viram um só (com contagem). */
  groupKey?: string | null;
};

export type InboxNotification = {
  id: string;
  source: string;
  title: string;
  body: string;
  url: string | null;
  /** Quantos avisos este item junta (1 = um só). */
  count: number;
  read: boolean;
  /** ISO. Data do aviso mais recente do grupo. */
  at: string;
};

export type InboxList = { items: InboxNotification[]; unread: number };

export type PostInboxResult = OperationResult<{ id: string; grouped: boolean }>;
export type ListInboxResult = OperationResult<InboxList>;
export type MarkInboxReadResult = OperationResult<{ marked: number; url: string | null }>;
