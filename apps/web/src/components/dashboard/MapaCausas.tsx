/**
 * components/dashboard/MapaCausas.tsx — Causas de "falou e não agendou" por colaborador
 *
 * Mapa de calor: uma linha por colaborador, uma coluna por motivo (o mais
 * comum à esquerda). Cada célula traz o número de clientes; quanto mais
 * escuro o vermelho, mais clientes. Responde "o 'mecânico de confiança' é
 * da equipe toda ou só de uma pessoa?".
 *
 * As unidades são somadas (a tabela de causas abaixo mostra por unidade).
 * O tom vai da fração do MAIOR número do mapa (lib/graficos.ts → corDoCalor).
 * É uma tabela de verdade (leitores de tela leem as células); o número está
 * sempre escrito, então a cor só reforça.
 */

import type { Relatorio } from '../../lib/api.ts'
import { numeroBR } from '../../lib/formatar.ts'
import { corDoCalor } from '../../lib/graficos.ts'

type Props = {
  causas: Relatorio['causas']
}

export default function MapaCausas({ causas }: Props) {
  // Soma por colaborador × motivo (juntando as unidades)
  const celula = new Map<string, number>()
  const porMotivo = new Map<string, number>()
  const porColaborador = new Map<string, { nome: string; total: number }>()
  for (const c of causas) {
    const idOp = String(c.operadora.id)
    celula.set(`${idOp}|${c.motivo}`, (celula.get(`${idOp}|${c.motivo}`) ?? 0) + c.quantidade)
    porMotivo.set(c.motivo, (porMotivo.get(c.motivo) ?? 0) + c.quantidade)
    const atual = porColaborador.get(idOp) ?? { nome: c.operadora.nome, total: 0 }
    porColaborador.set(idOp, { ...atual, total: atual.total + c.quantidade })
  }

  // Motivos do mais comum ao menos comum; colaboradores por nome
  const motivos = [...porMotivo.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))
  const colaboradores = [...porColaborador.entries()].sort((a, b) => a[1].nome.localeCompare(b[1].nome, 'pt-BR'))
  const maior = Math.max(1, ...celula.values())
  const totalGeral = motivos.reduce((s, [, n]) => s + n, 0)

  return (
    <div className="table-responsive">
      <table className="table table-sm mapa-causas mb-0">
        <caption className="small text-secondary">
          Clientes por colaborador e motivo. Mais escuro = mais clientes.
        </caption>
        <thead>
          <tr>
            <th scope="col">Colaborador</th>
            {motivos.map(([motivo]) => (
              <th key={motivo} scope="col" className="mapa-motivo">
                <span>{motivo}</span>
              </th>
            ))}
            <th scope="col" className="text-end">
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {colaboradores.map(([id, c]) => (
            <tr key={id}>
              <th scope="row" className="text-nowrap fw-normal">
                {c.nome}
              </th>
              {motivos.map(([motivo]) => {
                const n = celula.get(`${id}|${motivo}`) ?? 0
                const cor = n ? corDoCalor(n / maior) : undefined
                return (
                  <td
                    key={motivo}
                    className="mapa-celula"
                    style={cor ? { backgroundColor: cor.fundo, color: cor.texto } : undefined}
                  >
                    {n ? numeroBR(n) : <span className="text-body-tertiary">·</span>}
                  </td>
                )
              })}
              <td className="text-end fw-semibold">{numeroBR(c.total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Equipe</th>
            {motivos.map(([motivo, n]) => (
              <td key={motivo} className="mapa-celula fw-semibold">
                {numeroBR(n)}
              </td>
            ))}
            <td className="text-end fw-semibold">{numeroBR(totalGeral)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
