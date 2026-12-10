import { getCurrentUser } from "@/contexts/auth";
import { registerDevice } from "./service";
import type { NativeDeviceInput, RegisterDeviceResult } from "../../contracts/types";

// Registra o token de push do app nativo, atrelado ao usuário logado na sessão do WebView.
// Sem checagem de permissão — é dado próprio (mesmo critério do web-push).
export async function registerDeviceHandler(input: NativeDeviceInput): Promise<RegisterDeviceResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser.success || !currentUser.data) {
    return { success: false, error: { code: "native-push.unauthenticated", message: "É necessário estar autenticado." } };
  }
  return registerDevice(currentUser.data.id, input);
}
