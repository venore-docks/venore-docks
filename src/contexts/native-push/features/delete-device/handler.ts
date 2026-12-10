import { getCurrentUser } from "@/contexts/auth";
import { deleteByToken } from "../../shared/store";
import type { DeleteDeviceResult } from "../../contracts/types";

// Remove o token do aparelho atual (logout no app). Best-effort: token que não é do usuário volta deleted: 0.
export async function deleteDeviceHandler(input: { token: string }): Promise<DeleteDeviceResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser.success || !currentUser.data) {
    return { success: false, error: { code: "native-push.unauthenticated", message: "É necessário estar autenticado." } };
  }
  if (!input.token) {
    return { success: false, error: { code: "native-push.invalid_token", message: "Token ausente." } };
  }
  return { success: true, data: { deleted: await deleteByToken(currentUser.data.id, input.token) } };
}
