---
name: publicar-plugin
description: Publica uma versão nova de um plugin (venore-plugin-*) ou tema (venore-theme-*) — versão, CHANGELOG, commit, tag — e em seguida faz o bump no core e indica o deploy. Use quando pedirem "publicar/subir/lançar a versão do plugin X", "soltar o tema Y", "gerar a tag".
---

# Publicar plugin ou tema

Pré-requisito: a mudança já foi validada contra o core (skill `trabalhar-em-plugin`, passo 3) e comitada no repo
do pacote. Push e tag são publicação: **só com autorização do usuário nesta conversa** — peça uma vez, com o número da
versão e o que muda. Essa autorização cobre a cadeia inteira (push do pacote, tag, bump no core **e o push do bump na
`main` do core**): não pergunte de novo a cada etapa.

## 1. Versão (no repo do pacote, `../venore-<tipo>-<nome>`)
- Semver a partir da última tag: correção → patch, recurso → minor, quebra de contrato → major.
- `package.json#version` = nova versão, e **o mesmo número** em `manifest.ts` (plugin) ou `manifest-base.ts` (tema),
  se o campo `version` existir — o `/admin/themes` e o core comparam com as tags. Se já estavam diferentes, alinhe e
  avise o usuário.
- `CHANGELOG.md`, se o repo tiver: entrada `## vX.Y.Z` no topo, uma linha por mudança visível.
- README só se mudou comportamento visível. Migration só via `drizzle-kit generate`.
- Commit: `release: vX.Y.Z — <resumo>` (ou o padrão do `git log` do repo), com as linhas de atribuição vigentes.

## 2. Push e tag
- Branch padrão do repo (`git symbolic-ref --short refs/remotes/origin/HEAD`; pode ser `main` ou `master`).
  `git push origin HEAD:<padrão>`.
- **Com `.github/workflows/tag-release.yml`**: o push da versão cria a tag sozinho. Espere o workflow
  (`gh run list -R venore-docks/venore-<tipo>-<nome> -w tag-release.yml -L 1`) — não crie a tag à mão.
- **Sem o workflow**: `git tag vX.Y.Z && git push origin refs/tags/vX.Y.Z`.
- Confirme pelo nome **exato** (saída vazia = não existe):
  `git ls-remote --tags https://github.com/venore-docks/venore-<tipo>-<nome>.git "refs/tags/vX.Y.Z"`.
- Push/tag recusado (403, proteção de branch): pare e peça ao usuário — não contorne. Todo repo de pacote precisa
  ser **público** no GitHub, senão a instalação na Vercel falha.

## 3. Bump no core
Só com a tag existindo (apontar para tag inexistente quebra a instalação). Siga a skill `bump-plugin` inteira; o push
do bump (que ela deixa para quando o usuário pedir) já está autorizado pelo pedido de publicar.

## 4. Fechamento
Diga em poucas linhas: versão, tag, commit do bump e o que falta para chegar ao ar.
- **Instâncias na Vercel**: deploy automático quando o bump chega na `main` do core (migrations no `prebuild`). Não
  acompanhe nem consulte o deploy (nem build, nem logs): termine o fechamento no push do bump.
- **Instância em servidor próprio** (ex.: `broadcast-fem`, `venore.service` no servidor stream): passe os comandos
  — como o usuário do app, na pasta do app: `git pull --ff-only`, `npm install --no-audit --no-fund`,
  `npm run build`; depois reiniciar o `venore.service`. Confira `VENORE_INSTANCE` no `.env` do servidor.
