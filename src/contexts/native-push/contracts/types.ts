import type { OperationResult } from "@/shared/types";

// Registro de um aparelho com o app nativo (venore-app-android). O token é o do FCM.
export type NativeDeviceInput = {
  token: string;
  // applicationId do app que registrou (ex.: br.edu.fem.colabora). Só informativo/métrica.
  appId?: string;
  appVersion?: string;
};

// Mensagem data-only: o app monta a notificação com o canal e o ícone dele.
export type NativePushPayload = {
  title: string;
  body: string;
  // URL aberta ao tocar (do próprio host do app).
  url?: string;
  tag?: string;
  // Origem (key de plugin ou "core"), só pra métrica.
  source?: string;
};

export type RegisterDeviceResult = OperationResult<{ id: string }>;
export type DeleteDeviceResult = OperationResult<{ deleted: number }>;
export type SendNativePushResult = OperationResult<{ sent: number; pruned: number }>;
