# PWA × lançador FEM — diagnóstico, plano e contrato

Data: 2026-12-08. Status: **proposta** (o desenho final é decisão do usuário). Nada foi alterado no código nem em `fem-mdm`.

## 1. Diagnóstico

O Venore Docks **não é o motivo** de "abre no Chrome". O que ele serve hoje (desde 0.9.42) é uma PWA válida:

| Item | Estado hoje | Onde |
| --- | --- | --- |
| Manifest por app | `/api/apps/<key>/manifest`, público, `display: standalone`, `orientation: any`, `id` = `start_url` canônico, `scope` = caminho do app, ícones 192/512/maskable (PNG via sharp) | `src/platform/installable-apps/app-manifest.ts`, `src/app/api/apps/[key]/manifest/route.ts` |
| `<link rel="manifest">` | por página, só se a rota pertence a um app **ligado** | `app-head.ts` |
| Service worker | um só, `/sw.js`, escopo `/`, só em produção; navegação network-first + `/offline`; push | `public/sw.js`, `service-worker-registrar.tsx` |
| Apps FEM | Colabora: key `colabora.app`, `start_url` `/ext/colabora/app?origem=pwa`, scope `/ext/colabora/app` (plugin). Portal: key `site`, scope `/`, **desligado por padrão** (ligar em `/admin/settings/apps`) | `apps-policy.ts`, `node_modules/@venore/plugin-colabora/contributions.ts` |

Por que o lançador não abre como PWA — causas do lado Android, em ordem de peso:

1. **`openSite` usa Custom Tab do Chrome** (`MainActivity.java:287`). Custom Tab é sempre o Chrome com barra; por definição nunca é PWA/standalone, mesmo com a PWA instalada.
2. **Nenhuma PWA é "instalada" no aparelho.** Instalar = Chrome gerar um **WebAPK**, o que exige servidor do Google (Play Services/conta Google). Aparelho gerenciado sem conta e sem Play Store cai no "atalho" simples, que abre numa aba do Chrome. A lista `org.chromium.webapk` em `Politicas.java` só enxerga o que já existe; nada o cria.
3. **Portal** ainda tem um problema do nosso lado: o app `site` vem desligado, então a página nem publica manifest. Só afeta o caminho "instalar via Chrome".
4. Pontos menores do nosso lado, que **não** explicam o sintoma: `/ext/colabora/app` com `?origem=pwa` no `start_url` (ok, `id` ignora a query); SW sem `Service-Worker-Allowed` específico por app (um SW em `/` serve todos; ok).

Conclusão: depender de WebAPK num aparelho sem Google é frágil e fora do nosso controle. O caminho robusto é o lançador **hospedar o site em tela cheia (WebView/atividade própria)**, usando o manifest do Venore Docks só como fonte de nome/ícone/cores/escopo.

## 2. Proposta de refação

**Decisão central (recomendada): o lançador FEM abre cada site numa `WebActivity` própria (WebView, sem barra), guiada pelo manifest. Não depende de Chrome, WebAPK nem conta Google.** A PWA "de verdade" continua existindo para quem usa em celular pessoal/desktop.

Lado Venore Docks (pequeno, incremental):

1. **Ligar o app `site`** na instância de produção (config, sem código) — ou, melhor, definir um app dedicado do Portal com `start_url` próprio (ex. `/?origem=app`), para o lançador não depender de "site inteiro".
2. **Endpoint de descoberta estável para o lançador** (novo): `GET /api/apps/<key>/launcher` (ou reaproveitar o manifest) devolvendo JSON enxuto e versionado: `{ key, name, shortName, startUrl (absoluta), scope (absoluto), themeColor, backgroundColor, iconUrl (PNG 192/512), version }`. Hoje o lançador teria que montar URLs absolutas a partir de caminhos relativos do manifest; é fácil errar. Alternativa mínima: documentar o contrato abaixo e usar `/api/apps/<key>/manifest` como está.
3. **Modo "embutido"**: detectar o User-Agent do lançador (token acordado, ex. `FEMLauncher/1`) e (a) esconder o botão/banner "Instalar app" e o push-toggle, (b) esconder cabeçalho/rodapé de navegação redundantes se o tema suportar, (c) manter o botão voltar do app coerente. Decisão no core (`platform/`), nunca `if (VENORE_INSTANCE)`.
4. **SW em WebView**: o SW funciona em WebView do Android (Chromium) em HTTPS; manter `/offline` como fallback. Nada a mudar, só testar.
5. **Login**: o Venore Docks oferece Credentials, Google e Microsoft Entra (`src/contexts/auth/providers.ts`). **Google bloqueia login em WebView** (`disallowed_useragent`). Se o Portal/Colabora for usado com Google, o lançador precisa abrir o login num Custom Tab e voltar com a sessão — ou a FEM usa só Credentials/Entra nesse aparelho. Entra em WebView costuma funcionar, mas depende de Conditional Access/Authenticator. **Risco principal, validar primeiro.**
6. **Teste automatizado**: um teste de contrato para `/api/apps/<key>/manifest` (campos exigidos pelo lançador) para que mudança futura no manifest não quebre o MDM.

## 3. Contrato com o lançador FEM

O que o Venore Docks garante (fonte única: manifest do app):

| Campo | Garantia |
| --- | --- |
| URL do manifest | `https://colaborador.fem.edu.br/api/apps/<key>/manifest` — público, sem cookie, `application/manifest+json`, 404 se app desligado. Keys: `site` (Portal), `colabora.app` (Colabora). |
| `start_url` | caminho no mesmo origin; o lançador resolve contra o origin do manifest. Pode ter query (`?origem=pwa`); abrir **como veio**. |
| `scope` | prefixo de caminho. Navegação dentro do escopo = fica na WebView; **fora do escopo ou outro origin = abrir no Chrome/Custom Tab** (links externos, OAuth). |
| `id` | identidade estável do app; o lançador usa `key` como id do item (`web:portal`, `web:colabora`). |
| `display` | `standalone`; `orientation` `any`. |
| Ícones | PNG 192, 512 e maskable 512; URL com `?v=<hash>` — mudou o ícone, muda a `v`; baixar e cachear por `v`. |
| `theme_color` / `background_color` | hex `#RRGGBB` (pode faltar → usar o padrão do lançador). |
| Cache | manifest revalidado a cada ~60 s; o lançador pode checar no máximo 1×/dia ou ao abrir. |
| `Service-Worker` | `/sw.js` escopo `/`, só em produção/HTTPS. WebView precisa de DOM storage + JS + cookies de terceiros desnecessários (tudo first-party). |

O que o lançador precisa implementar (Android):

- `WebActivity` própria por item: `WebView` com `javaScriptEnabled`, `domStorageEnabled`, `CookieManager` com cookies persistentes (sessão Auth.js em cookie), `WebViewClient.shouldOverrideUrlLoading` aplicando a regra de escopo acima, `onBackPressed` → `goBack()` e, no fim do histórico, voltar ao lançador, upload de arquivo (`onShowFileChooser`) e câmera se o Colabora anexar foto (`Permissions-Policy` do core hoje bloqueia camera/microfone — **a confirmar** se o Colabora precisa; se sim, ajustar o header para esse escopo).
- User-Agent: acrescentar `FEMLauncher/<versão>` ao UA padrão (sem remover o token `Chrome`).
- Barra de status/navegação com `theme_color` do manifest; tela cheia sem barra de título.
- Atualização: ao abrir, buscar o manifest (timeout curto, falha = usa o último em cache) para nome/ícone/cor.
- Fallback: se a WebView falhar ao carregar (sem rede), tela "sem conexão" do lançador, não o `/offline` do site.

O que o lançador **não** deve fazer: depender de `org.chromium.webapk*` para estes dois itens; usar Custom Tab como caminho principal.

## 4. Ordem sugerida

1. Teste de 10 min no Redmi: `WebActivity` mínima apontando para `/ext/colabora/app?origem=pwa`; validar login (Credentials e Entra), upload, push (não esperado em WebView sem Chrome — **push web não funciona numa WebView**; avisos do Colabora precisam de outro canal no lançador, p. ex. FCM/notificação própria, ou aceitar que só chegam por e-mail/PWA instalada).
2. Decidir o ponto 5 do §2 (login Google).
3. Só então implementar §2.1–2.3 e 2.6 no core.

## 5. Perguntas em aberto (do usuário)

- Qual login é usado nesses aparelhos (Credentials, Entra, Google)?
- Push do Colabora é requisito no lançador? (WebView não recebe Web Push.)
- Portal deve ser app próprio com `start_url` dedicado ou o "site inteiro"?

## 6. Adendo (2026-12-08): push aparece "do Chrome" no celular pessoal

Relato: Colabora instalado via `/instalar/colabora.app`, funciona, mas o push sai com a identidade do Chrome.

- O handler de push do core (`public/sw.js`, evento `push` → `showNotification`) é correto: título, corpo, `icon` e `badge` próprios. **Quem atribui a notificação ao "Chrome" é o Android**, não o nosso código.
- No Android, a notificação sai com nome/ícone do app **só se a instalação virou WebAPK** (Chrome > "Instalar app"). Se virou "Adicionar à tela inicial" (atalho — acontece sem conta Google/Play Services, em MIUI, ou quando o Chrome não consegue gerar o WebAPK), o dono do push é o próprio Chrome. Como o sintoma é exatamente "vai como Chrome", é quase certo que é atalho, não WebAPK. Verificar: Configurações → Apps → procurar "Colabora" como app separado (WebAPK) vs. só ícone no launcher.
- Mesmo com WebAPK, o SW é um só em `/` e o escopo do app é `/ext/colabora/app`; a atribuição depende de o Chrome casar a origem da notificação com o WebAPK (**não verificado**).
- Do nosso lado não há ajuste que troque o rótulo. Caminhos reais: (a) garantir a instalação como WebAPK (conta Google no aparelho pessoal); (b) para os aparelhos FEM, push **nativo** pelo lançador/app próprio (FCM ou polling), já que WebView não recebe Web Push; o Venore Docks precisaria expor os avisos por endpoint autenticado ou enviar também via FCM.

### 6.1 "Não é possível instalar" no Chrome (celular pessoal e launcher) — conferido em produção em 2026-12-08

Verificado ao vivo em `colaborador.fem.edu.br`: `/api/apps/colabora.app/manifest` 200 (`application/manifest+json`, name, id, start_url dentro do scope, `display: standalone`), ícones 192/512/maskable 200 `image/png` de verdade, `/sw.js` 200, e a página `/ext/colabora/app?instalar=colabora.app` publica `<link rel="manifest">`. Ou seja, **o manifest atende os critérios de instalabilidade do Chrome; não achei defeito do lado do Venore**. Suspeitos restantes, todos do aparelho/Chrome (a confirmar):
1. WebAPK é montado por um servidor do Google, que precisa de Google Play Services no aparelho e baixa manifest/ícones pela internet pública. Sem GMS (ou GMS desatualizado/restrito) o Chrome só oferece atalho.
2. Instalar WebAPK exige permitir "Instalar apps desconhecidos" para o Chrome (MIUI esconde isso; política do MDM pode bloquear).
3. Alcance público do host para o servidor do Google (resolve em IP público, mas não testei de fora da rede da FEM, nem WAF/firewall que bloqueie o fetcher do Google).
Diagnóstico: `chrome://webapks` no aparelho; DevTools remoto (`chrome://inspect`) → Application → Manifest → "Installability"; `adb logcat | grep -i webapk`.

## 7. Decisão (2026-12-08): app Android nativo em vez de PWA

Decidido com o usuário: **push imediato** e **APK avulso já na primeira entrega** (não só o lançador FEM). PWA/WebAPK sai do caminho principal (continua existindo no core para quem já usa).

### 7.1 Forma

- **Repositório novo `venore-app-android`** (Kotlin, irmão de `venore-docks` e `fem-mdm`), com dois módulos:
  - `shell` (biblioteca Android): `WebActivity` + `PushService` + ponte JS. É a casca reaproveitável.
  - `app-colabora` (aplicação): empacota `shell` com `applicationId` próprio (ex.: `br.edu.fem.colabora`), nome, ícone, URL base `https://colaborador.fem.edu.br` e `start_url` `/ext/colabora/app?origem=app`. Um Portal avulso seria outro módulo de 20 linhas.
- **Lançador FEM** passa a usar o `shell` para `web:portal`/`web:colabora` numa segunda etapa (mudança no `fem-mdm`, fora desta sessão). Se o Colabora avulso estiver instalado no aparelho FEM, o lançador pode simplesmente abri-lo (`br.edu.fem.colabora`) como qualquer app — é o caminho mais curto.
- WebView configurada conforme o §3 (JS, DOM storage, cookies persistentes, file chooser, voltar, links fora do escopo no navegador) e User-Agent com sufixo `VenoreApp/<versão> (<applicationId>)`.

### 7.2 Push imediato

| Aparelho | Canal | Observação |
| --- | --- | --- |
| Com Google Play Services (todo celular pessoal; Redmi global MIUI normalmente tem) | **FCM** | FCM **não exige conta Google logada**, só o GMS instalado — diferente do WebAPK. Entrega em segundos, sem bateria extra, notificação com nome/ícone do Colabora. |
| Sem Play Services | **Conexão própria** (serviço em primeiro plano com SSE para o Venore) | Só se o Redmi não tiver GMS. Custa notificação fixa e bateria; no lançador (device owner) dá para isentar da otimização de bateria. |

**Conferir antes de tudo** (o aparelho não estava conectado no momento da escrita):

```powershell
& C:\dev\android-tools\sdk\platform-tools\adb.exe shell pm list packages com.google.android.gms
```

Se listar `package:com.google.android.gms`, só FCM resolve tudo; o canal SSE fica fora do escopo.

FCM exige um projeto Firebase (gratuito) da FEM; o `google-services.json` vai no APK e a credencial de service account fica só no servidor (env `FCM_SERVICE_ACCOUNT_JSON`).

### 7.3 O que muda no Venore Docks

1. **Context novo `native-push`** (`src/contexts/native-push/`), irmão de `web-push`, mesmo fluxo de camadas:
   - `register-device` (handler → service → store): grava `{ userId, appId, provider: "fcm", token, appVersion, lastSeenAt }`; upsert pelo token.
   - `delete-device`: no logout do app e quando o FCM responder `UNREGISTERED`/`INVALID_ARGUMENT` (poda, como o `web-push` já faz com 404/410).
   - `send-native-push`: FCM HTTP v1 (`projects/<id>/messages:send`, OAuth com a service account; `fetch` puro, sem SDK `firebase-admin` se der). Mensagem **data-only** (`title`, `body`, `url`, `tag`, `source`) para o app montar a notificação com o canal dele.
   - Schema `native_push.devices` + migration via `drizzle-kit generate`.
2. **Rotas** `POST/DELETE /api/native/devices` autenticadas pela **sessão do próprio WebView** (o app lê o cookie no `CookieManager` e chama a rota; ou a página chama via ponte JS `VenoreApp.getPushToken()`). Sem token de dispositivo novo para gerenciar.
3. **`notify()`** (`src/platform/notifications/send-notification.ts`) passa a entregar nos dois canais: `sendPushToActor` (web) **e** `sendNativePushToActor` (nativo), somando `sent/pruned`. O gate `no_vapid` vira "nenhum canal configurado" (VAPID ausente **e** FCM ausente). Nenhum plugin muda — o Colabora já usa `notify`.
4. **Modo app**: com o User-Agent `VenoreApp/`, o core esconde "Instalar app" e o toggle de push web (o push já é nativo); `/instalar/<key>` passa a oferecer o APK.
5. **Distribuição nos aparelhos FEM: pelo lançador** (decisão do usuário). O `fem-mdm` já tem tudo no aparelho: comando `install_app` (`{ url, sha256 }`, URL relativa à central, instalação silenciosa como device owner via `Instalador.java`) e, no menu do PIN, "Atualizar APK" instala o `.apk` mais novo de `Android/data/br.edu.fem.launcher/files`. Falta só na central: servir `colabora.apk` em `/apk/`, um botão para `install_app` (hoje só por `POST /api/devices/:id/commands`) e pôr `br.edu.fem.colabora` em `apps` do perfil no lugar de `web:colabora`. O APK precisa de **assinatura de release fixa** desde a primeira instalação, senão o Android recusa a atualização. Celular pessoal: página `/baixar/<key>` + `GET /api/native/apps/<key>/latest` (`{ versionCode, versionName, url, sha256 }`) para o app avisar atualização. APK hospedado pelo storage do Venore ou release do GitHub; no lançador FEM, pela pasta `apks/` do MDM.
6. **Login**: Credentials e Microsoft Entra funcionam em WebView. **Google bloqueia** (`disallowed_useragent`); se alguém usar Google, o app abre o login numa Custom Tab e volta por App Link — tratar só se for necessário.

### 7.4 Ordem

1. Rodar o `adb` acima (GMS sim/não) e criar o projeto Firebase.
2. **Spike** do APK: `shell` + `app-colabora` com WebView e login, sem push. Instalar no celular pessoal e no Redmi. Critério: login, upload e navegação OK, aparece como app "Colabora" em Configurações → Apps.
3. Core: context `native-push` + rotas + `notify()` em dois canais (testes unitários do service e do handler; integração do `notify` com os dois canais).
4. App: FCM + ponte JS + notificação com canal "Avisos do Colabora" e toque abrindo a `url`.
5. Distribuição (`/baixar`, checagem de versão) e, depois, o lançador FEM usar o app/`shell`.

### 7.5 Fora do escopo / riscos

- Assinatura do APK: chave guardada fora do repositório; perder a chave impede atualizar o app instalado.
- Android 13+ pede permissão de notificação em tempo de execução; o app pede no primeiro login.
- MIUI mata apps em segundo plano agressivamente; FCM de prioridade alta continua chegando, mas vale testar com o aparelho em repouso.
- iOS não está no plano.
