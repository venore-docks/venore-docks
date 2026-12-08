export * from "@/contexts/web-push";
// Ícone de um app instalável (platform/installable-apps) para usar no `icon` da notificação.
export { installableAppIconUrl } from "@/platform/installable-apps/app-icon-url";
// ATENÇÃO: `sendPushToActor` aqui é o envio CRU e ignora o liga/desliga do admin. Código novo de
// plugin deve usar `notify` de `sdk/notifications`; plugins existentes (ex: colabora) migram aos poucos.
