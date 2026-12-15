// Único caminho de plugin para notificar: passa pelos gates do admin (global e plugin ligado).
export { notify } from "@/platform/notifications/send-notification";
export type {
  NotificationInput,
  NotificationOutcome,
  NotificationDiscardReason,
  NotifyResult,
} from "@/platform/notifications/send-notification";
// Aviso DENTRO do site (caixa de avisos em /avisos, com alerta no cabeçalho): não é push nem e-mail. Com `groupKey`,
// avisos repetidos ainda não lidos viram um só. O texto é responsabilidade de quem chama.
export { notifyInbox } from "@/platform/notifications/post-inbox";
export type { InboxDiscardReason, InboxOutcome, NotifyInboxResult } from "@/platform/notifications/post-inbox";
export type { InboxNotificationInput } from "@/contexts/inbox";
export { isNotificationsEnabled } from "@/platform/notifications/notification-settings";
