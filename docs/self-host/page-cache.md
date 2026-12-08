# Cache de página para visitante anônimo (nginx, self-host)

Para instância com site público no Coolify. Um nginx na frente do app guarda por alguns segundos a
página pronta e entrega a cópia ao visitante **sem sessão**, sem chamar o Next nem o banco. Quem está
logado passa direto, sempre. Desenho e alternativas: `docs/cache-redesign.md` (C2, opção A).

Instância só para membros (ex.: Portal do Colaborador) não ganha nada: o anônimo só recebe o
redirecionamento para o login, que nunca é guardado.

## O que é guardado

Só o que o app marca. O nginx ignora `Cache-Control` do app e guarda apenas a resposta que chega com
`X-Accel-Expires` (src/proxy.ts → `src/platform/page-cache/page-cache.ts`). O app marca quando, ao
mesmo tempo:

- `VENORE_PAGE_CACHE_SECONDS` > 0 na instância;
- o pedido é `GET`/`HEAD`, sem cookie de sessão nem os cookies que mudam o render (`nav-mode`,
  `sidebar-collapsed`, prévia de tema), e não é navegação interna do Next (`_rsc`);
- a página registrou o caminho como guardável no render anterior: a home, categorias e entradas
  **públicas** do CMS.

Nunca é guardado: página de plugin (portal do Colabora, votação, telão, `/ext/...`), `/admin`,
`/login`, `/api`, POST, 404, redirecionamento, erro, resposta com `Set-Cookie`.

A primeira visita a um caminho depois de reiniciar o app não é guardada (a marcação vem do render
anterior); da segunda em diante, sim.

## Efeitos

- Uma mudança de conteúdo leva até `VENORE_PAGE_CACHE_SECONDS` para aparecer ao anônimo. Logado vê na hora.
- Visualização de entrada é contada pelo navegador (`/api/entry-views`), não mais no render: robô que
  não roda JavaScript deixa de contar. Vale para todas as instâncias, com ou sem nginx.
- Durante a vida da cópia, todos os anônimos recebem o mesmo nonce de CSP (vai junto com o HTML,
  então a página funciona; a proteção contra script injetado fica um pouco mais fraca).
- Se o app cair, o nginx segue entregando a última cópia das páginas guardadas.

## Montagem no Coolify

1. **Variável no app:** `VENORE_PAGE_CACHE_SECONDS=30` (sem rebuild obrigatório, mas o app precisa
   reiniciar). Sem ela o app não marca nada e o nginx só repassa.
2. **Novo recurso** no mesmo projeto: build pack **Docker Compose**, repositório
   `venore-docks/venore-docks`, branch `main`, arquivo `/deploy/page-cache/docker-compose.yml`.
   Ligue **Connect to Predefined Network** para ele enxergar o app.
3. **`VENORE_UPSTREAM`** no recurso novo: `<nome-interno-do-app>:3000`. O nome interno é o do
   contêiner/alias do app na rede `coolify` (no terminal do servidor:
   `docker ps --format '{{.Names}}'` e `docker network inspect coolify`). **Conferir no primeiro
   uso:** se o nome do contêiner mudar a cada deploy, use o alias de rede fixo do app.
4. **Domínio:** tire o domínio do app e coloque no serviço `page-cache` (porta 80). O app fica sem
   domínio público (só a rede interna). O health check do app continua em `/api/health`.
5. **Conferir:**
   ```bash
   curl -sI https://<dominio>/ | grep -i x-venore-page-cache   # MISS, depois HIT
   curl -sI -H 'Cookie: authjs.session-token=x' https://<dominio>/ | grep -i x-venore-page-cache   # BYPASS
   ```
   `x-venore-page-cache`: `HIT` (cópia), `MISS`/`EXPIRED`/`UPDATING` (renderizou ou renovando),
   `BYPASS` (sessão/escrita/RSC), vazio (rota que não usa cache, ex.: `/api`).

Para desligar: volte o domínio para o app (o nginx sai do caminho) ou zere `VENORE_PAGE_CACHE_SECONDS`.

## Testes feitos (2026-12-08)

- nginx 1.30.8 com este template e um servidor falso no lugar do app: resposta marcada → `MISS` e
  depois `HIT`; cookie de sessão (inclusive em pedaços, `.0`) → `BYPASS`; cookie de analytics → `HIT`;
  `RSC: 1` e `?_rsc=` → `BYPASS`; POST passa direto; 500 marcado, 404, resposta sem marca e resposta
  com `Set-Cookie` nunca guardados; query separa cópias; `X-Accel-*` não chega ao navegador;
  `X-Real-IP` e `Host` chegam ao app; HTML em streaming sem marca chega na hora (primeiro byte em
  2 ms de uma resposta de 2 s); upload de 50 MB passa; vencida → `STALE` uma vez e renova; app fora
  do ar → segue entregando a cópia.
- `next start` local: a primeira resposta de `/` sai sem marca, a segunda com
  `X-Accel-Expires`/`X-Accel-Buffering` (a página e o proxy.ts compartilham a memória); com cookie de
  sessão, sem marca.
- **Não testado:** o passo 3 da montagem no Coolify (nome interno do app na rede).

## Manutenção

- A lista de cookies que desviam o cache existe em dois lugares (`PAGE_CACHE_BYPASS_COOKIES` em
  `page-cache.ts` e o `map $http_cookie` em `deploy/page-cache/default.conf.template`);
  `page-cache.test.ts` falha se divergirem.
- Página nova do core que deva ser guardada chama `rememberCurrentPageCacheability(true)`
  (`src/platform/page-cache/remember-current-page.ts`) só no caminho feliz, e só se o render for
  igual para todo anônimo e sem efeito colateral.
- Plugin hoje nunca é guardado. Abrir isso para rota pública de plugin é decisão futura.
