---
name: novo-use-case
description: Cria um use case novo num context do core no fluxo handler → service → store → types (e view quando houver DTO), com OperationResult, barrel e testes. Use quando pedirem "criar use case", "nova feature no context X", "endpoint/ação nova que grava ou lê dado do core".
---

# Novo use case no core

Não vale para plugin (rotas e dados de plugin seguem `.claude/rules/plugin-routes.md`). Antes de escrever, abra um
use case vizinho do mesmo context como modelo — referência canônica:
`src/contexts/rbac/features/role-assignment/assign-role-to-user/`.

## 1. Onde
`src/contexts/<context>/features/<feature>/<use-case-em-kebab>/`, um arquivo por camada mesmo quando pequeno.
Leia/escreva o banco só pelo schema do próprio context (`../../../database/schema`).

## 2. Arquivos
- **`types.ts`** — `<X>Input` (o que chega), `<X>Command = <X>Input & { actor: { id: string } }` quando grava,
  `<X>Result = OperationResult<T>` (`import type { OperationResult } from "@/shared/types"`). Sem lógica.
- **`handler.ts`** — `export async function <x>Handler(input)`: valida a borda (retorna
  `{ success: false, error: { code: "<context>.<area>.<motivo>", message } }` sem lançar) →
  `authorizeActor("<permission>")` (de `@/contexts/rbac`; dentro do próprio rbac, `../../../authorize-actor`) →
  `if (!authz.authorized) return { success: false, error: authz.error }` → chama **um** service e devolve o resultado.
  Nunca importa `store`.
- **`service.ts`** — toda a regra. Escrita: `beginOperation({ useCase: "<context>.<feature>.<use-case>", actor,
  kind: "write" })` + `endOperation(handle, resultado)` em **todo** retorno; `recordAuditEvent` quando a ação
  precisa de trilha (mudança de permissão, dado pessoal, exclusão). Leitura simples pode dispensar.
  Outro context só via barrel (`@/contexts/<outro>`), nunca caminho interno.
- **`store.ts`** — só acesso a dado, via `import { db } from "@/infrastructure/database/client"`. Sem regra,
  validação ou autorização. Nunca abre conexão própria.
- **`view.ts`** — só quando a saída precisa de DTO diferente do registro (`to<X>View(record)`).

## 3. Permission nova
Declare em `src/contexts/rbac/contracts/permissions.ts`. Se o papel "admin" deve recebê-la, acrescente em
`contracts/base-role-permissions.ts` (`npm run db:update` aplica; nunca criar script de seed próprio).

## 4. Barrel
Exporte o **handler** no `src/contexts/<context>/index.ts` com o nome público sem sufixo:
`export { <x>Handler as <x> } from "./features/.../handler";`. Se só for seguro chamá-lo de um ponto de composição
em `platform/`, comente no barrel apontando o arquivo (DoD item 9).

## 5. Testes (mesmo padrão de mock do modelo)
- `service.test.ts` — `vi.mock("./store")` e `vi.mock("@/observability")`; um caso por ramo de erro + o sucesso.
- `handler.test.ts` — quando há validação de borda ou autorização: `vi.mock("./service")` e mock de
  `authorizeActor`; prova que entrada inválida não chega a autorizar e que `authorized: false` não chama o service.
- Cruza mais de um domínio de dado? `*.integration.test.ts` também (AGENTS.md §5).

## 6. Fechar
Schema mudou → `npm run db:generate` (nunca editar `_journal.json`). Depois rode a skill `verificar-pronto`.
