export { handlers, signIn, signOut } from "./auth.config";
// Encerrar sessões: a própria (/account) e a de outro usuário (admin, mesma hierarquia de congelar).
export {
  revokeOwnSessionsHandler as revokeOwnSessions,
  revokeUserSessionsHandler as revokeUserSessions,
} from "./features/session/revoke-sessions/handler";
export type { RevokeSessionsResult, RevokeUserSessionsInput } from "./features/session/revoke-sessions/types";
export { getCurrentUserHandler as getCurrentUser } from "./features/session/get-current-user/handler";
export { getCurrentUserRegistrationStatusHandler as getCurrentUserRegistrationStatus } from "./features/session/get-current-user-registration-status/handler";
export { listAvailableAuthProviders, TEAMS_SSO_PROVIDER_ID } from "./providers";
// Login silencioso na aba do Microsoft Teams (docs/teams-app.md): /login só monta o componente
// do Teams quando as envs TEAMS_SSO_* estão configuradas.
export { isTeamsSsoAvailable } from "./features/session/verify-teams-sso-token/config";
export type { AuthenticatedUser, AuthProviderDescriptor, UserRegistrationStatus } from "./contracts/types";
export type { GetCurrentUserResult } from "./features/session/get-current-user/types";
export type { GetCurrentUserRegistrationStatusResult } from "./features/session/get-current-user-registration-status/types";

// Marca um usuário recém-criado como pending. Usado pelo ponto de composição do fluxo de
// registro (src/platform/registration/handle-user-registered.ts, docs/venore-docks.md — regra 12).
export { provisionUserHandler as provisionUser } from "./features/identity/provision-user/handler";
export type { ProvisionUserCommand, ProvisionUserResult } from "./features/identity/provision-user/types";
// Libera (status -> "approved") uma conta por decisão do SISTEMA — cadastro com aprovação
// desligada e bootstrap do primeiro superadmin. Sem authorizeActor: só pontos de composição em
// platform/registration e scripts/ chamam. Nunca expor em Server Action nem no SDK de plugin.
export { activateUserHandler as activateUser } from "./features/identity/activate-user/handler";
export type { ActivateUserCommand, ActivateUserResult } from "./features/identity/activate-user/types";
// Identidade da sessão independente do status (inclusive "pending") — só pro setup inicial;
// nunca usar pra autorizar.
export { getSessionIdentityHandler as getSessionIdentity } from "./features/session/get-session-identity/handler";
export type { SessionIdentity, GetSessionIdentityResult } from "./features/session/get-session-identity/types";

// Self-service: atualiza o avatarMediaId do próprio usuário logado — actorId resolvido da sessão
// dentro do handler, sem RBAC (não há "permission" pra editar o próprio perfil).
export { updateOwnAvatarHandler as updateOwnAvatar } from "./features/identity/update-own-avatar/handler";
export type { UpdateOwnAvatarInput, UpdateOwnAvatarResult } from "./features/identity/update-own-avatar/types";

// Credencial de senha (provider Credentials). set-own-password é self-service (actorId da sessão,
// sem RBAC); admin-set-user-password é gated por rbac.roles.manage no próprio handler. Ambos
// gravam auth.users.password_hash no formato scrypt$<salt>$<hash> que o login lê.
export { setOwnPasswordHandler as setOwnPassword } from "./features/identity/set-own-password/handler";
export type { SetOwnPasswordInput, SetOwnPasswordResult } from "./features/identity/set-own-password/types";
// Self-service, mesmo racional de setOwnPassword acima — mas só aceita quando authProvider da
// sessão atual é "credentials" (ver handler): conta OAuth recebe o nome do provedor a cada login
// (auth.config.ts jwt() callback), editar aqui seria sobrescrito de qualquer forma.
export { setOwnNameHandler as setOwnName } from "./features/identity/set-own-name/handler";
export type { SetOwnNameInput, SetOwnNameResult } from "./features/identity/set-own-name/types";
export { adminSetUserPasswordHandler as adminSetUserPassword } from "./features/identity/admin-set-user-password/handler";
export type {
  AdminSetUserPasswordInput,
  AdminSetUserPasswordResult,
} from "./features/identity/admin-set-user-password/types";

// Ciclo de vida de conta já aprovada — congelar bloqueia login (o mesmo choque P9 do status
// "pending", ver get-current-user/service.ts) sem precisar revogar sessão à parte (estratégia é
// JWT, status é revalidado no banco a cada request). Gated por rbac.users.manage no próprio handler
// (mesmo padrão de adminSetUserPassword).
export { freezeUserHandler as freezeUser } from "./features/identity/freeze-user/handler";
export type { FreezeUserInput, FreezeUserResult } from "./features/identity/freeze-user/types";
export { unfreezeUserHandler as unfreezeUser } from "./features/identity/unfreeze-user/handler";
export type { UnfreezeUserInput, UnfreezeUserResult } from "./features/identity/unfreeze-user/types";

// Remoção é soft-delete/anonimização, nunca DELETE físico — cms.entries.authorId e
// media.assets.uploadedBy referenciam auth.users.id sem onDelete. Gated por rbac.users.remove
// (mais restrita que rbac.users.manage, mesmo padrão de media.purge vs media.manage).
export { removeUserHandler as removeUser } from "./features/identity/remove-user/handler";
export type { RemoveUserInput, RemoveUserResult } from "./features/identity/remove-user/types";

// Hard delete real — só age sobre conta já "removed". Fora do barrel usado direto por Server
// Action: quem chama é platform/identity-lifecycle/purge-user-safely.ts, que reconfirma ausência
// de conteúdo (cms/media) antes. Gated por rbac.users.purge no próprio handler (superadmin only).
export { purgeUserHandler as purgeUser } from "./features/identity/purge-user/handler";
export type { PurgeUserInput, PurgeUserResult } from "./features/identity/purge-user/types";

// Criação de conta pelo admin — nasce "approved" (explícito no insert; o default do schema é
// "pending"). Gated por rbac.users.manage.
export { adminCreateUserHandler as adminCreateUser } from "./features/identity/admin-create-user/handler";
export type { AdminCreateUserInput, AdminCreateUserResult, CreatedUser } from "./features/identity/admin-create-user/types";

// Diretório de usuários com busca/filtro/paginação, para a tela /admin/community — sem
// verificação de autorização própria, mesmo racional de listUsers (regra 10): quem autoriza é o
// loader de página, já gated por rbac.users.manage.
export { searchUsersHandler as searchUsers } from "./features/identity/search-users/handler";
export type { SearchUsersQuery, SearchUsersResult, UserSummary } from "./features/identity/search-users/types";

// Lookup por email, sem verificação de autorização própria — destinado a ferramentas
// administrativas/scripts (ex: scripts/bootstrap-superadmin.mjs), não para uso geral por
// plugin/tema (docs/venore-docks.md — regra 14: expõe usuário por email sem checagem de ator).
export { findUserByEmailHandler as findUserByEmail } from "./features/identity/find-user-by-email/handler";
export type { FindUserByEmailQuery, FindUserByEmailResult, FoundUser } from "./features/identity/find-user-by-email/types";

// Diretório geral de usuários — sem verificação de autorização própria, mesmo raciocínio de
// listPendingUsers (regra 10): quem autoriza é quem compõe (rbac/list-users-by-role, ou o
// loader de página de app/admin/rbac, já gated por rbac.roles.manage antes de chegar aqui).
export { listUsersHandler as listUsers } from "./features/identity/list-users/handler";
export type { UserRef, ListUsersResult } from "./features/identity/list-users/types";

// Registro por senha (provider Credentials): cria auth.users com senha pra um visitante anônimo.
// O ponto de composição (src/platform/registration/handle-user-registered.ts) decide superadmin
// inicial vs. pending logo depois — mesmo fluxo do evento createUser do Auth.js pro OAuth.
export { registerWithPasswordHandler as registerWithPassword } from "./features/registration/register-with-password/handler";
export type {
  RegisterWithPasswordInput,
  RegisterWithPasswordResult,
  RegisteredUser,
} from "./features/registration/register-with-password/types";

// Primitivos do fluxo de registro (docs/venore-docks.md — Autenticação / Fluxo de registro).
// Sem verificação de autorização própria — quem autoriza é o handler de rbac que compõe com
// eles (contexts/rbac/features/registration-approval/*), via este barrel (regra 10).
export { listPendingUsersHandler as listPendingUsers } from "./features/registration/list-pending-users/handler";
export { approveUserRegistrationHandler as approveUserRegistration } from "./features/registration/approve-user-registration/handler";
export { rejectUserRegistrationHandler as rejectUserRegistration } from "./features/registration/reject-user-registration/handler";
export type { PendingUserRef, ListPendingUsersResult } from "./features/registration/list-pending-users/types";
export type { ApproveUserRegistrationInput, ApproveUserRegistrationResult } from "./features/registration/approve-user-registration/types";
export type { RejectUserRegistrationInput, RejectUserRegistrationResult } from "./features/registration/reject-user-registration/types";

// Recuperação de senha por e-mail (só com EMAIL_DRIVER configurado). Público: quem chama (Server
// Action) limita tentativas por IP e por e-mail.
export { requestPasswordResetHandler as requestPasswordReset } from "./features/identity/request-password-reset/handler";
export { resetPasswordWithTokenHandler as resetPasswordWithToken } from "./features/identity/reset-password-with-token/handler";
export type { RequestPasswordResetInput, RequestPasswordResetResult } from "./features/identity/request-password-reset/types";
export type { ResetPasswordWithTokenInput, ResetPasswordWithTokenResult } from "./features/identity/reset-password-with-token/types";
export { isPasswordResetAvailable } from "./password-reset-availability";
// Varredura de tokens vencidos/usados — sistema, só o agendador chama.
export { deleteStaleResetTokens as deleteStalePasswordResetTokens } from "./features/identity/reset-password-with-token/store";
// Sistema, SEM gate — e-mail de contas ativas por id, pra avisos (platform/registration). Fora do
// @venore/plugin-sdk (lista explícita lá).
export { findApprovedUserContacts as listApprovedUserContacts } from "./features/identity/list-user-contacts/store";
export type { UserContact } from "./features/identity/list-user-contacts/store";

// Verificação em duas etapas (TOTP) do login por senha: autoatendimento (/account) e reset pelo
// admin (mesma hierarquia de congelar conta).
export {
  getOwnMfaStatusHandler as getOwnMfaStatus,
  startMfaEnrollmentHandler as startMfaEnrollment,
  confirmMfaEnrollmentHandler as confirmMfaEnrollment,
  disableOwnMfaHandler as disableOwnMfa,
} from "./features/mfa/manage-own-mfa/handler";
export { adminResetMfaHandler as adminResetMfa } from "./features/mfa/admin-reset-mfa/handler";
export type { MfaStatus, MfaEnrollment } from "./features/mfa/manage-own-mfa/types";
// LGPD: excluir a própria conta (anonimiza, igual à remoção pelo admin) e ler os próprios dados.
export { deleteOwnAccountHandler as deleteOwnAccount } from "./features/identity/delete-own-account/handler";
export type { DeleteOwnAccountInput, DeleteOwnAccountResult } from "./features/identity/delete-own-account/types";
export { getOwnAccountDataHandler as getOwnAccountData } from "./features/identity/get-own-account-data/handler";
export type { OwnAccountData, GetOwnAccountDataResult } from "./features/identity/get-own-account-data/types";
// Convites — operações de dado, SEM gate: só platform/registration/invitations.ts chama (lá ficam
// a autorização de quem convida e a atribuição do papel). Fora do @venore/plugin-sdk.
export {
  createInvitation,
  getInvitation,
  acceptInvitation,
  listPendingInvitations,
  revokeInvitation,
  INVITATION_TTL_MS,
} from "./features/invitations/service";
export type { InvitationRow } from "./features/invitations/service";
