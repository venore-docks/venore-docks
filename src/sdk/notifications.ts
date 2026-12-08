// Único caminho de plugin para notificar: passa pelos gates do admin (global e plugin ligado).
export { notify } from "@/platform/notifications/send-notification";
export type {
  NotificationInput,
  NotificationOutcome,
  NotificationDiscardReason,
  NotifyResult,
} from "@/platform/notifications/send-notification";
export { isNotificationsEnabled } from "@/platform/notifications/notification-settings";
