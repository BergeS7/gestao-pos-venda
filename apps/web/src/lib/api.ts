/**
 * lib/api.ts — Comunicação do frontend com a API
 *
 * Toda chamada HTTP à API passa por aqui, em vez de usar `fetch` espalhado
 * pelas páginas. Vantagens:
 *  - um só lugar para tratar erros e a sessão de login (Etapa 9);
 *  - os tipos das respostas ficam declarados junto das chamadas.
 *
 * Os caminhos são relativos (/api/...). Em desenvolvimento, o proxy do Vite
 * (vite.config.ts) repassa essas chamadas para a API na porta 3333.
 *
 * LOGIN (Etapa 9): a sessão fica num cookie httpOnly que o próprio navegador
 * envia em toda chamada (o JavaScript não lê nem guarda o token). Quando a API
 * responde 401 (sessão vencida ou encerrada), avisamos o resto do app pelo
 * evento EVENTO_SESSAO_EXPIRADA, e ele volta para a tela de login.
 *
 * Os tipos abaixo espelham o que a API devolve (apps/api/src/services e routes).
 * Ao mudar uma resposta na API, atualize o tipo correspondente aqui.
 */

// ---------------------------------------------------------------------------
// Erros
// ---------------------------------------------------------------------------

/**
 * Erro devolvido pela API. `message` já vem em português, pronta para exibir
 * (a API usa o formato { error, detalhes }; ver apps/api/src/lib/erros.ts).
 */
export class ErroApi extends Error {
  /** Código HTTP da resposta (400, 404, 500...). */
  readonly status: number
  /** Informações extras da API (ex.: campos inválidos). */
  readonly detalhes?: unknown

  // Propriedades declaradas acima, e não no construtor ("public readonly x"),
  // porque o tsconfig do frontend usa erasableSyntaxOnly
  constructor(status: number, mensagem: string, detalhes?: unknown) {
    super(mensagem)
    this.name = 'ErroApi'
    this.status = status
    this.detalhes = detalhes
  }
}

/** Evento disparado em `window` quando a API diz que a sessão acabou (401). */
export const EVENTO_SESSAO_EXPIRADA = 'sessao-expirada'

/** Transforma uma resposta HTTP em JSON tipado, ou lança ErroApi. Respostas sem corpo (204) viram undefined. */
async function tratarResposta<T>(res: Response, path: string): Promise<T> {
  if (res.status === 204) return undefined as T
  if (res.ok) return res.json() as Promise<T>
  // 401 fora do login = a sessão acabou. O login errado também é 401, mas é tratado na própria tela.
  if (res.status === 401 && !path.startsWith('/auth/login')) {
    window.dispatchEvent(new Event(EVENTO_SESSAO_EXPIRADA))
  }
  // Tenta ler a mensagem da API; se não vier JSON (API fora do ar), usa uma genérica
  const corpo = (await res.json().catch(() => null)) as { error?: string; detalhes?: unknown } | null
  throw new ErroApi(res.status, corpo?.error ?? `Erro ${res.status} ao chamar /api${path}`, corpo?.detalhes)
}

// ---------------------------------------------------------------------------
// Chamadas
// ---------------------------------------------------------------------------

/**
 * Faz um GET na API e devolve o JSON da resposta já tipado.
 *
 * @param path Caminho depois de /api, começando com barra. Ex.: "/health".
 * @param signal Permite cancelar a requisição (ex.: o usuário mudou o filtro antes da resposta chegar).
 * @throws ErroApi se a API responder com erro (4xx/5xx) ou estiver fora do ar.
 *
 * @example
 *   const saude = await apiGet<Health>('/health')
 */
export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  // same-origin: envia o cookie de sessão (o proxy do Vite deixa API e tela no mesmo endereço)
  const res = await fetch(`/api${path}`, { signal, credentials: 'same-origin' })
  return tratarResposta<T>(res, path)
}

/**
 * Envia dados para a API (POST, PATCH, PUT ou DELETE) em JSON.
 *
 * @example
 *   await apiEnviar('PATCH', '/revisoes/atribuir', { ids: [1, 2], operadorId: 3 })
 */
export async function apiEnviar<T>(
  metodo: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  corpo?: unknown,
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: metodo,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  return tratarResposta<T>(res, path)
}

/**
 * Envia arquivos (multipart/form-data) para a API, como um formulário de upload.
 * O navegador monta o cabeçalho Content-Type com o "boundary" sozinho: não definir.
 *
 * @example
 *   await apiEnviarArquivos('/importacoes/previa', { revisoes: arquivo }, { exigirTipoOs: 'false' })
 */
export async function apiEnviarArquivos<T>(
  path: string,
  arquivos: Record<string, File | null | undefined>,
  campos: Record<string, string> = {},
): Promise<T> {
  const form = new FormData()
  for (const [campo, valor] of Object.entries(campos)) form.append(campo, valor)
  for (const [campo, arquivo] of Object.entries(arquivos)) if (arquivo) form.append(campo, arquivo)
  const res = await fetch(`/api${path}`, { method: 'POST', credentials: 'same-origin', body: form })
  return tratarResposta<T>(res, path)
}

/**
 * Monta a query string a partir de um objeto, ignorando valores vazios.
 * Ex.: { unidade: 'STI', km: '' } → "?unidade=STI"
 */
export function montarQuery(params: Record<string, string | number | undefined | null>): string {
  const q = new URLSearchParams()
  for (const [chave, valor] of Object.entries(params)) {
    if (valor !== undefined && valor !== null && valor !== '') q.set(chave, String(valor))
  }
  const texto = q.toString()
  return texto ? `?${texto}` : ''
}

// ---------------------------------------------------------------------------
// Tipos das respostas
// ---------------------------------------------------------------------------

/** Resposta de GET /api/health (ver apps/api/src/routes/health.ts). */
export type Health = {
  /** Sempre true quando a API responde. */
  ok: boolean
  /** Nome do serviço que respondeu. */
  service: string
  /** Hora do servidor, ISO 8601 (UTC). */
  timestamp: string
}

// ---------------------------------------------------------------------------
// Login e usuários (Etapa 9)
// ---------------------------------------------------------------------------

/** Perfis de acesso (enum Perfil do schema.prisma). */
export type Perfil = 'OPERADORA' | 'GESTOR' | 'DIRETORIA' | 'ADMIN'

/** Quem está logado: POST /api/auth/login e GET /api/auth/eu. */
export type UsuarioLogado = {
  id: number
  nome: string
  email: string
  perfil: Perfil
  unidadeId: number | null
  /** true = senha provisória; precisa trocar antes de usar o sistema. */
  trocarSenha: boolean
}

/** Um usuário na tela de Usuários (GET /api/usuarios, só Admin). */
export type UsuarioAdmin = {
  id: number
  nome: string
  email: string
  perfil: Perfil
  ativo: boolean
  trocarSenha: boolean
  temSenha: boolean
  ultimoAcesso: string | null
  criadoEm: string
  unidade: { id: number; sigla: string } | null
}

/** Um registro da auditoria (GET /api/auditoria). */
export type EventoAuditoria = {
  id: number
  acao: string
  entidade: string
  entidadeId: number | null
  detalhes: Record<string, unknown> | null
  criadoEm: string
  usuario: { id: number; nome: string } | null
}

/** Resposta paginada de GET /api/auditoria. */
export type ListaAuditoria = {
  itens: EventoAuditoria[]
  total: number
  pagina: number
  porPagina: number
  totalPaginas: number
}

/** Código em `detalhes.codigo` quando a pessoa precisa trocar a senha antes de continuar. */
export const CODIGO_TROCAR_SENHA = 'TROCAR_SENHA'

// ---------------------------------------------------------------------------
// Fila de revisões
// ---------------------------------------------------------------------------

/** Situações da fila (enum SituacaoRevisao do schema.prisma). */
export type SituacaoRevisao = 'PENDENTE' | 'RETORNAR' | 'AGENDADO' | 'NAO_AGENDADO' | 'BUSCAR_CONTATO' | 'CONCLUIDA'

/** Uma revisão da fila, como devolvida por GET /api/revisoes. Datas chegam como texto ISO. */
export type Revisao = {
  id: number
  km: number
  situacao: SituacaoRevisao
  dataAgendada: string | null
  proximoContato: string | null
  concluida: boolean
  /** Controle de concorrência: muda a cada alteração da revisão. */
  versao: number
  veiculo: {
    chassi: string
    modelo: string
    cor: string | null
    dataVenda: string | null
    cliente: { id: number; nome: string; celular: string | null; municipio: string | null }
  }
  unidade: { sigla: string; nome: string } | null
  operador: { id: number; nome: string } | null
}

/** Resposta paginada de GET /api/revisoes. */
export type ListaRevisoes = {
  itens: Revisao[]
  total: number
  pagina: number
  porPagina: number
  totalPaginas: number
}

/** GET /api/unidades */
export type Unidade = { id: number; sigla: string; nome: string }

/** GET /api/operadoras */
export type Operadora = { id: number; nome: string; unidade: { sigla: string } | null }

/** PATCH /api/revisoes/atribuir */
export type ResultadoAtribuir = { atualizadas: number }

/** POST /api/revisoes/distribuir */
export type ResultadoDistribuir = {
  distribuidas: number
  porOperadora: { operadorId: number; quantidade: number }[]
}

// ---------------------------------------------------------------------------
// Atendimentos (Etapa 8)
// ---------------------------------------------------------------------------

/** Resposta "Agendou?" (enum ResultadoContato do schema.prisma). */
export type ResultadoContato = 'SIM' | 'NAO' | 'RETORNAR'

/** Para onde a revisão vai com este motivo (enum AcaoMotivo do schema.prisma). */
export type AcaoMotivo = 'RETORNAR' | 'BUSCAR_CONTATO' | 'ENCERRAR'

/** GET /api/motivos */
export type Motivo = { id: number; descricao: string; acao: AcaoMotivo }

/** Uma ligação do histórico. Datas "só dia" chegam como "AAAA-MM-DDT00:00:00.000Z". */
export type Tentativa = {
  id: number
  /** Data e hora do registro (ISO, UTC). */
  criadoEm: string
  conseguiuFalar: boolean
  resultado: ResultadoContato
  dataAgendada: string | null
  proximoContato: string | null
  observacoes: string | null
  motivo: { id: number; descricao: string } | null
  usuario: { id: number; nome: string } | null
}

/** GET /api/revisoes/:id — a revisão com o histórico (mais nova primeiro). */
export type RevisaoDetalhe = Revisao & { tentativas: Tentativa[] }

/** Corpo de POST /api/revisoes/:id/tentativas. Datas no formato "AAAA-MM-DD". */
export type NovaTentativa = {
  versao: number
  conseguiuFalar: boolean
  resultado: ResultadoContato
  motivoId?: number | null
  dataAgendada?: string
  proximoContato?: string
  observacoes?: string
}

/** Código que a API manda em `detalhes.codigo` quando outra pessoa alterou a revisão antes. */
export const CODIGO_VERSAO_DESATUALIZADA = 'VERSAO_DESATUALIZADA'

/** Mensagens por campo que a API devolve num erro 400 (`detalhes.campos`). */
export function errosDosCampos(erro: unknown): Record<string, string[]> {
  if (!(erro instanceof ErroApi) || erro.status !== 400) return {}
  const detalhes = erro.detalhes as { campos?: Record<string, string[]> } | undefined
  return detalhes?.campos ?? {}
}

/** Código do erro (`detalhes.codigo`), se a API mandou um. */
export function codigoDoErro(erro: unknown): string | undefined {
  if (!(erro instanceof ErroApi)) return undefined
  return (erro.detalhes as { codigo?: string } | undefined)?.codigo
}

// ---------------------------------------------------------------------------
// Relatório de produção (Etapa 10) — espelha services/relatorios.ts da API
// ---------------------------------------------------------------------------

/** Números de uma linha do relatório e as taxas (0 a 1; null = divisor zero). */
export type Contagem = {
  total: number
  falou: number
  naoFalou: number
  agendados: number
  concluidos: number
  /** falou ÷ total */
  taxaContato: number | null
  /** agendados ÷ falou */
  taxaAgendamento: number | null
  /** concluídos ÷ agendados */
  taxaConclusao: number | null
  /** concluídos ÷ total */
  taxaConcluidosBase: number | null
}

/** Operadora no relatório (id null = ligação sem autor registrado). */
export type OperadoraRelatorio = { id: number | null; nome: string }

/** Unidade no relatório. */
export type UnidadeRelatorio = { sigla: string; nome: string }

/** Relatório mensal de produção (GET /api/relatorios/producao). */
export type Relatorio = {
  /** AAAA-MM */
  mes: string
  linhas: (Contagem & { operadora: OperadoraRelatorio; unidade: UnidadeRelatorio })[]
  porUnidade: (Contagem & { unidade: UnidadeRelatorio })[]
  porOperadora: (Contagem & { operadora: OperadoraRelatorio })[]
  total: Contagem
  causas: { operadora: OperadoraRelatorio; unidade: UnidadeRelatorio; motivo: string; quantidade: number }[]
  causasResumo: { motivo: string; quantidade: number; percentual: number }[]
}

/** Um mês da evolução (GET /api/relatorios/evolucao): total da equipe e linha de cada operadora. */
export type MesEvolucao = { mes: string; total: Contagem; porOperadora: Relatorio['porOperadora'] }

// ---------------------------------------------------------------------------
// Agenda do dia — espelha services/agenda.ts da API
// ---------------------------------------------------------------------------

/** Seções da agenda, na ordem em que aparecem na tela. */
export type ChaveSecaoAgenda = 'ligarHoje' | 'agendadosHoje' | 'agendadosPassados' | 'buscarContato' | 'semContato'

/** GET /api/revisoes/agenda */
export type Agenda = {
  /** O dia da agenda (AAAA-MM-DD, horário do Maranhão). */
  hoje: string
  /** Cada seção: até `limitePorSecao` revisões e o total real. */
  secoes: Record<ChaveSecaoAgenda, { total: number; itens: Revisao[] }>
  /** Retornos marcados para os próximos 7 dias (a partir de amanhã). */
  proximosDias: number
  limitePorSecao: number
}

// ---------------------------------------------------------------------------
// Privacidade / LGPD (apps/api/src/services/privacidade.ts)
// ---------------------------------------------------------------------------

/** Um cliente na busca da tela de Privacidade (documento já mascarado). */
export type TitularResumo = {
  id: number
  nome: string
  documento: string
  municipio: string | null
  anonimizadoEm: string | null
  veiculos: number
}

/** Tudo o que o sistema guarda sobre um cliente (GET /privacidade/titulares/:id). */
export type DadosTitular = {
  id: number
  nome: string
  cpfCnpj: string | null
  celular: string | null
  municipio: string | null
  anonimizadoEm: string | null
  criadoEm: string
  atualizadoEm: string
  veiculos: {
    chassi: string
    modelo: string
    cor: string | null
    dataVenda: string | null
    revisoes: {
      id: number
      km: number
      situacao: SituacaoRevisao
      dataAgendada: string | null
      proximoContato: string | null
      concluida: boolean
      unidade: { sigla: string } | null
      operador: { nome: string } | null
      tentativas: {
        criadoEm: string
        conseguiuFalar: boolean
        resultado: ResultadoContato
        dataAgendada: string | null
        proximoContato: string | null
        observacoes: string | null
        motivo: { descricao: string } | null
        usuario: { nome: string } | null
      }[]
    }[]
  }[]
}

/** Resposta da anonimização. */
export type ResultadoAnonimizacao = { clienteId: number; revisoesEncerradas: number; observacoesApagadas: number }

// ---------------------------------------------------------------------------
// Importação (Etapa 6, apps/api/src/services/importacao.ts)
// ---------------------------------------------------------------------------

export type StatusImportacao = 'PREVIA' | 'CONFIRMADA' | 'CANCELADA'

/** Números de uma importação (sem dados pessoais). */
export type ResumoImportacao = {
  exigirTipoOs: boolean
  revisoes: {
    lidas: number
    invalidas: number
    validas: number
    duplicadas: number
    jaNaFila: number
    anonimizados: number
    comOs: number
    elegiveis: number
    elegiveisSemUnidade: number
    elegiveisComAviso: number
  } | null
  espelhamento: { lidas: number; invalidas: number; validas: number; novas: number; conclusoes: number } | null
  /** Só depois de confirmada. */
  resultado?: ResultadoImportacao
}

/** O que a confirmação gravou. */
export type ResultadoImportacao = {
  revisoesCriadas: number
  clientesNovos: number
  veiculosNovos: number
  osGravadas: number
  revisoesConcluidas: number
}

/** Linha da lista de revisões mostrada na prévia (documento mascarado). */
export type LinhaImportada = {
  numero: number
  nome: string
  documento: string
  dataVenda: string | null
  chassi: string
  modelo: string
  km: number
  cor: string | null
  celular: string | null
  municipio: string | null
  unidade: string | null
  avisos: string[]
}

/** Linha recusada na validação. */
export type LinhaInvalida = { numero: number; motivos: string[]; chassi: string | null; nome: string | null }

/** Listas da prévia (até 300 de cada; os totais estão no resumo). */
export type ListasImportacao = {
  invalidas: LinhaInvalida[]
  duplicadas: LinhaImportada[]
  jaNaFila: LinhaImportada[]
  anonimizados: { numero: number; chassi: string; km: number }[]
  comOs: (LinhaImportada & { tipoOs: string })[]
  elegiveis: LinhaImportada[]
  osInvalidas: LinhaInvalida[]
  conclusoes: { id: number; chassi: string; km: number; tipoOs: string }[]
}

/** Resposta da prévia (POST /importacoes/previa ou GET /importacoes/:id em prévia). */
export type PreviaImportacao = {
  id: number
  status: StatusImportacao
  resumo: ResumoImportacao
  listas: ListasImportacao | null
}

/** Uma linha do histórico de importações. */
export type ImportacaoHistorico = {
  id: number
  tipo: 'REVISOES' | 'ESPELHAMENTO'
  arquivo: string
  arquivoEspelhamento: string | null
  totalLinhas: number
  totalValidos: number
  totalInvalidos: number
  status: StatusImportacao
  resumo: ResumoImportacao | null
  criadoEm: string
  confirmadaEm: string | null
  usuario: { id: number; nome: string } | null
}
