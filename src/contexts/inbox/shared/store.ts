import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/infrastructure/database/client";
import { inboxNotifications } from "../database/schema";
import type { CleanInboxNotification } from "./clean";

export type InboxRow = typeof inboxNotifications.$inferSelect;

// Aviso novo. Com `groupKey` e um aviso NÃO LIDO do mesmo grupo: soma nele (texto e link passam a ser os do mais
// recente). Numa transação, para dois avisos simultâneos do mesmo grupo não virarem duas linhas à toa (se virarem, por
// corrida entre transações, são só dois itens na lista: nada se perde).
export async function insertOrGroup(input: CleanInboxNotification): Promise<{ id: string; grouped: boolean }> {
  return db.transaction(async (tx) => {
    if (input.groupKey) {
      const [open] = await tx
        .select({ id: inboxNotifications.id })
        .from(inboxNotifications)
        .where(
          and(
            eq(inboxNotifications.actorId, input.actorId),
            eq(inboxNotifications.source, input.source),
            eq(inboxNotifications.groupKey, input.groupKey),
            isNull(inboxNotifications.readAt),
          ),
        )
        .orderBy(desc(inboxNotifications.updatedAt))
        .limit(1)
        .for("update");
      if (open) {
        await tx
          .update(inboxNotifications)
          .set({ title: input.title, body: input.body, url: input.url, count: sql`${inboxNotifications.count} + 1`, updatedAt: new Date() })
          .where(eq(inboxNotifications.id, open.id));
        return { id: open.id, grouped: true };
      }
    }
    const [row] = await tx.insert(inboxNotifications).values(input).returning({ id: inboxNotifications.id });
    return { id: row.id, grouped: false };
  });
}

/** Os avisos da pessoa, mais recentes primeiro. */
export async function listByActor(actorId: string, limit: number): Promise<InboxRow[]> {
  return db.select().from(inboxNotifications).where(eq(inboxNotifications.actorId, actorId)).orderBy(desc(inboxNotifications.updatedAt)).limit(limit);
}

export async function countUnread(actorId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`count(*)` })
    .from(inboxNotifications)
    .where(and(eq(inboxNotifications.actorId, actorId), isNull(inboxNotifications.readAt)));
  return Number(row?.total ?? 0);
}

/** Marca como lido um aviso DA pessoa (id de outra pessoa não casa). Devolve o link dele. */
export async function markRead(actorId: string, id: string): Promise<{ marked: number; url: string | null }> {
  const [row] = await db.select({ url: inboxNotifications.url }).from(inboxNotifications).where(and(eq(inboxNotifications.id, id), eq(inboxNotifications.actorId, actorId))).limit(1);
  if (!row) return { marked: 0, url: null };
  const rows = await db
    .update(inboxNotifications)
    .set({ readAt: new Date() })
    .where(and(eq(inboxNotifications.id, id), eq(inboxNotifications.actorId, actorId), isNull(inboxNotifications.readAt)))
    .returning({ id: inboxNotifications.id });
  return { marked: rows.length, url: row.url };
}

export async function markAllRead(actorId: string): Promise<number> {
  const rows = await db
    .update(inboxNotifications)
    .set({ readAt: new Date() })
    .where(and(eq(inboxNotifications.actorId, actorId), isNull(inboxNotifications.readAt)))
    .returning({ id: inboxNotifications.id });
  return rows.length;
}

/** Limpeza: avisos lidos há mais de `days` dias. */
export async function deleteReadOlderThan(days: number): Promise<number> {
  const rows = await db
    .delete(inboxNotifications)
    .where(sql`${inboxNotifications.readAt} < now() - make_interval(days => ${days})`)
    .returning({ id: inboxNotifications.id });
  return rows.length;
}
