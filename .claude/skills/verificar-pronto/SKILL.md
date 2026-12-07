---
name: verificar-pronto
description: Confere o Definition of Done (AGENTS.md §6) sobre o diff atual, rodando só os gates que o diff exige, e devolve uma checklist curta. Use antes de comitar uma feature, abrir PR, ou quando pedirem "está pronto?", "verifica antes do PR", "roda os checks".
---

# Verificar pronto

Objetivo: rodar o mínimo que prova o DoD para **este** diff, com saída curta. Não conserte nada no meio: rode tudo,
depois reporte; conserto é passo seguinte, com o usuário.

## 1. Ler o diff (só nomes)
`git diff --stat origin/main...HEAD` + `git status --short` (inclui o que não foi comitado).

## 2. Gates — sempre, nesta ordem
1. `npm run lint -- --quiet`
2. `npm run typecheck`
3. `npm run test -- --reporter=dot` (~30 s; a suíte inteira, não só os arquivos tocados — boundaries e
   snapshots pegam efeito em outro lugar)

## 3. Gates — conforme o diff
| Diff toca | Rode |
| --- | --- |
| `package.json`, `instances/**`, `scripts/gen-*` | `npm run gen:registries:strict` |
| `src/themes/**`, `*.css`, `src/theme-sdk/**`, `src/platform/theme-*/**` | `npm run theme:check -- --no-browser` |
| dependência `@venore/plugin-*` | `npm run test:plugins -- --reporter=dot` |
| `*.integration.test.ts`, ou `store.ts` de mais de um context | `npm run test:integration` — só com `TEST_DATABASE_URL`; sem ela, marque **não verificado** (nunca use `DATABASE_URL`) |
| `drizzle/**` ou `src/plugins/*/migrations/**` | conte os `.sql` da pasta vs `entries` do `meta/_journal.json` dela (core: `drizzle/meta/_journal.json`); têm de bater |
| arquivo `"use server"` novo | `server-actions-authorization.test.ts` já roda no passo 2; action pública de verdade precisa estar em `PUBLIC_ACTIONS` com motivo |

## 4. Itens que não são comando (confira lendo o diff)
- Fluxo de camadas e `OperationResult` (§1) — handler sem `store`, service sem `db`.
- Use case novo tem `service.test.ts` (e `handler.test.ts` se valida/autoriza).
- Nenhuma cor crua; `src/components/ui/**` intocado (`git diff --stat` não lista nada lá).
- UI nova: classes mobile primeiro (`sm:` → `md:` → `lg:` …). Verificação visual em um breakpoint mobile e um
  desktop é **manual** — diga se foi feita ou não.
- Página admin nova usa o loader de `src/platform/admin-shell/get-*-page-data.ts`.

## 5. Resposta
Uma linha por gate: `✅ / ❌ / ⏭ (não se aplica) / ⚠ não verificado` + motivo curto; para ❌, o primeiro erro com
`arquivo:linha` (≤ 5 linhas de log). Termine com "pronto" ou "falta: …". Testes falhando em massa com diff pequeno
no Windows? Confira `git ls-files --eol | grep -c w/crlf` — tem de dar 0 (`.gitattributes` força LF).
