import { upsertDevice } from "../../shared/store";
import type { NativeDeviceInput, RegisterDeviceResult } from "../../contracts/types";

// Token FCM: ~150-200 caracteres de [A-Za-z0-9_:-]. Valida o formato para não gravar lixo.
const TOKEN_FORMAT = /^[A-Za-z0-9_:\-.]{20,4096}$/;
const APP_ID_FORMAT = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/i;

export async function registerDevice(actorId: string, input: NativeDeviceInput): Promise<RegisterDeviceResult> {
  if (typeof input.token !== "string" || !TOKEN_FORMAT.test(input.token)) {
    return { success: false, error: { code: "native-push.invalid_token", message: "Token de push inválido." } };
  }
  const appId = input.appId && APP_ID_FORMAT.test(input.appId) ? input.appId.slice(0, 120) : null;
  const appVersion = input.appVersion ? String(input.appVersion).slice(0, 40) : null;
  const { id } = await upsertDevice({ actorId, token: input.token, appId, appVersion });
  return { success: true, data: { id } };
}
