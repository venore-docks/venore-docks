import { getUserSessionSnapshot } from "../../../user-session-cache";
import { getSession } from "../get-current-user/store";
import type { UserRegistrationStatus } from "../../../contracts/types";
import type { GetCurrentUserRegistrationStatusResult } from "./types";

export async function getCurrentUserRegistrationStatusService(): Promise<GetCurrentUserRegistrationStatusResult> {
  const session = await getSession();
  if (!session?.user?.id) {
    return { success: true, data: null };
  }

  // Mesma ficha que o callback session já leu neste request (user-session-cache.ts): sem consulta a
  // mais. Aprovar/rejeitar limpa a ficha, então /pending-approval vê a mudança no próximo acesso.
  const snapshot = await getUserSessionSnapshot(session.user.id);
  return { success: true, data: (snapshot?.status as UserRegistrationStatus | undefined) ?? null };
}
