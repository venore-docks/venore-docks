import { cache } from "react";
import { auth } from "../../../auth.config";

// cache() memoiza por request: getCurrentUserService (via getAdminPageData) e
// getCurrentUserRegistrationStatusService chamam isso de forma independente no mesmo request
// (ambos disparados por src/app/(platform)/layout.tsx), e sem memoização isso era 2 leituras de
// sessão (JWT/DB) por página em vez de 1 — mesmo padrão de resolve-active-theme.ts.
export const getSession = cache(async () => {
  return auth();
});
