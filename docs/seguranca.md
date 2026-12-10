# Segurança do RevisOn — relatório de testes

> Teste feito em **2026-12-07**, no ambiente de desenvolvimento, só com os dados fictícios do seed (`db/seed/`).
> Os ataques automáticos ficam em [`apps/api/src/routes/seguranca.test.ts`](../apps/api/src/routes/seguranca.test.ts) e rodam a cada `npm run check` e no GitHub (CI).
> Repita este teste **antes de publicar** e sempre que mexer em login, permissões, importação ou exportação.

## Resumo

| | |
|---|---|
| **O que foi testado** | Dependências, código da API, ataques reais à API, frontend, extensão RevisOn WhatsApp, servidor de desenvolvimento na rede |
| **Falhas graves** | Nenhuma |
| **Corrigidas neste teste** | 6 (todas de risco baixo ou médio, descritas abaixo) |
| **Riscos aceitos** | 5, com o motivo de cada um |
| **Pendências** | 4, para fazer antes de publicar (fim da página) |

## 1. Como foi testado

1. **Dependências:** `npm audit` na raiz, em `apps/api` e em `apps/web`.
2. **Revisão do código:** login, sessão, senhas, permissões por perfil, carteira da operadora, consultas ao banco, importação (upload), exportação (CSV e Excel), mensagens de erro, cabeçalhos HTTP.
3. **Ataques automáticos** (`seguranca.test.ts`, 19 cenários, banco de testes):

| Ataque | Resultado |
|---|---|
| Token de sessão assinado com outra chave | Barrado (401) |
| Token `alg: none` (sem assinatura) | Barrado (401) |
| Token com a chave certa, mas trocando o id do usuário | Barrado (401): o token leva a "impressão" da senha atual |
| Token antigo depois de trocar a senha ou desativar o usuário | Barrado na hora (401) |
| Usuário com senha provisória acessando o sistema | Barrado (403) até trocar a senha |
| Força bruta no login, variando maiúsculas e espaços do e-mail | Bloqueado na 5ª tentativa por 15 min, mesmo com a senha certa depois |
| Operadora criando usuário, virando Admin ou redefinindo senha | Barrado (403) |
| Campos extras no corpo (`id`, `senhaHash`, `trocarSenha`) | Ignorados |
| `__proto__` / `constructor` no JSON (poluição de protótipo) | Sem efeito |
| Operadora pedindo relatório, evolução ou CSV de outra operadora (`?operador=`) | Ignorado: só vê a própria carteira |
| Operadora concluindo revisão de outra | Barrado (404) |
| Ids estranhos na URL (`-1`, `1e9999`, `1;DROP TABLE`) | 400/404, sem erro interno |
| SQL injection na busca (`' OR 1=1 --` e outros) | Sem efeito: o Prisma usa consultas parametrizadas |
| Aspas no filtro indo para o nome do arquivo do Excel | **Corrigido** (ver 2.1) |
| Corpo gigante (200 kB) e JSON quebrado | 413 e 400, sem mostrar detalhes internos |
| Cabeçalhos: CSP, anti-iframe, `nosniff`, HSTS, sem `X-Powered-By` | Presentes |
| CORS para site estranho | Não liberado |
| Executável com nome `.xlsx` na importação | Recusado (400) |
| Formulário de importação com 50 campos de texto | Recusado (400) — **limite novo** (ver 2.2) |

4. **Sondagem do servidor de desenvolvimento pela rede** (Vite com `host: true`): tentativas de ler `apps/api/.env`, arquivos do Windows e arquivos fora do projeto pelo `/@fs/` e por `../`. **Nada vazou.** Só o código do frontend fica visível, como é normal em desenvolvimento.

## 2. Corrigido neste teste

| # | Problema | Risco | Correção |
|---|---|---|---|
| 2.1 | O filtro `unidade` da URL ia sem tratamento para o nome do arquivo do Excel (`Content-Disposition`). Com aspas, alterava o cabeçalho do download | Baixo | `routes/relatorios.ts`: no nome do arquivo só passam letras e números |
| 2.2 | O envio de planilhas não limitava campos de texto nem partes do formulário: daria para travar a API com milhares de campos | Baixo (só Gestor/Admin) | `routes/importacoes.ts`: no máximo 5 campos de 1 kB e 10 partes |
| 2.3 | O controle de tentativas de login guardava cada e-mail tentado para sempre na memória: milhares de e-mails inventados fariam a memória crescer | Médio | `lib/limiteLogin.ts`: acima de 10.000 registros, os vencidos são apagados (teste em `limiteLogin.test.ts`) |
| 2.4 | A API escutava em **todas as redes** na porta 3333, também em desenvolvimento: qualquer aparelho do Wi-Fi falava direto com ela | Médio | `config.ts` (`HOST`): em desenvolvimento só `127.0.0.1`; o celular passa pelo proxy do Vite. Em produção continua `0.0.0.0`, configurável |
| 2.5 | Senha com acentos podia passar de 72 **bytes**, e o bcrypt ignora o que passa disso sem avisar | Baixo | `schemas/auth.ts`: o limite é conferido em bytes (teste em `schemas.test.ts`) |
| 2.6 | Dependências com falhas conhecidas que tinham correção sem quebrar nada (`cross-spawn`, `rimraf`) | Baixo | `npm audit fix` em `apps/api` |

## 3. Riscos aceitos (e por quê)

| Risco | Por que foi aceito | Quando revisar |
|---|---|---|
| **Dependências sem correção:** `prisma` (CLI) → `effect` (ReDoS); `exceljs` → `uuid`, `archiver`, `glob` | O `npm audit` só "corrige" voltando para versões antigas (Prisma 6, ExcelJS 3), o que quebraria o sistema. O `effect` roda só no comando `prisma` (terminal), não nas requisições. As partes do `exceljs` afetadas (`uuid` com buffer, `glob` com chaves no caminho) não recebem dados de fora | A cada atualização: rodar `npm audit` e atualizar Prisma/ExcelJS quando sair versão corrigida |
| **Planilha "bomba" na importação:** um `.xlsx` de 10 MB pode descompactar em muito mais e pesar na memória | Só Gestor e Admin importam, com login e auditoria | Se a importação for aberta a mais perfis |
| **Sair não invalida o token no servidor:** o "Sair" apaga o cookie, mas um token copiado antes continuaria valendo até vencer (10 h) | O cookie é `httpOnly` (o JavaScript da página não lê), `SameSite=Strict` e `Secure` em produção. Trocar a senha ou desativar o usuário derruba todas as sessões na hora | Se a empresa exigir "sair de todos os aparelhos" |
| **CSP com `style-src 'unsafe-inline'`** | O React e o Chart.js usam o atributo `style`. Scripts continuam só do próprio endereço, que é o que barra XSS | Se trocar a biblioteca de gráficos |
| **Extensão RevisOn WhatsApp aceita a marca `origem=revison` vinda de qualquer site** | O máximo que um site faria é abrir a conversa de um número no WhatsApp, o mesmo que um link comum do WhatsApp faz. O número é conferido (só dígitos, 10 a 15) antes de entrar na página do WhatsApp | Se a extensão passar a fazer mais que abrir conversas |

## 4. O que já estava bem feito (conferido)

- **Senhas:** bcrypt custo 12; comparação com hash fictício quando o e-mail não existe (o tempo de resposta não revela se o e-mail está cadastrado); mensagem única "E-mail ou senha incorretos".
- **Sessão:** JWT HS256 com algoritmo fixo, chave de no mínimo 32 caracteres (a API não sobe sem ela), cookie `httpOnly` + `SameSite=Strict` + `Secure` em produção, válido só em `/api`.
- **Permissões:** perfil conferido no servidor em todas as rotas; a carteira da operadora é forçada no servidor (o filtro da tela não manda nada).
- **Banco:** só Prisma, com consultas parametrizadas; a única consulta escrita à mão (`privacidade.ts`) usa `Prisma.sql` com parâmetros.
- **Exportação:** CSV neutraliza fórmulas (`=`, `+`, `-`, `@`) e não leva CPF.
- **LGPD:** abrir a tela do cliente, exportar e anonimizar ficam na auditoria.
- **Segredos:** nenhum `.env`, chave ou backup no histórico do Git.
- **Frontend:** sem `dangerouslySetInnerHTML`, sem `eval`; o React escapa todo texto vindo da API; nada de sessão no `localStorage`.

## 5. Pendências antes de publicar

1. **HTTPS obrigatório** e `NODE_ENV=production` (liga o cookie `Secure` e o `upgrade-insecure-requests`). Ver [implantacao.md](implantacao.md).
2. **Chave `JWT_SECRET` nova** em produção, e senha forte e exclusiva no PostgreSQL.
3. ~~**Limpar o banco de desenvolvimento**~~ — **feito em 2026-12-10** com o novo `npm run db:zerar` (apaga tudo e recarrega os fictícios). Ele tinha nomes e telefones que pareciam de clientes reais, de uma importação de teste. Repita sempre que testar com a planilha de verdade, porque o `npm run dev` atende pela rede.
4. **Depois de publicado:** passar um scanner automático (por exemplo, OWASP ZAP) no endereço de produção e, se possível, contratar um teste de invasão de terceiros antes de colocar todos os dados reais.
