# Redesenho do sistema de cache do Venore Docks

Data: 2026-12-07. Proposta de design, **revisada e com a primeira parte de C1 implementada** (seção 0).
Complementa `docs/plano-sites-publicos.md` (fases 1 e 2). Next em uso: 16.3.6 (docs lidos em
`node_modules/next/dist/docs/01-app`).

Legenda: **[V]** verificado no código ou nos docs do Next; **[R]** relatado por revisão de subagente,
não reconferido; **[H]** hipótese/decisão de projeto, precisa de spike.

---

## 0. Revisão e o que já foi implementado (2026-12-07)

Revisão feita contra o código antes de implementar, com publicação direta em `main` (que vai para todas
as instâncias). Critério: só entra o que é compatível com o que está no ar e testável sem deploy.

**Mudanças em relação ao desenho abaixo**
1. **Áreas, não tags finas.** A invalidação entre instâncias usa áreas grossas (`cms.entries`,
   `cms.navigation`, `cms.content-types`, `cms.categories`, `media.library`) como linhas de
   `platform.cache_versions`. Tags por entidade (`entry:<id>`) fariam a tabela crescer sem limite e não
   ajudam enquanto o L1 for por processo. Sem migration: reaproveita a tabela que já existe. A tabela
   `cache_tags` fica para quando houver cache de página por tag (C2).
2. **Settings e RBAC ficam no mecanismo próprio** por enquanto (funciona, tem teste, e RBAC é sensível a
   segurança). Migrar os dois para o barramento único economiza 2 consultas a cada 5 s por instância.
3. **Mantidos de propósito:** leitura do tema com `skipCache` (nem 5 s de atraso é aceitável ali) e
   registro de plugins por requisição sem cache entre requisições. São decisões documentadas no código.
4. **Mídia `immutable` descartado:** `normalize-asset-original` regrava a mesma chave de armazenamento.
5. **C2 muda de forma.** Dois layouts raiz exigem reescrever o caminho de render inteiro (a sessão é lida
   em uns dez pontos) e mexer nos arquivos congelados do tema v8. Alternativa a provar num deploy de
   preview: cache na CDN da Vercel. Fatos da documentação da Vercel **[V]**: `Vercel-CDN-Cache-Control`
   vale para respostas de função; `Vercel-Cache-Tag` (ou `addCacheTag`) etiqueta a resposta;
   `invalidateByTag` (`@vercel/functions`) marca a tag como velha e revalida em segundo plano. O risco que
   o spike precisa eliminar: **a chave da CDN é a URL, não a sessão**. Sem separação comprovada, um
   usuário logado receberia o HTML anônimo. O spike precisa mostrar: requisição com cookie de sessão,
   preview ou rascunho nunca recebe a cópia cacheada; o proxy consegue marcar a resposta; o nonce do CSP
   vai junto com o HTML (fica coerente). No self-host não há equivalente; a página continua dinâmica.
6. **Contagem de views fora do render** continua pré-requisito de qualquer cache de página.

**Implementado agora (C1, parte 1)**
- `infrastructure/cache/shared-cache.ts`: `registerSharedCacheNamespaces`, `syncSharedCache` (no máximo
  1 consulta a cada 5 s para todas as áreas, leitores concorrentes compartilham a consulta) e
  `invalidateSharedCache` (limpa local na hora e publica todas as áreas num `INSERT` só; falha ao
  publicar não derruba a escrita).
- Catálogos por context: `contexts/cms/cache.ts` (`invalidateCmsCache("entries", "navigation", ...)`) e
  `contexts/media/cache.ts` (`invalidateMediaLibraryCache`). Os 30 pontos de escrita usam essas funções;
  os 9 leitores sincronizam antes de ler. Atraso máximo nas outras instâncias: ~5 s (antes: até o TTL,
  de 30 a 300 s).
- `memory-cache.ts`: limite de entradas com despejo do menos usado (padrão 5000,
  `VENORE_CACHE_MAX_ENTRIES`, 0 desliga) e contadores (`getCacheStats`). API antiga intacta.
- SDK de plugin: exporta as três funções de `shared-cache` (namespace `plugin.<chave>.<área>`). O
  `getCache/setCache` cru continua exportado (compatibilidade).
- Testes unitários: `src/test-support/unit-setup.ts` simula `cache-version` para nenhum teste unitário
  tocar o banco.

**Spike de C2 na Vercel (branch `spike/edge-page-cache`, não mesclado).** Produção roda no Coolify
(`docs/self-host/coolify.md`); a Vercel é só teste e desenvolvimento, então a CDN da Vercel **não é o
caminho de produção**. O que o spike mediu e que vale para qualquer cache na frente do app:
- **Cabeçalho de cache posto no `proxy.ts` não controla cache nenhum** na frente: o proxy roda antes do
  cache, e seus cabeçalhos são reaplicados a cada resposta (o CSP saiu com nonce novo a cada HIT). O
  controle tem que vir da resposta guardada (ou de regra do próprio servidor de cache).
- **Nonce do CSP:** só fica coerente se o cache guarda cabeçalhos e corpo juntos. Cache que recebe
  cabeçalhos do app por fora (como o proxy na Vercel) quebra o CSP em modo `enforce`.
- **O Next tira os cabeçalhos `rsc`/`next-router-*` antes do `proxy.ts`:** o proxy não consegue saber
  que é navegação RSC. Uma requisição com `RSC: 1` sem `_rsc` recebe `text/x-component` na mesma URL do
  HTML (com `Vary: rsc, next-router-state-tree, ...`). O cache precisa decidir pelo cabeçalho bruto
  (pular quando há `rsc`), ou um pedido malicioso envenena a página para todos.
- **Reescrita com parâmetro interno separa a chave** (cópia com cookie tinha outra idade). Mas o
  melhor é o cache **nem consultar** a cópia quando há cookie pessoal (bypass antes da busca).
- **O Portal do Colaborador está em "só membros":** visitante anônimo só recebe redirecionamento.
  Cache de página anônima só rende na instância de site público.

**C2 para o Coolify (um container `next start` atrás do proxy do Coolify).** Opções:
- **A. Micro-cache num proxy reverso na frente do app** (nginx, ou Caddy/Traefik com Souin): cache de
  30 a 60 s para GET de HTML anônimo, servindo cópia velha enquanto atualiza; pula o cache quando há
  cookie de sessão/preview/preferência, cabeçalho `rsc`/`next-router-*`/`next-action` ou rota privada.
  Guarda cabeçalho e corpo juntos (nonce coerente). Não mexe no código de render. Publicação aparece
  em até um TTL (ou purga, se o proxy tiver).
- **B. Cloudflare na frente do domínio** com regra de cache por cookie e cabeçalho: mesmo efeito, mais
  CDN geográfica. Depende de como o domínio está hoje.
- **C. Dentro do Next** (grupo anônimo + ISR, o desenho original): invasivo (render inteiro e arquivos
  congelados do tema v8). No self-host de um container o `revalidateTag` funciona local.

**Próximos passos, em ordem**
1. Escolher A, B ou C para o site público no Coolify; montar com teste de vazamento.
2. Views por beacon/`after()`; depois, cache de página atrás de flag, ligado só na instância pública.
3. Settings e RBAC no barramento único; página `/admin/cache` com `getCacheStats` e limpeza manual.
4. Lint contra `invalidateCacheByPrefix` direto em `contexts/*/features/**`.

---

## 1. Objetivo

Um sistema de cache único, que sirva a quatro usos sem que um atrapalhe o outro:

| Uso | Quem vê | Exigência principal |
|---|---|---|
| **Site público** | anônimo, muito tráfego | HTML servido sem render nem banco; atualização em segundos após publicar |
| **Portal / intranet** | logado, conteúdo por papel | dados de domínio rápidos; nada de vazar conteúdo entre pessoas |
| **Admin** | equipe | sempre fresco; só dados de apoio em cache curto |
| **Plugins** | todos | ferramentas internas alimentando páginas públicas sem expor internals |

Princípios: (1) cachear **dados por tag** com invalidação explícita; (2) cachear **páginas só para o
público anônimo**; (3) personalizar por **ilhas no cliente**, não por render do servidor; (4) **um único
barramento de invalidação** que funcione na Vercel e no self-host; (5) cache sempre **observável** e
sempre com **dono** (cada chave tem contexto responsável e TTL).

## 2. Estado atual

**Camadas hoje**
- `infrastructure/cache/memory-cache.ts` **[V]**: `Map` em `globalThis`, TTL por chave, invalidação por
  **prefixo** (`invalidateCacheByPrefix("cms:navigation")`). Sem limite de tamanho, sem tags, sem métricas.
- Entre instâncias só há coordenação para **dois** domínios, ambos por contador em `platform.cache_versions`
  consultado a cada 5 s: settings (`settings-cache-version.ts`) e papéis do usuário
  (`rbac/user-context-cache.ts`) **[V]**.
- Cerca de 27 chamadores no core usam `getCache`/`setCache` com TTL de 30 a 300 s **[V]**: entrada por slug
  (60 s), listagem de entradas (60 s), menus (60 s), tipos de conteúdo (30 s), categoria por slug (300 s),
  mídia e estatísticas (300 s), settings (300 s), contexto RBAC (5 min).
- Plugins recebem o mesmo cache em memória pelo SDK (`sdk/index.ts:18`) **[V]**, sem namespace, cota ou tags.
- Páginas: tudo `force-dynamic` **[V]**; `revalidatePath` só em ações de admin **[R]**; não há `revalidateTag`,
  `unstable_cache` nem `cacheComponents` **[V]**.

**Problemas**
1. **Invalidação não atravessa instâncias** para entradas, menus, categorias, tipos de conteúdo e mídia:
   a instância que salvou limpa a si mesma e as outras servem o valor antigo até o TTL (30 a 300 s) **[V]**.
   O próprio código já comenta isso para `cms:content-types`.
2. **Invalidação espalhada**: ~40 serviços chamam `invalidateCacheByPrefix` com strings soltas. Esquecer
   uma chamada é um bug silencioso.
3. **Em serverless o cache em memória rende pouco** (cada instância é fria e efêmera) e não é limitado.
4. **Dados quentes ficam sem cache**: config publicada do tema (`skipCache`) e registro de plugins ativos
   são lidos do banco a cada requisição **[R]**.
5. **Nenhum cache de página**, e a causa não é só a sessão: nonce de CSP gerado em toda requisição (mesmo em
   `report-only`), `headers()` no layout raiz, cookie de preview lido sempre, contador de views gravado no render
   **[V/R]**.
6. **Nada mede o cache**: não há taxa de acerto, nem como saber por que uma página está lenta ou velha.
7. **Plugin pode furar ou vazar cache** (lê sessão dentro de bloco; guarda dado de usuário em chave global) e
   nada o impede.

## 3. Camadas do desenho

```
 Navegador ── Service Worker / HTTP cache do cliente                         (C4)
     │
 CDN / borda ── Cache-Control padronizado (presets)                          (C3)
     │
 Cache de página (ISR/Full Route Cache) ── só anônimo, por tag               (C2)
     │
 Cache de dados  cached(fn,{key,tags,ttl}) ── L1 em memória + tags no banco  (C1)
     │
 Memoização por requisição (React cache())                                   (C0)
```

### C0 — por requisição
`React.cache()` continua para deduplicar leituras dentro de um render. Sem mudança.

### C1 — cache de dados (o núcleo novo)
Um único módulo em `infrastructure/cache/` com esta superfície:

```ts
cached(loader, {
  key: ["cms", "entry-by-slug", categoryId, slug],   // estruturada, nunca string solta
  tags: [tag.entry(id), tag.category(categoryId)],   // vem de um catálogo tipado
  ttl: "content",                                    // classe: static | content | hot | session
  vary: "public",                                    // public | role:<id> | user:<id>
})
invalidateTags([tag.entry(id), tag.entries()])       // único ponto de invalidação
```

- **Armazenamento L1:** memória do processo, **limitada** (LRU por contagem/bytes), com *singleflight*
  (duas leituras simultâneas da mesma chave viram uma ida ao banco).
- **Tags no banco:** generalizar `platform.cache_versions` para `platform.cache_tags(tag, version, updated_at)`.
  Quem escreve faz `invalidateTags`; cada instância lê, no máximo a cada ~5 s, **uma única consulta**
  (`where updated_at > $ultimaLeitura`) e descarta as chaves locais que carregam essas tags. Isso substitui o
  contador por namespace e cobre cms, mídia, menus, settings, RBAC e plugins com um só mecanismo. Segue a
  mesma ideia de `refreshTags()`/`updateTags()` que os docs do Next descrevem para multi-instância **[V]**.
- **Classes de TTL** (substituem números espalhados): `static` (1 h; config de tema, plugins ativos),
  `content` (5 min; entradas, menus), `hot` (30 s; contagens), `session` (5 min; contexto RBAC por usuário).
  TTL é rede de segurança; a invalidação por tag é o mecanismo principal.
- **Variação explícita (`vary`):** chave compartilhada só com `public`. Dado dependente de papel ou usuário
  carrega isso na chave. Hoje menus filtram por permissão **[R]**; isso passa a ser declarado, não implícito.
- **Contrato com o Next:** `invalidateTags` também chama `revalidateTag` (cache de página, C2). Um único comando
  invalida dados e páginas. O wrapper `cached()` isola a implementação, então trocar `unstable_cache` por
  `'use cache'` no futuro é uma mudança local.
- **Compatibilidade com AGENTS.md:** cada context ganha um `cache.ts` com seu catálogo de tags e funções
  `invalidate*`, expostas pelo barrel; services chamam isso, nunca `invalidateCacheByPrefix`. Um lint
  proíbe `getCache/setCache/invalidateCacheByPrefix` fora de `infrastructure/cache`.

### C2 — cache de página (só anônimo)
Este é o ponto que mais pesa. Fatos dos docs do Next 16.3.6 **[V]**:
- Nonce de CSP exige renderização dinâmica; desativa estático e ISR; PPR é incompatível com nonce.
- `use cache` em memória **não persiste** em serverless; `use cache: remote` exige handler customizado.
- ISR por rota (`revalidate` + `revalidateTag`) funciona **sem** `cacheComponents`; `generateStaticParams`
  pode retornar `[]` para adiar tudo para a primeira visita.
- Na Vercel, `revalidateTag` é global; fora dela cada instância invalida só a si, a menos que se escreva um
  `cacheHandler` com `updateTags/refreshTags`.

**Decisão proposta [H]: não ligar `cacheComponents` agora.** Motivos: (a) incompatível com o CSP por nonce atual;
(b) trocaria `dynamic`/`revalidate` em todas as rotas e blocos de plugin; (c) o ganho que queremos (HTML
anônimo cacheado) sai com ISR por rota. Revisar depois dos spikes, mantendo o `cached()` como camada isolante.

**Estrutura:**
1. **Dois layouts raiz** (route groups): um para o grupo anônimo, outro para o dinâmico. O `app/layout.tsx`
   atual lê `headers()` e hoje torna tudo dinâmico **[V]**; o grupo anônimo não pode herdar isso.
2. **Rota anônima interna** (ex.: `app/s/[[...slug]]`) com ISR, tags e `generateStaticParams` vazio.
3. **Proxy decide o destino:** sem cookie de sessão, sem cookie de preview de tema e sem token de rascunho,
   reescreve para o grupo anônimo; com qualquer um deles, segue para o grupo dinâmico. Mesma regra para admin e
   `/ext`. A lógica de conteúdo fica em componentes compartilhados (não duplica).
4. **Layout anônimo sem estado de requisição:** pathname via `params`, tema vindo só da config publicada,
   menu do usuário como **ilha** que busca `/api/me` depois do carregamento, recolhimento da rail como
   preferência de cliente (localStorage + classe).
5. **Visibilidade:** o grupo anônimo só serve conteúdo `public`. Entrada `authenticated` responde como hoje
   (não encontrada/redirecionamento) e **nunca** é guardada em HTML compartilhado. Resposta "não encontrada"
   tem tag e TTL curto, para que publicar depois a faça aparecer.
6. **Contagem de views** sai do render: beacon (`sendBeacon`) para uma rota de API, com amostragem.
7. **Estados globais viram tags:** manutenção, "só membros", marca, locale e tema publicam `settings:*` e
   `theme`; alterar qualquer um invalida o grupo anônimo inteiro.

### C3 — borda e CDN
Presets únicos de `Cache-Control` em um módulo (`public-immutable`, `public-swr`, `private-no-store`):
mídia (URL já tem UUID → `immutable`, hoje 1 h **[R]**), sitemap/robots/RSS, feed publicado (com `ETag` e
304), `manifest`, `health` (no-store). Nenhuma rota escolhe cabeçalho à mão.

### C4 — cliente
Service worker e página offline continuam. `/sw.js` segue sem cache. O cache de navegação do Next não muda.

## 4. Catálogo de tags e eventos de invalidação

| Evento | Tags invalidadas |
|---|---|
| Publicar/editar/arquivar/agendar entrada | `entry:<id>`, `category:<id>`, `entries`, `sitemap`, `feed`, `search` |
| Editar menu ou item | `menu:<local>`, `menus` |
| Publicar tema / opção / paleta | `theme` (e todo o grupo anônimo) |
| Alterar setting (marca, locale, manutenção, só membros) | `settings:<chave>` |
| Mudar papel/permissão | `rbac:user:<id>` (e `rbac` se for papel) |
| Mídia (upload, troca de visibilidade, exclusão) | `media:<id>`, `media-list` |
| Plugin atualiza dado público | `plugin:<chave>[:<recurso>]` |
| Sincronização do feed (opção A) termina | `plugin:feed:<provedor>` |

- Publicação **agendada** emite as mesmas tags ao virar publicada (`cms/scheduling.ts`). A granularidade é a do
  cron: hoje a cada 5 min via GitHub Actions **[R]**; documentar esse atraso ou usar cron mais fino.
- Um **teste de contrato por context** garante que toda escrita relevante chama o `invalidate*` correspondente.

## 5. Plugins

- SDK novo: `pluginCache(pluginKey)`. Chaves e tags recebem o prefixo `plugin:<chave>:` automaticamente, TTL é
  obrigatório e há cota por plugin. O `getCache/setCache` cru sai do SDK.
- **Contrato de cache em blocos e rotas públicas:** cada bloco/rota de plugin declara
  `cache: "public" | "viewer" | "none"` (padrão `none`) e, quando `public`, suas tags. O renderer do grupo
  anônimo recusa ou troca por ilha de cliente o que não for `public`.
- Plugin que muda dado público chama `invalidateTags(["plugin:<chave>…"])`. Endpoint de revalidação assinado
  (HMAC) para a instância pública receber o aviso da interna (conexão por feed, opção A).
- Plugins internos continuam fora da instância pública (já é possível por `instances/*.json`).

## 6. CSP e cache

O CSP atual gera nonce em toda requisição, inclusive em `report-only` **[V]**. Para o grupo anônimo:
- **Opção 1 [H]:** `script-src 'self' 'unsafe-inline'` + `object-src 'none'`, `base-uri`, `frame-ancestors`,
  `form-action`, sem `eval`. Funciona com HTML estático; XSS armazenado fica mitigado só por sanitização do
  conteúdo (hoje já existe no rich text e no SVG **[R]**).
- **Opção 2 [H]:** SRI experimental do Next (hashes dos arquivos), que mantém estático; os docs avisam que
  **não cobre scripts gerados dinamicamente** e é experimental **[V]**, então pode quebrar os scripts inline
  que o Next injeta em páginas estáticas.
- Manter nonce nos grupos autenticado e admin. Scripts de terceiros (analytics, consentimento) entram por
  origem declarada no tema/plugin.
Decisão de produto + segurança; depende do spike S3.

## 7. Observabilidade e operação

- Contadores por namespace (acerto, falha, stale, regeneração) no buffer de logs já existente
  (`observability`), sem escrita síncrona por requisição.
- Cabeçalho `x-venore-cache: HIT|MISS|STALE|BYPASS` em páginas (ligável por env).
- Página **/admin/cache**: estado por namespace, limpar por tag ou tudo, trilha de auditoria da limpeza.
- Testes: cabeçalhos de cache por rota; vazamento (conteúdo `authenticated` nunca em resposta anônima
  cacheada); publicar → página atualiza; preview e admin nunca cacheados; carga com e sem cache.

## 8. Vercel × self-host

| | Vercel | Self-host (ex.: Coolify, 1 contêiner) |
|---|---|---|
| Cache de página | gerenciado pela plataforma; `revalidateTag` global **[V]** | disco local; `revalidateTag` vale na própria instância |
| Várias réplicas | não se aplica | exige `cacheHandler`/`cacheHandlers` com tags no banco **[V]** (fase opcional) |
| L1 de dados | por instância (pouco valor) | persistente (muito valor) |
| Tags entre instâncias | tabela `cache_tags` + `revalidateTag` | idem; com 1 contêiner o L1 já basta |

## 9. Fases (substituem as fases 1 e 2 do plano anterior)

**Fase 0 — Spikes (2 a 4 dias).** Decidem o desenho de C2.
- **S1** reescrita no proxy + ISR gera `HIT` na Vercel e no self-host? 
- **S2** dois layouts raiz, sem `headers()` no grupo anônimo, renderizam estático?
- **S3** CSP do grupo anônimo (opção 1 ou 2) com tema, plugins e scripts do Next, em `enforce`.
- **S4** assinatura e semântica de `revalidateTag`/`updateTag` nesta versão (docs `revalidateTag.md`).
- Linha de base medida: queries por página, TTFB, taxa de acerto atual.

**Fase 1 — C1 e correções de base (1 a 2 semanas).**
- `cached()` + tags + `cache_tags`; migrar settings e RBAC primeiro (já têm versão), depois CMS e mídia.
- Catálogo de tags por context e lint contra o uso cru.
- Cachear config de tema e registro de plugins (`static`); views por beacon; presets de `Cache-Control`.
- Saída: invalidação cruza instâncias para todos os domínios; testes de contrato passando.

**Fase 2 — C2 página anônima (2 a 3 semanas).** Layouts raiz separados, rota anônima ISR, proxy,
ilhas de cliente, CSP do grupo, regras de visibilidade e testes de vazamento. Saída: visita anônima servida
do cache sem ida ao banco; TTFB e Lighthouse melhores que a linha de base.

**Fase 3 — Plugins.** `pluginCache`, contrato `cache` em blocos/rotas, endpoint de revalidação assinado, feed (A).

**Fase 4 — Operação.** `/admin/cache`, métricas, carga, e (se houver réplicas fora da Vercel) `cacheHandler` com tags no banco.

## 10. Riscos
- **Vazamento de conteúdo `authenticated`** no HTML compartilhado: risco principal; mitigado por separação
  de grupos, `vary` explícito e teste automatizado.
- **Reescrita do proxy + cache da Vercel** pode não gerar `HIT` (S1). Plano B: variar por cabeçalho no CDN
  ou mover o grupo anônimo para domínio/rota própria.
- **Dois layouts raiz** geram recarga completa ao navegar entre os grupos (ex.: do site público para o login). [H]
- **Mudança de comportamento dos plugins** (contrato `cache`): padrão `none` mantém o que existe, mas o
  site público só acelera para o que for marcado `public`.
- **Atraso de invalidação** de publicação agendada (granularidade do cron).

## 11. Não verificado
Contagem real de queries e acertos; se cada chave de cache do core guarda dado dependente de usuário (a
checar um a um na Fase 1); comportamento exato de `revalidateTag` nesta versão e em ISR com reescrita; o que
os plugins (repositórios `venore-plugin-*`) guardam no cache em memória hoje.

## 12. Decisões necessárias
1. Aceitar **não ligar `cacheComponents` agora** (ISR por rota + `cached()` isolante)?
2. CSP do grupo anônimo: **opção 1** (`'unsafe-inline'` com demais proteções) ou **opção 2** (SRI experimental)?
3. Aceitar o grupo anônimo em **rota interna com reescrita** (e a recarga ao trocar de grupo)?
4. Self-host com mais de uma réplica está nos planos? (define se o `cacheHandler` entra na Fase 4.)
