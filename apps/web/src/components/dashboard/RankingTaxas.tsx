/**
 * components/dashboard/RankingTaxas.tsx — Taxas por colaborador, em ranking
 *
 * Responde "quem está acima e quem está abaixo da equipe?" numa etapa do funil:
 *  - Contato      = conseguiu falar ÷ clientes trabalhados;
 *  - Agendamento  = agendados ÷ conseguiu falar;
 *  - Conclusão    = concluídos ÷ agendados.
 *
 * Uma barra por colaborador, da maior taxa para a menor, numa cor só. O traço
 * escuro em cada trilho marca a taxa da EQUIPE; barras abaixo dele ficam em
 * cinza, para chamar a atenção de quem precisa de ajuda naquela etapa.
 * Ao lado de cada barra: a taxa e os números que a formam ("10 de 16").
 * Colaborador sem base para a taxa (ex.: nenhum agendado) vai para o fim, com "—".
 *
 * Feito em HTML (não Chart.js): é uma lista de medidores, lida como tabela por
 * leitores de tela, e o traço da equipe não precisa de plugin.
 */

import { useState } from 'react'
import type { Contagem, Relatorio } from '../../lib/api.ts'
import { numeroBR, porcentagem } from '../../lib/formatar.ts'

/** As três etapas que podem ser comparadas. */
const ETAPAS = {
  contato: {
    rotulo: 'Contato',
    explicacao: 'conseguiu falar ÷ clientes trabalhados',
    taxa: 'taxaContato',
    parte: 'falou',
    base: 'total',
  },
  agendamento: {
    rotulo: 'Agendamento',
    explicacao: 'agendados ÷ conseguiu falar',
    taxa: 'taxaAgendamento',
    parte: 'agendados',
    base: 'falou',
  },
  conclusao: {
    rotulo: 'Conclusão',
    explicacao: 'concluídos ÷ agendados',
    taxa: 'taxaConclusao',
    parte: 'concluidos',
    base: 'agendados',
  },
} as const satisfies Record<
  string,
  { rotulo: string; explicacao: string; taxa: keyof Contagem; parte: keyof Contagem; base: keyof Contagem }
>

type Etapa = keyof typeof ETAPAS

type Props = {
  porOperadora: Relatorio['porOperadora']
  total: Contagem
}

export default function RankingTaxas({ porOperadora, total }: Props) {
  const [etapa, setEtapa] = useState<Etapa>('agendamento')
  const e = ETAPAS[etapa]
  const taxaEquipe = total[e.taxa]

  // Maior taxa primeiro; sem taxa (base zero) no fim, por nome
  const linhas = [...porOperadora].sort((a, b) => {
    const ta = a[e.taxa]
    const tb = b[e.taxa]
    if (ta === null && tb === null) return a.operadora.nome.localeCompare(b.operadora.nome, 'pt-BR')
    if (ta === null) return 1
    if (tb === null) return -1
    return tb - ta || a.operadora.nome.localeCompare(b.operadora.nome, 'pt-BR')
  })

  return (
    <div>
      {/* Escolha da etapa (botões de alternância) */}
      <div className="btn-group btn-group-sm mb-2" role="group" aria-label="Etapa do funil">
        {(Object.keys(ETAPAS) as Etapa[]).map((chave) => (
          <button
            key={chave}
            type="button"
            className={`btn ${chave === etapa ? 'btn-secondary' : 'btn-outline-secondary'}`}
            aria-pressed={chave === etapa}
            onClick={() => setEtapa(chave)}
          >
            {ETAPAS[chave].rotulo}
          </button>
        ))}
      </div>
      <p className="small text-secondary mb-3">
        {e.explicacao}. Equipe: <strong className="text-body">{porcentagem(taxaEquipe)}</strong>{' '}
        <span className="ranking-legenda-equipe" aria-hidden="true" /> (traço em cada barra). Abaixo da equipe, em
        cinza.
      </p>

      <table className="ranking-taxas w-100">
        <caption className="visually-hidden">
          Taxa de {e.rotulo.toLowerCase()} por colaborador, da maior para a menor. Equipe: {porcentagem(taxaEquipe)}
        </caption>
        <thead className="visually-hidden">
          <tr>
            <th scope="col">Colaborador</th>
            <th scope="col">Barra</th>
            <th scope="col">Taxa</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((o) => {
            const taxa = o[e.taxa]
            const abaixo = taxa !== null && taxaEquipe !== null && taxa < taxaEquipe
            return (
              <tr key={String(o.operadora.id)}>
                <th scope="row" className="ranking-nome">
                  {o.operadora.nome}
                </th>
                <td className="ranking-trilho-celula">
                  <div className="ranking-trilho">
                    {taxa !== null && (
                      <div
                        className={`ranking-barra ${abaixo ? 'abaixo' : ''}`}
                        style={{ width: `${Math.max(taxa * 100, 0.5)}%` }}
                      />
                    )}
                    {taxaEquipe !== null && (
                      <div className="ranking-equipe" style={{ left: `${taxaEquipe * 100}%` }} aria-hidden="true" />
                    )}
                  </div>
                </td>
                <td className="ranking-valor">
                  <strong>{porcentagem(taxa)}</strong>
                  <span className="text-secondary">
                    {' '}
                    · {numeroBR(o[e.parte])} de {numeroBR(o[e.base])}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
