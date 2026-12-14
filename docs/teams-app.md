# Portal do Colaborador no Microsoft Teams (Personal App)

Data: 2026-12-10. O Portal (`https://colaborador.fem.edu.br/`) é empacotado como **app pessoal do Teams** com uma
**aba estática** (barra lateral esquerda). Não há segundo portal, nem outro login: o Teams só carrega a URL do Portal
num iframe. PWA, APK e autenticação **não foram alterados**.

## 1. Estrutura

| Arquivo | Para quê |
| --- | --- |
| `teams/manifest.json` | Manifesto (schema v1.22). Fonte única do app. |
| `teams/color.png` | Ícone colorido, 192×192 (derivado do logo do Portal do Colaborador (`teams/source/portal-logo.png`, a mesma do app Android do Portal)). |
| `teams/outline.png` | Ícone de contorno, 32×32, só branco + transparência (exigência do Teams). |
| `scripts/build-teams-package.mjs` | Valida o manifesto/ícones e gera o ZIP (sem dependência nova). |
| `dist/teams/*.zip` | Saída (ignorada pelo git). |

Os arquivos de `teams/` também são servidos pelo Portal (`/teams/manifest.json`); não há segredo neles.

## 2. Campos do manifesto

| Campo | Valor / finalidade |
| --- | --- |
| `manifestVersion` | `1.22` — versão do schema do Teams usada na validação. |
| `version` | `1.0.1` (1.0.1 acrescentou o SSO) — **suba a cada novo upload** (o Admin Center recusa/ignora a mesma versão). |
| `id` | GUID único do app **no catálogo do Teams** (gerado aleatoriamente). **Não é** um Client ID do Entra e não precisa existir lá. Nunca mude depois de publicar (vira outro app). |
| `developer` | `name`, `websiteUrl`, `privacyUrl`, `termsOfUseUrl` (todos `https`). **Pendente:** privacidade e termos apontam para a home por falta de páginas próprias, e `name` é "FEM" — trocar pelos dados institucionais reais antes da Fase 2. |
| `name` | `short` "Portal do Colaborador" (≤30), `full` "Portal do Colaborador FEM". |
| `description` | `short` (≤80) e `full` com o texto pedido. |
| `icons` | `color.png` / `outline.png` (na raiz do ZIP). |
| `accentColor` | `#126C82` (fundo do ícone). |
| `staticTabs[0]` | `entityId` `portal-colaborador`, nome "Portal do Colaborador", `contentUrl` `https://colaborador.fem.edu.br/`, `scopes: ["personal"]`. |
| `validDomains` | `colaborador.fem.edu.br` — domínio que a aba pode carregar. |

| `webApplicationInfo` | `id` `9d8c556a-45d1-4c4e-8399-0af246a96be7` (Client ID do registro do Entra com o escopo `access_as_user`) e `resource` `api://colaborador.fem.edu.br/9d8c556a-45d1-4c4e-8399-0af246a96be7` (Application ID URI). Permite ao Teams entregar o token SSO (seção 5). Valores informados pelo admin Microsoft 365. |

Não há `permissions` (RSC): não usamos nenhuma.

## 3. Gerar o ZIP

```powershell
npm run teams:package
```

Saída: `dist/teams/portal-colaborador-teams-<version>.zip` com `manifest.json`, `color.png` e `outline.png` na raiz.
O script falha se faltar campo obrigatório, se o `contentUrl` não for https/estiver fora de `validDomains` ou se os
ícones não tiverem 192×192 / 32×32. Validação extra opcional: https://dev.teams.microsoft.com (Developer Portal →
Apps → Import app → "Validate").

## 4. Pré-requisito no servidor (Coolify): permitir o iframe do Teams

O Portal hoje só aceita ser embutido por si mesmo (`frame-ancestors 'self'` + `X-Frame-Options: SAMEORIGIN`).
O mecanismo já existe (`src/platform/security/content-security-policy.ts`, `next.config.ts`): a env
`FRAME_ANCESTORS` troca o `frame-ancestors` e remove o `X-Frame-Options` (que não aceita lista). Na aplicação do
Portal, no Coolify, defina e faça redeploy:

```
FRAME_ANCESTORS='self' https://teams.microsoft.com https://*.teams.microsoft.com https://teams.cloud.microsoft https://*.cloud.microsoft https://*.office.com https://*.microsoft365.com https://*.skype.com
```

Marque a env também como **variável de build** no Coolify: o `X-Frame-Options` sai de `headers()` do
`next.config.ts`, que o Next avalia no `next build` (só em runtime, a CSP muda mas o `X-Frame-Options:
SAMEORIGIN` continua e o Teams segue bloqueado).

Só domínios da Microsoft; nada de `*` aberto. Fontes abertas (`*`, `https:`, `https://` sem host,
`data:`, `blob:`) são descartadas pelo código com aviso no log. (Lista conforme a documentação do Teams; confira se há domínios
novos em "Embed your tab in an iframe"/"Content-Security-Policy" da Microsoft ao homologar.) Esta env vale para o
site inteiro dessa instância. Verifique: `curl -sI https://colaborador.fem.edu.br/login` deve mostrar
`content-security-policy: frame-ancestors 'self' https://teams.microsoft.com …` e **nenhum** `x-frame-options`.

## 5. Autenticação dentro do Teams

O login normal (Auth.js, `src/contexts/auth/auth.config.ts`, provedores em `providers.ts`) **continua igual**. Dentro
do iframe do Teams havia dois obstáculos, resolvidos assim (a pedido do admin Microsoft 365):

### 5.1 Cookie de sessão `SameSite=None; Secure`

O iframe é *cross-site* em relação ao Teams e o navegador não manda cookie `SameSite=Lax` nele. Quando
`FRAME_ANCESTORS` tem algum site além de `'self'` (`allowsFramingByOtherSites()` em
`platform/security/content-security-policy.ts`), o `auth.config.ts` passa o cookie de sessão para
`SameSite=None; Secure`. Só as opções mudam: nome e caminho do cookie continuam (o Auth.js mescla com os padrões),
então sessões abertas seguem valendo. Sem `FRAME_ANCESTORS`, nada muda.

**Sem `Partitioned` (CHIPS), de propósito:** um cookie particionado é outro cookie, ao lado do atual com o mesmo nome.
O logout apagaria só um deles e a sessão antiga sobreviveria. Se o navegador do Teams passar a bloquear cookies de
terceiros sem exceção, isso precisa ser revisto com migração do cookie.

**Proteção contra CSRF:** o `Lax` era o que impedia outro site de mandar um POST autenticado. `src/proxy.ts`
(`platform/security/cross-site-cookies.ts`) repõe isso: request com `Sec-Fetch-Site: cross-site` só chega com cookie
se for navegação GET/HEAD (link, retorno do login Microsoft, a aba abrindo o Portal). Fetch, POST e subrequests
vindos de outro site chegam como anônimos. Em `/api` o proxy só roda para request cross-site (o proxy segura o corpo
da request, e upload grande do próprio Portal não pode passar por ele). As Server Actions também continuam checando
`Origin`.

### 5.2 Login automático (SSO do Teams)

A tela de login da Microsoft não abre em iframe. Em vez dela, dentro da aba:

1. `/login` sempre carrega `@microsoft/teams-js` (`app/(auth)/login/teams-sso-sign-in.tsx`) e chama
   `app.initialize()`, sem detectar iframe nem user agent. No Teams web/desktop o Portal está num iframe; no Teams
   do celular (Android/iOS) está numa tela própria do app (webview, sem iframe) e o SDK fala pela ponte nativa.
   Fora do Teams o `initialize()` falha na hora (ou em 3 s, dentro de outro iframe) e nada aparece na tela.
2. `authentication.getAuthToken()` devolve o token do usuário já logado no Teams. Se falhar, o erro vai para o log
   do servidor (`[auth] teams-sso: getAuthToken falhou no Teams (<android|ios|web|desktop>): <mensagem>`); token
   recusado no servidor aparece como `[auth] teams-sso recusado: <código>`.
3. A action `signInWithTeamsAction` entra pelo provedor `teams-sso` (Credentials do Auth.js), que valida o token
   (`contexts/auth/features/session/verify-teams-sso-token`): assinatura RS256 pelas chaves do tenant
   (`https://login.microsoftonline.com/<tenant>/discovery/v2.0/keys`), `exp`, `tid` e `iss` do tenant, `aud` = Client
   ID ou Application ID URI, `scp` com `access_as_user`.
4. O usuário é identificado por `preferred_username` (ou `upn`/`email`) e precisa **já ter conta** no Portal, aprovada.
   Teams não cria conta. Conta pendente/congelada recebe a mesma mensagem do login por senha.
5. A sessão criada é a normal do Auth.js. Sem fluxo on-behalf-of (o Portal não chama o Graph em nome do usuário).

Qualquer falha (fora do Teams, sem consentimento, token recusado) deixa o login normal na tela, com um aviso curto.
O SSO é desligado enquanto `TEAMS_SSO_CLIENT_ID` estiver vazio.

**MFA:** como no botão "Entrar com Microsoft", o SSO do Teams não pede o código do autenticador do Portal: quem
garante o segundo fator é o Entra (Conditional Access).

Envs (no Coolify, só runtime):

```
TEAMS_SSO_CLIENT_ID=9d8c556a-45d1-4c4e-8399-0af246a96be7
TEAMS_SSO_APP_ID_URI=api://colaborador.fem.edu.br/9d8c556a-45d1-4c4e-8399-0af246a96be7
# TEAMS_SSO_TENANT_ID=<GUID do tenant>  (só se MICROSOFT_ISSUER não tiver o GUID do tenant)
```

## 6. Instalar para teste (sideload)

Requer que o tenant permita apps personalizados (Teams Admin Center → Teams apps → Setup policies / Permission
policies → "Upload custom apps"). No Teams: **Apps → Gerenciar seus apps → Carregar um aplicativo → Carregar
um aplicativo personalizado** → escolha o ZIP. O app aparece na lista; **Adicionar** o fixa na barra lateral.

## 7. Publicar no Teams Admin Center

1. https://admin.teams.microsoft.com → **Teams apps → Manage apps → Upload new app** → ZIP (precisa de papel Teams
   Administrator/Global Administrator).
2. Em **Manage apps** abra o app → confira o status "Allowed".
3. **Setup policies** (Teams apps → Setup policies): **Pinned apps** → Add apps → "Portal do Colaborador" para fixar
   na barra lateral de quem recebe a política.

## 8. Fase 1 — só o grupo de Desenvolvimento

O controle é do Teams, não do Portal:

1. Em **Teams apps → Permission policies**: crie "Portal – Desenvolvimento" que permite o app; mantenha a política
   global **bloqueando** (ou sem permitir) esse app. Em **Manage apps → Portal do Colaborador → Availability**
   pode-se também restringir a usuários/grupos específicos ("Specific users or groups").
2. Atribua a política a um **grupo** (Assign → Group): o grupo de Desenvolvimento (security group do Entra).
3. (Opcional) crie uma Setup policy equivalente para fixar o app só nesse grupo.

Propagação de políticas pode levar até 24 h (normalmente <2 h); reinicie o Teams para ver.

## 9. Fase 2 — Grupo Geral

Após homologar (abre na aba, login/limitações da seção 5 resolvidas ou aceitas): em **Availability** do app, mude para
"Everyone" (ou atribua a política ao Grupo Geral) e atribua/atualize a Setup policy de fixação. Para um ajuste do
app: suba `version` no manifesto, `npm run teams:package` e use **Manage apps → Upload new version** — os usuários
recebem a nova versão sem reinstalar.

## 10. Dependências no Microsoft Entra ID

- O `id` do manifesto não é registro de aplicativo.
- O login fora do Teams continua usando o **registro existente** do Portal (`MICROSOFT_ID`/`MICROSOFT_SECRET`/`MICROSOFT_ISSUER`).
- O SSO (seção 5.2) usa o registro `9d8c556a-45d1-4c4e-8399-0af246a96be7`, configurado pelo admin: Application ID URI
  `api://colaborador.fem.edu.br/9d8c556a-45d1-4c4e-8399-0af246a96be7`, escopo `access_as_user` com consentimento de
  administrador e clientes do Teams pré-autorizados. Não precisa de segredo (sem OBO).
- Grupos de Desenvolvimento/Geral são grupos do Entra (administrados fora deste repositório).
- Conditional Access que bloqueie "browser/WebView" ou exija dispositivo em conformidade pode afetar o login dentro do Teams.

## 11. Ainda depende de admin Microsoft 365

Permitir apps personalizados / upload; subir o ZIP; criar políticas e grupos; fixar o app; e (se
necessário) ajustar Conditional Access. No Coolify: definir `FRAME_ANCESTORS` (seção 4) e as envs `TEAMS_SSO_*`
(seção 5.2). Roteiro para fazer isso pelo agente no Chrome: `docs/teams-coolify-prompt.md`.
