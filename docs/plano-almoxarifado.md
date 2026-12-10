# Plano (rascunho) — plugin Almoxarifado + integração com o Colabora

Status: rascunho de 2026-12-10, só desenho. Nenhum código escrito. Tags: **[CERTAIN]** visto no código ·
**[LIKELY]** inferência · **[UNCERTAIN]** precisa de decisão ou checagem.

## 1. Onde o código mora

- **[CERTAIN]** Plugin novo vive em repo próprio (AGENTS.md §9), não em `src/plugins/`. Nome sugerido:
  `venore-plugin-fem-almoxarifado`, key `almoxarifado` (mesmo padrão de `fem-planner`, `fem-listas-materiais`).
- Entra na instância depois de publicado (`publicar-plugin`) e listado em `instances/portal-colaborador.json`.
- Arquitetura interna igual ao Colabora: `features/<uc>/{handler,service,store,types}.ts`, `OperationResult<T>`,
  schema Postgres próprio (`almoxarifado`), migrations via `drizzle-kit generate`, rotas só em `routes/route-table.ts`.
- **[UNCERTAIN]** `fem-listas-materiais` (v0.6.0) pode ter sobreposição (catálogo de materiais?). Ler o README dele
  antes de modelar `items`, para não duplicar cadastro.

## 2. O que o Colabora é (base da integração)

- **[CERTAIN]** Central de chamados sobre o Zammad. Setor = grupo do Zammad; formulário vem do Zammad; toda escrita
  exige uma pessoa (`X-On-Behalf-Of`); o banco do Colabora guarda eventos de chamado (`ticket_events`, idempotentes).
- **[CERTAIN]** Já existe um precedente de integração: **Planner**. O Colabora expõe no barrel
  `getPlannerTicketContext` e carrega o Planner por `importActivePluginBarrel("planner")`; o contrato é estrutural
  (tipos duplicados nos dois lados, "mudar aqui = mudar lá"). A dependência opcional é declarada **por quem consome
  o contexto do chamado** (Planner), nunca pelo Colabora, senão vira ciclo no grafo de dependências e bloqueia os dois
  (`manifest.ts` do Colabora, comentário).
- **[CERTAIN]** Não vi hook/evento público "chamado mudou de estado" para outro plugin consumir.

## 3. Integração: três pontos de contato

| # | Ponto | Como | Mexe no Colabora? |
| --- | --- | --- | --- |
| A | **Requisição de material = chamado no setor "Almoxarifado"** | Setor criado no Zammad; o formulário (item, quantidade, local de entrega) vem do Zammad como qualquer setor. Zero código para o colaborador pedir. | Não |
| B | **Itens do atendimento dentro do chamado** | Seção no detalhe do chamado, para a equipe do almoxarifado: "itens separados" (busca no catálogo, quantidade, saldo atual) e botão **Dar baixa**. Igual à `TicketPlannerSection` do Planner. | Sim: slot + `getAlmoxarifadoTicketContext` no barrel |
| C | **Reposição = chamado para Compras** | Item abaixo do mínimo → ação "Pedir reposição" do almoxarife, que abre chamado em nome dele (`createTicket`), com item/quantidade preenchidos. | Não (usa `createTicket` do barrel) |

Decisões embutidas:

- **Baixa é ação explícita da equipe (B), não automática ao Finalizar.** **[LIKELY]** correto para o v0: sem hook de
  estado no Colabora, automatizar exigiria ler `ticket_events` por fora e a escrita do Colabora exige uma pessoa;
  além disso quantidade entregue ≠ quantidade pedida. Automatizar fica para a v2 (seção 7).
- **Idempotência da baixa:** movimento com chave única `(source_type='colabora', source_ref=<ticketId>, item_id)`;
  repetir "Dar baixa" não baixa duas vezes. Correção = movimento de estorno, nunca edição.
- Contrato estrutural novo (tipos duplicados, como no Planner):
  `AlmoxarifadoTicketContext = { ticket: { id, number, title, group }, canAttend: boolean, requester: { email, name } }`.
- **[UNCERTAIN]** Só o setor Almoxarifado deve mostrar a seção B: filtrar por grupo (`ticket.group`) configurável no
  admin do plugin, não por nome fixo.

## 4. Modelo de dados (schema `almoxarifado`)

- `items`: id, sku, name, unit (un, cx, kg…), category, `min_qty`, `location`, active.
- `movements` (**livro-razão append-only, fonte da verdade**): id, item_id, `kind`
  (`entry` | `exit` | `adjust` | `reversal`), `qty` (sempre positivo; sinal vem do `kind`), actor_email, reason,
  `source_type` (`manual` | `colabora` | `inventory`), `source_ref`, occurred_at, `idempotency_key` único.
- `balances`: item_id → qty atual, atualizado **na mesma transação** do movimento, com `CHECK (qty >= 0)`
  (impede saída maior que o saldo sob concorrência). Recomputável do razão.
- Fora do v0 (só se pedirem): lote/validade, múltiplos almoxarifados, custo médio, fornecedor/NF estruturado
  (v0 guarda NF e fornecedor como texto livre na entrada).

## 5. Permissões e navegação

- `almoxarifado.items.manage` — cadastrar/editar itens.
- `almoxarifado.movements.create` — entrada, saída, ajuste, baixa por chamado.
- `almoxarifado.stock.view` — ver saldos e histórico (colaborador comum **não** vê estoque).
- `almoxarifado.settings.manage` — grupo do Zammad do setor, mínimos, textos.
- Admin: `/admin/almoxarifado` (grupo "Plugins"). Operação diária: rota `standalone`/app dedicada para o celular
  do almoxarife (**[UNCERTAIN]** vale um app instalável como o Colabora? decidir com o uso real).

## 6. Fatias do v0 (ordem sugerida)

1. Esqueleto: manifest, permissões, schema, rota de admin vazia, teste de contrato do manifest.
2. Catálogo de itens (CRUD) + saldo.
3. Entrada (compra/devolução) e saída manual com validação de saldo.
4. Lista de estoque com alerta de mínimo e histórico por item.
5. Integração B: seção no chamado + baixa idempotente (exige PR pequeno no Colabora).
6. Integração C: "Pedir reposição".
7. Inventário (contagem → movimentos `adjust`) e relatório mensal de saídas por setor solicitante.

Testes: unitário de `service` (regra de saldo, idempotência, estorno); integração com Postgres para a transação
movimento + saldo e para a concorrência de duas saídas simultâneas.

## 7. Perguntas abertas (travam o desenho)

1. O setor "Almoxarifado" já existe no Zammad da FEM? Quem são os agentes/gestores dele?
2. Toda saída nasce de chamado ou também existe retirada de balcão sem chamado?
3. Precisa de lote/validade ou mais de um local físico já no v0?
4. A baixa automática ao Finalizar (v2) é desejada? Exigiria um hook de estado no Colabora ou leitura de
   `ticket_events` com identidade de sistema.
5. Estoque de que tipo: material de escritório/limpeza, ou também patrimônio/equipamento (esse é outro problema:
   controle por unidade, não por quantidade)?
