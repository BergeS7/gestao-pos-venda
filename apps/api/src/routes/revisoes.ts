/**
 * routes/revisoes.ts — Rotas HTTP da fila de revisões
 *
 * Camada de ROTA: valida a entrada (zod, via lib/validar.ts), chama o serviço
 * e devolve a resposta. Regras de negócio NÃO ficam aqui (ver services/revisoes.ts).
 *
 * Montada em app.ts sob o prefixo /api/revisoes.
 *
 * Todas exigem login (app.ts). Permissões por perfil (Etapa 9):
 *
 * | Método | Caminho         | O que faz                                         | Quem pode                 |
 * |--------|-----------------|---------------------------------------------------|---------------------------|
 * | GET    | /               | Lista a fila (filtros + paginação)                | todos*                    |
 * | GET    | /exportar       | Baixa a fila filtrada em CSV (abre no Excel)      | todos*                    |
 * | GET    | /agenda         | Agenda do dia: ligar hoje, agendados, etc.        | todos*                    |
 * | PATCH  | /atribuir       | Atribui revisões selecionadas a uma operadora     | Gestor, Admin             |
 * | POST   | /distribuir     | Divide as revisões sem operadora entre operadoras | Gestor, Admin             |
 * | GET    | /:id            | Tela do cliente: revisão + histórico              | todos*                    |
 * | POST   | /:id/tentativas | Registra uma ligação (Etapa 8)                    | Operadora*, Gestor, Admin |
 * | PATCH  | /:id/concluir   | Marca como feita na oficina, ou reabre            | Operadora*, Gestor, Admin |
 *
 * (*) A OPERADORA só enxerga e altera a PRÓPRIA carteira: o filtro de
 *     operadora é forçado para ela, e revisões de outra pessoa respondem 404.
 *     A DIRETORIA só consulta.
 *
 * Erros de validação respondem 400; os demais caem no tratador do app.ts.
 * As rotas com :id ficam por último para que "/exportar" e "/agenda" não sejam lidos como id.
 */

import { Router, type Request } from "express";
import { Perfil } from "../generated/prisma/client.js";
import { exigirPerfil, PERFIS_ATENDIMENTO, PERFIS_GESTAO, usuarioLogado } from "../middleware/auth.js";
import { validar } from "../lib/validar.js";
import { gerarCsv, type ColunaCsv } from "../lib/csv.js";
import { celularBR, dataBR, ROTULO_SITUACAO } from "../lib/formatar.js";
import { diaBR } from "../lib/datas.js";
import { concluirSchema, idRevisaoSchema, registrarTentativaSchema } from "../schemas/atendimentos.js";
import { concluirRevisao, detalharRevisao, registrarTentativa } from "../services/atendimentos.js";
import {
  agendaSchema,
  atribuirSchema,
  distribuirSchema,
  exportarRevisoesSchema,
  type FiltrosRevisoes,
  listarRevisoesSchema,
} from "../schemas/revisoes.js";
import { agendaDoDia } from "../services/agenda.js";
import { ACOES, auditar } from "../services/auditoria.js";
import { atribuirOperadora, distribuirRevisoes, listarParaExportar, listarRevisoes } from "../services/revisoes.js";
import { gerarExcelFila } from "../services/filaExcel.js";
import { TIPO_XLSX } from "../lib/planilha.js";
import { prisma } from "../db/prisma.js";

export const revisoesRouter = Router();

/**
 * Operadora só vê a própria carteira: troca o filtro "operador" pelo id dela,
 * qualquer que seja o valor pedido. Os outros perfis veem o filtro que pediram.
 */
function filtrarCarteira<F extends { operador?: number | "sem" }>(req: Request, filtros: F): F {
  const usuario = usuarioLogado(req);
  return usuario.perfil === Perfil.OPERADORA ? { ...filtros, operador: usuario.id } : filtros;
}

/**
 * GET /api/revisoes
 *
 * Query (todos opcionais):
 *   busca, unidade (STI|ZDC|BRT), operador (id ou "sem"), km (1000|6000|12000|18000),
 *   situacao (PENDENTE|RETORNAR|AGENDADO|NAO_AGENDADO|BUSCAR_CONTATO|CONCLUIDA),
 *   mesVenda (AAAA-MM), pagina (padrão 1), porPagina (padrão 20, máx. 100)
 *
 * Resposta 200: { itens: [...], total, pagina, porPagina, totalPaginas }
 */
revisoesRouter.get("/", async (req, res) => {
  const params = filtrarCarteira(req, validar(listarRevisoesSchema, req.query));
  res.json(await listarRevisoes(params));
});

/** Linha exportada (o mesmo formato que o serviço devolve). */
type LinhaExportacao = Awaited<ReturnType<typeof listarParaExportar>>[number];

/** Colunas do CSV exportado. CPF fica de fora de propósito (dado sensível). */
const colunasExportacao: ColunaCsv<LinhaExportacao>[] = [
  { titulo: "Cliente", valor: (r) => r.veiculo.cliente.nome },
  { titulo: "Celular", valor: (r) => celularBR(r.veiculo.cliente.celular) },
  { titulo: "Município", valor: (r) => r.veiculo.cliente.municipio },
  { titulo: "Unidade", valor: (r) => r.unidade?.sigla },
  { titulo: "Chassi", valor: (r) => r.veiculo.chassi },
  { titulo: "Modelo", valor: (r) => r.veiculo.modelo },
  { titulo: "Cor", valor: (r) => r.veiculo.cor },
  { titulo: "Data venda", valor: (r) => dataBR(r.veiculo.dataVenda) },
  { titulo: "Revisão (km)", valor: (r) => r.km },
  { titulo: "Situação", valor: (r) => ROTULO_SITUACAO[r.situacao] },
  { titulo: "Operadora", valor: (r) => r.operador?.nome ?? "Sem operadora" },
  // Datas só dia: diaBR (sem conversão de fuso; ver lib/datas.ts)
  { titulo: "Próximo contato", valor: (r) => diaBR(r.proximoContato) },
  { titulo: "Data agendada", valor: (r) => diaBR(r.dataAgendada) },
];

/**
 * GET /api/revisoes/exportar
 *
 * Aceita os mesmos filtros da listagem (a paginação é ignorada) e mais
 * ?formato=csv (padrão) ou ?formato=xlsx. Devolve para download:
 *  - fila-revisoes-AAAA-MM-DD.csv  (para outros sistemas);
 *  - fila-revisoes-AAAA-MM-DD.xlsx (Excel formatado, services/filaExcel.ts).
 * Resposta 413 se passar do limite de linhas (ver MAX_EXPORTACAO).
 * LGPD: cada exportação fica na auditoria (FILA_EXPORTADA), com filtros e total de linhas.
 */
revisoesRouter.get("/exportar", async (req, res) => {
  const { formato, ...resto } = validar(exportarRevisoesSchema, req.query);
  const filtros = filtrarCarteira(req, resto);
  const linhas = await listarParaExportar(filtros);
  const usuario = usuarioLogado(req);
  // LGPD: o arquivo leva nome e celular dos clientes; fica registrado quem baixou, o formato e os filtros
  await auditar({
    usuarioId: usuario.id,
    acao: ACOES.FILA_EXPORTADA,
    entidade: "revisoes_alvo",
    detalhes: { linhas: linhas.length, formato, filtros: JSON.parse(JSON.stringify(filtros)) },
  });
  const hoje = new Date().toISOString().slice(0, 10);

  if (formato === "xlsx") {
    const arquivo = await gerarExcelFila(linhas, { usuario: usuario.nome, filtros: await descreverFiltros(filtros) });
    res.setHeader("Content-Type", TIPO_XLSX);
    res.setHeader("Content-Disposition", `attachment; filename="fila-revisoes-${hoje}.xlsx"`);
    res.send(arquivo);
    return;
  }

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  // attachment = o navegador baixa o arquivo em vez de abrir na tela
  res.setHeader("Content-Disposition", `attachment; filename="fila-revisoes-${hoje}.csv"`);
  res.send(gerarCsv(colunasExportacao, linhas));
});

/**
 * Filtros da fila em texto, para o cabeçalho da planilha
 * (ex.: ["Unidade STI", "Operadora Ana", "Situação Agendado"]).
 */
async function descreverFiltros(f: FiltrosRevisoes): Promise<string[]> {
  const partes: string[] = [];
  if (f.unidade) partes.push(`Unidade ${f.unidade}`);
  if (f.operador === "sem") partes.push("Sem operadora");
  else if (f.operador) {
    const op = await prisma.usuario.findUnique({ where: { id: f.operador }, select: { nome: true } });
    partes.push(`Operadora ${op?.nome ?? `#${f.operador}`}`);
  }
  if (f.situacao) partes.push(`Situação ${ROTULO_SITUACAO[f.situacao]}`);
  if (f.km) partes.push(`Revisão de ${f.km.toLocaleString("pt-BR")} km`);
  if (f.mesVenda) partes.push(`Vendidas em ${f.mesVenda.slice(5)}/${f.mesVenda.slice(0, 4)}`);
  if (f.busca) partes.push(`Busca "${f.busca}"`);
  return partes;
}

/**
 * GET /api/revisoes/agenda
 *
 * Query (opcionais): unidade (sigla), operador (id ou "sem").
 * Resposta 200: { hoje, secoes: { ligarHoje, agendadosHoje, agendadosPassados,
 *   buscarContato, semContato } (cada uma { total, itens }), proximosDias, limitePorSecao }
 * Regras de cada seção: services/agenda.ts.
 */
revisoesRouter.get("/agenda", async (req, res) => {
  res.json(await agendaDoDia(filtrarCarteira(req, validar(agendaSchema, req.query))));
});

/**
 * PATCH /api/revisoes/atribuir
 *
 * Corpo: { "ids": [1, 2, 3], "operadorId": 4 }   (operadorId null = tirar a operadora)
 * Resposta 200: { "atualizadas": 3 }
 * Resposta 404 se a operadora não existir ou estiver inativa.
 */
revisoesRouter.patch("/atribuir", exigirPerfil(...PERFIS_GESTAO), async (req, res) => {
  const params = validar(atribuirSchema, req.body);
  res.json(await atribuirOperadora(usuarioLogado(req), params));
});

/**
 * POST /api/revisoes/distribuir
 *
 * Corpo: { "operadorIds": [2, 3, 4], "filtros": { "unidade": "STI", "km": 1000 } }
 * Divide em partes iguais as revisões SEM operadora (e não concluídas) do filtro.
 * Resposta 200: { "distribuidas": 7, "porOperadora": [{ "operadorId": 2, "quantidade": 3 }, ...] }
 */
revisoesRouter.post("/distribuir", exigirPerfil(...PERFIS_GESTAO), async (req, res) => {
  const params = validar(distribuirSchema, req.body);
  res.json(await distribuirRevisoes(usuarioLogado(req), params));
});

// ---------------------------------------------------------------------------
// Tela do cliente (Etapa 8)
// ---------------------------------------------------------------------------

/**
 * GET /api/revisoes/:id
 * Resposta 200: a revisão (mesmos campos da fila) + `tentativas` (mais nova primeiro).
 * Resposta 404 se não existir.
 * LGPD: cada abertura fica na auditoria (CLIENTE_VISUALIZADO).
 */
revisoesRouter.get("/:id", async (req, res) => {
  const id = validar(idRevisaoSchema, req.params.id);
  const usuario = usuarioLogado(req);
  const revisao = await detalharRevisao(id, usuario);
  // LGPD: registra quem abriu os dados do cliente (só depois de confirmar o acesso)
  await auditar({ usuarioId: usuario.id, acao: ACOES.CLIENTE_VISUALIZADO, entidade: "revisoes_alvo", entidadeId: id });
  res.json(revisao);
});

/**
 * POST /api/revisoes/:id/tentativas
 *
 * Corpo: { versao, conseguiuFalar, resultado: "SIM"|"NAO"|"RETORNAR",
 *          motivoId?, dataAgendada?: "AAAA-MM-DD", proximoContato?: "AAAA-MM-DD", observacoes? }
 * Resposta 201: a revisão atualizada, com o histórico.
 * Resposta 409 se outra pessoa alterou a revisão antes (versão diferente) ou se ela já está concluída.
 */
revisoesRouter.post("/:id/tentativas", exigirPerfil(...PERFIS_ATENDIMENTO), async (req, res) => {
  const id = validar(idRevisaoSchema, req.params.id);
  const params = validar(registrarTentativaSchema, req.body);
  res.status(201).json(await registrarTentativa(usuarioLogado(req), id, params));
});

/**
 * PATCH /api/revisoes/:id/concluir
 *
 * Corpo: { versao, concluida: true | false }
 * Resposta 200: a revisão atualizada. 409 se a versão estiver desatualizada.
 */
revisoesRouter.patch("/:id/concluir", exigirPerfil(...PERFIS_ATENDIMENTO), async (req, res) => {
  const id = validar(idRevisaoSchema, req.params.id);
  const params = validar(concluirSchema, req.body);
  res.json(await concluirRevisao(usuarioLogado(req), id, params));
});
