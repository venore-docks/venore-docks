import { eq, sql } from "drizzle-orm";
import { db } from "@/infrastructure/database/client";
import { users } from "../../../database/schema";

export async function incrementSessionVersion(userId: string): Promise<number | null> {
  const [row] = await db
    .update(users)
    .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, userId))
    .returning({ sessionVersion: users.sessionVersion });
  return row?.sessionVersion ?? null;
}

export async function findSessionVersion(userId: string): Promise<number | null> {
  const [row] = await db.select({ sessionVersion: users.sessionVersion }).from(users).where(eq(users.id, userId)).limit(1);
  return row?.sessionVersion ?? null;
}

export type SessionState = { status: string; sessionVersion: number; name: string | null; avatarMediaId: string | null };

// Ficha do usuário logado (user-session-cache.ts): status, versão, nome e avatar numa leitura só.
export async function findSessionState(userId: string): Promise<SessionState | null> {
  const [row] = await db
    .select({ status: users.status, sessionVersion: users.sessionVersion, name: users.name, avatarMediaId: users.avatarMediaId })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row ?? null;
}
