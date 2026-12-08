# Teste de Cache Components (opção B) — preparo

Preparado em 2026-12-08 para o teste da semana seguinte. Decisão de origem: seguir agora com o cache
próprio (opção A: `memory-cache` + gatilhos entre instâncias, 0.9.45 a 0.9.48) e avaliar, num branch
separado, adotar o cache nativo do Next 16 (`cacheComponents`, `'use cache'`, `cacheTag`,
`updateTag`/`revalidateTag`). Nada daqui vai para a `main` sem aprovação.

Docs do Next usados (na versão instalada, `node_modules/next/dist/docs/`):
`01-app/02-guides/migrating-to-cache-components.md`, `.../caching`, `.../content-security-policy.md`,
`.../self-hosting.md`, `01-app/03-api-reference/03-file-conventions/02-route-segment-config/instant.md`.

## 1. Pergunta que o teste responde

Vale trocar o cache próprio pelo do Next? Medir as duas coisas:
- **Custo:** quanto quebra ao ligar (build, rotas, temas v8, plugins, testes) e quanto trabalho para
  converter.
- **Ganho:** o que o Next entrega que o cache próprio não entrega. O ganho grande seria a casca
  pré-montada da página (layout/menu/rodapé prontos, só a parte da pessoa renderizada na hora) e a
  navegação instantânea. Cache de dados em si o Next não faz melhor que o nosso no Coolify (os dois
  ficam na memória do processo).

## 2. Inventário (contado em 2026-12-08)

| Item | Quantidade | Efeito com `cacheComponents` |
| --- | --- | --- |
| `export const dynamic` em `src/` | 35 | Proibido: trocar pelo equivalente da seção "`dynamic = force-dynamic`" do guia |
| `export const revalidate` | 0 | — |
| `page.tsx` / `layout.tsx` / `route.ts` / `loading.tsx` | 51 / 3 / 25 / 8 | Validação de render instantâneo em cada página |
| Arquivos com `cookies()` / `headers()` | 7 / 12 | Dado de requisição: precisa ficar dentro de `<Suspense>` ou o segmento usa `instant = false` |
| Arquivos com `auth()`/`getCurrentUser(` | 22 | Idem (sessão lê cookie) |
| `<Suspense>` hoje | 6 arquivos | Pouca fronteira: quase tudo bloqueia o render |
| React `cache()` | 24 | Continua valendo (memo por requisição) |
| Uso de nonce | 12 arquivos | Ver seção 3 |
| `export const dynamic` em pacotes `@venore/*` | 22 | Inerte: rota de plugin não é arquivo de `app/` (os 5 despachantes genéricos decidem) |

Pontos sensíveis conhecidos:
- **Root layout** (`src/app/layout.tsx`, `(platform)/layout.tsx`) lê sessão, tema ativo, paleta e
  marca. Com Cache Components, o que é de todos (tema, marca, menu) pode ir para `'use cache'` e o que é
  da pessoa (sessão, avatar, nav-mode) para dentro de `<Suspense>`.
- **Temas v8 congelados** (`src/theme-sdk/kit/`, snapshots de paridade): mudar onde entra `<Suspense>`
  muda o markup, então os snapshots mudam no mesmo commit (regra de `css-tokens.md`).
- **Plugins:** as páginas de plugin rodam dentro dos despachantes do core; um plugin que lê sessão no
  topo vai exigir `instant = false` no despachante ou `<Suspense>` no próprio plugin (repositório dele).

## 3. Bloqueio principal: CSP com nonce

O guia de CSP do Next diz que **nonce exige render dinâmico**: página com nonce não pode ter casca
estática (o nonce muda a cada pedido). Hoje todo HTML leva nonce (`src/proxy.ts`). Sem resolver isso,
Cache Components só traz o cache de dados (que já temos) e a validação, não a casca pré-montada.

Saídas a testar:
1. **SRI (experimental no Next):** `experimental.sri` gera hash dos scripts no build; a CSP passa a
   aceitar por hash/integridade em vez de nonce. Conferir no teste: scripts inline do Next e dos temas
   (JSON-LD, script de tema/cor) continuam permitidos? `CSP_MODE` hoje é `report-only` ou `enforce`?
2. Manter nonce só nas rotas que precisam (admin, login) e casca estática no resto — exige separar o
   proxy por rota.
3. Aceitar casca dinâmica e usar Cache Components só pelo cache de dados + navegação: ganho pequeno.

## 4. Roteiro do teste (um dia)

1. Branch `spike/cache-components` a partir da `main`.
2. Opcional: skill oficial `next-cache-components-adoption`
   (`npx skills add vercel/next.js --skill next-cache-components-adoption`) — baixa de fora, pedir ok.
3. Ligar `cacheComponents: true` no `next.config.ts`; trocar os 35 `dynamic` conforme o guia.
4. Codemod `cache-components-instant-false` (adiciona `instant = false` em toda página/layout) para o
   build passar; anotar quantos erros sobram (ex.: `new Date()`/`crypto.randomUUID()` no render).
5. Converter **uma** rota de ponta a ponta como prova: uma entrada pública do CMS
   (`[...slug]/page.tsx`): marca/menu/tema com `'use cache'` + `cacheTag`, sessão em `<Suspense>`.
6. Ligar o cache de dados do Next ao nosso gatilho: `cacheTag("cms.entries")` etc., e os services que
   hoje chamam `invalidateSharedCache` passam também `revalidateTag`/`updateTag` (mesmos nomes de área).
7. Multi-instância: o padrão do Next não sincroniza instâncias. Prova de conceito de `cacheHandlers`
   com `refreshTags()` lendo `platform.cache_versions` (mesma tabela do cache próprio, sem Redis).
8. Rodar `lint`, `typecheck`, `test`, `theme:check`, build; subir preview na Vercel e medir TTFB das
   mesmas páginas do erasto-league (base em 0.9.46: mediana ~0,22 s).

## 5. Critério de decisão

- Adotar se: a casca pré-montada funcionar com a CSP (seção 3), a conversão por rota for mecânica, e
  temas/plugins não precisarem de mudança de contrato.
- Não adotar (ficar no cache próprio) se: exigir nonce fora ou mudança grande nos temas v8 / plugins
  para ganho só de cache de dados.
- Em qualquer caso, o código de negócio chama a API própria (`getCache`/`invalidate*Cache`); trocar o
  motor por baixo é local a `infrastructure/cache/` e aos catálogos `contexts/*/cache.ts`.

## 6. Antes de começar

- Banco de desenvolvimento local está sem a migration de `pinned_at` (2026-12-08): rodar
  `npm run db:migrate` nele (pedir ok) para conseguir rodar o app local.
- Ler as seções "`cookies`, `headers`, and `searchParams`", "On-demand revalidation" e
  "`generateMetadata`" do guia de migração antes do passo 5.
