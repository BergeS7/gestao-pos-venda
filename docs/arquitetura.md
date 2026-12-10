# Arquitetura do sistema

Como o sistema está organizado **hoje** (Etapas 1 a 4 do [ROTEIRO.md](../ROTEIRO.md)) e para onde ele vai. **Atualize este documento a cada etapa concluída.**

> **Arquitetura cliente-servidor em 3 camadas (*three-tier*): SPA em React + API REST em Node.js/Express + banco PostgreSQL, organizada em monorepo.**

| Conceito | Onde aparece no projeto |
|---|---|
| **Cliente-servidor** | O navegador (cliente) pede dados e a API (servidor) responde |
| **3 camadas (*three-tier*)** | **Apresentação** (React) → **Aplicação/regras** (Express) → **Dados** (PostgreSQL) |
| **SPA (*Single Page Application*)** | O frontend carrega uma vez e troca de página sem recarregar (React Router) |
| **API REST** | Endereços como `GET /api/health`, sempre respondendo JSON |
| **Camadas dentro da API** | `routes` (entrada HTTP) → `services` (regras de negócio) → `db` (acesso ao banco) |
| **Monorepo** | Frontend e API no mesmo repositório (`apps/web` e `apps/api`) |

---

## 1. Visão geral

O sistema tem **duas aplicações separadas** dentro do mesmo repositório (estrutura chamada *monorepo*):

| App | Pasta | O que é | Porta (dev) |
|---|---|---|---|
| **Frontend** | `apps/web` | Telas que o usuário vê no navegador (React) | 5173 |
| **API** (backend) | `apps/api` | Servidor que guarda as regras e os dados (Express) | 3333 |
| **Banco de dados** | (serviço do Windows) | PostgreSQL 18, banco `gestao_pos_venda` | 5432 |

```
                 NAVEGADOR
   ┌──────────────────────────────────────┐
   │  Frontend React  (apps/web)          │
   │  http://localhost:5173               │
   │                                      │
   │  fetch("/api/health")                │
   └──────────────────┬───────────────────┘
                      │  1. o navegador pede /api/health ao Vite (5173)
                      ▼
   ┌──────────────────────────────────────┐
   │  Servidor do Vite (proxy)            │  2. o Vite repassa tudo
   │  vite.config.ts → '/api' → :3333     │     que começa com /api
   └──────────────────┬───────────────────┘
                      ▼
   ┌──────────────────────────────────────┐
   │  API Express  (apps/api)             │  3. a API processa e
   │  http://localhost:3333               │     responde JSON
   │  rota → serviço → Prisma             │
   └──────────────────┬───────────────────┘
                      │  4. lê e grava pelo Prisma (usuário pos_venda)
                      ▼
   ┌──────────────────────────────────────┐
   │  PostgreSQL 18  (localhost:5432)     │
   │  banco gestao_pos_venda              │
   └──────────────────────────────────────┘
```

**Por que separar frontend e API?**
- **Responsabilidades claras:** a tela só mostra e coleta dados. As regras (cruzamento por chassi, validações, permissões) ficam na API, onde o usuário não consegue burlá-las.
- **Segurança:** o banco de dados só é acessado pela API, nunca direto do navegador.
- **Evolução independente:** dá para trocar a tela ou criar um app de celular sem mexer nas regras.

---

## 2. Estrutura de pastas

```
gestao-pos-venda/
├── apps/
│   ├── api/                      ← BACKEND (Node + Express + TypeScript)
│   │   ├── src/
│   │   │   ├── server.ts         Ponto de entrada: liga o servidor na porta
│   │   │   ├── app.ts            Monta o Express: middlewares, rotas, 404, erros
│   │   │   ├── config.ts         Lê o .env e expõe as configurações tipadas
│   │   │   ├── middleware/
│   │   │   │   └── auth.ts       exigirLogin (401) e exigirPerfil (403); req.usuario
│   │   │   ├── routes/           CAMADA HTTP: lê a requisição e responde
│   │   │   │   ├── rotas.test.ts Testes HTTP com banco de testes: login, perfis, carteira, 409
│   │   │   │   ├── health.ts     GET /api/health
│   │   │   │   ├── auth.ts       Login, logout, "quem sou eu", trocar senha
│   │   │   │   ├── revisoes.ts   Fila: listar, exportar, atribuir, distribuir; tela do cliente
│   │   │   │   ├── usuarios.ts   Cadastro de usuários e auditoria (só Admin)
│   │   │   │   ├── relatorios.ts Relatório de produção em JSON e em Excel (Etapa 10)
│   │   │   │   └── catalogos.ts  GET /api/unidades, /operadoras, /motivos
│   │   │   ├── schemas/          VALIDAÇÃO: formato aceito em cada rota (zod)
│   │   │   │   ├── auth.ts       Login e regra de senha
│   │   │   │   ├── usuarios.ts   Criar, alterar, redefinir senha
│   │   │   │   ├── revisoes.ts   Filtros, paginação, atribuir e distribuir
│   │   │   │   ├── relatorios.ts Filtros do relatório: mês, unidade, operadora
│   │   │   │   └── atendimentos.ts  Registrar contato (validação condicional) e concluir
│   │   │   ├── services/         CAMADA DE REGRAS: consultas e regras de negócio
│   │   │   │   ├── auth.ts       Conferir senha, bloquear tentativas, trocar senha
│   │   │   │   ├── usuarios.ts   Cadastro; nunca ficar sem Admin; desativar libera a carteira
│   │   │   │   ├── auditoria.ts  Grava e lista "quem alterou o quê e quando"
│   │   │   │   ├── revisoes.ts   Filtros, paginação, atribuição e distribuição
│   │   │   │   ├── agenda.ts     Agenda do dia: o que fazer hoje, em seções
│   │   │   │   ├── privacidade.ts LGPD: busca do titular, dados guardados, anonimizar, prazo de guarda
│   │   │   │   ├── importacao.ts Importação em duas fases: prévia → confirmação (Etapa 6)
│   │   │   │   ├── importacao/   Peças da importação (funções puras, com testes)
│   │   │   │   │   ├── leitura.ts    XLSX/CSV → linhas; acha o cabeçalho e as colunas
│   │   │   │   │   ├── normalizar.ts Chassi, CPF, celular, município, km, data; válidas × recusadas
│   │   │   │   │   └── cruzamento.ts A regra: categorias, tipo de OS × km, conclusão automática
│   │   │   │   ├── relatorios.ts Relatório mensal: regra do mês e contagens (cálculo puro)
│   │   │   │   ├── relatorios.test.ts Confere o relatório com um mês fictício feito à mão
│   │   │   │   ├── relatoriosExcel.ts Excel da produção: Resumo, Produção, unidades, operadoras, Evolução, Causas, Motivos
│   │   │   │   ├── filaExcel.ts  Excel da fila de revisões (+ aba Resumo), sem CPF
│   │   │   │   ├── privacidadeExcel.ts Excel do titular (LGPD): Cadastro, Motos e revisões, Ligações
│   │   │   │   └── atendimentos.ts  Tentativas, situação da revisão, proteção contra sobrescrita
│   │   │   ├── lib/              Utilitários sem regra de negócio
│   │   │   │   ├── erros.ts      ErroHttp: erro com código HTTP
│   │   │   │   ├── validar.ts    Valida com zod e lança 400 com os campos errados
│   │   │   │   ├── senhas.ts     Hash bcrypt e "impressão" da senha
│   │   │   │   ├── tokens.ts     Token JWT e opções do cookie de sessão
│   │   │   │   ├── limiteLogin.ts 5 erros seguidos → bloqueio de 15 min
│   │   │   │   ├── csv.ts        Gera CSV para Excel (BOM, ";", anti-fórmula)
│   │   │   │   ├── planilha.ts   Visual padrão de todo .xlsx baixado (cabeçalho, formatos, impressão)
│   │   │   │   ├── formatar.ts   Datas, celular e situação em texto
│   │   │   │   └── datas.ts      Datas "só dia" (agendada, próximo contato), sem erro de fuso
│   │   │   ├── db/
│   │   │   │   └── prisma.ts     Conexão única com o banco (PrismaClient)
│   │   │   ├── teste/            Apoio aos testes de rotas (fora do build de produção)
│   │   │   │   ├── ambiente.ts   Troca o banco pelo de testes antes de tudo
│   │   │   │   ├── prepararBanco.ts Cria/limpa o banco *_teste, migrações + seed
│   │   │   │   └── cliente.ts    Liga a API numa porta livre; req() e entrar()
│   │   │   └── generated/prisma/ Cliente gerado pelo Prisma (NÃO vai pro Git)
│   │   ├── prisma/
│   │   │   ├── schema.prisma     Definição das tabelas
│   │   │   ├── migrations/       Histórico de alterações do banco (SQL versionado)
│   │   │   ├── dados-base.ts     Unidades e motivos (reais, não pessoais), usados pelo seed e pela produção
│   │   │   ├── seed.ts           Desenvolvimento: dados base + exemplos fictícios (recusa rodar em produção)
│   │   │   ├── producao.ts       Produção: dados base + primeiro Admin (Etapa 11)
│   │   │   ├── retencao.ts       LGPD: anonimiza clientes fora do prazo de guarda (npm run db:retencao)
│   │   │   └── tsconfig.json     Confere os tipos destes scripts no typecheck
│   │   ├── scripts/
│   │   │   ├── setup-db-local.ps1  Cria usuário e banco local e grava o .env
│   │   │   ├── backup-db.ps1       Backup do banco (pg_dump), guarda 30 dias
│   │   │   ├── testar-restauracao.ps1 Restaura o último backup num banco temporário e compara
│   │   │   └── lib-banco.ps1       Lê a DATABASE_URL do .env (usado pelos dois acima)
│   │   ├── prisma.config.ts      Configuração do Prisma CLI
│   │   ├── vitest.config.ts      Testes automáticos (arquivos *.test.ts em src/)
│   │   ├── tsconfig.build.json   Build de produção sem os testes
│   │   ├── .oxlintrc.json / .prettierrc.json  Lint e formatação
│   │   ├── .env.example          Modelo das variáveis de ambiente (vai pro Git)
│   │   ├── .env                  Valores reais locais (NÃO vai pro Git)
│   │   ├── tsconfig.json         Configuração do TypeScript
│   │   └── package.json          Dependências e scripts
│   │
│   └── web/                      ← FRONTEND (React + TypeScript + Bootstrap/Sass)
│       ├── index.html            HTML base: fonte Montserrat e <div id="root">
│       ├── vite.config.ts        Porta, proxy /api e opções do Sass
│       ├── public/manifest.webmanifest  Aplicativo instalável (PWA): nome, ícones, atalhos
│       ├── public/marca/         Logo, ícone da aba e ícones do PWA (gerados por scripts/gerar-marca.py)
│       └── src/
│           ├── main.tsx          Ponto de entrada: estilos + roteador + sessão + <App/>
│           ├── App.tsx           Mapa de rotas (URL → página), conforme o login
│           ├── auth/             Sessão de login (Etapa 9)
│           │   ├── contexto.ts   useAuth(): quem está logado, entrar, sair
│           │   └── AuthProvider.tsx Pergunta "quem sou eu" à API e guarda o usuário
│           ├── components/       Peças reutilizáveis
│           │   ├── Layout.tsx    Menu lateral + barra superior (usuário, Sair) + área da página
│           │   ├── menu.ts       Lista de itens do menu (com a permissão de cada um)
│           │   ├── ExigirPermissao.tsx Esconde a página de quem não tem o perfil
│           │   ├── PageHeader.tsx Título padrão das páginas
│           │   ├── EmBreve.tsx   Aviso "em construção"
│           │   ├── BadgeSituacao.tsx Etiqueta colorida da situação
│           │   ├── Paginacao.tsx "1–20 de N" com anterior/próxima
│           │   ├── revisoes/     Peças da fila: filtros, tabela, painel Distribuir
│           │   ├── agenda/       Seção da Agenda do dia (lista com atalhos de ligar e WhatsApp)
│           │   ├── whatsapp/     BotaoWhatsApp e EscolhaWhatsApp (aplicativo × navegador; lib/whatsapp.ts)
│           │   ├── BotaoCopiar.tsx Copia texto com confirmação "Copiado" (contatos: lib/copiar.ts)
│           │   ├── importacao/   Cards de números, tabelas da prévia e histórico de importações
│           │   ├── atendimentos/ Formulário "Registrar contato" e histórico
│           │   ├── dashboard/    Cards, gráficos (funil e causas) e tabelas de produção; por colaborador:
│           │   │                 RankingTaxas (medidores), GraficoEvolucao (linhas, 6 meses), MapaCausas (calor);
│           │   │                 MesVazio (mês sem ligações: motivo e atalho para o último mês com dados)
│           │   └── usuarios/     Formulário de usuário, senha provisória, auditoria
│           ├── hooks/
│           │   └── useDebounce.ts Espera parar de digitar antes de buscar
│           ├── pages/            Uma página por arquivo (Login, Dashboard, Revisoes, Usuarios…)
│           ├── lib/
│           │   ├── api.ts        Funções para chamar a API + tipos das respostas
│           │   ├── permissoes.ts O que cada perfil pode fazer (espelha a API)
│           │   ├── senhas.ts     Regra de senha e gerador de senha provisória
│           │   ├── graficos.ts   Peças do Chart.js e cores: funil, paleta por colaborador (fixa por pessoa), calor
│           │   ├── dashboard.ts  Apoio do Dashboard: último mês com ligações (atalho do mês vazio)
│           │   └── formatar.ts   Datas, celular, km, plural, %, mês e cores das situações
│           └── styles/
│               ├── main.scss     Junta tudo, na ordem certa
│               ├── _variables.scss  Cores e fontes da marca (tema do Bootstrap)
│               └── _layout.scss  Estilos próprios (menu, topo, cards, gráficos, tabelas)
│
├── db/seed/                      Arquivos FICTÍCIOS do Cloud para testar a importação (com os números esperados)
├── extensao-whatsapp/            Extensão Chrome/Edge: conversa do RevisOn na MESMA aba do WhatsApp Web (ou janela do PWA), sem recarregar
│                                 (manifest.json, servico.js, regras.js + testes; instalação no README de lá)
├── docs/                         Documentação
│   ├── arquitetura.md            (este arquivo)
│   ├── implantacao.md            Como publicar, produção e backups (Etapa 11)
│   ├── lgpd.md                   Dados pessoais, pedidos dos clientes, prazo de guarda
│   ├── manual-do-usuario.md      Manual para quem usa o sistema, por perfil
│   ├── regras-de-negocio.md      Lógica extraída das planilhas reais
│   ├── paleta-de-cores.txt
│   ├── marca/                    Marca RevisOn: revison-horizontal.png/.svg (fonte das telas),
│   │                             revison-horizontal-escura.svg (fundo escuro) e revison-selo.png
│   └── apresentacao-proposta.pptx
├── scripts/
│   └── gerar-marca.py            Gera a logo das telas (da logo horizontal) e desenha o ícone da aba
├── Documentos/                   Planilhas REAIS (ignorada pelo Git, tem CPF/telefone)
├── backups/                      Backups do banco (ignorada pelo Git, tem dados pessoais)
├── .github/workflows/conferencia.yml  CI: roda o npm run check no GitHub a cada envio
├── .prettierignore               O que o Prettier não formata
├── .vscode/                      Configuração do VS Code: terminal cmd, tarefas e extensões
├── package.json                  Scripts da raiz: "npm run dev" sobe API + web juntos (concurrently)
├── README.md                     Visão geral e como rodar
├── CONTRIBUTING.md               Guia de contribuição (padrões, commits, segurança)
├── ROTEIRO.md                    Checklist de desenvolvimento por etapas
└── .gitignore                    O que nunca vai para o GitHub
```

---

## 3. Backend: `apps/api`

### Tecnologias
| Pacote | Para quê |
|---|---|
| `express` (v5) | Framework HTTP: recebe requisições e devolve respostas |
| `cors` | Libera o frontend (outra porta) para chamar a API |
| `dotenv` | Carrega o arquivo `.env` em `process.env` |
| `typescript` | Tipagem estática: pega erros antes de rodar |
| `tsx` | Roda TypeScript direto em desenvolvimento, com reinício automático |
| `prisma` / `@prisma/client` (v7) | ORM: define as tabelas em `schema.prisma`, gera migrações SQL e um cliente TypeScript tipado |
| `@prisma/adapter-pg` + `pg` | Driver que conecta o Prisma 7 ao PostgreSQL |

### Caminho de uma requisição
```
GET /api/revisoes?pagina=1&porPagina=20
   │
   ▼
server.ts  ── app.listen(3333)
   │
   ▼
app.ts
   ├─ cors()            libera a origem http://localhost:5173 (com cookies)
   ├─ cookieParser()    lê o cookie de sessão
   ├─ express.json()    lê corpo JSON (PATCH/POST, até 100 kB); JSON malformado → 400
   ├─ /api/health   ──► routes/health.ts  ──► 200 { ok: true }           (aberta)
   ├─ /api/auth     ──► routes/auth.ts    ──► login, logout, eu, senha   (aberta)
   ├─ /api/revisoes ──► middleware/auth.ts exigirLogin  (sem sessão → 401)
   │                    └─► routes/revisoes.ts
   │                      ├─► exigirPerfil(...)  em atribuir, distribuir, contatos (sem permissão → 403)
   │                      ├─► lib/validar.ts + schemas/revisoes.ts  (zod; inválido → 400)
   │                      └─► services/revisoes.ts   (monta o filtro e a consulta)
   │                            └─► db/prisma.ts ──► PostgreSQL
   │                      ◄── 200 { itens, total, pagina, ... }
   ├─ /api/importacoes ──► exigirLogin + exigirPerfil(GESTOR, ADMIN) ──► routes/importacoes.ts (multer)
   ├─ /api/usuarios, /api/auditoria ──► exigirLogin + exigirPerfil(ADMIN) ──► routes/usuarios.ts
   ├─ /api/unidades, /operadoras, /motivos ──► exigirLogin ──► routes/catalogos.ts
   ├─ 404               (só chega aqui se nenhuma rota respondeu)
   └─ tratador de erro  ErroHttp → seu código (400/404/413) com { error, detalhes };
                        qualquer outra exceção → log + 500 genérico
```

### Banco de dados (Etapa 4)
- **10 tabelas** definidas em [`prisma/schema.prisma`](../apps/api/prisma/schema.prisma): `unidades`, `usuarios`, `motivos`, `importacoes`, `clientes`, `veiculos`, `ordens_servico`, `revisoes_alvo`, `tentativas_contato` (Etapa 8) e `auditoria` (Etapa 9). O desenho completo está no [README, seção 3](../README.md#3-modelo-de-dados-rascunho).
- **Chaves de negócio únicas:** `veiculos.chassi` (cruzamento com as OS) e `revisoes_alvo (veiculo_id, km)`, que impede a mesma revisão duas vezes na fila e acaba com as linhas repetidas da planilha.
- **Índices** nas colunas mais filtradas: `ordens_servico.chassi`, `revisoes_alvo.situacao`, `operador_id` e `unidade_id`.
- **Concorrência (*optimistic locking*, Etapa 8):** toda gravação na revisão é um `updateMany` com `WHERE id = ? AND versao = ?` que também soma 1 à versão. Se outra pessoa gravou antes, a versão já mudou, nenhuma linha é alterada e a API responde **409** sem gravar nada. Não há bloqueio de registro: ninguém fica "preso" esperando.
- **Histórico só cresce:** `tentativas_contato` só recebe inserções. A situação da revisão é sempre calculada a partir da última tentativa (`efeitoDaTentativa`), inclusive ao reabrir uma revisão concluída.
- **Datas só dia:** `data_agendada` e `proximo_contato` são `DATE` (sem hora). O Prisma devolve meia-noite UTC, então elas são formatadas **sem fuso** (`diaBR`, em `lib/datas.ts` e `apps/web/src/lib/formatar.ts`). Datas com hora (venda, registro do contato) usam o fuso `America/Fortaleza`.
- **Migração com conversão de dados:** a `20261112120053_atendimentos` foi gerada por `prisma migrate diff` e ajustada à mão para converter `motivos.encerra_cliente` em `motivos.acao` antes de apagar a coluna antiga.
- **Auditoria só cresce (Etapa 9):** `auditoria` só recebe inserções, gravadas **na mesma transação** da alteração (ou ficam as duas, ou nenhuma). `detalhes` é JSON com o que mudou (ex.: `{ ativo: { de: true, para: false } }`), nunca com senhas ou hashes.
- **Migrações versionadas:** cada mudança no schema vira uma pasta em `prisma/migrations/` com o SQL. Elas vão para o Git, para que qualquer máquina chegue ao mesmo banco.
- **Usuário próprio:** a API conecta como `pos_venda` (dono só do banco do sistema), nunca como o administrador `postgres`.
- **Seed idempotente:** usa `upsert`, então pode rodar várias vezes. Só tem dados fictícios.

### Decisões e boas práticas
- **`app.ts` separado de `server.ts`:** os testes de rotas importam o `app` e o ligam numa porta livre (`src/teste/cliente.ts`, com o `fetch` do Node, sem bibliotecas extras).
- **Configuração centralizada (`config.ts`):** no código da API, nenhum outro arquivo lê `process.env`. A exceção é o `prisma.config.ts`, que é do Prisma CLI. As variáveis ficam documentadas em `.env.example`, e as obrigatórias (`DATABASE_URL`) param a API na inicialização com uma mensagem clara.
- **Conexão única com o banco (`db/prisma.ts`):** uma instância do PrismaClient para toda a API, evitando esgotar as conexões.
- **A listagem devolve só o necessário:** `select` explícito, sem CPF, com paginação limitada a 100 itens.
- **Segredos fora do Git:** `.env` está no `.gitignore`.
- **Rotas em arquivos próprios (`routes/`):** cada assunto (revisões, importações, usuários) terá seu arquivo, montado em `app.ts`.
- **Erros não vazam detalhes:** o cliente recebe "Erro interno do servidor", e o detalhe fica no log.
- **Erros esperados com `ErroHttp` (`lib/erros.ts`):** o serviço lança `new ErroHttp(404, "...")` e o tratador central responde no formato padrão `{ error, detalhes }`. Nenhuma rota monta resposta de erro à mão.
- **Validação com `zod` (`schemas/`):** cada rota valida a entrada antes de chamar o serviço. Valores inválidos viram 400 com o nome do campo, em vez de serem ignorados.
- **Distribuição em transação:** `distribuirRevisoes` roda dentro de `$transaction`. Se algo falhar no meio, nada é gravado. Cada `updateMany` só altera revisões que continuam sem operadora, então duas pessoas distribuindo ao mesmo tempo não pegam a mesma revisão.
- **CSV seguro para Excel (`lib/csv.ts`):** BOM UTF-8 (acentos), separador `;` (Excel em português) e prefixo `'` em valores que começam com `= + - @`, para evitar *injeção de fórmula*.
- **ESM (`"type": "module"`):** padrão moderno do Node. Por isso os imports terminam em `.js`.

### Login e permissões (Etapa 9)
```
Tela de login ──POST /api/auth/login { email, senha }──► services/auth.ts
                                                          ├─ limite: 5 erros → 429 por 15 min
                                                          ├─ bcrypt.compare (mesmo tempo se o e-mail não existe)
                                                          └─ JWT { sub: id, sv: impressão da senha }, 10 h
             ◄── Set-Cookie: sessao=…; HttpOnly; SameSite=Strict; Path=/api ──┘

Toda chamada seguinte: o navegador manda o cookie sozinho
  └─► exigirLogin: confere a assinatura e a validade do JWT
                   + busca o usuário no banco: ativo? a senha é a mesma do token?
                   → req.usuario = { id, nome, perfil, unidadeId }
      └─► exigirPerfil(GESTOR, ADMIN)  (quando a rota pede)
          └─► serviço: regras finas (operadora só a própria carteira) + auditar(...)
```
- **Cookie `httpOnly` em vez de `localStorage`:** o JavaScript da página não consegue ler o token, então um script malicioso não rouba a sessão. `SameSite=Strict` impede que outro site faça gravações em nome de quem está logado (CSRF). Em produção o cookie também é `Secure` (só HTTPS).
- **O token guarda só o id e a "impressão" da senha:** perfil, nome e `ativo` são lidos do banco a cada requisição. Por isso desativar alguém, mudar o perfil ou trocar a senha vale **na hora**, sem esperar o token vencer.
- **Mensagem única no login errado** ("E-mail ou senha incorretos") e o bcrypt roda mesmo quando o e-mail não existe, para ninguém descobrir quais e-mails estão cadastrados.
- **Senha provisória:** quem recebe a senha do Admin fica com `trocar_senha = true`. Até trocar, a API recusa qualquer rota fora de `/api/auth` (403 `TROCAR_SENHA`).
- **Ninguém é apagado:** usuários só são desativados, para o nome continuar no histórico. O sistema nunca fica sem um Admin ativo, e o Admin não pode desativar a si mesmo.
- **Operadora só vê a própria carteira:** a rota troca o filtro `operador` pelo id dela, e as revisões de outras pessoas respondem 404, como se não existissem.
- **Limites na memória:** o contador de tentativas de login fica na memória da API, o que basta para um servidor. Com vários servidores, levar para o banco ou para o Redis.
- **A tela só esconde; quem protege é a API:** `lib/permissoes.ts` do frontend espelha as regras para esconder menus e botões, mas a segurança está nos middlewares.

### Relatório de produção (Etapa 10)
- **Cálculo puro, separado do banco:** `relatorioProducao()` só busca as ligações do mês; quem conta é `montarRelatorio()`, uma função que recebe uma lista e devolve o relatório. Assim o teste [`relatorios.test.ts`](../apps/api/src/services/relatorios.test.ts) confere o resultado com um mês feito à mão, sem banco (`npm run test`, com o `node:test` que já vem no Node).
- **Conta no código, não no SQL:** um mês tem poucos milhares de ligações, então buscar e somar em TypeScript é rápido e muito mais fácil de ler e testar. Se um dia ficar lento, o mesmo cálculo pode virar uma consulta SQL agrupada.
- **Mês no horário do Maranhão:** `intervaloDoMes("2026-10")` vai de 01/10 03:00 UTC a 01/11 03:00 UTC (UTC−3, sem horário de verão).
- **Excel no servidor** (`services/relatoriosExcel.ts` → `exceljs`): as taxas vão como número com formato `0.0%`, para quem abrir poder ordenar e somar. Só contagens, nenhum dado de cliente. Taxa sem base fica em branco, nunca 0%.

### Arquivos baixados (planilhas)
| Arquivo | Onde | Rota | Para quê |
|---|---|---|---|
| `producao-AAAA-MM.xlsx` | Dashboard → Exportar Excel | `GET /api/relatorios/producao/exportar` | Resumo do mês, produção operadora × unidade, totais, evolução de 6 meses, causas e motivos |
| `fila-revisoes-AAAA-MM-DD.xlsx` | Fila → Exportar Excel | `GET /api/revisoes/exportar?formato=xlsx` | Ler e imprimir a fila filtrada; aba Resumo por situação e operadora |
| `fila-revisoes-AAAA-MM-DD.csv` | Fila → CSV | `GET /api/revisoes/exportar` | Levar a fila para outro sistema |
| `dados-titular-ID.xlsx` | Privacidade → Baixar Excel | `GET /api/privacidade/titulares/:id/exportar` | Entregar ao cliente o que temos dele (LGPD, pedido de acesso) |
| `dados-titular-ID.json` | Privacidade → JSON | gerado no navegador | Portabilidade (outro sistema importa) |

- **Um visual só (`lib/planilha.ts`):** toda aba tem título no vermelho da marca, "Gerado em ... por ..." com os filtros, cabeçalho congelado, filtro por coluna, linhas alternadas, linha de total e barras nas porcentagens. Já sai pronta para imprimir (A4 paisagem, cabe na largura, cabeçalho repetido e "Página X de Y").
- **Datas de verdade:** datas vão como data do Excel (ordenam e filtram). Datas "só dia" já estão à meia-noite UTC e vão direto; momentos (hora da ligação) passam por `momentoLocal()` porque o Excel não guarda fuso.
- **LGPD:** a fila nunca leva CPF; o Excel do titular leva o CPF completo porque é para o próprio cliente, e só o Admin baixa. Toda exportação com dado de cliente fica na auditoria (`FILA_EXPORTADA` com o formato, `DADOS_TITULAR_CONSULTADOS`). Nome de arquivo só com datas e números, nunca dado pessoal.
- **Operadora só vê os próprios números:** como na fila, a rota troca o filtro `operador` pelo id dela.

### WhatsApp na mesma aba (extensão)
- **Por que extensão:** o WhatsApp Web manda `Cross-Origin-Opener-Policy`, que corta o vínculo com a página que o abriu; o site não consegue achar nem reaproveitar a aba dele. Uma extensão enxerga as abas (`chrome.tabs`).
- **Como:** o sistema abre `web.whatsapp.com/send?phone=…&origem=revison` (lib/whatsapp.ts). A extensão escuta `webNavigation.onBeforeNavigate` só para esse endereço, leva a aba do WhatsApp já aberta para a conversa e fecha a aba nova. Sem a marca, nada muda, então outros sites não são afetados.
- **Sem servidor e sem dados:** não lê nem envia mensagens; permissões `tabs`, `webNavigation` e host `web.whatsapp.com`.

### Importação (Etapa 6)
- **Duas fases:** a prévia lê, normaliza e cruza, e guarda as linhas normalizadas em `importacoes.previa` (JSON). A confirmação **refaz o cruzamento** com o banco atual e grava tudo numa transação (até 5 min). Uma trava (`updateMany` de PREVIA para CONFIRMADA) impede confirmar duas vezes.
- **Regra em funções puras:** `leitura.ts`, `normalizar.ts` e `cruzamento.ts` não usam banco. O serviço só busca o contexto (revisões já na fila, OS gravadas, motos anonimizadas) e chama a regra. Os testes usam os arquivos fictícios de `db/seed/`.
- **Upload em memória:** o `multer` não salva o arquivo em disco; limite de 10 MB por arquivo e 50.000 linhas.
- **LGPD:** a prévia tem dados pessoais e é apagada ao confirmar ou cancelar; prévias com mais de 24 h são canceladas sozinhas. As listas da tela mostram o CPF mascarado.

### Privacidade (LGPD)
- **Anonimizar em vez de excluir:** `anonimizarCliente()` troca o nome, apaga CPF, celular e observações e tira as revisões da fila, numa transação. As ligações ficam (sem observação) para não mudar relatórios de meses passados. Marca: `clientes.anonimizado_em`.
- **Acesso auditado:** a rota `GET /revisoes/:id` registra `CLIENTE_VISUALIZADO` depois de confirmar o acesso; a exportação registra `FILA_EXPORTADA` com os filtros e o total de linhas.
- **CPF só onde é preciso:** nenhuma rota do dia a dia devolve CPF. A busca da Privacidade devolve mascarado (`documentoMascarado()` em `lib/formatar.ts`); o completo só em `GET /privacidade/titulares/:id`, só Admin e auditado.
- **Prazo de guarda em SQL:** `clientesForaDoPrazo()` usa `GREATEST` entre as datas do cliente, das revisões e das ligações; o script `prisma/retencao.ts` só altera com `--aplicar`.

### Qualidade (Etapa 11)
- **Testes ao lado do código:** `arquivo.test.ts` na mesma pasta do `arquivo.ts`, rodados pelo `vitest` (`npm run test`). Testam regras puras, sem banco: relatório, datas, CSV anti-fórmula, validações (`schemas/`), limite de login; na web, permissões, senhas, formatos e o destino depois do login.
- **Lint com oxlint, não ESLint:** o projeto usa o TypeScript 7 (compilador nativo), e o `typescript-eslint` ainda depende da API em JavaScript do TypeScript, que essa versão não tem. O oxlint lê TypeScript sozinho, aplica as mesmas regras e entende os comentários `eslint-disable`. Configuração em `.oxlintrc.json` de cada app.
- **Prettier com o estilo de cada app:** API com aspas duplas e `;`, frontend com aspas simples e sem `;` (`.prettierrc.json` em cada app; ignorados em `.prettierignore`). `endOfLine: auto` evita brigas entre Windows (CRLF) e o Git.
- **`npm run check`** roda tudo antes do commit: formato, lint, tipos (inclusive `prisma/`), testes e build.
- **Build sem testes:** `tsconfig.build.json` exclui `*.test.ts` e `src/teste/` do `dist/`.
- **Testes de rotas com banco de verdade:** `rotas.test.ts` usa o PostgreSQL de `DATABASE_URL_TESTE`. Um banco real pega o que um banco simulado esconderia (filtros do Prisma, transações, a proteção de versão). A trava de segurança exige o sufixo `_teste` no nome, porque o preparo apaga todas as tabelas. Os arquivos de teste rodam um por vez (`fileParallelism: false`).
- **Testes de ataque:** `seguranca.test.ts` simula um invasor (token forjado, força bruta, escalada de privilégio, dados de outra operadora, SQL injection, upload malicioso) no mesmo banco de testes. Relatório e riscos aceitos em [seguranca.md](seguranca.md).
- **API só em `127.0.0.1` em desenvolvimento** (`HOST` em `config.ts`): outros aparelhos da rede chegam pelo proxy do Vite, nunca direto na porta 3333.
- **CI no GitHub Actions** (`.github/workflows/conferencia.yml`): `npm ci` e `npm run check` com um serviço `postgres:18`. As senhas do workflow só valem na máquina temporária do CI.

### Produção (Etapa 11)
- **Um endereço só:** com `NODE_ENV=production`, a API também entrega o build do frontend (`config.servirFrontend`). O cookie de sessão é `SameSite=Strict`, então telas e API precisam estar no mesmo site. `/assets` tem cache de 1 ano (nomes com hash) e o `index.html` nunca fica em cache; qualquer rota de tela devolve o `index.html` para o React Router.
- **Cabeçalhos de segurança (`helmet`):** CSP só com o próprio site e as fontes do Google, `frame-ancestors 'none'`, HSTS, `nosniff`.
- **Erros 4xx do Express respeitados:** arquivo inexistente em `/assets` responde 404 e corpo acima de 100 kB responde 413, em vez de 500.
- **Dados de produção separados do seed:** `prisma/dados-base.ts` (unidades e motivos) é usado pelo seed e pelo `prisma/producao.ts`, que cria só o primeiro Admin (senha provisória). O seed se recusa a rodar com `NODE_ENV=production`.
- **Backup:** `scripts/backup-db.ps1` (pg_dump, formato custom, guarda 30 dias) e `scripts/testar-restauracao.ps1` (restaura num banco temporário e compara as tabelas). Detalhes em [implantacao.md](implantacao.md).

### Camadas da API
```
src/
├── routes/        ✅ recebe a requisição HTTP e responde
├── middleware/    ✅ login (401) e perfil (403) — Etapa 9
├── schemas/       ✅ formato aceito em cada rota (zod)
├── services/      ✅ regras de negócio (filtros, distribuição, usuários, auditoria, relatório; cruzamento por chassi na Etapa 6)
├── lib/           ✅ utilitários: erros, validação, CSV, formatos, senhas, tokens
└── db/            ✅ acesso ao banco (Prisma)
```
Regra: **rota fina, serviço gordo**. A rota só traduz HTTP; a regra de negócio fica no serviço, onde é fácil testar.

---

## 4. Frontend: `apps/web`

### Tecnologias
| Pacote | Para quê |
|---|---|
| `react` (v19) | Biblioteca de interface baseada em componentes |
| `react-router-dom` | Navegação entre páginas pela URL |
| `bootstrap` (v5.3) | Componentes e grid prontos (botões, cards, responsividade) |
| `bootstrap-icons` | Ícones (`<i className="bi bi-people" />`) |
| `sass` | Pré-processador CSS: variáveis, aninhamento, mixins |
| `vite` | Servidor de desenvolvimento e build |
| `oxlint` | Verifica problemas no código (`npm run lint`); avisos bloqueiam o `npm run check` |
| `vitest` | Testes automáticos das funções de `src/lib/` (`npm run test`) |
| `chart.js` + `react-chartjs-2` | Gráficos do Dashboard (Etapa 10). Peças registradas em `lib/graficos.ts` |

### Como a tela é montada
```
index.html
 └─ <div id="root">
     └─ main.tsx
         ├─ carrega estilos (bootstrap-icons + main.scss)
         └─ <BrowserRouter>
             └─ <AuthProvider>           GET /api/auth/eu: quem está logado?
                 └─ <App>                App.tsx: rotas conforme o login
                     ├─ ninguém logado     → Login.tsx (qualquer URL leva a ela)
                     ├─ senha provisória   → TrocarSenha.tsx (obrigatória)
                     └─ <Layout>         menu (filtrado pelo perfil) + barra superior
                         └─ <Outlet>     ← a página da URL atual entra aqui
                             ├─ /dashboard     → Dashboard.tsx
                             ├─ /revisoes      → Revisoes.tsx (operadora: "Minha carteira")
                             ├─ /revisoes/:id  → RevisaoDetalhe.tsx
                             ├─ /agenda        → Agenda.tsx (Agenda do dia; /atendimentos redireciona)
                             ├─ /importacoes   → <ExigirPermissao importar> Importacoes.tsx
                             ├─ /usuarios      → <ExigirPermissao usuarios> Usuarios.tsx
                             ├─ /minha-senha   → TrocarSenha.tsx
                             └─ (outra)        → NaoEncontrada.tsx
```

### Fluxo de dados (exemplo: Dashboard)
```
Dashboard abre (/dashboard?mes=2026-10&unidade=STI)
  → lê os filtros da URL (useSearchParams)
  → useEffect chama apiGet<Relatorio>('/relatorios/producao?mes=...')   (lib/api.ts)
  → fetch → proxy do Vite → API → services/relatorios.ts → banco
  → resposta vira estado { chave, relatorio }; trocar o filtro cancela a
    chamada antiga (AbortController) e mostra o relatório anterior apagado
  → cards, gráficos (Chart.js) e tabelas re-renderizam
```

### Tema (Sass + Bootstrap)
```
_variables.scss   →  bootstrap  →  _layout.scss
(nossas cores)       (gera CSS)     (estilos próprios)
```
O Bootstrap usa `!default` nas variáveis, então as que definimos **antes** dele prevalecem. Trocar `$primary` muda todos os botões, links e destaques de uma vez.

### Aplicativo instalável (PWA)
O RevisOn pode ser **instalado** pelo Chrome ou pelo Edge (no computador) e pelo Chrome do Android ("Adicionar à tela inicial"). Instalado, abre em **janela própria**, com o ícone do botão de ligar na área de trabalho e na barra de tarefas.

- **`public/manifest.webmanifest`:** nome ("RevisOn — Gestão Pós-Venda", curto "RevisOn"), `display: standalone` (janela sem barra de endereço), cor da barra de título (`#dd2026`, o vermelho da marca), ícones e **atalhos** (clique com o botão direito no ícone: Agenda do dia, Fila de revisões, Dashboard).
- **Ícones** gerados por `scripts/gerar-marca.py`: `icone-192.png` e `icone-512.png` (fundo branco arredondado) e `icone-maskable-512.png` (para o Android recortar no formato do aparelho).
- **Sem service worker, de propósito:** o RevisOn trabalha com dados ao vivo do servidor e não funciona sem internet de qualquer jeito. Um service worker com cache faria a equipe ver telas velhas depois de cada atualização do sistema. Os navegadores atuais (Chrome e Edge) instalam o aplicativo só com o manifesto.
- **Precisa de HTTPS em produção:** o navegador só oferece a instalação em endereço `https://` (ou `localhost`). O guia [implantacao.md](implantacao.md) já pede HTTPS por causa do cookie de login.
- **WhatsApp continua igual:** os links do WhatsApp apontam para `web.whatsapp.com`, então saem da janela do RevisOn e a extensão RevisOn WhatsApp segue vendo o clique.

### Decisões e boas práticas
- **Uma página por arquivo (`pages/`)** e **peças reutilizáveis em `components/`**.
- **Chamadas à API centralizadas em `lib/api.ts`:** um só lugar para tratar erros e a sessão. O cookie vai sozinho (`credentials: 'same-origin'`); quando a API responde 401, `api.ts` dispara o evento `sessao-expirada` e o `AuthProvider` volta para o login com o aviso "sua sessão expirou".
- **Login lembra a página pedida:** quem abre um link sem estar logado entra e cai na página do link. Depois de um "Sair" isso não acontece, porque a próxima pessoa pode ser outra.
- **Tipos das respostas da API declarados** (ex.: `Health`): o TypeScript avisa se usarmos um campo que não existe.
- **Estado com união discriminada** (`carregando | ok | erro`): impossível mostrar dados sem eles existirem.
- **Responsivo e acessível:** menu recolhível no celular, `aria-label` nos botões só com ícone, ícones decorativos com `aria-hidden`.
- **Cores só via variáveis Sass:** nunca escrever `#cc0000` direto num componente.
- **Filtros na URL (`useSearchParams`):** a fila pode ser recarregada, voltada ou compartilhada por link sem perder os filtros.
- **Sem respostas fora de ordem:** cada busca cancela a anterior (`AbortController`), e o texto da busca passa por `useDebounce` antes de virar requisição.
- **Estado de carregamento derivado:** a página compara a "chave" da última resposta com a dos filtros atuais em vez de guardar um `carregando` separado. Assim, nunca mostra a lista de um filtro com o rótulo de outro.

---

## 5. Padrões do projeto

| Tema | Padrão |
|---|---|
| Idioma | Código em inglês quando é termo técnico (`app`, `router`), e domínio em **português** (`revisoes`, `importacoes`). Comentários e docs em português |
| Comentários | Todo arquivo começa com um cabeçalho dizendo **o que é e por que existe**. Funções e tipos exportados têm JSDoc (`/** ... */`) |
| Nomes de arquivo | Componentes React em `PascalCase.tsx`; demais em `camelCase.ts`; parciais Sass com `_` |
| Commits | Um commit por etapa ou item, no formato `tipo(escopo): descrição`: `feat` (novidade), `fix` (correção), `refactor`, `docs` |
| Antes de commitar | `npm run check` na raiz (typecheck da API, lint e build do frontend) sem erros |
| Rodar em desenvolvimento | `npm run dev` na raiz sobe API e frontend juntos. Cada app continua independente, com seu próprio `package.json` |
| Dados | **Só dados fictícios** no código, seeds e testes. As planilhas reais ficam em `Documentos/` (ignorada) |
| Segredos | Só no `.env` (ignorado). Toda variável nova é documentada no `.env.example` |

---

## 6. Próximas camadas

| Etapa | O que entra na arquitetura |
|---|---|
| ~~4~~ | ✅ PostgreSQL + Prisma: concluída (ver seção 3) |
| ~~6~~ | ✅ Importação: upload com `multer` (em memória), leitura com `exceljs`/`csv-parse`, prévia guardada em `importacoes.previa` (JSON) e confirmação numa transação. Falta só ajustar às respostas da equipe |
| ~~7~~ | ✅ Fila de revisões: `schemas/`, `lib/`, rotas de catálogo, atribuir, distribuir e exportar |
| ~~8~~ | ✅ Atendimentos: `tentativas_contato`, tela do cliente, proteção contra sobrescrita (409). Depois: Agenda do dia (`services/agenda.ts`) |
| ~~9~~ | ✅ Login (JWT em cookie `httpOnly`), `middleware/auth.ts`, perfis, tela de Usuários, tabela `auditoria` |
| ~~10~~ | ✅ Dashboard: `services/relatorios.ts` (cálculo puro com testes), Excel com `exceljs`, gráficos com Chart.js |
| 11 | ✅ `vitest`, oxlint e Prettier nos dois apps; backup e teste de restauração; API serve as telas em produção com `helmet`; `prisma/producao.ts`. Falta: hospedagem (TI) e piloto |

Modelo de dados planejado: [README.md, seção 3](../README.md#3-modelo-de-dados-rascunho).
