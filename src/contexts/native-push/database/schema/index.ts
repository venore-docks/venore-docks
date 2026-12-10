import { pgSchema, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const nativePushSchema = pgSchema("native_push");

// Um registro por token FCM — o token identifica app+aparelho. `actorId` é texto solto, sem FK pra
// auth.users (mesmo critério do web_push). Tokens que o FCM rejeita como mortos (UNREGISTERED /
// INVALID_ARGUMENT) são apagados por send-native-push/service.ts.
export const nativeDevices = nativePushSchema.table(
  "devices",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    actorId: text("actor_id").notNull(),
    provider: text("provider").notNull().default("fcm"),
    token: text("token").notNull(),
    appId: text("app_id"),
    appVersion: text("app_version"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("native_devices_token_idx").on(table.token)],
);
