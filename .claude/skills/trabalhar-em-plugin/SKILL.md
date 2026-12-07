---
name: trabalhar-em-plugin
description: Corrige ou evolui um plugin (venore-plugin-*) ou tema (venore-theme-*) a partir de uma sessão no core — onde fica o código, triagem antes de codar, como testar contra o core. Use quando pedirem "no plugin X, corrija/mude/adicione…", "bug no calendários", "ajustar o tema Y".
---

# Trabalhar num plugin ou tema a partir do core

## 1. Onde está o código
- Fonte: `../venore-plugin-<nome>` ou `../venore-theme-<nome>` (repo irmão do core; `.claude/settings.json` já dá
  acesso a `../`). Sem o clone: `git clone https://github.com/venore-docks/venore-<tipo>-<nome>.git ../venore-<tipo>-<nome>`.
- `<nome>` é o do pacote/repo, que pode diferir da key do plugin: `venore-plugin-fem-transmissao` tem key
  `broadcast` (`"venore": { "key": ... }` no `package.json`). Admin, URLs, permissions e schema usam a key.
- **Nunca edite `node_modules/@venore/*`**: é cópia instalada, some no próximo `npm ci`.
- Leia o `CLAUDE.md` do repo do pacote antes de mexer (não carrega sozinho daqui): tem as armadilhas daquele
  pacote. Commits e branch vão **no repo do pacote**, não no core.
- Antes: `git -C ../venore-<tipo>-<nome> status -sb` limpo e em dia (`pull --ff-only`). Sujo com trabalho que não é
  seu: pare e pergunte.

## 2. Triagem — antes de qualquer código
Muitos "erros" são **conteúdo**, não código: textos, assinaturas, logos, fotos, cores de categoria, listas. Procure o
campo no admin do pacote (`routes/**`, labels de formulário) e no `contracts/types.ts`. Se for editável:
responda com o caminho no admin (tela → aba → campo) e pare. Seed (`seeds/**`) só vale para instalação nova —
mudar seed não corrige o que está no ar.

## 3. Iterar contra o core
```bash
npm pkg set "dependencies.@venore/<tipo>-<nome>=file:../venore-<tipo>-<nome>"   # nunca commitar
npm install --no-audit --no-fund --loglevel=error
```
- **`install-links=true` (`.npmrc`) copia o pacote, não cria link**: editar o pacote depois NÃO muda o core.
  Antes de cada validação, recopie e confirme:
  `rm -rf node_modules/@venore/<tipo>-<nome> && npm install --no-audit --no-fund --loglevel=error`, depois
  `grep` da mudança nova dentro de `node_modules/@venore/<tipo>-<nome>`.
- Valide: `npm run gen:registries:strict && npm run typecheck`, depois
  plugin `npm run test:plugins -- --reporter=dot` · tema `npm run theme:check -- --no-browser`.
- Falha conhecida que não é regressão: no Linux, `venore-plugin-broadcast/shared/sandboxed-path.test.ts` (2 casos de
  caminho Windows). Na dúvida, rode o mesmo teste sem a sua mudança.
- Ao terminar: `git checkout package.json package-lock.json` no core (o `file:` nunca vai para commit).

## 4. Regras
As do core valem no pacote (AGENTS.md §1–§3, `.claude/rules/plugin-routes.md`, `css-tokens.md`, `ui-design.md`).
Migration só via `drizzle-kit generate` no repo do pacote. Plugin não importa internals de outro plugin nem do core.

## 5. Fechar
Rode `verificar-pronto` (gates do core) e comite no repo do pacote. Publicar a versão: skill `publicar-plugin`.
