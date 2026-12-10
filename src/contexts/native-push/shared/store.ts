import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/infrastructure/database/client";
import { nativeDevices } from "../database/schema";

export type StoredDevice = { id: string; token: string };

export async function upsertDevice(input: {
  actorId: string;
  token: string;
  appId: string | null;
  appVersion: string | null;
}): Promise<{ id: string }> {
  const [row] = await db
    .insert(nativeDevices)
    .values({ ...input, provider: "fcm" })
    .onConflictDoUpdate({
      target: nativeDevices.token,
      set: { actorId: input.actorId, appId: input.appId, appVersion: input.appVersion, lastSeenAt: new Date() },
    })
    .returning({ id: nativeDevices.id });
  return { id: row.id };
}

export async function deleteByToken(actorId: string, token: string): Promise<number> {
  const rows = await db
    .delete(nativeDevices)
    .where(and(eq(nativeDevices.actorId, actorId), eq(nativeDevices.token, token)))
    .returning({ id: nativeDevices.id });
  return rows.length;
}

export async function listByActor(actorId: string): Promise<StoredDevice[]> {
  return db.select({ id: nativeDevices.id, token: nativeDevices.token }).from(nativeDevices).where(eq(nativeDevices.actorId, actorId));
}

export async function deleteById(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.delete(nativeDevices).where(inArray(nativeDevices.id, ids));
}
