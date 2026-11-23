/**
 * components/dashboard/GraficoEvolucao.tsx — Evolução por colaborador (últimos meses)
 *
 * Uma linha por colaborador, mês a mês, terminando no mês escolhido no
 * Dashboard (GET /api/relatorios/evolucao). Responde "quem está melhorando e
 * quem está caindo?", o que o relatório de um mês só não mostra.
 *
 * Medida escolhida nos botões: clientes trabalhados, agendados, % de contato ou
 * % de agendamento (mesma regra de contagem do relatório mensal, mês a mês).
 * Nas taxas aparece também a linha cinza da EQUIPE, como referência.
 *
 * Cores: uma por colaborador (lib/graficos.ts → corDaOperadora), fixa em
 * qualquer filtro. Identidade nunca só pela cor: legenda + nome na ponta de
 * cada linha (plugin "nomesNaPonta" abaixo) + dica ao passar o mouse.
 * Com um colaborador só (a operadora vendo os próprios números, ou o filtro),
 * a linha é vermelha e não há legenda: o título já diz de quem é.
 */

import { useEffect, useState } from 'react'
import { Line } from 'react-chartjs-2'
import type { ChartOptions, Plugin, TooltipItem } from 'chart.js'
import { apiGet, montarQuery, type Contagem, type MesEvolucao } from '../../lib/api.ts'
import { numeroBR, porcentagem } from '../../lib/formatar.ts'
import { COR_GRADE, COR_SEM_COR, CORES_FUNIL, corDaOperadora } from '../../lib/graficos.ts'

/** Medidas que dá para acompanhar. `taxa` = valor de 0 a 1 (mostrado em %). */
const MEDIDAS = {
  total: { rotulo: 'Clientes trabalhados', taxa: false },
  agendados: { rotulo: 'Agendados', taxa: false },
  taxaContato: { rotulo: '% de contato', taxa: true },
  taxaAgendamento: { rotulo: '% de agendamento', taxa: true },
} as const satisfies Record<string, { rotulo: string; taxa: boolean }>

type Medida = keyof typeof MEDIDAS & keyof Contagem

/** Quantos meses o gráfico mostra. */
const MESES = 6

/** "2026-11" → "nov/26" (rótulo curto do eixo). */
function mesCurto(mes: string): string {
  const [ano, m] = mes.split('-').map(Number)
  const nome = new Date(Date.UTC(ano, m - 1, 1)).toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' })
  return `${nome.replace('.', '')}/${String(ano).slice(2)}`
}

/**
 * Plugin do Chart.js: escreve o nome de cada série na ponta da linha (último
 * ponto com valor), afastando nomes que cairiam um em cima do outro.
 * O texto usa a cor de texto secundário, nunca a cor da linha.
 */
const nomesNaPonta: Plugin<'line'> = {
  id: 'nomesNaPonta',
  afterDatasetsDraw(chart) {
    const { ctx, chartArea } = chart
    const rotulos: { y: number; x: number; texto: string }[] = []
    chart.data.datasets.forEach((ds, i) => {
      const meta = chart.getDatasetMeta(i)
      if (meta.hidden) return
      const pontos = meta.data
      for (let j = pontos.length - 1; j >= 0; j--) {
        const v = ds.data[j]
        if (v !== null && v !== undefined) {
          rotulos.push({ x: pontos[j].x, y: pontos[j].y, texto: String(ds.label ?? '') })
          break
        }
      }
    })
    // Afasta rótulos a menos de 14px um do outro (de cima para baixo)
    rotulos.sort((a, b) => a.y - b.y)
    for (let i = 1; i < rotulos.length; i++) {
      if (rotulos[i].y - rotulos[i - 1].y < 14) rotulos[i].y = rotulos[i - 1].y + 14
    }
    // Primeiro nome, se ele já diferencia; senão o nome todo (ex.: "Operadora A" e "Operadora B")
    const primeiros = rotulos.map((r) => r.texto.split(' ')[0])
    const nomeCurto = (r: { texto: string }, i: number) =>
      primeiros.filter((p) => p === primeiros[i]).length > 1 ? r.texto : primeiros[i]
    ctx.save()
    ctx.font = "12px 'Montserrat', system-ui, sans-serif"
    ctx.fillStyle = '#5c5c5c'
    ctx.textBaseline = 'middle'
    rotulos.forEach((r, i) => {
      let texto = nomeCurto(r, i)
      if (texto.length > 14) texto = `${texto.slice(0, 13)}…` // cabe na margem direita
      ctx.fillText(texto, Math.min(r.x + 8, chartArea.right + 8), r.y)
    })
    ctx.restore()
  },
}

type Props = {
  /** Mês final (AAAA-MM) e filtros do Dashboard. */
  mes: string
  unidade: string
  operador: string
  /** Ids das operadoras na ordem fixa das cores (lista completa, por nome). */
  ordemCores: (number | null)[]
}

/** Resposta marcada com os filtros a que pertence. */
type Resultado = { chave: string } & ({ meses: MesEvolucao[] } | { erro: string })

export default function GraficoEvolucao({ mes, unidade, operador, ordemCores }: Props) {
  const [medida, setMedida] = useState<Medida>('total')
  const chave = montarQuery({ mes, unidade, operador, meses: MESES })
  const [resultado, setResultado] = useState<Resultado>()
  const carregando = resultado?.chave !== chave

  useEffect(() => {
    const controle = new AbortController()
    apiGet<MesEvolucao[]>(`/relatorios/evolucao${chave}`, controle.signal)
      .then((meses) => setResultado({ chave, meses }))
      .catch((e: Error) => {
        if (!controle.signal.aborted) setResultado({ chave, erro: e.message })
      })
    return () => controle.abort()
  }, [chave])

  if (resultado && 'erro' in resultado) {
    return <div className="alert alert-danger small mb-0">Não foi possível carregar a evolução. {resultado.erro}</div>
  }
  const meses = resultado && 'meses' in resultado ? resultado.meses : undefined
  if (!meses) {
    return (
      <div className="grafico d-flex align-items-center justify-content-center text-secondary small">
        <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> Carregando a evolução…
      </div>
    )
  }

  // Todos os colaboradores que aparecem em algum mês, por nome
  const colaboradores = new Map<string, { id: number | null; nome: string }>()
  for (const m of meses) for (const o of m.porOperadora) colaboradores.set(String(o.operadora.id), o.operadora)
  const lista = [...colaboradores.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const umSo = lista.length <= 1
  const ehTaxa = MEDIDAS[medida].taxa

  /** Valor do colaborador no mês: contagem (0 se não ligou) ou taxa (vazio se não teve base). */
  const valor = (m: MesEvolucao, id: number | null) => {
    const linha = m.porOperadora.find((o) => o.operadora.id === id)
    if (!linha) return ehTaxa ? null : 0
    const v = linha[medida]
    return v === null ? null : ehTaxa ? v * 100 : v
  }

  const series = lista.map((c) => {
    const cor = umSo ? CORES_FUNIL.falou : corDaOperadora(c.id, ordemCores)
    return {
      label: c.nome,
      data: meses.map((m) => valor(m, c.id)),
      borderColor: cor,
      backgroundColor: cor,
      borderWidth: 2,
      pointRadius: 4,
      pointHoverRadius: 6,
      pointBorderColor: '#ffffff', // anel branco: o ponto fica visível onde as linhas se cruzam
      pointBorderWidth: 2,
      spanGaps: false,
      tension: 0,
    }
  })
  // Referência da equipe nas taxas (só faz sentido com mais de um colaborador)
  if (ehTaxa && !umSo) {
    series.push({
      label: 'Equipe',
      data: meses.map((m) => {
        const v = m.total[medida]
        return v === null ? null : v * 100
      }),
      borderColor: COR_SEM_COR,
      backgroundColor: COR_SEM_COR,
      borderWidth: 3,
      pointRadius: 0,
      pointHoverRadius: 4,
      pointBorderColor: '#ffffff',
      pointBorderWidth: 2,
      spanGaps: false,
      tension: 0,
    })
  }

  const semDados = meses.every((m) => m.total.total === 0)

  const opcoes: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { right: 96 } }, // espaço para o nome na ponta da linha
    interaction: { mode: 'index', intersect: false }, // dica mostra todos no mês
    plugins: {
      legend: { display: !umSo, position: 'top', align: 'start', labels: { boxWidth: 12, boxHeight: 2 } },
      tooltip: {
        itemSort: (a, b) => (b.parsed.y ?? -1) - (a.parsed.y ?? -1), // maior primeiro
        callbacks: {
          label: (item: TooltipItem<'line'>) => {
            const v = item.parsed.y
            if (v === null) return ` ${item.dataset.label}: —`
            return ` ${item.dataset.label}: ${ehTaxa ? porcentagem(v / 100) : numeroBR(v)}`
          },
        },
      },
    },
    scales: {
      x: { grid: { display: false } },
      y: {
        beginAtZero: true,
        ...(ehTaxa ? { max: 100 } : {}),
        ticks: { precision: 0, callback: (v) => (ehTaxa ? `${v}%` : numeroBR(Number(v))) },
        grid: { color: COR_GRADE },
        border: { display: false },
      },
    },
  }

  return (
    <div>
      <div className="btn-group btn-group-sm mb-3 flex-wrap" role="group" aria-label="Medida da evolução">
        {(Object.keys(MEDIDAS) as Medida[]).map((m) => (
          <button
            key={m}
            type="button"
            className={`btn ${m === medida ? 'btn-secondary' : 'btn-outline-secondary'}`}
            aria-pressed={m === medida}
            onClick={() => setMedida(m)}
          >
            {MEDIDAS[m].rotulo}
          </button>
        ))}
      </div>
      {semDados ? (
        <p className="text-secondary small mb-0">Nenhuma ligação registrada nos últimos {MESES} meses.</p>
      ) : (
        <div
          className={`grafico ${carregando ? 'opacity-50' : ''}`}
          role="img"
          aria-label={`Gráfico de linhas: ${MEDIDAS[medida].rotulo.toLowerCase()} por colaborador nos últimos ${MESES} meses`}
        >
          <Line
            data={{ labels: meses.map((m) => mesCurto(m.mes)), datasets: series }}
            options={opcoes}
            plugins={umSo ? [] : [nomesNaPonta]}
          />
        </div>
      )}
    </div>
  )
}
