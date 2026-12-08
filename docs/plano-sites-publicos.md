# Plano: Venore Docks também para sites públicos

Data: 2026-12-07. Origem: revisão de código para preparar o Docks antes de
implementar o site público do Colégio Erasto Gaertner (mockup em `C:\dev\erasto-2027`).

**Como foi feito.** Quatro revisões somente leitura (renderização e cache; plugins e conexão por API;
page builder, temas e formulários; infraestrutura e segurança). Os pontos de cache foram conferidos
por mim no código (marcados "verificado"). O restante vem dos relatórios e está marcado "relatado"
quando não foi reconferido. Nada foi medido em execução: não há contagem real de queries nem TTFB.

---

## 1. Diagnóstico do cache de página pública

**Hoje toda rota pública é renderizada a cada visita.** A sessão não é a única causa.

| Causa | Evidência | Situação |
|---|---|---|
| `force-dynamic` na home, no catch-all e no layout `(platform)` | `(platform)/page.tsx:22`, `[...slug]/page.tsx:40`, `(platform)/layout.tsx:24` | verificado |
| `headers()` no layout raiz (nonce) e no modelo do documento (pathname) | `app/layout.tsx:33`, `document-model.ts:33` | verificado |
| Cookie do preview de tema lido em toda requisição | `read-theme-override.ts:39` | verificado |
| Sessão e dados do usuário no layout, no cabeçalho e no feed de entradas | `layout.tsx`, `resolve-theme-slot-props`, `entry-feed-block.tsx` | relatado |
| CSP com nonce por requisição no proxy (nonce exige renderização dinâmica) | `proxy.ts`, matcher cobre todas as páginas | verificado (matcher); relatado (docs do Next) |
| Leituras de banco por requisição: tema (`skipCache`), plugins ativos, menus por permissão | `get-published-theme-config`, `get-active-plugin-keys` | relatado; estimativa de 8 a 15 idas ao banco por página anônima, não medido |
| Contador de visualizações gravado durante o render | `view-tracking.ts`, chamado em `[...slug]/page.tsx` | relatado |

Next é a 16.3.6 e `cacheComponents` / `'use cache'` não são usados (verificado em `next.config.ts`).
Não existe `revalidateTag` fora de `revalidatePath` em ações de admin.

**Riscos de cachear (precisam de decisão de projeto, não só de código):**
- Entradas com visibilidade `authenticated` não podem entrar em HTML compartilhado (vazamento).
- Publicação agendada hoje invalida só cache em memória; precisaria de `revalidateTag`.
- Preview de rascunho e preview de tema têm que continuar dinâmicos.
- Blocos de plugin podem ler sessão ou dados do usuário e furar ou vazar o cache.
- Modo "só membros", manutenção e menus por permissão dependem de quem vê.

## 2. Decisões de arquitetura propostas

**D1. Cache por grupo de rota anônimo, sem PPR.** Criar um grupo `(site)` com layout próprio, sem
sessão, sem `headers()` e sem cookies, reaproveitando os componentes de render atuais. O proxy
encaminha por reescrita quem não tem cookie de sessão para `(site)` e mantém o grupo dinâmico para
quem tem. Evita duplicar lógica de conteúdo e evita migrar o app para `cacheComponents`.
Alternativa descartada por enquanto: PPR / `cacheComponents` (migração grande, sem ganho claro aqui).

**D2. Invalidação por tags.** Etiquetar entrada, categoria, menu, configurações e tema; chamar
`revalidateTag` em todos os caminhos de escrita (publicar, editar, arquivar, agendar, menus, tema,
configurações, marca, manutenção) e no processador de agendamento.

**D3. Chrome do usuário vira ilha no cliente.** Menu do usuário via `/api/me` depois do carregamento;
recolhimento da rail como preferência do cliente (localStorage + classe CSS).

**D4. CSP do grupo anônimo sem nonce** (hashes ou política sem script inline arbitrário), mantendo o
nonce nos grupos autenticado e admin. Testar em modo `enforce`.

**D5. Visibilidade.** O grupo `(site)` só serve conteúdo `public`. Quem tem sessão cai no grupo
dinâmico. Teste automatizado de vazamento é obrigatório.

**D6. Contrato de bloco "seguro para cache".** Bloco que lê sessão ou dados do usuário precisa se
declarar não cacheável; o renderer do grupo anônimo recusa ou faz fallback.

**D7. Conexão entre instâncias internas e o site público (a decidir).**
- **A (recomendada): generalizar o `content-feed`** num "feed publicado": provedores contribuídos
  por plugins (`feedProviders`), chaves com escopo por provedor, cursor v2, sincronização por cron
  para espelho local na instância pública, blocos de exibição. Esforço médio (1 a 2 semanas). O site
  público nunca consulta o banco interno em tempo de requisição.
- **B: publicação por snapshot assinado** (botão "publicar" na instância interna envia JSON assinado
  para `/api/ingest` na pública). Permite manter a interna inacessível. Esforço médio-alto.
- **C: API de leitura ao vivo na interna.** Mais rápida de começar, mas acopla disponibilidade e
  expõe a instância interna; exige cache que hoje não existe.
- Pré-requisitos de qualquer opção: D1/D2, endpoint de revalidação assinado (HMAC), e instância
  pública com o mínimo de plugins (`instances/*.json` já permite). Plugins internos não devem estar
  na instância pública (o `db` compartilhado dá acesso a todos os schemas).

## 3. Fases

### Fase 0 — Medir e decidir (1 a 2 dias)
- Medir linha de base: queries por página, TTFB, Lighthouse da home e de uma entrada.
- Confirmar que `DATABASE_URL` aponta para o pooler (pool é `max: 5` por instância).
- Decidir D1 (grupo + reescrita) e D7 (A, B ou C).

### Fase 1 — Ganhos baratos, sem mudar o modelo de render (3 a 5 dias)
- Cachear config publicada do tema e registro de plugins com verificação de versão.
- Tirar a contagem de visualizações do render (beacon, `after()` ou rota de API).
- `Cache-Control` com `s-maxage` e `stale-while-revalidate` em sitemap e robots; TTL longo ou
  `immutable` para mídia (URL já tem UUID).
- Índice para a busca (GIN/tsvector, a confirmar) e índices para listagens "últimas" entre categorias.
- HSTS com `includeSubDomains`; colocar `CSP_MODE=enforce` na instância pública depois de limpar violações.

### Fase 2 — Cache de página pública (2 a 3 semanas, maior risco)
1. Camada de tags e `revalidateTag` em todos os caminhos de escrita (D2).
2. Grupo `(site)` anônimo + reescrita no proxy (D1), com layout sem sessão (D3).
3. CSP sem nonce no grupo anônimo (D4).
4. Regras de visibilidade e contrato de blocos (D5, D6).
5. Testes: cabeçalhos de cache, teste de vazamento (conteúdo `authenticated` nunca em HTML anônimo),
   publicar agendado atualiza a página, preview continua dinâmico.
Meta de saída: visita anônima servida do cache sem ida ao banco; TTFB e Lighthouse comparados com a Fase 0.

### Fase 3 — Conexão interna → público (1 a 2 semanas após a Fase 2)
- Implementar a opção escolhida em D7 (início pela A), com endpoint de revalidação assinado.
- Fechar as pendências do `content-feed` já documentadas (chaves em texto puro, sem guarda de
  SSRF/HTTPS no fetch do assinante, sem auditoria de criação de chave, sem propagação de despublicação).

### Fase 4 — Recursos de site público (em paralelo, por prioridade)
- Camada de movimento só com CSS no tema (revelar na rolagem, seções empilhadas, marquee), com
  proteção de "reduzir movimento". Baixo.
- Blocos baratos: Depoimento, Logo Cloud, Lista de benefícios, Passos, Preços, Avatar. Baixo cada.
- Hero com várias fotos e carrossel de depoimentos (casca cliente como o carousel). Médio.
- Busca instantânea (endpoint JSON + ilha cliente; hoje só `/busca` com recarga; busca por prefixo não existe). Baixo a médio.
- Imagens: `srcset`, `priority` na imagem principal e placeholder nos blocos (hoje são `<img>` simples). Médio.
- Gerenciador de redirecionamentos (importante para migrar o site atual). Médio.
- Captação de leads: blocos de formulário, passos múltiplos, consentimento LGPD, tabela de leads,
  exportação CSV, roteamento de aviso por e-mail. Hoje o contato só envia e-mail com campos fixos e
  não guarda nada. Alto; provavelmente plugin + migrations.
- Consentimento de cookies e ganchos de analytics/conversão (não existem). Médio a alto.

### Fase 5 — Operação (contínuo)
- Monitoramento: erros externos, disponibilidade, web vitals, alerta se o cron parar (hoje depende de
  GitHub Actions a cada 5 min, sem alerta).
- CI: Lighthouse/orçamento de performance, testes de cache e de smoke além de 5xx.
- Backup com restauração testada, mídia incluída, e política para previews que usam o banco de produção.
- Teste de carga antes de abrir ao público.

## 4. O que já está bem (relatado e parcialmente verificado)
Cabeçalhos de segurança, rate limit persistente em Postgres (falha aberto se o banco cair), mídia com
Range e CSP de sandbox, import com limite, `SETUP_TOKEN`, teste de autorização de Server Actions,
variantes e redução de imagens no upload, i18n da interface (pt-BR, en, es, ar) com RTL.

## 5. Não verificado
- Contagem real de queries e TTFB; comportamento de `revalidate` nesta versão do Next sem `force-dynamic`.
- Se a CDN da Vercel cacheia as respostas atuais; plano e limites da Vercel.
- Se as fases do `content-feed` foram implementadas depois de 2026-10-01.
- Índice de busca (GIN) existente; se o limitador falha aberto em todos os caminhos.
- Código dos plugins (repositórios `venore-plugin-*`) e se instâncias usam bancos separados.

## 6. Decisões necessárias do responsável
1. Aceita D1 (grupo anônimo + reescrita) em vez de migrar para `cacheComponents`?
2. D7: opção A, B ou C para ligar a instância interna ao site público?
3. A instância pública será um deploy separado com banco próprio (recomendado)?
4. Ordem: Fase 2 antes dos recursos de site (Fase 4), ou em paralelo?
