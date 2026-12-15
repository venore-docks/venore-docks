import { index, integer, pgSchema, text, timestamp } from "drizzle-orm/pg-core";

export const inboxSchema = pgSchema("inbox");

// Caixa de avisos do site: um registro por aviso (ou por GRUPO de avisos repetidos ainda não lidos — `count`).
// `actorId` é texto solto, sem FK pra auth.users (mesmo critério de web_push/native_push). `source` = "core" ou a
// key do plugin que avisou. `groupKey` junta avisos repetidos: enquanto o aviso anterior do mesmo grupo não foi
// lido, o novo soma em `count` em vez de virar outra linha. `url` é sempre um caminho interno ("/...").
export const inboxNotifications = inboxSchema.table(
  "notifications",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    actorId: text("actor_id").notNull(),
    source: text("source").notNull(),
    groupKey: text("group_key"),
    title: text("title").notNull(),
    body: text("body").notNull(),
    url: text("url"),
    count: integer("count").notNull().default(1),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("inbox_notifications_actor_idx").on(table.actorId, table.readAt, table.updatedAt),
    index("inbox_notifications_group_idx").on(table.actorId, table.source, table.groupKey),
  ],
);
