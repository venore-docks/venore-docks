# Changelog

Histórico de mudanças do core do Venore Docks (`venore-docks-1.0.0`, pasta `venore-docks/`).
Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/); versão segue
`package.json#version`, que é o número de release do core em si — **não** confundir com
`CORE_VERSION` (`src/platform/plugin-engine/core-version.ts`, só bump em mudança que quebra
compatibilidade de plugin) nem com o "Version do documento" no cabeçalho de
`docs/venore-docks.md` (revisão da doc, não do código).

Cada entrada linka o(s) branch(es)/instância(s) que já receberam o fix quando isso não é óbvio —
o core evolui em `main`. Desde a entrada "Instâncias sem branch" abaixo, toda instância deste repo
faz deploy de `main` (`VENORE_INSTANCE`, AGENTS.md §8) e recebe o fix no próximo deploy; forks
continuam propagando por merge.

## [Unreleased]

### Fixed
- Instalar plugin em `/admin/plugins` na Vercel falhava com "Can't find meta/_journal.json": a pasta `migrations/` do pacote é lida do disco em runtime e o file tracing não a levava para a função serverless. `next.config.ts` inclui `node_modules/@venore/plugin-*/migrations/**` no trace de `/admin/plugins` (`outputFileTracingIncludes`).

## [0.9.55] - 2026-12-15

### Added
- Caixa de avisos do site: contexto `inbox` (tabela `inbox.notifications`, migração 0061; reversão manual em `docs/migrations-down/0061_inbox.sql`), `notifyInbox()` em `@venore/plugin-sdk/notifications` para qualquer plugin (gates de plugin ativo e silenciado; não é push nem e-mail), avisos repetidos não lidos agrupados por `groupKey`, página `/avisos` (abrir marca como lido e leva ao link, só caminho interno) e o alerta do cabeçalho passa a contar os avisos não lidos, antes dos alertas de plugin. Limpeza diária dos avisos lidos há mais de 90 dias (`inbox.sweep-read`).
- `@venore/plugin-fem-licenciamento` **v0.1.0** (novo, key `licenciamento`), sem instância própria (entra no "vanilla"). Licenciamento de pastores: pré-cadastro do candidato com link do formulário, formulário discursivo editável e versionado preenchido no sistema, devolução para ajuste, entrevista, aprovação ou não aprovação, avisos por push a cada etapa. Schema próprio `licenciamento` (a migration roda ao instalar em `/admin/plugins`).
- `@venore/plugin-fem-patrimonio` **v0.1.0** (novo, MIT, key `patrimonio`), ligado na instância `portal-colaborador`. Equipamentos com etiqueta QR (`/q/<código>`), ficha com histórico de intervenções e estorno; valores só para quem tem `patrimonio.custos.ver`. Schema próprio `patrimonio` (a migration roda ao instalar em `/admin/plugins`).

### Changed
- Bump `@venore/plugin-fem-planner` para **v0.4.1** (a v0.4.0 importava um módulo `server-only` nas contributions e quebrava os testes de integração; exige a caixa de avisos acima): papéis no planner, tarefa ligada a chamado com estado e prazo, plano de atendimento para o solicitante e avisos no site. Migrations 0002 e 0003 do plugin.
- Bump `@venore/plugin-colabora` para **v1.50.0**: integração com o Planner v0.4.0 (Histórico, aviso ao concluir, "Planejado em", plano de atendimento). Migration 0006 do plugin.

## [0.9.54] - 2026-12-09

### Added
- Push nativo para o app Android (venore-app-android): contexto `native-push` (tabela `native_push.devices`, migração 0060), rota `POST/DELETE /api/native/devices` (registro do token FCM pela sessão do WebView) e envio pelo FCM HTTP v1 com mensagem só de dados. `notify()` passa a entregar nos dois canais (Web Push e FCM) e só descarta com `no_channel` quando nenhum está configurado (antes `no_vapid`). Requer `FCM_SERVICE_ACCOUNT_JSON` (service account do Firebase); sem ela o canal nativo fica desligado.

### Fixed
- Bump `@venore/plugin-colabora` para v1.33.6: o número ao lado de cada setor no filtro do Início passa a ser o de chamados em aberto (antes, a quantidade de subsetores). Inclui a v1.33.5: as listas (Início do agente, Atribuídos a mim, Meus chamados, página do agente na Equipe) linkam o chamado pelo número; o Início do gestor não mostra mais a leitura da equipe antiga (cache de até 1 min, descartado pelo webhook do Zammad). Inclui a v1.33.4: o botão "Ativar avisos" do menu lateral saiu do plugin e volta com o core 0.9.54.

## [0.9.53] - 2026-12-08

### Fixed
- Bump `@venore/plugin-colabora` para v1.33.3: o gestor que abre um chamado no próprio setor responde como solicitante (sem o diálogo da resposta; o chamado volta de Aguardando solicitante).

## [0.9.52] - 2026-12-08

### Fixed
- **Build de produção quebrado (Coolify).** Bump `@venore/plugin-colabora` para v1.33.2: o formulário de avisos do admin importava código de servidor no bundle do cliente; o catálogo de avisos agora fica em módulo próprio. Inclui as v1.33.0 (URL do chamado com o número) e v1.33.1.

## [0.9.51] - 2026-12-08

### Fixed
- **PWA: notificação aparecia com o ícone do Chrome.** `badge` do push agora é um PNG monocromático (`public/icons/badge-96.png`, branco sobre transparente), como o Android exige; `SHELL_VERSION` do service worker foi para `v3` para invalidar o cache.

### Changed
- Bump `@venore/plugin-colabora` para v1.32.0 (aba Avisos no admin, aviso de chamado retirado, título do chamado nas notificações).

## [0.9.50] - 2026-12-08

### Added
- **`PushToggle variant="prompt"`**: convite dispensável "Ativar avisos" para o usuário ativar o push no próprio aparelho. Some ao ativar ou dispensar (por aparelho), fica oculto se o navegador bloqueou, e no iPhone fora do app instalado explica como instalar. Disponível a plugins por `sdk/ui`.

## [0.9.49] - 2026-12-08

### Added
- **Notificações push com controle de admin** (`/admin/settings/notifications`): liga/desliga global (padrão desligado), liga/desliga por plugin, aviso de VAPID ausente e botão de teste. Plugins notificam por `notify` de `sdk/notifications`, que aplica os gates (global, plugin ativo, plugin não silenciado, VAPID). `PushToggle` ganhou a prop `enabled`. `sdk/web-push` continua expondo o envio cru (plugins existentes, ex: colabora, migram para `notify`). Sem migration; permissão `settings.manage`.

## [0.9.48] - 2026-12-08

### Changed
- **Página logada sem ida ao banco para usuário, tema e plugins.** Cada página lia `users` três vezes (estado da sessão, status de cadastro, avatar), a configuração do tema (tema ativo, paleta, `theme.config`) e o estado dos plugins/temas instalados. Agora:
  - A ficha do usuário (status, versão de sessão, nome, avatar) é lida uma vez e fica em memória (`contexts/auth/user-session-cache.ts`).
  - Tema e paleta vão pelo cache de settings.
  - O estado das extensões fica em memória (`contexts/extensions/cache.ts`).

  Quem grava limpa na hora nesta instância e as outras descartam em até 5 s: bloquear, remover, aprovar, revogar sessões, trocar senha, nome ou avatar, publicar tema, instalar ou (des)ligar plugin. Bloquear alguém continua cortando o acesso no próximo pedido. Um teste falha se um novo ponto de escrita em `users` esquecer o gatilho. Sem migration.
- O nome vindo do login Microsoft/Google só é regravado quando mudou (antes, a cada login).

### Added
- `docs/cache-components-spike.md`: preparo do teste de adoção do cache nativo do Next (Cache Components).

## [0.9.47] - 2026-12-08

### Added
- **Cache de página para visitante anônimo no self-host (nginx).** Um nginx na frente do app guarda por alguns segundos a home, as categorias e as entradas públicas do CMS e entrega a cópia a quem não tem sessão, sem chamar o Next nem o banco. Quem está logado passa direto. Só é guardado o que o app marca (`X-Accel-Expires`, posto pelo `src/proxy.ts` a partir do que a página registrou em `platform/page-cache`); página de plugin, `/admin`, `/api`, 404, erro e resposta com cookie nunca entram. Desligado por padrão: liga com `VENORE_PAGE_CACHE_SECONDS` mais o serviço `deploy/page-cache/` no Coolify (`docs/self-host/page-cache.md`). Na Vercel nada muda.

### Changed
- **Visualização de entrada contada pelo navegador** (`POST /api/entry-views`, mesmo acumulador em lote de antes) em vez de no render, para contar também a página servida da cópia. Quem não roda JavaScript (robôs) deixa de contar, em todas as instâncias.

## [0.9.46] - 2026-12-07

### Changed
- **Cabeçalho, rodapé e metadados sem ida ao banco a cada página.** A marca do site (nome, logos, favicon, ícone do app, imagem de compartilhamento, texto do rodapé) era lida ~4 vezes por página, cada vez com 7 settings e 2 consultas por mídia escolhida, para todo visitante, logado ou não. Agora é lida uma vez por requisição e fica 60 s em memória (`platform/brand/get-brand-config.ts`). Salvar qualquer setting limpa na hora; as outras instâncias descartam em até 5 s. Marca com mídia restrita não entra no cache. Sem migration.
- A capa de uma entrada é lida uma vez por página (antes, duas: metadados e página).

## [0.9.45] - 2026-12-07

### Fixed
- **Cache de CMS e mídia invalidado em todas as instâncias.** Publicar, editar, arquivar ou agendar uma entrada, mexer em menus, tipos de conteúdo, categorias ou na biblioteca de mídia limpava o cache só da instância que atendeu a escrita; as outras serviam o valor antigo até o TTL (30 s a 5 min). Agora a escrita publica a área em `platform.cache_versions` e cada instância confere, no máximo a cada 5 s, com uma consulta só (`infrastructure/cache/shared-cache.ts`; catálogos em `contexts/cms/cache.ts` e `contexts/media/cache.ts`). Sem migration.

### Added
- **Limite de tamanho no cache em memória** (despejo do menos usado; padrão 5000 entradas, `VENORE_CACHE_MAX_ENTRIES`, 0 desliga) e contadores de acerto/falha/despejo (`getCacheStats`).
- **SDK de plugin:** `registerSharedCacheNamespaces`, `syncSharedCache` e `invalidateSharedCache` para plugins invalidarem o próprio cache em todas as instâncias. `getCache`/`setCache` continuam exportados.
- Revisão do desenho de cache e plano de sites públicos: `docs/cache-redesign.md`, `docs/plano-sites-publicos.md`.

## [0.9.44] - 2026-12-07

### Fixed
- **Botão "Instalar" no Android em `/instalar/<key>`.** O Chrome no Android só instala (e só dispara `beforeinstallprompt`) a partir de uma página dentro do escopo do manifest, e `/instalar/<key>` fica fora do escopo de qualquer app de plugin ("Não é possível instalar o app"). Agora a página redireciona para `<escopo>?instalar=<key>` (ex.: `/ext/colabora/app?instalar=colabora.app`) e o `proxy.ts` reescreve essa URL de volta para a página de instalação: o navegador fica no escopo do app, sem login (a página do app em si não é renderizada). App com escopo `/` (o site) continua instalando direto de `/instalar/site`. O caminho real chega à página pelo header `x-venore-install-path`, gravado só pelo proxy (valor vindo de fora é descartado). Vale para qualquer app instalável.

### Added
- **"Atualizar app" quando o app já está instalado.** O manifest de cada app se declara em `related_applications` (`platform: "webapp"`); a página de instalação pergunta ao Chrome (`navigator.getInstalledRelatedApps()`) e, se o app já estiver no aparelho, troca "Instalar" por "Atualizar app": reinstala o service worker e limpa o cache do navegador. Nome e ícone novos o Chrome aplica ao abrir o app. Sem essa detecção (outros navegadores), o link "Já tem o app instalado? Atualizar" faz o mesmo.

## [0.9.43] - 2026-12-07

### Changed
- **Instalação de app por página própria, sem aviso flutuante.** Nova rota pública `/instalar/<key>` (grupo `(auth)`, sem login) para qualquer app instalável — do core, de um plugin (`contributions.installableApps`) ou cadastrado em `/admin/settings/apps`. Publica o manifest do app da URL, oferece o botão nativo quando o navegador entrega `beforeinstallprompt` e, senão, o passo a passo (Android: menu ⋮; iOS: Compartilhar). App desligado ou inexistente = 404. Instala mesmo quando a página do app exige login (ex.: `/instalar/colabora.app`).
- O convite flutuante de instalação (`src/components/pwa/install-prompt.tsx`) saiu do layout raiz. O admin de apps mostra o link `/instalar/<key>` de cada app ligado. A configuração "aviso de instalação" de `/admin/settings` fica sem efeito.

## [0.9.42] - 2026-12-04

### Fixed
- **Apps instaláveis voltam a ser apps separados** (ex.: Portal e Colabora no mesmo tablet). Três causas:
  - Toda página publicava `/manifest.webmanifest` (id e scope `/`): o arquivo-convenção `src/app/manifest.ts` faz o Next injetar esse `<link rel="manifest">` em toda página, e metadata de arquivo vence o `manifest` que `installable-apps/app-head.ts` declarava. A URL agora é um route handler comum (`src/app/manifest.webmanifest/route.ts`), ainda servido para apps já instalados, e cada página publica só o manifest do app dela (`/api/apps/<key>/manifest`). Teste de regressão em `src/app/manifest-convention.test.ts`.
  - `scope` do manifest de cada app = o caminho do app que contém a página inicial (Colabora: `/ext/colabora/app`; Site inteiro continua `/`), não mais `/` para todos (`manifestScopeFor`). O `id` não muda: quem já instalou continua com o mesmo app. Fora do escopo (ex.: `/login`), o app mostra a barrinha do navegador e volta à janela do app depois.
  - Ícone do app (`/api/apps/<key>/icon`) desenhado com sharp a partir da mídia lida pelo storage, em qualquer tamanho de origem, sem canal alfa. Antes, `next/og` recebia a imagem original buscada pela própria URL do site (limite de 2 MB) e, com o "Ícone do app (PWA)" de 4500×4500, caía no ícone padrão do core.
- `orientation` `portrait` → `any` nos manifests (tablet em paisagem).

## [0.9.37] - 2026-12-01

### Changed
- `@venore/plugin-colabora` v1.22.0 → **v1.23.0** (Portal do Colaborador). Sem migration nova.
  - Dicas de autoatendimento na abertura do chamado, configuradas no Zammad por setor: campo booleano `dica_*` ("… Resolveu?"). Com Sim, o chamado é registrado já resolvido (`resolvido_na_abertura`) e um gatilho do Zammad o encerra; fica fora das contas do gestor. Setor sem campos `dica_*` não muda.

## [0.9.36] - 2026-12-01

### Changed
- `@venore/plugin-colabora` v1.21.0 → **v1.22.0** (Portal do Colaborador). Sem migration nova.
  - Início do gestor e Tempos do setor: o histórico só conta chamados que a pessoa enxerga no Zammad, e "Finalizados" sai do mesmo conjunto de "Entraram". Corrige médias infladas por intervalos órfãos de testes e o "1 × 19".
  - Nova tela Administração › Colabora › Chamados de teste (setores, tags, título "TESTE", exceções por número, "incluir testes nas contas").

### Fixed
- `package-lock.json` resolvia `@venore/plugin-colabora` para a v1.20.0 (`a7f45cb`) mesmo com o `package.json` pedindo a v1.21.0: o deploy seguia sem a aba Planner. Agora resolve a tag v1.22.0 (`16839ec`).

## [0.9.35] - 2026-12-01

### Added
- `@venore/plugin-planner` **v0.1.0** (novo, MIT), ligado na instância `portal-colaborador`. Planners com tarefas por etapa, quadro e cronograma; schema próprio `planner` (a migration roda ao instalar em `/admin/plugins`). Sem item no menu principal: a equipe entra pela aba Planner do Colabora; sem o Colabora, `/planner`.

### Changed
- `@venore/plugin-colabora` v1.20.0 → **v1.21.0** (Portal do Colaborador). Sem migration nova.
  - Com o Planner ativo: aba Planner para a equipe (portal e app) e seção Planner dentro do chamado. Dependência opcional nos dois sentidos (`importActivePluginBarrel`).

## [0.9.34] - 2026-12-01

### Changed
- Convite de instalação em **rota de app** (Apps instaláveis, ex.: Colabora) aparece já na 1ª visita e em toda visita: sem contador de visitas e sem cooldown depois de dispensar (dispensar esconde só até a próxima carga). Só "já instalado" ou aberto como app o esconde. Fora de rota de app, nada mudou (não há convite).

## [0.9.33] - 2026-11-30

### Added
- Notificação push com **ícone próprio**: `WebPushPayload.icon` (mesma origem; o `public/sw.js` ignora outra origem e cai no ícone padrão) e `installableAppIconUrl(key, size)` em `@venore/plugin-sdk/web-push` (ícone do app instalável ligado).
- `PushToggle` ganhou `variant`: `"card"` (padrão, o de antes), `"nav"` (linha no formato de item do menu principal) e `"icon"` (só o sino, para cabeçalho de app).

### Changed
- `@venore/plugin-colabora` v1.19.1 → **v1.20.0** (Portal do Colaborador). **Migration nova** (`colabora.push_state`), aplicada no deploy.
  - **Avisos push**: "Ativar avisos" no pé do menu principal (outlet `rail.bottom`) e sino no cabeçalho do app. Solicitante: mudança de estado e resposta da equipe; responsável: atribuição, resposta do solicitante e nota interna. Ninguém é avisado do que ele mesmo fez.
  - Vem das escritas do portal e do **webhook do Zammad** (`POST /api/colabora/webhook/zammad`, HMAC SHA1 com `COLABORA_WEBHOOK_SECRET`). Exige as chaves VAPID no ambiente; configuração no README do plugin.

## [0.9.32] - 2026-11-30

### Changed
- `@venore/plugin-colabora` v1.19.0 → **v1.19.1** (Portal do Colaborador). Sem migration nova.
  - Carregamento mais claro: barra no topo da página, conteúdo esmaecido e traço na base do link clicado; cliques repetidos ficam bloqueados até a próxima tela (a trava solta sozinha após 10 s).

## [0.9.31] - 2026-11-30

### Changed
- `@venore/plugin-colabora` v1.18.1 → **v1.19.0** (Portal do Colaborador). Sem migration nova.
  - Tempo e prazo ao vivo na tela do chamado (equipe): tempo previsto consumido só em Em andamento (horas úteis), contagem do prazo de entrega, aviso de risco.
  - "Agora no setor" no Início do gestor e na página do agente; Fila e listas com prazo e previsto ao vivo; Fila ordena por "Prazo estourando". Telas do gestor atualizam a cada 60 s.

## [0.9.30] - 2026-11-30

### Changed
- `@venore/plugin-colabora` v1.18.0 → **v1.18.1** (Portal do Colaborador). Sem migration nova.
  - Chamados com a tag `teste` ficam fora dos números e gráficos do Início do gestor e dos Tempos do setor (continuam nas listas).
  - Filtro de setores em uma linha no Início, nos Tempos do setor e na Fila: setores principais com "+N" e subsetores do escolhido numa segunda linha (`?area=` para o setor inteiro).

## [0.9.29] - 2026-11-30

### Changed
- `@venore/plugin-colabora` v1.17.0 → **v1.18.0** (Portal do Colaborador). Sem migration nova.
  - **Início do gestor com gráficos** (shadcn/Recharts): filtros de setor, período (7/30/90 dias) e horas úteis/corridas; números de aguardando decisão, prazo vencido, entraram × finalizados e tempo até finalizar; gráficos de entraram × finalizados, prazos, tempo por etapa (gargalo em destaque) e carga por agente; lista "Precisa de você".
  - **Fila** ganha o filtro de prazo (`?prazo=`).
  - Registro do histórico cobre encerrados dos últimos 90 dias e registros desatualizados; a leitura da equipe no Zammad virou uma só.

## [0.9.28] - 2026-11-30

### Changed
- **O site deixou de ser instalável (PWA) por padrão.** Agora há **apps instaláveis** (`src/platform/installable-apps/`), configurados em **Configurações → Apps instaláveis** (`/admin/settings/apps`, `settings.manage`): o admin escolhe o que vira app e dá nome, nome curto e ícone a cada um.
  - Candidatos: **Site inteiro** (core, desligado por padrão), apps que os plugins declaram em `contributions.ts` (`installableApps`, novo no SDK; o Colabora declara `/ext/colabora/app`, ligado por padrão) e **qualquer caminho público** cadastrado à mão (ex.: `/academy`).
  - Só as páginas de um app ligado têm `<link rel="manifest">` (`/api/apps/<key>/manifest`), `apple-mobile-web-app-capable` e ícone do iOS; prefixo mais longo vence. O ícone é desenhado em PNG 180/192/512 (e maskable) por `/api/apps/<key>/icon` a partir do ícone do app → "Ícone do app (PWA)" da identidade do site → favicon (gerador portado do Colabora).
  - O convite de instalação (`platform.pwa_install`) só aparece dentro de um app ligado; dispensar/instalar vale por app (o app "site" mantém as chaves antigas do `localStorage`).
  - `/manifest.webmanifest` continua servido, mas nenhuma página o publica (apps do portal já instalados e o Colabora ≤ v1.16 ainda o leem). Service worker, push e `/offline` não mudam.
- `@venore/plugin-colabora` v1.16.1 → **v1.17.0**: nome e ícone do app no celular passam para Apps instaláveis.

### Added
- `npm run media:migrate-to-filesystem` (`scripts/migrate-media-to-filesystem.mjs`): migra a mídia de uma instância do driver `vercel-blob` para `filesystem` — copia assets e variantes de todos os Blob stores que o banco referencia, com sidecar `.meta.json`, e regrava `media.assets.url` numa transação só quando nada falta. Idempotente, com simulação por padrão.
- `docs/self-host/coolify.md`: como rodar uma instância fora da Vercel (Coolify), com Postgres e mídia no próprio servidor.

## [0.9.27] - 2026-11-30

### Changed
- `@venore/plugin-colabora` v1.15.0 → **v1.16.1** (Portal do Colaborador). Sem migration nova (usa as tabelas `colabora.ticket_events`/`ticket_intervals` da v1.13.0).
  - **Cronômetro de cada etapa registrado** no banco do Colabora (tempo corrido e útil), a partir do histórico do Zammad, a cada leitura da equipe e pelo botão "Atualizar registros".
  - **Tempos do setor** (gestor/admin, `/colabora/tempos`): tempo por etapa, chamados parados há mais tempo e trabalho por responsável, com filtros de setor, período e horas úteis/corridas.
  - **"Ver como" com modo "Agir como"** (permissão `colabora.act-as`): ações no Zammad em nome da pessoa, só em chamados com a tag `teste`, com auditoria (`colabora.act-as.*`) e nota interna. `COLABORA_ACT_AS_ALLOW_REAL=1` libera chamados reais.

## [0.9.26] - 2026-11-30

### Changed
- `@venore/plugin-colabora` v1.14.0 → **v1.15.0** (Portal do Colaborador). Sem migration nova.
  - **O papel é do chamado, não da conta**: quem abriu o chamado e não é o responsável é solicitante nele (admin, gestor de outro setor ou agente), sem painel de equipe; só acompanha e, em Concluído, aprova, pede ajustes ou rejeita.
  - **Prioridade e "Mudar estado manualmente" só do gestor/admin**, na tela e no servidor (tempo previsto e prazo já eram).
  - **Cronômetro por etapa** (tempo corrido, do histórico do Zammad): gestor vê todas as etapas e o total, responsável só as do trabalho dele, solicitante nenhuma.
  - Aviso de prazo vencido; ícones do Próximo passo pelo destino da ação (Pausar deixa de herdar a lupa).

## [0.9.25] - 2026-11-27

### Changed
- `@venore/plugin-colabora` v1.13.0 → **v1.14.0** (Portal do Colaborador). Sem migration nova.
  - **Novo estado "Aguardando solicitante"** (id 12 do Zammad): botão "Aguardar solicitante" e "Enviar e aguardar resposta" no chamado, etapa própria na Fila, contagem à parte na Equipe e no Início, e o chamado aparece para o solicitante em "Aguardando você" com a pergunta da equipe. Estado que o Colabora não reconhece vai para "Outros estados".
  - **Fila**: navegação por etapa em gaveta no celular e coluna lateral a partir do tablet, em grupos.
  - **Correções**: "Autorizar e atribuir" no primeiro clique; "Ver como" refaz a tela ao trocar de pessoa; "Solicitante respondeu" ignora a mensagem de abertura; contagens do Início, da Equipe e da Fila com uma regra só; abas de "Meus chamados" sem repetição; formulário de abertura com o assunto dentro do card do setor, campo de e-mail validado, ajuda por setor e mensagens de erro que somem.
  - Os campos `acesso_nome` e `acesso_email` do Zammad ainda não têm regras (aparecem em todos os setores): a configuração é do Zammad.

## [0.9.24] - 2026-11-27

### Changed
- `@venore/plugin-colabora` v1.10.1 → **v1.13.0** (Portal do Colaborador; reúne v1.11.0, v1.12.0 e v1.13.0). **Tem migration**: cria o schema `colabora` (`ticket_events`, `ticket_intervals`, `plugin_notes`), aplicada no `prebuild` (`db:migrate:plugins`); o plugin passa a declarar `drizzle-orm` como peer, que o core já tem.
  - **Campos condicionais** (correção): o assistente "Abrir chamado" reavalia os Core Workflows a cada resposta. "Ferramenta do portal" (Sistema afetado = Portal do Colaborador) e "Telas afetadas" (= Broadcast e TVs) passam a ser perguntadas, na mesma tela do campo que as libera; o servidor refaz a avaliação antes de criar o chamado (antes o Zammad recusava com 422). Vale também para o chamado filho. A "Prioridade sugerida" passa a ser perguntada (o Zammad a exige do cliente).
  - **Em pausa**: Pausar (pede o motivo) e Retomar, para o responsável e o gestor; aba e contador na Fila. Um agente tem um chamado Em andamento por vez: iniciar outro pausa o atual (urgência), com a anotação "Interrompido por #N".
  - **Tempo previsto e prazo de entrega**: o plugin avalia o que a mudança de estado exige no Zammad e, sem valor definido, preenche 1 dia útil. O prazo aparece para todos; o tempo previsto, só para a equipe.

## [0.9.23] - 2026-11-26

### Changed
- `@venore/plugin-colabora` v1.10.0 → **v1.10.1** (Portal do Colaborador): o "Voltar" do chamado filho leva ao chamado pai (e, numa cadeia de filhos, passo a passo até o chamado raiz), em vez de ir sempre para a lista. Sem migration.

## [0.9.22] - 2026-11-26

### Changed
- `@venore/plugin-colabora` v1.9.1 → **v1.10.0** (Portal do Colaborador): a Fila abre em "Em aberto", com todos os chamados abertos agrupados por etapa (subtítulo e cor por etapa); só Finalizado encerra de verdade (Não autorizado e Concluído contam como em aberto, e o cabeçalho do chamado mostra o cadeado no que encerra); a leitura da equipe (fila e cada agente) fica em memória por 20 s e é compartilhada por Fila, Início do gestor e Equipe, então trocar de aba ou filtro não volta ao Zammad. Variável opcional `COLABORA_QUEUE_CACHE_SECONDS` (padrão 20; 0 desliga). Sem migration.

## [0.9.21] - 2026-11-26

### Changed
- `@venore/plugin-colabora` v1.9.0 → **v1.9.1** (Portal do Colaborador): desempenho — a pessoa logada deixa de ser buscada no Zammad 2–3 vezes por página, e a Fila só lê solicitante e tags das linhas da aba aberta (25 por vez, com "Mostrar mais"); abas, filtros e menu mostram que estão carregando, e os botões de ação ficam ocupados até a tela atualizar (sem clique duplicado). `COLABORA_TIMING=1` registra o tempo de cada chamada ao Zammad. Sem migration.

## [0.9.20] - 2026-11-26

### Changed
- `@venore/plugin-colabora` v1.8.0 → **v1.9.0** (Portal do Colaborador): estado **Atribuído** entre Autorizado e Em andamento (atribuir leva a Atribuído; o agente inicia o atendimento); a **Fila** ganha uma aba por estado, incluindo Atribuído, Em andamento, Concluído e Finalizado; **histórico do chamado** (estado, responsável, setor, prioridade, tempo previsto, com data, hora e autor) na visão da equipe. O Zammad precisa do estado Atribuído e do gatilho de atribuição ajustado (docs do plugin). Sem migration.

## [0.9.19] - 2026-11-25

### Changed
- `@venore/plugin-colabora` v1.7.0 → **v1.8.0** (Portal do Colaborador): o chamado filho traz os campos customizados do setor de destino, lidos do Zammad (esquema + Core Workflows) e já preenchidos com os valores do pai (ex.: Local de uso); o servidor remonta e valida o formulário e inclui o resumo das respostas no artigo. Resolve o erro "Missing required value for field 'local_fisico'". "Pedir a outro setor" lista só setores sem subgrupos. Sem migration.

## [0.9.18] - 2026-11-24

### Changed
- `@venore/plugin-colabora` v1.6.0 → **v1.7.0** (Portal do Colaborador): setor com subgrupos (Tecnologia, Recursos Humanos) exige escolher o assunto — sai o "Outro assunto", "Continuar" fica bloqueado até escolher e o servidor recusa chamado enviado direto ao setor-pai; o atalho `?setor=<pai>` da Home abre a escolha do assunto. Manutenção e Marketing seguem sem subgrupo. Sem migration.

## [0.9.17] - 2026-11-19

### Changed
- `@venore/plugin-colabora` v1.5.2 → **v1.6.0** (Portal do Colaborador): chamados filhos — gestor ou agente cria uma subtarefa no próprio setor (já autorizada, com responsável) ou um pedido a outro setor (entra em Novo); o solicitante do filho é quem o criou e o chamado pai só pode ser concluído com todos os filhos finalizados. Sem migration.

## [0.9.16] - 2026-11-19

### Fixed
- `@venore/plugin-colabora` v1.5.1 → **v1.5.2** (Portal do Colaborador): botão "Abrir chamado" volta ao Início da equipe (gestor/agente) e à tela do chamado. Sem migration.

## [0.9.15] - 2026-11-19

### Fixed
- `@venore/plugin-colabora` v1.5.0 → **v1.5.1** (Portal do Colaborador): chamado aberto por um gestor ou agente no próprio setor nasce em "Novo" (antes o Zammad tratava a abertura como resposta de agente e pulava para "Em andamento" sem responsável). Sem migration.

## [0.9.14] - 2026-11-19

### Changed
- `@venore/plugin-colabora` v1.4.0 → **v1.5.0** (Portal do Colaborador): tempo previsto do chamado (campo `tempo_previsto` do Zammad; todos veem, só o administrador do setor edita), gestor comenta nos chamados dos seus agentes (resposta ou nota interna), bloco de atendimento sem "Mais opções" e tags discretas nas linhas da fila. Sem migration.

## [0.9.13] - 2026-11-18

### Added
- `.claude/rules/ui-design.md`: regra de design "telas que guiam" para plugins e temas (cor só para o que pede ação, uma ação principal por bloco, secundário recolhido, um nível de caixa, checklist final).

### Changed
- `@venore/plugin-colabora` v1.3.3 → **v1.4.0** (Portal do Colaborador): redesenho pela regra acima — selo de estado neutro, barra de etapas fina com "Etapa N de M", decisão do solicitante com dois botões e o resto como links, "Mais opções" recolhido no atendimento, listas com divisórias, painel do gestor com três números e uma ação por linha na fila. Sem migration.
- `@venore/theme-aurora` v0.2.3 → **v0.2.4**: contraste do modo claro (cartão, borda, `text-muted-foreground` e `text-warning` acima do AA) e `destructive` mais legível no escuro. Sem migration.

## [0.9.12] - 2026-11-17

### Changed
- `@venore/plugin-colabora` v1.3.2 → **v1.3.3** (Portal do Colaborador): botões dos cards da fila com metade do tamanho (20 px, texto 11 px, sem ícone). Sem migration.

## [0.9.11] - 2026-11-17

### Changed
- `@venore/plugin-colabora` v1.3.1 → **v1.3.2** (Portal do Colaborador): botões dos cards da fila menores (24 px), cantos quase retos e fundo semântico translúcido. Sem migration.

## [0.9.10] - 2026-11-17

### Changed
- `@venore/plugin-colabora` v1.3.0 → **v1.3.1** (Portal do Colaborador): botões da fila discretos (contorno, sem fundo cheio), ordem Atribuir/Autorizar/Não autorizar sem "Continuar análise"; cantos um degrau mais retos no plugin. Sem migration.

## [0.9.9] - 2026-11-17

### Changed
- `@venore/plugin-colabora` v1.2.3 → **v1.3.0** (Portal do Colaborador): no desktop, as propriedades do chamado (estado, etapas, decisão, alocação, atendimento) vão para a barra contextual e a coluna principal fica só com a conversa; card da fila compacto em uma linha, com "Atribuir" confirmando em diálogo. Sem migration.

## [0.9.8] - 2026-11-17

### Fixed
- `@venore/plugin-colabora` v1.2.2 → **v1.2.3** (Portal do Colaborador): gestor ou agente que abriu o próprio chamado agora vê os botões de decisão (Aprovar, Pedir ajustes, Rejeitar, Reenviar). Sem migration.

## [0.9.7] - 2026-11-17

### Changed
- `@venore/plugin-colabora` v1.2.1 → **v1.2.2** (Portal do Colaborador): tags no detalhe do chamado (só para a equipe) e em "Atribuídos a mim"; filtro por tag na fila do gestor. Sem migration.

## [0.9.6] - 2026-11-17

### Changed
- `@venore/plugin-colabora` v1.2.0 → **v1.2.1** (Portal do Colaborador): tags do Zammad visíveis nos cards da fila do gestor (Rejeitado, Ajustes, Não resolvido, Não autorizado, Reenviado com cor semântica; demais em neutro). Sem migration.

## [0.9.5] - 2026-11-17

### Changed
- `@venore/plugin-colabora` v1.1.0 → **v1.2.0** (Portal do Colaborador): fila do gestor por etapa (Novo, Em análise, Reavaliação, Autorizado, Não autorizado, Atribuídos), diálogo "Analisar" com o resumo do pedido e as decisões (manter em análise, autorizar, não autorizar, autorizar e atribuir), layout de uma coluna e moldura do Colabora alinhada ao breadcrumb. Sem migration.

## [0.9.4] - 2026-11-17

### Added
- **Paleta personalizada edita sucesso e perigo** (`src/app/(platform)/admin/themes/_components/palette-draft.ts`): o painel de `/admin/themes/customize` ganha "Sucesso"/"Texto sobre sucesso" (`success`, `success-foreground`) e "Perigo"/"Texto sobre perigo" (`destructive`, `destructive-foreground`), ao lado de "Alerta". `success-soft`/`-border` seguem derivados via color-mix no theme.css. Sem token novo no vocabulário: todos já existiam em todo tema (Aurora inclusive).

### Changed
- `@venore/plugin-colabora` v1.0.4 → **v1.1.0** (Portal do Colaborador): fluxo de atendimento da FEM (Novo → Em análise → Autorizado → Em andamento → Concluído → Finalizado; Não autorizado → Reavaliação) com botões de decisão coloridos por tokens semânticos (aprovar, pedir ajustes, problema não resolvido, rejeitar, reenviar; autorizar/não autorizar/concluir para a equipe), audiência dos setores lida dos Core Workflows do Zammad e gestor reconhecido pela função "<Setor> - Administrador". Configuração do Zammad documentada no plugin (`docs/zammad-fem.md`). Sem migration.

## [0.9.3] - 2026-11-13

### Fixed
- **PNG pesado de baixa resolução passava intacto no upload** (`src/contexts/media/image-original.ts`): o PNG só era reduzido acima de 1920px de largura. Agora, acima de ~200 KB, é quantizado em paleta (continua PNG, preserva transparência); se for opaco e ainda não couber, vira JPEG (foto salva como PNG) e o nome troca para `.jpg`. Só substitui quando fica menor; PNG já ≤1920px e ≤200 KB fica intacto. Assets já existentes não são reprocessados.

## [0.9.2] - 2026-11-13

### Changed
- **Original da foto reduzido de verdade no upload** (`src/contexts/media/image-original.ts`). A largura máxima do original cai de 2560px para **1920px** (a maior variante exibida) e todo JPEG/WebP passa a ser reencodado com qualidade adaptativa (78 → 48) até caber em ~**200 KB** — antes só reencodava acima de 3 MB, a qualidade 85 e 2560px, e fotos de 4 MB ainda ficavam com 1–2 MB. Foto já em ≤1920px e ≤200 KB fica intacta; só substitui quando o resultado é menor. PNG segue só reduzido em largura (agora 1920px), sem perda. Valem os mesmos caminhos de 0.9.0 (buffered e direto ao Blob); assets já existentes não são reprocessados.

## [0.9.1] - 2026-11-13

### Changed
- `@venore/plugin-photo-gallery` v2.0.0 → **v2.1.0** (Portal do Colaborador): bloco novo `photo-gallery.album` ("Galeria de fotos — Fotos de uma galeria"), que mostra as fotos de uma galeria publicada (pelo slug) dentro de uma página/notícia, com o mesmo lightbox de `/galerias/<slug>`. Sem migration.

## [0.9.0] - 2026-11-13

### Added
- **Foto HEIC/HEIF (iPhone) no MMS.** `image/heic` e `image/heif` entram em `MEDIA_ALLOWED_TYPES` (com conferência de bytes em `content-sniffing.ts`, marcas `ftyp heic/heix/mif1/...`) e viram JPEG no upload — fora do Safari nenhum navegador abre HEIC. Decodificação pelo `heic-decode` (libheif em WASM, sem binário nativo; o `sharp` pré-compilado não lê HEVC), em `serverExternalPackages`. Acima de 100 MP não decodifica e o arquivo fica como veio. No navegador, `.heic` com `file.type` vazio (Chrome/Edge no Windows) tem o tipo deduzido pela extensão (`src/lib/resolve-upload-content-type.ts`).
- **Original da foto reduzido no upload** (`src/contexts/media/image-original.ts`). JPEG/WebP mais largos que 2560px ou com mais de 3 MB são reencodados no mesmo formato (qualidade 85, orientação EXIF aplicada, metadados — inclusive GPS — descartados); PNG só é reduzido acima de 2560px, sem perda. Só substitui quando fica menor. Upload server-buffered (admin, picker, categoria reservada de plugin) ajusta antes de gravar; upload direto ao Blob ajusta logo depois do registro, regravando na mesma key (`features/assets/normalize-asset-original`), e as variantes reaproveitam os mesmos bytes. Assets já existentes não são reprocessados.
- **Biblioteca de mídia reorganizada** (`/admin/media`). Barra lateral de categorias com contagem (no mobile, faixa de pílulas rolável), filtros na URL (`?q=&kind=&visibility=&sort=&view=` — busca por nome, tipo imagem/vídeo/áudio/documento, visibilidade, ordenação, grade/lista), paginação sem `COUNT` e menu "⋯" por arquivo (mover de categoria, copiar link). O upload já pode escolher a categoria. `listMediaAssets` ganha `search`/`kind`/`visibility`/`sort`, e a nova `getMediaLibraryStats` faz as contagens num `GROUP BY` só (`features/assets/get-media-library-stats`, `shared/asset-list-filters.ts`). Arquivo "restricted" continua fora da biblioteca geral para quem não é superadmin nem dono.
- **SDK de plugin: envio em lote pro MMS e lightbox de galeria.** `@venore/plugin-sdk/ui` passa a exportar `uploadFileToMediaLibrary(file)` (`src/components/media-library-upload.ts` — o mesmo fluxo do "Enviar agora" do `MediaPickerField`, que agora o usa: buffered até 4 MB, ticket + upload direto acima, um arquivo por chamada) e o `GalleryLightboxClient`/`MuralCardContent`/`MURAL_CARD_CLASSES`/`PLAIN_CARD_CLASSES` do bloco `core.layout.gallery`. Aditivo, sem mudança de `CORE_VERSION`. Primeiro consumidor: `@venore/plugin-photo-gallery` v2.

### Changed
- Teto de upload de PNG/JPEG/WebP sobe de 8 MB para 20 MB (HEIC/HEIF também 20 MB; GIF segue em 8 MB). Virou proteção de memória, não regra de qualidade: o original é reduzido e a página baixa as variantes.
- `@venore/plugin-photo-gallery` v1.0.0 → **v2.0.0** (Portal do Colaborador): upload pelo MMS, capa/ordem/legenda/lightbox, fim do `next/image` com URL do Blob. Migration aditiva `0001_cover_event_date`, aplicada no deploy (`db:migrate:plugins`).
- Instância `portal-colaborador`: só o tema `aurora` e sem o plugin `calendar` (o portal usa `calendarios`).

## [0.8.0] - 2026-11-13

### Added
- **Fixar no topo.** Nova coluna `cms.entries.pinned_at` (migration `0059_entry_pinned_at`, só `ADD COLUMN` nullable). Checkbox "Fixar no topo" no editor da entry (`/admin/cms/entries/[id]`); o action só manda a mudança quando a caixa muda, e numa entry no ar fixar/desfixar exige permissão de publicar (igual ao agendamento de arquivamento). `list-entries` ordena `pinned_at desc nulls last` antes de `published_at`, então fixadas abrem o feed da home (`core.content.entry-feed`) e a listagem da categoria, com selo "Fixado" no card. `ThemeEntryView.pinned` (opcional, aditivo). Exportação/importação de site carregam `pinned`.
- **Capa que não corta arte de Instagram.** `CoverImage` (`src/components/cover-image.tsx`): capa com proporção abaixo de 1.3 (post 4:5, quadrado, story 9:16) aparece inteira (`object-contain`) sobre uma cópia desfocada dela mesma; foto horizontal segue em `object-cover`. Usada no card do feed e no card da listagem de categoria.
- `getMediaAssetImages` (contexts/media): igual a `getMediaAssetUrls`, mas devolve também largura/altura do original.

### Changed
- Feed e listagem de categoria pedem a capa com `displayWidth` 480 — o card baixa a variante WebP de 960px em vez do original.

## [0.7.10] - 2026-11-12

### Added
- **Largura da coluna de conteúdo por tema.** `ContentFrame` e `Breadcrumbs` do kit usam `max-w-(--page-width-contained,var(--container-6xl))`: sem o token o visual é idêntico (6xl); um tema define `--page-width-contained` no `theme.css` pra alargar. Snapshots de paridade do `venore-slime` atualizados. Aurora 0.2.3 define 90rem (monitor 1920 sobrava ~270px de margem).

## [0.7.9] - 2026-11-12

### Fixed
- Botão do Card ficava transparente com texto escuro no modo escuro: a variante `outline` do Button traz `dark:bg-input/30`, que vencia o fundo do tom. Agora usa `default` e as cores do tom por cima.

## [0.7.8] - 2026-11-12

### Changed
- Botão do card "Igual à barra lateral" usa o fundo `primary` (texto `primary-foreground`).

## [0.7.7] - 2026-11-12

### Changed
- **Seção sem padding empilhado.** `core.layout.section` passa a ter `paddingX`/`paddingY` padrão `none` (renderer e `defaultData`): o `ContentFrame` do kit já aplica o padding da página, e o `md` da seção somava por cima (64px laterais e 96px verticais no desktop). Seções já salvas mantêm o valor gravado.
- **Aurora 0.2.2:** footer em `max-w-6xl` (alinhado ao conteúdo) e faixa do sitemap mais compacta.

## [0.7.6] - 2026-11-12

### Added
- **Card "Igual à barra lateral".** Novo tom em `core.content.card` (`tone: "sidebar"`): mesmo degradê (`--sidebar-bg`), texto (`--sidebar-foreground`) e contorno (`--sidebar-border`) da barra lateral do tema, com fallback para `--region-rail-*`/primary em temas que não os declaram.

## [0.7.5] - 2026-11-12

### Changed
- **Carrossel:** o próximo slide aparece pela metade (basis < 100%) e as setas ficam maiores, na cor primária do tema, escondendo-se nas pontas.
- **Card:** botão em pílula com seta e cores invertidas sobre o card colorido.

### Fixed
- Seta do carrossel "pulava" ao clicar (`active:translate-y-px` do Button vs `-translate-y-1/2` de centralização).

## [0.7.4] - 2026-11-12

### Fixed
- **Carrossel com indicadores derrubava a página** (`useCarousel must be used within a <Carousel />`): `CarouselDots` estava fora do `<Carousel>` em `carousel-block-client.tsx`. Agora fica dentro.

## [0.7.3] - 2026-11-12

### Added
- **Carrossel de cards.** `core.layout.carousel` aceita blocos Card além de Imagem e ganha "Slides visíveis (desktop)" (1–4; mobile sempre 1, tablet 2).
- **Card colorido.** `core.content.card` ganha "Cor do card" (`tone`: primária, secundária, destaque, laranja, verde, vermelha) em cor chapada com tokens do tema; botão claro sobre o fundo cheio.

### Fixed
- Botão do Card fica sempre no rodapé (`mt-auto`) e cards do carrossel esticam à altura do mais alto, mesmo com descrições de tamanhos diferentes.

## [0.7.2] - 2026-11-11

### Added
- **Bloco Aviso com botão opcional.** `core.content.alert` ganha `href` + `buttonLabel`; o botão renderiza dentro do card, com a identidade (borda/fundo/texto) da variante do aviso.

## [0.7.1] - 2026-11-11

### Added
- **Paleta personalizada edita a cor de alerta.** Em `/admin/themes/customize` → Paleta →
  "Personalizada", novos campos **Alerta** (`warning`) e **Texto sobre alerta**
  (`warning-foreground`), nos modos claro e escuro. `--warning-soft`/`--warning-border` seguem
  derivados de `--warning` pelo `color-mix` do tema (ex.: fundo do card "A equipe respondeu" do
  plugin de chamados). A semente de marca continua sem gerar cor semântica.

### Fixed
- **Lista aberta dos `<select>` nativos ficava branca no modo escuro.** `globals.css` passa a
  declarar `color-scheme` (`light`/`dark` conforme a classe `.dark` do `<html>`) e as `<option>`
  usam `--popover`/`--popover-foreground`.

**Ao atualizar uma instância:** nada obrigatório.

## [0.7.0] - 2026-11-11

**Ao atualizar uma instância:** nada obrigatório. Opcional: escolher o papel padrão de novas
contas em `/admin/settings` (sem escolha, continua valendo `RBAC_DEFAULT_REGISTRATION_ROLE_KEY` ou
`member`) e criar um menu de location "Cabeçalho (header)" em `/admin/cms/menus`. Depois do
deploy, clicar em **"Otimizar imagens antigas"** em `/admin/media` pra gerar as cópias
redimensionadas das imagens já enviadas (migration `0053` roda sozinha no build). A migration
`0054` (`themes.theme_config_revisions`, rascunho/histórico de tema) também roda no build; sem ela
o site renderiza normal e só o rascunho/histórico ficam indisponíveis. A config de tema atual é
convertida sozinha (lida das chaves 7.x) até a primeira publicação. As migrations `0055` (coluna
de mídia restrita perdida) e `0056` (schema `speech`) também rodam no build; a leitura em voz alta
nasce desligada — para usar de graça: `SPEECH_DRIVER=worker` no projeto e ligar em
**Editorial → Áudios** (`/admin/speech`; `docs/speech/leitura-em-voz-alta.md`). As migrations
`0057`/`0058` (origem de cada scope, andamento da faixa e sinal de vida do worker) também rodam no
build. Recomendado no modo worker: `SPEECH_WORKER_GITHUB_TOKEN` (o app chama o worker na hora).


### Economia de tokens nas sessões do Claude

- `AGENTS.md` cai de 36 KB para ~18 KB: §1.1 (rotas de plugin), §3 (CSS/tokens) e §8 (instâncias)
  viram regras com `paths:` em `.claude/rules/`, carregadas só quando um arquivo da área é lido ou
  editado; §7 vai para `docs/known-gaps.md`, sem os itens já resolvidos. A numeração das seções
  continua, para as referências "AGENTS.md §N" no código seguirem válidas.
- Nova §9 do `AGENTS.md`: uma sessão por tarefa, effort pela tarefa, bump fora de sessão longa,
  higiene de saída de ferramentas.
- `.claude/settings.json` compacta o contexto em 200 mil tokens; subagentes `explorador` (haiku) e
  `leitor-de-ci` (sonnet); skills `bump-plugin` e `passagem-de-sessao` (`docs/sessoes/`).
- `src/test-support/claude-config.test.ts`: orçamento de 20 KB para o `AGENTS.md` e validação do
  frontmatter de regras, skills e subagentes.

### Added

- **Site só para logados** (`/admin/settings` → "Acesso ao site", setting `platform.members_only`): ligado, quem não tem sessão vai direto para `/login?callbackUrl=<página>` e volta depois de entrar. `/login`, `/api/*` e `/ext/*` continuam abertos; outros caminhos públicos (ex.: `/calendarios`) entram na lista "Caminhos que continuam abertos". Desligado por padrão; sem migration.
- **Galeria em modo "mural" com lightbox** (`core.layout.gallery`, campos novos e opcionais
  `variant: "grid" | "mural"`, `lightbox`, `aspect: "auto" | "10-9" | "4-3" | "1-1"`; galerias antigas
  não mudam). O mural renderiza cartões com borda, `shadow-panel`, elevação no hover (sem
  `prefers-reduced-motion`), imagem `loading="lazy"` e grade mobile-first (2 colunas → 3 → `columns`,
  até 4). As URLs vêm em lote (`getMediaAssetUrls`: a variante pequena pro cartão e o original pro
  lightbox) em vez de um `getMediaAsset` por imagem. Com `lightbox: true` o clique abre um Dialog com
  a imagem grande, legenda (`alt`), contador, anterior/próximo, setas ← →, swipe e Esc; o foco volta
  ao cartão (`gallery-lightbox-client.tsx`, `gallery-mural-card.tsx`, `gallery-layout.ts`).
- **Abas com muitas opções**: a lista de abas rola na horizontal (com snap) em vez de quebrar, a aba
  ativa ganha o fundo `primary`, e `core.layout.tabs-item` aceita o campo opcional `badge` (contador
  ao lado do rótulo, ex.: "25"). A área de conteúdo de uma aba passa a aceitar a galeria.
- **Bloco `core.content.entry-feed` ("Publicações recentes")**: lista dinâmica das últimas N entries
  de uma categoria (campos: `title`, `categorySlug` — default `noticias` —, `limit` de 1 a 12 —
  default 3 — e `viewAllLabel`, o link opcional para a rota da categoria). Respeita a visibilidade
  por entry (visitante sem sessão só vê `public`) e só publicadas; o card aparece sozinho quando a
  entry é publicada. Cartão inteiro clicável, sem botão "Ler": capa 16/10 com zoom leve e gradiente
  por token, categoria em badge, data, título e resumo em 2 linhas, seta que desliza no hover; com
  exatamente 3 publicações o primeiro card vira destaque (2×2 no desktop). Só tokens shadcn,
  mobile-first, animações desligadas com `motion-reduce`. Código em
  `platform/page-builder/entry-feed/`.

- **Plugin Listas de materiais no `portal-colaborador`** (`@venore/plugin-listas-materiais`):
  listas de material escolar por segmento e ano, com fluxo coordenação → direção → marketing e PDF
  final (capas + seções geradas) feito no servidor com Chromium headless. Depois do deploy:
  instalar em `/admin/plugins` marcando "Popular com dados de exemplo" (traz as listas de 2026) e
  criar os papéis Coordenação/Direção/Marketing em `/admin/rbac` (README do plugin).
- **Painel de áudios e produção visível** (`/admin/speech`, Editorial → **Áudios**): a
  configuração da leitura em voz alta sai de `/admin/settings` e ganha a fila — uma linha por
  conteúdo com título e link do editor (`source` no `syncSpeechAudio`), barra de produção com as
  faixas prontas e o percentual da faixa em geração, falhas com o último erro e "Tentar de novo",
  e o que o worker está fazendo (preparando as vozes, gerando, parado, sem sinal) mais a execução
  recente no GitHub. Atualiza sozinho enquanto há fila. A mesma barra aparece na edição da entry
  e da obra do `novels` 0.5.0. O worker gera uma faixa por vez, em trechos, informando percentual
  e fase (`/api/speech/worker/clips/<id>/progress`, `/api/speech/worker/heartbeat`). Com
  `SPEECH_WORKER_GITHUB_TOKEN` o app dispara o worker (`workflow_dispatch`) assim que algo entra
  na fila e mostra **"Gerar agora"** — o `schedule` do GitHub atrasa horas. Salvar/publicar uma
  entry já enfileira o áudio (antes só no cron). `cron.yml` e o worker falham com erro quando o
  secret `CRON_TARGETS` não é JSON válido (antes passavam em silêncio). SDK:
  `getSpeechProgress`, `getSpeechWorkerActivity`; `CORE_VERSION` 2.2.0.
  Leitura mais fluida no worker: trechos que terminam em fim de frase (sem cortar a entonação
  nem perder palavras no limite de fonemas da Kokoro), pausas fixas entre frases e parágrafos,
  bordas aparadas, volume igualado, fala pt-BR a 0,95, MP3 a 48 kbps, travessão de diálogo e
  aspas fora do texto lido. **"Gerar de novo"** por conteúdo no painel refaz o áudio com a voz e
  o worker atuais.
  Áudio do `novels` (0.6.0) por ação explícita: salvar, publicar ou editar cenas não gera nem
  refaz áudio; o bloco Áudio da obra mostra faixas em dia, desatualizadas (o áudio antigo continua
  tocando) e faltando, com **Gerar o que falta**, **Gerar tudo de novo** e **Apagar áudio**. SDK:
  `getSpeechState`, `regenerate` no `syncSpeechAudio`; `CORE_VERSION` 2.3.0.

- **Leitura em voz alta** (`contexts/speech`, `docs/speech/leitura-em-voz-alta.md`): o áudio de
  cada texto que o autor escolheu (opção "Gerar áudio" na edição da entry e da obra do `novels`,
  desligada por padrão) é gerado uma vez depois de publicado e guardado como MP3 público na mídia;
  ouvir não gera de novo. Provedor por `SPEECH_DRIVER`: **`worker`** (grátis — `.github/workflows/speech-worker.yml`
  gera com os modelos abertos Kokoro e Piper no GitHub Actions e devolve por `/api/speech/worker`,
  autenticado com `CRON_SECRET`) ou `google` (Google Cloud TTS, Chirp 3 HD). Entries públicas do
  CMS ganham o player "Ouvir este texto" (reconciliação pelo job `speech.sync-cms-entries`); plugins
  usam `@venore/plugin-sdk/speech` (`syncSpeechAudio`, `getSpeechAudio`) — o `novels` 0.4.0 lê cada
  cena. Fila com reserva atômica (duas sínteses nunca pegam a mesma faixa), **teto mensal de
  caracteres** checado antes de cada síntese, texto igual não gera de novo e texto trocado apaga o
  MP3 antigo na hora. `/admin/settings` liga/desliga, escolhe a voz e o teto e mostra o uso do mês.
  `CORE_VERSION` vai a 2.1.0 (SDK novo; faixas `>=2.0.0` continuam valendo).

- **Instâncias sem branch** (AGENTS.md §8): `main` é o único branch de deploy. O `package.json`
  declara a união dos pacotes `@venore/plugin-*`/`@venore/theme-*` (uma versão por pacote) e cada
  instância escolhe um subconjunto em `instances/<nome>.json`, selecionado pela env
  `VENORE_INSTANCE` (vazia = "venore vanilla", tudo junto). Codegen de plugins/temas e
  `test:plugins` filtram pela instância (`scripts/lib/instance-packages.ts`); job `instances` no
  CI. Instâncias migradas: `broadcast-fem`, `erasto-league`, `graphic-novels`, `nestpro`,
  `portal-colaborador`. **Na Vercel:** branch de produção `main` + `VENORE_INSTANCE=<nome>` em
  cada projeto. Versões unificadas: `nestpro` sobe `@venore/plugin-disc` 0.1.1 → 0.2.0 e
  `@venore/theme-nestpro` para v0.2.1; temas cujos repositórios foram apagados (halo, nebula,
  nimbus, paladins, vega) saem de `graphic-novels`/`nestpro`/`portal-colaborador`.

- **Contrato de tema 8.0.0** (`docs/themes/theme-system-v8.md`). O `venore-slime` virou o kit
  (`src/theme-sdk/kit`): regiões substituíveis com fallback, layouts `topbar`/`rail`, navegação
  mobile drawer/bottom-bar/tela cheia, templates e estados de página, catálogos pt-BR/en/es/ar e
  RTL. Tema v8 declara só o que difere (`defineTheme`), com tokens por região, opções no
  manifesto, fontes curadas, herança (`extends`, até 3 níveis), variantes de bloco, estilos de
  seção e layout por página no page builder. `/admin/themes/customize` edita rascunho com preview
  ao vivo, publica, mostra histórico com rollback e exporta/importa; seções do site podem trocar
  tema/layout por prefixo. Safe mode (`/api/themes/safe-mode`) e `THEME_FORCE_FALLBACK`.
  Galeria viva em `/admin/themes/gallery` e gate de CI (`npm run theme:check`: contrato de
  tokens, contraste por região, orçamento, harness SSR e Playwright com axe a 390/1280 px).
  Os 12 pacotes 7.x continuam funcionando sem mudança.

- **Mídia restrita de verdade** (migration `0054`, coluna `media.assets.access_permission`). Um
  plugin declara em `manifest.restrictedUploadCategories` quais das suas categorias guardam dado
  sensível e qual permission dá acesso (ex: currículos do `vagas` → `vagas.applications.review`).
  Esses arquivos só são lidos pelo superadmin, pelo dono e por quem tem a permission — **quem só
  tem `media.manage` não vê, não lista e não muda a visibilidade** (antes um admin do site abria
  currículo pela biblioteca de mídia). A regra vale também para os arquivos já enviados: o
  `prebuild` e o `db:update` aplicam a restrição retroativamente.
- **Driver de storage `s3`** (`MEDIA_STORAGE_DRIVER=s3`): Amazon S3 ou compatível (MinIO, R2),
  com credencial por chave ou pelo role da AWS, bucket privado por padrão e upload de arquivo
  grande direto do browser por presigned POST (tamanho e tipo travados no próprio S3). Os
  formulários de upload deixaram de depender do cliente do Vercel Blob. Configuração, CORS e IAM:
  `docs/media/s3-storage.md`.
- **Variantes de imagem no MMS** (`media.asset_variants`, `contexts/media/image-variants.ts`):
  todo upload de JPEG/PNG/WebP gera cópias WebP em 160/480/960/1920 px (nunca ampliando) e grava
  as dimensões reais do original. O original não muda. `getMediaAsset`/`listMediaAssets` trazem
  `variants`; `pickMediaVariantUrl(asset, larguraNaTela)`, `buildMediaSrcSet(asset)` e
  `getMediaAssetUrls({ ids, displayWidth })` escolhem a cópia (também no
  `@venore/plugin-sdk/media`). Asset não público serve a variante por
  `/api/media/asset/<id>?w=<largura>`. Purge apaga as variantes e a reconciliação de órfãos não
  as trata como órfãs. Motivo: fotos de 2–8 MB eram servidas cruas em avatar/card, e a cota de
  transferência do Blob no Hobby estourava.

- **Cron pelo GitHub Actions** (`.github/workflows/cron.yml`): chama `/api/cron/tick` de cada
  instância a cada 5 min — o plano Hobby da Vercel só permite cron diário. Configure o secret
  `CRON_TARGETS` no repositório e a env `CRON_SECRET` em cada projeto da Vercel.
- **Bloco Markdown** (`core.content.markdown`, GFM: tabelas, listas de tarefa, tachado). HTML cru
  vira texto e links `javascript:` são neutralizados.
- **Papel padrão de novas contas em `/admin/settings`** (setting `auth.registration_default_role`).
  Só aparece para quem gerencia papéis, e só oferece papéis que a pessoa poderia conceder.
- **Navegação do cabeçalho** vem do menu de location `header` do CMS (antes era sempre vazia).
- **Editar o escopo de um menu contextual** em `/admin/cms/menus` (antes só dava para criar).
- **Permission por namespace para settings de plugin (G5):** uma setting `<plugin>.*` também pode
  ser gravada com `<plugin>.settings.manage`, se o plugin declarar essa permission.

### Changed

- **Listagem de categoria com filtro por tipo (content type).** `/noticias?tipo=campanhas` mostra só
  as entries daquele tipo dentro da categoria (filtro no banco, antes da paginação, respeitando a
  visibilidade). Acima da lista aparecem os chips "Todas | <tipo> (n) …", só com tipos que têm
  conteúdo visível para o visitante e só quando há mais de um tipo; são links reais (funcionam sem
  JavaScript) e o scroll infinito repassa o `tipo` ao `/api/category-entries`. `tipo` inexistente é
  ignorado. Nova feature `cms/entries/count-category-entries-by-type` (contagem por tipo, cache de
  60 s); `CategoryTemplateProps.typeFilter` é opcional — tema que não o desenha só ignora.
- **Bloco `core.content.entry-feed` ganha o campo `typeKey`** (key do tipo de conteúdo; vazio =
  todos). Tipo que não existe deixa o feed vazio (no editor mostra o aviso) e o link "Ver todas" já
  leva filtrado (`?tipo=`).
- **Links absolutos (`http`/`https`) em botão, card, hero e CTA do page-builder abrem em nova aba**
  (`target="_blank"` + `rel="noopener noreferrer"`); links internos continuam na mesma aba
  (`block-renderers.tsx`).
- **Listagem de categoria (ex.: `/noticias`) com rolagem infinita.** O botão "Mais antigos" abria
  outra página e perdia os cards da primeira; agora um `IntersectionObserver` busca o próximo lote
  em `GET /api/category-entries?category=<slug>&page=<n>` e anexa aos cards já exibidos (estado de
  carregando, erro com "Tentar de novo", sem duplicar). Mesma regra de visibilidade da página
  (visitante sem sessão só vê `public`, filtrado no banco antes da paginação): o carregador é um só
  (`platform/category-listing`). Sem JavaScript, o link de paginação continua em `<noscript>` e
  `?page=N` segue valendo. Novas chaves i18n `category.loadingMore`, `category.loadError` e
  `category.retry`.

### Fixed

- **Rótulo de item filho do menu lateral aparecia cortado** (ex.: "Novos Colaboradores" dentro de
  "Recursos Humanos"). O rótulo expandido tinha `whitespace-nowrap` com `max-w-[180px]`, mas um
  item dentro do accordion (`ms-8`) sobra só ~150 px, então o texto era cortado pelo
  `overflow-hidden`. O `whitespace-nowrap` agora vale só no estado colapsado/tooltip
  (`lg:whitespace-nowrap`, `theme-sdk/kit/regions/rail/sidebar-collapse-tooltip.ts`); expandido, o
  rótulo longo quebra em duas linhas. Snapshots de paridade do `venore-slime` atualizados.
- **Upload no Vercel Blob dava "Access denied" com `BLOB_STORE_ID` no projeto.** O
  `@vercel/blob` 2.6 prefere o OIDC do projeto quando essa variável existe e ignora o
  `BLOB_READ_WRITE_TOKEN` — com um store de outra conta/time, toda gravação era recusada. O adapter
  (`infrastructure/storage/vercel-blob-adapter.ts`) agora passa o token explicitamente em toda
  chamada sempre que ele está definido.
- **Arquivo enviado logado numa categoria restrita nascia privado até o próximo deploy.**
  `uploadReservedCategoryAsset` do SDK agora aplica `manifest.restrictedUploadCategories` na hora
  do envio (`platform/media-lifecycle/upload-reserved-category-asset-gated.ts`, igual ao caminho
  anônimo): antes só o dono lia o arquivo até o prebuild rodar `applyRestrictedUploadCategories`.
- **`/api/csp-report` consumia a maior parte do CPU ativo em produção.** O `script-src` usava
  `'strict-dynamic'`, mas o Next 16 (Turbopack) não põe nonce nas tags `<script src>` dos chunks,
  então cada chunk virava violação (dezenas de POSTs por página) e `CSP_MODE=enforce` quebraria o
  site. Agora `script-src 'self' 'nonce-…'`. A rota também passou a limitar por IP em memória
  (sem `INSERT` no Postgres) e a deduplicar violações repetidas por 10 min.
- **Coluna `media.assets.access_permission` faltando em banco novo** (migration `0055`, roda
  sozinha no build). O merge do PR #8 tirou a `0054_media_access_permission` do
  `_journal.json` (duas migrations 0054 colidiram), então banco criado ou atualizado depois disso
  ficava sem a coluna: consultas de mídia falhavam e o prebuild avisava "não deu pra aplicar a
  mídia restrita". A `0055` usa `ADD COLUMN IF NOT EXISTS` e não muda nada em banco que já tinha
  aplicado a 0054 antiga.
- **Page-builder gravava o texto de um bloco em outro**: ao trocar de bloco com campo de rich
  text de mesmo nome, o editor continuava mostrando o conteúdo do bloco anterior e a edição
  seguinte o salvava no bloco novo. Texto legado (string) também abria vazio e era apagado na
  primeira edição.
- **Salvar a composição de uma página publicada não atualizava o site** por até 60 s (cache da
  página e dos menus não era invalidado).
- **Cor de borda dos utilitários Tailwind era ignorada no app inteiro.** O reset
  `* { border-color }` de `globals.css` ficava fora de `@layer` e vencia `border-transparent`,
  `border-destructive`, `border-ring` etc. — botões shadcn ganhavam borda visível e campo inválido
  não ficava vermelho, em todos os temas. Movido para `@layer base`, com `var(--border)`.
  **Visual muda em todos os temas** onde havia cor de borda declarada.
- **Contrato de tokens agora cobre os temas em pacote** (`@venore/theme-*`), não só `src/themes/`.
- **Classes Tailwind usadas só dentro de um pacote de tema não eram geradas.** O `@import` do
  `theme.css` não faz o Tailwind ler os componentes do pacote; `gen-theme-registry.ts` agora emite
  um `@source` por tema (como já fazia para plugin). Ex: a borda do modo admin no Aurora.
- **Preset de paleta escrito à mão perdia os próprios tokens ao ser aplicado.** O gerador só
  completa o que o preset não declara — o "Oceano" do Aurora mantém o accent no mesmo matiz.
- **"Esconder o link de Entrar" funcionava só no Venore Slime.** O core também desliga a userbar
  do visitante deslogado (todos os temas respeitam), tira "Entrar" dos menus de exemplo (sidebar e
  rodapé sem menu configurado) e os 13 temas `@venore/theme-*` ganharam suporte a
  `showLoginLink`/`loginLinkHref` — `package.json` atualizado (academy 1.1.4, aurora 0.1.9,
  druids 2.0.2, fearless 1.1.3, halo 0.1.5, knights 2.0.2, nebula 0.1.5, nimbus 0.1.2, nite 2.0.2,
  paladins 2.0.2, sorcerers 2.0.2, vega 0.1.5, volt 0.1.2). Cada repositório de tema agora cria a
  tag `vX.Y.Z` sozinho quando a versão do `package.json` muda no `master`
  (`.github/workflows/tag-release.yml`).
- **Setting salva em `/admin` demorava até 5 min para valer nas outras instâncias** (cache por
  processo). Agora a invalidação é propagada via `platform.cache_versions` em até 5 s.
- **Um INSERT por setting em toda página:** `registerDefaultSetting` vai ao banco uma vez por chave
  por processo.
- **Desinstalar plugin com limpeza de banco deixava as settings apagadas no cache.**
- **Aprovar cadastro com papel padrão inexistente deixava a conta aprovada sem papel** — o papel é
  resolvido antes da aprovação. `superadmin` nunca é aceito como papel padrão.

### Security

- **JSON-LD do breadcrumb dos temas 7.x passa a ser renderizado pelo core** (escapado,
  `serializeJsonLd`): fecha uma XSS presente em 12 pacotes. O Shell 7.x recebe
  `breadcrumbsJsonLd: null`. Headers `x-venore-theme-*` vindos de fora são descartados no proxy.
- `dompurify` 3.4.16, `undici` 6.29.0/7.30.0 (alerta alto, via `@vercel/blob`), `ip-address`
  10.7.2 e `vitest` 4.1.11. Resta o `esbuild` antigo do `@esbuild-kit` (via `drizzle-kit`), que só
  afeta o dev server do esbuild — não usado.

### Docs

- `AGENTS.md`, `docs/venore-docks.md`, `docs/issues.md`, roadmap, `docs/media/*` e o plano de temas
  alinhados ao código (plugins fora do core, migrations de plugin no build, SVG e auth por asset na
  mídia). Situação por bloco em `docs/page-builder-blocos-planejados.md`.

## [0.6.0] - 2026-09-27

Avaliação do core (`docs/melhorias-e-recursos.md`): correções de segurança P0–P3 e os recursos que
faltavam. **Atenção ao atualizar uma instância:**

- O "primeiro cadastro vira superadmin" não existe mais — use `SETUP_TOKEN` + `/setup` ou
  `npm run db:install:fresh`.
- Contas novas nascem `pending`; revise a setting de aprovação em `/admin/settings`.
- Migrations 0042–0052 rodam no build. A 0047 cria um índice único em `lower(email)` e **não** o
  cria (só avisa) se houver e-mails duplicados por maiúsculas/minúsculas.
- Configure `CRON_SECRET` + um cron em `/api/cron/tick` (serverless) e, se quiser e-mail,
  `EMAIL_DRIVER`. Todas as variáveis estão em `.env.example`.
- `@venore/plugin-sdk/auth`, `/rbac` e `/media` passaram a exportar uma lista explícita — os
  plugins oficiais usam só o que ficou.

### Security

- **Hierarquia do RBAC aplicada no servidor.** Quem não é superadmin não concede nem remove o papel
  `superadmin`, não mexe nos papéis de um superadmin e não concede (a um papel ou via papel) uma
  permission que ele mesmo não tem (`contexts/rbac/shared/privilege-guard.ts`). Ações sobre outro
  usuário (congelar, descongelar, remover, apagar, redefinir senha) passam por
  `authorizeActorOverUser`: só superadmin age sobre superadmin e ninguém congela/remove/apaga a
  própria conta. Antes, o papel `admin` conseguia se promover a superadmin pela própria tela.
- **XSS armazenado via JSON-LD do breadcrumb.** O `venore-slime` serializa com `serializeJsonLd`
  (escapa `<`, `>` e `&`; exportado em `@venore/theme-sdk/json-ld` para os demais temas) e o core
  neutraliza `<`/`>` nos rótulos do JSON-LD na origem, protegendo também os temas externos que
  ainda usam `JSON.stringify` cru.
- **`installPlugin` autoriza antes de agir.** Migrations e concessão de permissions ao `admin`
  rodavam antes da única checagem de `platform.extensions.manage`.
- **Atualização de tema sem injeção no `package.json`.** A tag precisa ser semver e existir no
  repositório do tema; `package.json` e `package-lock.json` são reescritos estruturadamente e
  commitados juntos (um commit, fast-forward) via Git Data API.
- **Primeiro superadmin só com `SETUP_TOKEN`.** O "próximo cadastro vira superadmin" (anunciado na
  tela de login) deixava uma instância recém-publicada ser tomada por quem chegasse primeiro. Agora
  o `/setup` exige o token da variável de ambiente `SETUP_TOKEN` (16+ caracteres) — cria a conta
  ou promove a conta logada — ou use `npm run db:install:fresh` / `db:bootstrap-superadmin`.
- **Cadastro fail-closed.** `auth.users.status` nasce `pending` (migration 0042); a conta só vira
  `approved` por decisão explícita (aprovação, admin, instalador, setup, ou aprovação desligada via
  `activateUser`). Nova setting "Permitir que visitantes criem conta" (`/admin/settings`) fecha o
  autocadastro — formulário e primeiro login OAuth. A Server Action de cadastro recusa quando o
  login por senha está desligado.
- **Login sem enumeração de contas.** O status da conta (pendente, congelada...) só aparece depois
  da senha correta (`BlockedAccountError` no `authorize`); e-mail inexistente gasta o mesmo tempo
  de verificação; "e-mail já cadastrado" responde como cadastro recebido; `?error=` da tela de
  login só aceita códigos conhecidos (antes exibia texto livre da URL).
- **Senhas com scrypt N=2^15, r=8, p=3** (formato `scrypt2$…` com parâmetros no hash); hashes
  antigos seguem válidos e são regravados no próximo login.
- **Rate limit persistente (Postgres)** — login (por IP e por e-mail), cadastro, setup, upload,
  feed de conteúdo e relatório de CSP. IP vem de `x-vercel-forwarded-for` / `x-real-ip` / último
  hop do `x-forwarded-for` (o primeiro hop era falsificável).
- **Headers de segurança.** `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`,
  HSTS (produção) e `X-Frame-Options` em todas as respostas; CSP com nonce por request no
  `proxy.ts` — `frame-ancestors`/`object-src`/`base-uri` sempre aplicados, política completa em
  `CSP_MODE=report-only` (default; violações vão pra `/api/csp-report` e aparecem em
  `/admin/diagnostics`), `enforce` ou `off`. `FRAME_ANCESTORS` libera iframes de outros sites.
- **Mídia privada de verdade.** Asset não público é servido por `/api/media/asset/[id]` com
  autorização por asset (dono, `media.manage` ou URL assinada de curta duração); a rota do driver
  filesystem aplica a mesma regra e faz streaming com `Range`. `getMediaAssetForTrustedReview`
  devolve URL assinada. Migration 0044 troca a URL dos assets não públicos existentes.
  `MEDIA_BLOB_ACCESS=private` usa um Blob Store privado (nada acessível pela URL do storage).
- **Upload direto verificado no storage.** O registro confere o objeto (`storagePort.stat`) e
  usa tamanho/tipo reais; a URL informada pelo cliente é ignorada (antes dava pra registrar URL
  arbitrária, que o export baixava no servidor); checksum informado pelo browser não deduplica.
- **SVG servido com CSP `sandbox`** e `nosniff` pelas rotas de mídia.
- **Import de pacote autoriza antes de ler o corpo** e recusa `Content-Length` ausente (411) ou
  acima de 256 MB (413); o .zip tem teto de arquivos e de tamanho descomprimido declarado (um
  zip-bomba é recusado sem descomprimir).
- **Tipo do arquivo conferido pelos bytes** (PNG, JPEG, GIF, WebP, SVG, PDF, MP4, WebM, MP3, WAV,
  OGG) no upload pelo servidor e no registro do upload direto — HTML ou executável rotulado como
  imagem é recusado.
- **Push só para os serviços dos navegadores.** Endpoint de inscrição precisa ser `https` em FCM,
  Mozilla, Apple ou WNS (`WEB_PUSH_EXTRA_HOSTS` acrescenta outros); inscrição fora da lista nunca é
  chamada e é apagada no envio (antes o servidor fazia POST em qualquer URL cadastrada).
- **Permissões revogadas valem em todas as instâncias em até 5 s.** O cache de papéis por usuário
  fica em `globalThis` e é invalidado entre instâncias por um contador em
  `platform.cache_versions` (migration 0046); antes um papel removido seguia valendo até 5 min.
- **SDK de plugin com lista explícita de exports.** `@venore/plugin-sdk/auth` e `/rbac` deixam de
  reexportar o barrel inteiro: saem `activateUser`, `provisionUser`, `registerWithPassword`,
  `grantSuperadmin`, gestão de papéis e o fluxo do Auth.js; `findUserByEmail` do SDK não devolve
  mais o hash da senha; `/media` perde os primitivos de sistema da lixeira. Todos os plugins
  oficiais usam só o que ficou. O despachante de `/admin/<plugin>` exige sessão com acesso ao
  admin antes de resolver a rota, mesmo que o plugin esqueça o próprio gate.
- **Dependências:** `next` 16.2.11 → 16.3.6 (advisories crítico/altos), Tiptap 3.29 → 3.31 e
  transitivas (`js-yaml`, `nanoid`, `brace-expansion`, `fast-uri`, `hono`, `qs`). Restam 4
  moderadas no `esbuild` interno do `drizzle-kit` (só servidor de dev do esbuild, não usado) e 2
  no `vitest` (runner de teste; a correção 4.1.11 esbarra num bug do npm ao resolver peers
  opcionais — pendente).

### Added

- **Convites:** em `/admin/community`, quem tem `rbac.users.manage` convida por e-mail com um papel
  (mesmas travas de atribuir papel); o link `/convite/<token>` (7 dias, uso único) cria a conta já
  aprovada — funciona com o autocadastro fechado. Sem e-mail configurado, o link aparece para
  copiar. Convites pendentes listados e canceláveis (migration 0052).
- **Bloco "Formulário de contato":** mensagem enviada por e-mail (`EMAIL_DRIVER`) com responder-para
  o visitante; destinatário cifrado no token (não aparece no HTML nem pode ser trocado), honeypot,
  limite por IP e Cloudflare Turnstile opcional (`NEXT_PUBLIC_TURNSTILE_SITE_KEY` +
  `TURNSTILE_SECRET_KEY`).
- **Blocos novos no page builder:** Vídeo/incorporação (YouTube, Vimeo, Google Maps, Spotify —
  só provedores conhecidos viram iframe), Tabela, Arquivo para download (novo campo de mídia
  "file"), Perguntas frequentes (com JSON-LD `FAQPage`), Código, Números em destaque e Linha do
  tempo.
- **Backup diário cifrado** (`.github/workflows/backup.yml`): `pg_dump` de cada instância listada
  no secret `BACKUP_TARGETS`, cifrado com GPG AES-256 (`BACKUP_PASSPHRASE`) antes de virar
  artifact (14 dias). Configuração e restauração em `docs/backup.md`.
- **LGPD (autoatendimento) em `/account`:** "Baixar meus dados" (`/api/account/export`, JSON com
  perfil, papéis, arquivos enviados e conteúdos de autoria — nunca senha/segredo) e "Excluir minha
  conta" (confirma e-mail e senha; anonimiza como a remoção pelo admin; superadmin não se exclui).
- **Verificação em duas etapas (TOTP)** no login por senha: ativação em `/account` com QR code e 8
  códigos de recuperação (uso único), código exigido só depois da senha certa, código não vale duas
  vezes, desativação exige um código válido e o admin pode redefinir (`/admin/community`). Segredo
  cifrado com AES-256-GCM derivado do `AUTH_SECRET` (migration 0051).
- **Busca pública** em `/busca` (Postgres full-text): título pesa mais que o corpo, acha com e sem
  acento, só conteúdo publicado (e "authenticated" só pra quem está logado), paginada e com limite
  por IP. Coluna gerada + índice GIN (migration custom 0050, fora do schema Drizzle).
- **Link de pré-visualização de rascunho** no editor do conteúdo: link assinado (1, 3 ou 7 dias)
  em `/visualizar-rascunho/<token>` mostra a versão atual pra quem não tem conta; noindex.
- **E-mail (provedor plugável)** em `src/infrastructure/email`: `EMAIL_DRIVER=resend`
  (`RESEND_API_KEY`, `EMAIL_FROM`), `console` (dev) ou desligado.
- **Recuperação de senha:** "Esqueci minha senha" no `/login` (só com e-mail configurado),
  `/forgot-password` e `/reset-password`. Link de uso único, 1 hora, só o hash no banco
  (migration 0049), resposta igual exista ou não a conta, limite por IP e por e-mail, sessões
  antigas derrubadas. Tokens vencidos saem pelo agendador.
- **Aviso de cadastro pendente:** com aprovação exigida, quem tem `rbac.users.manage` (e todo
  superadmin) recebe um e-mail com o link de `/admin/community`.
- **Sessões revogáveis.** "Sair dos outros dispositivos" em `/account` e "Encerrar sessões" no
  perfil do usuário em `/admin/community`; trocar a senha (própria ou pelo admin) também derruba
  as sessões abertas. O JWT guarda `users.session_version` (migration 0048) e a sessão atual é
  renovada só com prova assinada pelo servidor.
- **Troca de senha em `/account`**, exigindo a senha atual quando a conta já tem uma.
- **SEO:** `<title>`, description (primeiro parágrafo), canonical e Open Graph (capa) por
  conteúdo e categoria; `sitemap.xml`, `robots.txt` (preview não indexa) e RSS em `/rss.xml`
  (`?category=`). Conteúdo "authenticated" fica fora de tudo isso. `SITE_URL` define o domínio.
- **Saúde e erros:** `GET /api/health` (app + banco, 200/503) e `src/instrumentation.ts`
  (`onRequestError`) registrando erros não tratados em `/admin/diagnostics` e, com
  `ERROR_WEBHOOK_URL`, enviando pra um webhook.
- **Revisões e propostas no CMS.** Cada alteração guarda o estado anterior (histórico restaurável,
  50 por conteúdo). Quem não pode publicar (papel `author`) ao editar um conteúdo publicado cria
  uma **proposta** — o site não muda até alguém com `cms.entries.publish` aplicar. Arquivar
  conteúdo publicado também exige publicar. Tela "Histórico e propostas" no conteúdo.
- **Agendador de tarefas** (`platform/scheduled-jobs`): `/api/cron/tick` protegido por
  `CRON_SECRET` roda publicação agendada, flush de logs/visualizações, retenção, reconciliação de
  mídia e limpeza do rate limit, com lock no banco (uma execução por vez entre instâncias).
  Plugins declaram `scheduledJobs` em `contributions.ts`. Em serverless, logs e visualizações
  também são gravados logo após a resposta (`waitUntil`). `IN_PROCESS_JOBS=false` desliga os
  timers em processo.
- **Paginação** no blogroll (`?page=`, 12 por página), em `/admin/cms/entries` (50 por página,
  busca/status/tag filtrados no banco pela URL) e em `/admin/media` (60 por página).
- `getMediaAssetUrls` (media) — URLs de vários assets numa consulta, com a mesma regra de
  visibilidade de `getMediaAsset`.
- **Login volta pra página de origem** (`?callbackUrl=`, só caminho relativo da própria origem) e
  telas próprias do Auth.js (`pages.signIn`/`pages.error` → `/login`, erros OAuth em português).

- **Migrations fora do preview.** O `prebuild` usa `scripts/migrate-on-build.mjs`: em preview da
  Vercel não migra (a não ser com `MIGRATE_ON_PREVIEW=true`); `SKIP_DB_MIGRATIONS=true` pula
  sempre. Guia de migrations compatíveis em `docs/migrations-guia.md`.
- **CI em todo branch** (inclusive instância, quando receber este merge), job `plugins`
  (`test:plugins` com os pacotes instalados), job `e2e` (Playwright: setup + login) e teste que
  chama toda Server Action sem sessão e falha se ela gravar algo
  (`src/app/server-actions-authorization.test.ts`). Teste de integração do fluxo de cadastro.
- `.env.example` versionado com todas as variáveis; README e AGENTS.md atualizados.

### Fixed

- `getMediaUsageSummaryAction` (onde uma mídia é usada) respondia a qualquer visitante — agora
  exige `media.manage`.
- **Export do site funciona com mídia privada e com o driver filesystem.** Os arquivos são lidos
  pelo storage (antes: `fetch` da URL, relativa nesses casos); leitura com concorrência limitada e
  arquivo que falha fica de fora com o motivo em `manifest.skippedAssets` (header
  `X-Export-Skipped-Assets`) em vez de derrubar o export inteiro.
- **Blogroll sem N+1:** uma consulta pras entries da página, uma pras capas; o resumo sai do
  `data` já carregado (antes eram duas consultas por card, mais sessão/RBAC por capa).
- **Índices** em `cms.entries` (categoria+status+publicação, agendamentos, autor) e
  `rbac.user_roles(role_id)`; **e-mail único sem diferenciar maiúsculas**
  (`users_email_lower_idx`, migration 0047 — se já houver duplicatas o índice não é criado e o
  Postgres registra um WARNING; resolva e crie à mão) e busca por e-mail com `lower()`.
- **Pool do Postgres com limites:** `max` 5 na Vercel / 10 fora (`DATABASE_POOL_MAX`), timeout de
  conexão de 10 s e `statement_timeout` de 30 s só no runtime do Next
  (`DATABASE_STATEMENT_TIMEOUT_MS`; migrations via script ficam sem limite).
- Usuário OAuth pendente caía em `/login` sem explicação depois de entrar — agora vai pra
  `/pending-approval`.
- Driver de mídia padrão (em memória) em produção sem `MEDIA_STORAGE_DRIVER` agora falha no upload
  em vez de perder o arquivo no próximo reinício.

### Removed

- Atalho `AUTH_ENABLE_DEV_CREDENTIALS` (qualquer usuário/senha em dev): não funcionava (o id
  `dev-*` não existe no banco) — use `npm run db:install:fresh`.

## [0.5.0] - 2026-09-25

### Added

- **`<head>` de rota pública de plugin (title, description, Open Graph).** A entrada `public` da
  `route-table.ts` de um plugin aceita `generateMetadata` opcional — mesma assinatura do
  `generateMetadata` de um `page.tsx`, com `asPluginMetadata` pra variância de params (mesmo motivo
  de `asPluginPage`). O catch-all do CMS ganhou `generateMetadata` que chama o do plugin; sem ele a
  página herda o metadata do layout raiz como antes. Primeiro uso: preview de link no WhatsApp da
  página do jogo do `erasto-league` (capa do jogo como `og:image`). Resolução da rota memoizada por
  request (metadata e página não leem o registro de plugins duas vezes); erro no metadata de um
  plugin cai pro metadata herdado em vez de derrubar a página.

### Fixed

- **Migration nova de plugin já instalado agora se aplica sozinha no deploy.** Bump de tag de um
  plugin com migration nova não aplicava nada até alguém rodar `npm run db:update` — e instância na
  Vercel não tem onde rodar isso. O `prebuild` agora roda `db:migrate:plugins`
  (`scripts/migrate-installed-plugins.ts`) depois do `drizzle-kit migrate` do core: migrations
  pendentes de todo plugin **instalado** (plugin nunca instalado é pulado — a primeira migration
  continua sendo do install). Falha derruba o build, como a migration do core (a Vercel mantém o
  deploy anterior). `db:update` continua existindo pro fluxo local.

## [0.4.0] - 2026-09-24

### Changed

- **"Paleta de cor" agora também muda sidebar, header e fundo de página.** Feedback direto sobre
  a v0.3.0: "a paleta muda só alguns elementos, sidebar nunca muda". Investigando o `theme.css`
  dos 16 temas + venore-slime, achamos que sidebar (`--sidebar-bg-start/end` + variante `-admin`),
  header (`--header-bg`) e o fundo degradê da página (`--app-bg-start/mid/end`) usam uma família
  de tokens própria, consistente em todo o workspace (mesmo scaffold de `@venore/theme-sdk`), mas
  fora do vocabulário que a paleta cobria — não é hardcode de plugin/tema (são `var(...)`
  legítimos), só faltava vocabulário aqui. `PaletteColorToken` (contracts/types.ts) ganhou 16
  tokens novos: `card/-foreground, popover/-foreground, muted/-foreground, border, input`
  (vocabulário mínimo, VENORE-DOCKS.md §7) + a família sidebar/header/app-bg — total 25.
  `buildFullPaletteFromSeed` gera todos a partir da mesma cor de entrada; a seção "Avançado" ganhou
  2 grupos novos ("Superfícies" e "Sidebar, header e fundo") pra ajuste manual. Deliberadamente
  FORA do vocabulário: `destructive/success/warning` (cor semântica, não deve seguir a marca) e
  `chart-*` (paleta categórica, precisa ficar distinguível).

## [0.3.0] - 2026-09-24

### Changed

- **"Paleta de cor" agora gera a paleta INTEIRA, não só primary/accent.** Feedback direto sobre a
  v0.2.0: os presets do catálogo (Espaço/Ametista/Âmbar/Rubro) só rotacionavam 5 tokens de marca,
  e "1 cor de marca" mesclava só esses 5 em cima do que já estava salvo — os outros 4 tokens
  (`secondary/-foreground, background, foreground`) ficavam sem valor nenhum e apareciam pretos no
  formulário "Avançado". Substitui o mecanismo por `buildFullPaletteFromSeed`
  (`full-palette-generator.ts`): a partir de 1 cor só, monta os 9 tokens de uma vez — fundo/
  secundária como *shades* da cor de entrada (mesmo matiz, luminosidade/chroma diferentes),
  destaque (`accent`) no matiz COMPLEMENTAR (oposto no círculo de cor), contraste texto/fundo
  sempre alto. "1 cor de marca" agora sobrescreve a paleta personalizada inteira (não mescla mais
  — não sobra nada "só do tema" pra preservar, já que os 9 tokens são gerados juntos). Os presets
  do catálogo passam a funcionar como atalhos pro mesmo gerador (extraem o `primary` já resolvido
  do preset como semente) em vez de ativar o preset estático do pacote do tema — por isso ficam
  salvos e ativados como "Personalizada", não mais como o id do preset em si.
- **`venore-theme-aurora` (repo próprio, não faz parte deste pacote): renomeia presets.** "FEM"
  (petróleo/teal) virou "Oceano" — a cor lê mais como oceano que o preset girado original, que
  passou a se chamar "Espaço". Id de cada preset continua estável (`fem`, `oceano`), só o nome
  exibido mudou. Bump pendente do pacote (ver o próprio changelog do tema).

## [0.2.0] - 2026-09-24

### Added

- **Cor de marca em `/admin/themes` → "Paleta de cor".** Até agora, "Personalizada" só deixava
  editar `primary/secondary/background/foreground` — quatro tokens quase-neutros que não mudavam
  nada visível na prática (a identidade de cor de um tema mora em `primary/-foreground,
  accent/-foreground, ring`, confirmado comparando `theme.css` do Aurora com o do Harbor, um
  recolor manual do Aurora). Agora existe um controle principal de 1 cor: o admin escolhe uma cor
  de marca, o core gira o matiz (hue) dela sobre esses 5 tokens do tema ativo preservando
  luminosidade/contraste de cada um (mesmo princípio que já movia os presets do catálogo), sem
  precisar publicar um novo pacote de tema só pra trocar de cor. O formulário de tokens anterior
  virou uma seção "Avançado" (fechada por padrão), ampliada de 4 pra 9 tokens
  (`primary/-foreground, secondary/-foreground, background, foreground, accent/-foreground,
  ring`) pra quem quiser ajuste fino além do que a derivação automática cobre. Nenhuma mudança em
  `@venore/theme-*`: o mecanismo lê o catálogo já publicado do tema ativo em runtime.

## [0.1.1] - 2026-09-24

### Fixed

- **Upload de mídia silencioso ("nada acontece") em `/admin/media`.** O form de upload sempre
  mandava o arquivo inteiro por server action (buffered); a Vercel tem um teto de 4.5MB pro corpo
  de uma serverless function, hardcoded pela plataforma (não configurável por
  `next.config.ts#bodySizeLimit`) — qualquer arquivo entre esse teto e o limite de negócio em
  `MEDIA_ALLOWED_TYPES` (imagem até 8MB, vídeo até 200MB) falhava na infra antes de qualquer
  código da aplicação rodar, sem toast, sem erro. `upload-media-form.tsx` passou a usar o mesmo
  fluxo de ticket + upload direto ao Blob que `MediaPickerField` já tinha pra arquivo grande.
  `register-uploaded-media` (types/service/store) ganhou `visibility` opcional pra esse caminho
  não perder a escolha do seletor do form.
- **Dialog nativo de seleção de mídia (`MediaPickerField`, `MediaField`) não centralizava e ficava
  pequeno.** Preflight do Tailwind v4 zera `margin` de todo elemento (`*, ::backdrop { margin: 0
  }`), o que quebra a centralização nativa de `<dialog>` aberto via `showModal()` (depende de
  `margin: auto` da UA stylesheet). Adicionado `dialog[open] { margin: auto }` em `globals.css`;
  os dois dialogs também ficaram maiores (`w-[90vw] max-w-4xl`, scrollável, grid mais denso).
- **Bug maior: qualquer botão parava de responder a clique, em qualquer página, depois de navegar
  com o drawer de navegação mobile aberto.** `isOpen` (`mobile-nav-store.ts`, tema `venore-slime`)
  é um singleton de módulo — não reseta em navegação client-side. `SidebarNavLink` nunca fechava o
  drawer ao clicar (só `<Link>`, sem `onClick` próprio). Resultado: navegar por um link de dentro
  do drawer aberto deixava `isOpen` preso em `true`; o botão-backdrop invisível (`fixed inset-0
  z-40`, só abaixo do breakpoint `lg`/1024px) continuava montado em toda página seguinte,
  engolindo qualquer clique por trás dele — sem erro nenhum, parecia só "botão quebrado".
  Presente desde que `MobileNavDrawer` foi criado; o mesmo arquivo foi copiado pra todos os 16
  temas do catálogo, então o bug existia em toda instância. Fix: fecha o drawer sempre que a rota
  muda enquanto ele está aberto (`usePathname()` + `useEffect`).
  - Corrigido em `venore-slime` (este repo, `main` e `portal-colaborador`) e nos 16 pacotes de
    tema (`harbor`, `aurora`, `halo`, `nestpro`, `nebula`, `nite`, `nimbus`, `vega`, `volt`,
    `druids`, `knights`, `paladins`, `sorcerers`, `fearless`, `academy`, `erasto-league`) — cada
    um na branch default do próprio repo.
  - **Pendente:** pacotes de tema são consumidos por **tag** fixa no `package.json` de cada
    branch/instância (ex: `github:venore-docks/venore-theme-harbor#v0.1.5`), não pela branch
    default do tema — corrigir o repo do tema não basta, cada instância que usa aquele tema
    precisa: (1) o tema cortar uma tag nova, (2) a instância apontar o pin pra ela, (3)
    `npm install` pra atualizar o lockfile. Feito até agora só para `@venore/theme-harbor` → v0.1.6
    (branch `portal-colaborador`). Outras branches que fixam tema por tag (ex: `nestpro`, que fixa
    7 temas) ainda apontam pra versões antigas com o bug.
- **Botões nativos sem cursor de mãozinha ao passar o mouse, apesar de clicáveis.** Tailwind v4
  removeu a regra de preflight que dava `cursor: pointer` a `<button>`/`[role="button"]`
  (mudança intencional do v3→v4, documentada no upgrade guide). O primitivo `Button`
  (`components/ui/button.tsx`) já compensava isso na própria className — o problema era nos
  botões nativos soltos pelo app que não passam por ele (toggle do drawer, botões de dialog
  nativo, trigger de accordion, etc.). Restaurado globalmente em `globals.css`
  (`button:not(:disabled), [role="button"]:not([aria-disabled="true"]) { cursor: pointer }`) em
  vez de caçar cada botão nativo um a um.
