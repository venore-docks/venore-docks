# Prompt para o agente no Chrome: ajustar o Coolify para o app do Teams

Cole o bloco abaixo no Claude in Chrome, com o Coolify já logado no navegador. Contexto técnico em
`docs/teams-app.md` (seções 4 e 5).

---

```
Tarefa: configurar no Coolify a aplicação do Portal do Colaborador FEM (domínio
https://colaborador.fem.edu.br) para funcionar como aba do Microsoft Teams. Só variáveis de
ambiente e um redeploy. Nada de código, nada de outra aplicação.

Regras:
- Mexa só na aplicação cujo domínio é colaborador.fem.edu.br. Se houver mais de uma candidata
  (ex.: staging, outra instância do Venore), pare e me pergunte qual é.
- Não altere, apague nem renomeie nenhuma variável que não esteja listada abaixo.
- Nunca mostre, copie nem escreva no chat o valor de segredos (AUTH_SECRET, DATABASE_URL,
  MICROSOFT_SECRET, tokens, senhas). Para MICROSOFT_ISSUER, diga só se termina em um GUID de
  tenant ou em "common"/"organizations".
- Não clique em "Delete", "Stop", "Rollback" nem mude domínio, porta, build pack ou recursos.
- Antes do redeploy (passo 4), me mostre a lista do que vai mudar e espere meu "ok".

Passo 1 — Localizar
1. Abra o projeto/ambiente que contém a aplicação com domínio colaborador.fem.edu.br.
2. Abra a aba "Environment Variables" dessa aplicação.
3. Me diga se já existem FRAME_ANCESTORS, TEAMS_SSO_CLIENT_ID, TEAMS_SSO_APP_ID_URI,
   TEAMS_SSO_TENANT_ID e MICROSOFT_ISSUER (só o nome e, no caso do ISSUER, o formato do final).

Passo 2 — Variáveis (criar, ou editar se já existir)
a) FRAME_ANCESTORS, marcada como variável de BUILD ("Build Variable"/"Is Build Time") E de runtime:
   'self' https://teams.microsoft.com https://*.teams.microsoft.com https://teams.cloud.microsoft https://*.cloud.microsoft https://*.office.com https://*.microsoft365.com https://*.skype.com
   - Copie exatamente, com as aspas simples em 'self' e sem aspas em volta do valor inteiro.
   - Não pode haver "https://" solto sem domínio nem "*" sozinho.
   - Se o Coolify tiver "Is Literal"/"Escape", deixe marcado para o valor não ser interpretado.
b) TEAMS_SSO_CLIENT_ID (só runtime):
   9d8c556a-45d1-4c4e-8399-0af246a96be7
c) TEAMS_SSO_APP_ID_URI (só runtime):
   api://colaborador.fem.edu.br/9d8c556a-45d1-4c4e-8399-0af246a96be7
d) TEAMS_SSO_TENANT_ID: só se MICROSOFT_ISSUER NÃO terminar em um GUID de tenant. Nesse caso,
   pare e me pergunte o GUID do tenant; não invente nem procure em outro lugar.

Passo 3 — Cabeçalhos do proxy
Na mesma aplicação, abra a configuração de proxy/labels (ex.: "Container Labels", "Custom Labels"
ou "Proxy"). Procure qualquer regra do Traefik/Caddy que defina X-Frame-Options,
Content-Security-Policy, frameDeny ou customFrameOptionsValue. Não altere nada: só me mostre as
linhas encontradas (ou diga que não há nenhuma).

Passo 4 — Redeploy
Mostre o resumo do que mudou (nomes das variáveis e se são build/runtime) e espere meu "ok".
Depois clique em "Redeploy" (um rebuild completo, não só "Restart": FRAME_ANCESTORS é lida no
build). Acompanhe os logs até o deploy terminar e me diga se deu certo. Se falhar, copie só as
últimas ~30 linhas do erro, sem segredos.

Passo 5 — Verificar
1. Abra https://colaborador.fem.edu.br/login em uma aba nova e, nas ferramentas de rede (ou com
   fetch no console: fetch("/login",{method:"HEAD"}).then(r=>[...r.headers])), confira a
   resposta do documento:
   - content-security-policy (ou content-security-policy-report-only) contém
     "frame-ancestors 'self' https://teams.microsoft.com".
   - NÃO existe o cabeçalho x-frame-options.
2. Me devolva: o valor de frame-ancestors encontrado, se x-frame-options existe, e o status do
   deploy.

Se algo não bater com estas instruções (tela diferente, variável com outro nome, dúvida sobre qual
aplicação), pare e me pergunte em vez de improvisar.
```

---

## Depois do agente

- Se o passo 3 achar `X-Frame-Options`/CSP no proxy, remova manualmente (essa regra sobrepõe a do
  Portal e o Teams continua bloqueado).
- No Teams Admin Center, suba o `dist/teams/portal-colaborador-teams-1.0.1.zip` como nova versão do
  app (com o `webApplicationInfo` do SSO).
- Teste com um usuário do grupo de Desenvolvimento: a aba deve abrir e entrar sozinha. Se cair no
  login com o aviso "Não foi possível entrar automaticamente pelo Teams", confira o consentimento
  do escopo `access_as_user` e se a pessoa já tem conta aprovada no Portal.
