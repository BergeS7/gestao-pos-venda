/**
 * lib/dashboard.ts — Funções de apoio do Dashboard, sem tela (testadas em lib.test.ts)
 */

import type { MesEvolucao } from './api.ts'

/**
 * Último mês ANTES de `mes` que tem alguma ligação, para o atalho do mês vazio.
 * @param meses resposta de GET /api/relatorios/evolucao (do mais antigo ao mais novo)
 * @returns o mês com o total de clientes e de agendados, ou undefined se nenhum tiver ligação
 */
export function ultimoMesComLigacoes(
  meses: MesEvolucao[],
  mes: string,
): { mes: string; clientes: number; agendados: number } | undefined {
  const achado = [...meses].reverse().find((m) => m.mes < mes && m.total.total > 0)
  return achado && { mes: achado.mes, clientes: achado.total.total, agendados: achado.total.agendados }
}
