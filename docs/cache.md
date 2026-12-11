# Como o cache do Venore Docks funciona

Visão geral de todas as camadas de cache, de onde cada uma mora, quanto tempo dura e como é
invalidada. Este documento descreve o **estado atual do código**. O *porquê* das decisões, as
alternativas descartadas e o que ainda falta estão em `docs/cache-redesign.md`; a montagem do nginx
está em `docs/self-host/page-cache.md`. Onde divergirem, o código manda.

## Resumo

| # | Camada | Onde vive | Vale para | Invalidação entre instâncias |
| --- | --- | --- | --- | --- |
| 1 | Cache de dados em memória | `infrastructure/cache/memory-cache.ts` | todo mundo (logado ou não) | sim, ver camadas 2 e 3 |
| 2 | Barramento de invalidação (`shared-cache`) | `infrastructure/cache/shared-cache.ts` + `platform.cache_versions` | CMS, mídia, extensões, sessão do usuário | sim, até 5 s |
| 3 | Mecanismos próprios (settings, RBAC) | `contexts/settings`, `contexts/rbac` | settings e papéis | sim, até 5 s |
| 4 | Dedupe por requisição | `cache()` do React | um render | não precisa |
| 5 | Cache de página do anônimo | nginx + `platform/page-cache` + `proxy.ts` | só self-host, só visitante sem sessão | não (cada nginx tem o seu, expira por tempo) |
| 6 | Cabeçalhos HTTP | route handlers e `serve-media.ts` | navegador / CDN | — |

O Venore **não usa** o cache nativo do Next (`unstable_cache`, `"use cache"`, `cacheComponents`,
`revalidateTag`); o spike em `docs/cache-components-spike.md` ficou como estudo. Páginas autenticadas
são sempre renderizadas por requisição. O que se guarda é o **dado**, não o HTML, e só o anônimo no
self-host tem cache de HTML (camada 5).

## 1. Cache de dados em memória

`src/infrastructure/cache/memory-cache.ts`. API:

- `getCache<T>(key)` e `setCache(key, value, ttlSeconds)`;
- `invalidateCache(key)` e `invalidateCacheByPrefix(prefix)`;
- `getCacheStats()` (tamanho, limite, acertos, erros, despejos; só do processo atual).

Pontos importantes:

- **Por processo.** Não é Redis. Cada instância (réplica, função serverless) tem o seu.
- **Em `globalThis`**, não em variável de módulo. O Next avalia o mesmo módulo em camadas de bundle
  diferentes (Server Action, Route Handler, Server Component) e cada camada ganhava uma cópia
  órfã do `Map`, fazendo o cache quase nunca acertar. O mesmo vale para todo estado de cache novo:
  guarde em `globalThis`.
- **TTL por entrada** (`expiresAt`); entrada vencida é descartada na leitura.
- **Limite de entradas com despejo LRU** (leitura reinsere a chave no fim do `Map`). Padrão 5000;
  `VENORE_CACHE_MAX_ENTRIES` ajusta, `0` desliga o limite. Existe porque chaves por usuário e por
  busca crescem sem fim em processo longo (self-host).
- Chaves são strings com **prefixo por área** (`cms:entries:published...`, `media:assets:...`,
  `settings:...`). O prefixo é o que permite invalidar uma área inteira.

### O que está em cache, e por quanto tempo

| Dado | Prefixo / local | TTL |
| --- | --- | --- |
| Entrada publicada por slug | `cms:entries:published` | 60 s |
| Listagem de entradas publicadas | `cms:entries:published` | 60 s |
| Contagem de entradas por categoria/tipo | `cms:entries:published` | 60 s |
| Menu por local e menu contextual | `cms:navigation` | 60 s |
| Tipos de conteúdo (com contagem) | `cms:content-types` | 30 s |
| Categoria por slug | `cms:categories` | 300 s |
| Listagem e estatísticas da biblioteca de mídia | `media:assets:` | 300 s |
| Settings individuais | `settings:` | 300 s |
| Valores derivados de settings (marca) | `settings:derived:` | 60 s |
| Estado das extensões (plugin/tema instalado e habilitado) | `extensions:states:` | 300 s |
| Ficha do usuário logado (status, versão de sessão, nome, avatar) | `auth:user-session:` | 30 s |
| Contexto RBAC do usuário | `Map` próprio em `globalThis` | 300 s |
| Decisão "esta página é guardável?" (camada 5) | `page-cache:decision:` | 600 s |

O TTL é a **rede de segurança**: o que garante a atualização é a invalidação na escrita (abaixo). O
TTL só cobre escrita feita por fora do sistema (direto no banco) ou falha ao publicar a invalidação.

## 2. Invalidação entre instâncias: `shared-cache` + `platform.cache_versions`

`src/infrastructure/cache/shared-cache.ts` e `cache-version.ts`. Resolve "salvei no admin e o site
ainda mostra o valor antigo" quando há mais de uma instância, **sem Redis**.

Como funciona:

1. Cada **área** é um *namespace* (linha em `platform.cache_versions`: `namespace`, `version`,
   `updated_at`) mais a lista de prefixos de chave que ela cobre.
2. O módulo de cache de cada context registra suas áreas no carregamento
   (`registerSharedCacheNamespaces`).
3. **Escrita:** depois de gravar, o service chama `invalidateSharedCache(áreas)`. Isso limpa os
   prefixos **na hora nesta instância** e incrementa a versão de todas as áreas num `INSERT ... ON
   CONFLICT DO UPDATE` só. Se publicar falhar, a escrita já feita **não** é desfeita; as outras
   instâncias pegam a mudança pelo TTL.
4. **Leitura:** antes de ler o cache, o leitor chama `syncSharedCache()`. No máximo **a cada 5 s** (por
   processo) ela faz **uma** consulta para todos os namespaces registrados; leitores concorrentes
   compartilham a mesma consulta em voo. Os namespaces cuja versão mudou têm os prefixos descartados.
5. A primeira leitura do processo só grava a linha de base (o cache local nasceu depois de um sync,
   então não pode estar velho). Se a consulta falhar, descarta tudo (sem como provar frescor, a
   leitura seguinte vai ao banco).

**Atraso máximo** para uma escrita valer nas outras instâncias: **~5 s**. Na instância que gravou é
imediato. Em contêiner único (Coolify) o atraso é zero.

### Áreas registradas hoje

| Namespace | Prefixos | Catálogo (escritor chama / leitor chama) |
| --- | --- | --- |
| `cms.entries` | `cms:entries:published` | `contexts/cms/cache.ts`: `invalidateCmsCache("entries")` / `syncCmsCache()` |
| `cms.navigation` | `cms:navigation` | idem, área `navigation` |
| `cms.content-types` | `cms:content-types` | idem, área `contentTypes` |
| `cms.categories` | `cms:categories` | idem, área `categories` |
| `media.library` | `media:assets:` | `contexts/media/cache.ts`: `invalidateMediaLibraryCache()` / `syncMediaCache()` |
| `extensions.states` | `extensions:states:` | `contexts/extensions/cache.ts`: `invalidateExtensionStatesCache()` / `syncExtensionsCache()` |
| `auth.users` | `auth:user-session:` | `contexts/auth/user-session-cache.ts`: `invalidateUserSessionCache()` |

São **áreas grossas**, de propósito: tags finas por entidade (`entry:<id>`) fariam a tabela crescer sem
limite e não ajudam enquanto o L1 é por processo. Quem escreve uma entrada invalida *todas* as
entradas publicadas em cache, não só aquela.

## 3. Settings e RBAC: mecanismos próprios

Mesma ideia (contador em `cache_versions`, checagem a cada 5 s), mas fora do barramento:

- **Settings** (`contexts/settings/settings-cache-version.ts`, namespace `settings`). Qualquer
  `setSetting` incrementa a versão; leitores chamam `syncSettingsCacheVersion()` e, se mudou,
  descartam **todo** o prefixo `settings:`. O prefixo `settings:derived:` abriga valores calculados a
  partir de settings (ex.: a configuração de marca) e cai junto. `forgetSettingsByPrefix` cobre quem
  apaga linhas fora do `setSetting` (hoje: desinstalar plugin com `purgeData`).
- **RBAC** (`contexts/rbac/user-context-cache.ts`, namespace `rbac.user-context`). Guarda o contexto
  de permissões por usuário (5 min). `invalidateUserContext(userId | userIds[])` remove localmente e
  incrementa a versão; as outras instâncias limpam tudo em até 5 s. É sensível a segurança (remoção de
  papel), por isso continua isolado e testado à parte.

Migrar os dois para o barramento único está em "Próximos passos" do `docs/cache-redesign.md`.

## 4. Dedupe por requisição (`cache()` do React)

Vários pontos do mesmo render pedem o mesmo dado. `cache()` do React garante uma leitura por
requisição, e o cache em memória (camada 1) garante uma entre requisições. Dois usos centrais:

- **Ficha do usuário logado** (`getUserSessionSnapshot`): antes eram 3 leituras de `users` por página
  logada (callback de sessão, status de cadastro do layout, avatar). Agora é no máximo uma por 30 s.
  Segurança: bloquear, remover, revogar sessões ou trocar senha passam por um service do context
  `auth`, que chama `invalidateUserSessionCache()` **depois de gravar**; `user-session-cache.test.ts`
  confere que todo store que altera `users` tem esse gatilho no service.
- **Marca** (`platform/brand/get-brand-config.ts`): lida ~4 vezes por página (cabeçalho, rodapé,
  metadados, manifest). Agora uma vez por requisição e, entre requisições, 60 s em memória. **Só entra
  no cache se toda mídia escolhida for pública**; mídia restrita resolve diferente conforme quem
  pergunta.

Resultado, com o cache aquecido: uma página logada faz **zero consultas** para usuário, tema, plugins,
marca e menu. O que muda por pessoa (permissão de item de menu, avatar) continua filtrado por
requisição sobre o dado em cache.

## 5. Cache de página para o visitante anônimo (nginx, só self-host)

Guia de montagem: `docs/self-host/page-cache.md`. Aqui, como as peças se encaixam.

Um nginx fica na frente do app e guarda o HTML pronto. O Next não deixa a página definir cabeçalho de
resposta e o `src/proxy.ts` roda **antes** da página, então a decisão viaja pela memória do processo:

1. Durante o render, a página chama `rememberPageCacheability(pathname, cacheable)`
   (`platform/page-cache/remember-current-page.ts`). Só a **home, categorias e entradas públicas do
   CMS** declaram `cacheable = true`. Fica em `page-cache:decision:<pathname>` por 600 s.
2. No pedido **seguinte** ao mesmo caminho, o `proxy.ts` chama `pageCacheSecondsFor(...)`. Se der
   `> 0`, marca a resposta com `X-Accel-Expires: <segundos>` e `X-Accel-Buffering: yes`.
3. O nginx (`deploy/page-cache/default.conf.template`) **ignora `Cache-Control`/`Expires`** do app e
   só guarda resposta que veio marcada. A chave é `scheme://host/uri`.

`pageCacheSecondsFor` devolve `0` (não marca) se **qualquer** condição falhar:

- `VENORE_PAGE_CACHE_SECONDS` ausente ou `<= 0` (máximo aceito: 3600);
- método diferente de `GET`/`HEAD`;
- há cookie de bypass: `authjs.session-token`, `__Secure-authjs.session-token` (inclusive os pedaços
  `.0`, `.1`...), `venore-theme-preview`, `nav-mode`, `sidebar-collapsed`;
- a URL tem `_rsc` (navegação interna do Next);
- o caminho não foi marcado como guardável num render anterior;
- o pedido é do fluxo de instalação (query param de install, `installKey` no `proxy.ts`).

O nginx repete a mesma lista de cookies (`map $http_cookie`); `page-cache.test.ts` confere que as duas
listas não divergem. Ele também só guarda status 200, nunca resposta a `POST`, e desvia `_rsc`.

Comportamento do nginx quando a cópia vence: entrega a antiga uma vez e renova em segundo plano
(`proxy_cache_background_update`), junta pedidos simultâneos numa renderização só
(`proxy_cache_lock`) e, com o app fora do ar, segue entregando a última cópia. Cabeçalho de
diagnóstico: `X-Venore-Page-Cache` (`HIT`, `MISS`, `BYPASS`, `STALE`, `UPDATING`).

**Nunca é guardado:** páginas de plugin (portal, votação, telão, `/ext/...`), `/admin`, `/login`,
`/api`, 404, redirecionamento, erro, resposta com `Set-Cookie`.

Consequências a conhecer:

- Uma mudança de conteúdo leva até `VENORE_PAGE_CACHE_SECONDS` para aparecer ao anônimo; o logado vê
  na hora.
- A primeira visita a um caminho depois de reiniciar o app não é guardada (a marcação vem do render
  anterior).
- **Views de entrada** são contadas pelo navegador (`/api/entry-views`), não no render. Vale para todas
  as instâncias, com ou sem nginx. Robô sem JavaScript não conta.
- Todos os anônimos recebem o mesmo nonce de CSP durante a vida da cópia (vai junto com o HTML, então
  a página funciona; a proteção contra script injetado fica um pouco mais fraca).
- **Só funciona em `next start`** (proxy e render no mesmo processo Node, estado em `globalThis`). Na
  Vercel o proxy roda em outra função: nada é marcado e nada muda. Em instância só para membros não
  há ganho: o anônimo recebe um redirecionamento que nunca é guardado.

## 6. Cabeçalhos HTTP (navegador e CDN)

Independentes das camadas acima:

| Rota | `Cache-Control` |
| --- | --- |
| Mídia pública (`platform/media-serving/serve-media.ts`) | `public, max-age=3600`; restrita: `private, no-store` |
| Ícone de app (`api/apps/[key]/icon`) | `public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800` |
| Manifest de app e `native/apps/[key]/latest` | `public, max-age=0, s-maxage=60, must-revalidate` |
| `manifest.webmanifest` | `public, max-age=0, must-revalidate` |
| `rss.xml` | `public, max-age=300` |
| `api/category-entries` | `private, max-age=30` + `Vary: Cookie` |
| Exportações, APK, `api/health` | `no-store` |

Mídia `immutable` foi descartada: `normalize-asset-original` regrava a mesma chave de armazenamento.

## Receitas

### Adicionar cache a uma leitura de context existente

1. Escolha o prefixo da área (ex.: `cms:categories`) e use-o como começo da chave.
2. Leitor: `await sync...Cache()` do catálogo do context, depois `getCache(key)`; no miss, leia do
   banco e `setCache(key, valor, ttl)`.
3. Escritor: depois de gravar, `await invalidate...Cache(área)`. **Nunca** chame
   `invalidateCacheByPrefix` direto num service: ele só limpa a instância local. (Há um lint planejado
   contra isso em `contexts/*/features/**`; ainda não existe.)
4. Não guarde nada que dependa de quem pergunta (permissão, mídia restrita) sem separar a chave por
   ator ou sem filtrar depois da leitura.

### Criar uma área nova num context

Crie `contexts/<nome>/cache.ts` no molde de `contexts/cms/cache.ts`: um catálogo
`{ namespace, prefixes }`, `registerSharedCacheNamespaces(...)` no carregamento, e duas funções
exportadas (`sync...` e `invalidate...`). Namespace no formato `<context>.<área>`. Não precisa de
migration: reaproveita `platform.cache_versions`.

### Plugin

O SDK (`src/sdk/index.ts`) exporta `registerSharedCacheNamespaces`, `syncSharedCache` e
`invalidateSharedCache`. Use o namespace `plugin.<chave>.<área>`. O `getCache`/`setCache` cru continua
exportado por compatibilidade, mas sem invalidação entre instâncias.

### "Salvei e não mudou": por onde olhar

1. É anônimo no self-host com `VENORE_PAGE_CACHE_SECONDS`? Espere até esse tempo ou veja o
   `X-Venore-Page-Cache` da resposta.
2. Há mais de uma instância? Espere ~5 s (versão em `platform.cache_versions`).
3. O escritor chama a função de invalidação **depois** de gravar? Sem isso só o TTL salva.
4. A chave começa com um prefixo registrado numa área? Prefixo fora de qualquer área nunca é
   invalidado entre instâncias.

## Variáveis de ambiente

| Variável | Efeito | Padrão |
| --- | --- | --- |
| `VENORE_CACHE_MAX_ENTRIES` | limite de entradas do cache em memória (`0` = sem limite) | 5000 |
| `VENORE_PAGE_CACHE_SECONDS` | segundos que o nginx guarda a página do anônimo (máx. 3600; `0` desliga) | 0 |
| `VENORE_UPSTREAM` (no recurso do nginx) | `<nome-interno-do-app>:3000` | — |

## Limites conhecidos e próximos passos

- Cache em memória é por processo: cada instância mantém o seu e o custo de aquecer se repete.
- Invalidação por área grossa: gravar uma entrada derruba todas as entradas publicadas em cache.
- Settings e RBAC ainda fora do barramento único (2 consultas extras a cada 5 s por instância).
- Não há página `/admin/cache` nem limpeza manual; `getCacheStats()` existe mas não é exposto.
- Cache de página só no self-host; na Vercel não há equivalente (o spike de CDN está no branch
  `spike/edge-page-cache`).
- Views por beacon/`after()` e cache de página atrás de flag, ligado só na instância pública, estão
  listados em `docs/cache-redesign.md`.
