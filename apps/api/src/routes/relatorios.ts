/**
 * routes/relatorios.ts — Relatório mensal de produção (Etapa 10)
 *
 * Montada em app.ts sob /api/relatorios, depois de `exigirLogin`.
 *
 * | Método | Caminho              | O que faz                                   | Quem pode |
 * |--------|----------------------|---------------------------------------------|-----------|
 * | GET    | /producao            | Relatório do mês em JSON (tela Dashboard)   | todos*    |
 * | GET    | /producao/exportar   | O mesmo relatório em Excel (.xlsx)          | todos*    |
 * | GET    | /evolucao            | Vários meses seguidos, por operadora        | todos*    |
 *
 * Query (todos opcionais): mes (AAAA-MM, padrão mês atual), unidade (sigla),
 * operador (id).
 *
 * (*) A OPERADORA vê só os PRÓPRIOS números: o filtro de operadora é
 *     forçado para ela, como na fila de revisões.
 *
 * Regras do cálculo: services/relatorios.ts e docs/regras-de-negocio.md (5.1).
 */

import { Router, type Request } from "express";
import { Perfil } from "../generated/prisma/client.js";
import { usuarioLogado } from "../middleware/auth.js";
import { validar } from "../lib/validar.js";
import { evolucaoSchema, relatorioSchema, type FiltrosRelatorio } from "../schemas/relatorios.js";
import { evolucaoProducao, relatorioProducao } from "../services/relatorios.js";
import { gerarExcelProducao } from "../services/relatoriosExcel.js";

export const relatoriosRouter = Router();

/** Valida os filtros e, para a operadora, troca o filtro de operadora pelo id dela. */
function filtrosDaRequisicao(req: Request): FiltrosRelatorio {
  const filtros = validar(relatorioSchema, req.query);
  const usuario = usuarioLogado(req);
  return usuario.perfil === Perfil.OPERADORA ? { ...filtros, operador: usuario.id } : filtros;
}

/** GET /api/relatorios/producao → Relatorio (ver o tipo em services/relatorios.ts) */
relatoriosRouter.get("/producao", async (req, res) => {
  res.json(await relatorioProducao(filtrosDaRequisicao(req)));
});

/**
 * GET /api/relatorios/producao/exportar
 * Baixa producao-AAAA-MM.xlsx (com "-STI" etc. quando há filtro de unidade).
 */
relatoriosRouter.get("/producao/exportar", async (req, res) => {
  const filtros = filtrosDaRequisicao(req);
  const relatorio = await relatorioProducao(filtros);

  // Texto do filtro no título da planilha (a operadora sai do próprio relatório)
  const partes: string[] = [];
  if (filtros.unidade) partes.push(`Unidade ${filtros.unidade}`);
  if (filtros.operador) partes.push(`Operadora ${relatorio.porOperadora[0]?.operadora.nome ?? `#${filtros.operador}`}`);

  // Aba Evolução: os 6 meses até o mês escolhido, com os mesmos filtros
  const evolucao = await evolucaoProducao(filtros, 6);
  const arquivo = await gerarExcelProducao(relatorio, { filtros: partes, usuario: usuarioLogado(req).nome, evolucao });
  // Segurança: o nome vai no cabeçalho Content-Disposition. A unidade vem da
  // URL, então só passam letras e números (aspas ou "\" alterariam o cabeçalho).
  const unidadeNoNome = (filtros.unidade ?? "").replace(/[^A-Z0-9]/g, "");
  const nome = `producao-${filtros.mes}${unidadeNoNome ? `-${unidadeNoNome}` : ""}.xlsx`;

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${nome}"`);
  res.send(arquivo);
});

/**
 * GET /api/relatorios/evolucao?mes=2026-11&meses=6 (+ unidade, operador)
 * → [{ mes, total, porOperadora }] do mais antigo ao mais novo, terminando em `mes`.
 * A operadora recebe só a própria linha, como no relatório do mês.
 */
relatoriosRouter.get("/evolucao", async (req, res) => {
  const { meses, ...resto } = validar(evolucaoSchema, req.query);
  const usuario = usuarioLogado(req);
  const filtros = usuario.perfil === Perfil.OPERADORA ? { ...resto, operador: usuario.id } : resto;
  res.json(await evolucaoProducao(filtros, meses));
});
