/**
 * lib/graficos.ts — Configuração comum dos gráficos (Etapa 10)
 *
 * Os gráficos usam Chart.js (https://www.chartjs.org) pelo pacote
 * react-chartjs-2. O Chart.js só carrega as peças que forem "registradas",
 * o que deixa o arquivo final menor: aqui registramos apenas o que o
 * Dashboard usa (barras, eixos, legenda e dica ao passar o mouse).
 *
 * Cores do funil (total → falou → agendados → concluídos): cinza claro, cinza,
 * vermelho da marca e preto. Antes eram 4 tons do mesmo vermelho, difíceis de
 * separar; agora cada etapa difere bem em claridade (vale também para quem
 * não distingue cores) e o vermelho fica só onde importa: os agendados.
 *
 * Gráficos POR COLABORADOR (linhas da evolução): uma cor por operadora, da
 * paleta categórica validada (8 cores, ordem fixa, separáveis por daltônicos
 * entre vizinhas). A cor segue a OPERADORA, não a posição no ranking: é
 * escolhida pela ordem dela na lista de operadoras, então trocar um filtro não
 * repinta ninguém. Três cores (verde-água, amarelo, rosa) têm pouco contraste
 * com o branco: por isso o gráfico tem legenda, nome na ponta da linha e a
 * tabela de números ao lado.
 *
 * Mapa de causas: escala sequencial de um vermelho só (mais escuro = mais clientes).
 */

import { BarElement, CategoryScale, Chart, Legend, LinearScale, LineElement, PointElement, Tooltip } from 'chart.js'

Chart.register(BarElement, CategoryScale, LinearScale, LineElement, PointElement, Legend, Tooltip)

// Fonte e cores de texto iguais às do resto do sistema
Chart.defaults.font.family = "'Montserrat', system-ui, sans-serif"
Chart.defaults.font.size = 12
Chart.defaults.color = '#5c5c5c'

/** Etapas do funil, do mais claro (total) ao mais escuro (concluídos). */
export const CORES_FUNIL = {
  total: '#bdbdbd',
  falou: '#7a7a7a',
  agendados: '#dd2026',
  concluidos: '#141414',
} as const

/** Vermelho da marca, para gráficos de uma série só (ex.: a evolução da operadora). */
export const COR_MARCA = '#dd2026'

/** Cor única para gráficos de uma série só (ex.: causas). */
export const COR_SERIE_UNICA = '#5c5c5c'

/** Linhas de grade discretas, para não competir com as barras. */
export const COR_GRADE = '#ececec'

/** Paleta categórica (validada): uma cor por colaborador, nesta ordem. Nunca gerar uma 9ª. */
export const CORES_COLABORADORES = [
  '#2a78d6', // azul
  '#eb6834', // laranja
  '#1baf7a', // verde-água
  '#eda100', // amarelo
  '#e87ba4', // rosa
  '#008300', // verde
  '#6250d6', // violeta
  '#e34948', // vermelho
] as const

/** Cor de quem não tem cor própria (ligações sem autor, ou além da 8ª operadora). */
export const COR_SEM_COR = '#8a8a8a'

/**
 * Cor fixa de uma operadora: pela posição dela na lista completa de operadoras
 * (ordenada por nome, igual em qualquer filtro). Fora da lista ou além da 8ª: cinza.
 */
export function corDaOperadora(id: number | null, ordem: (number | null)[]): string {
  const i = id === null ? -1 : ordem.indexOf(id)
  return i >= 0 && i < CORES_COLABORADORES.length ? CORES_COLABORADORES[i] : COR_SEM_COR
}

/** Escala sequencial do mapa de causas, do quase branco ao vermelho escuro. */
export const RAMPA_CALOR = ['#f6d2d2', '#eba7a7', '#dc6b6b', '#c62d2d', '#8f0d0d', '#5e0000'] as const

/**
 * Cor de fundo e do texto de uma célula do mapa, pela fração do maior valor (0 a 1).
 * Células escuras levam texto branco; as claras, texto escuro.
 */
export function corDoCalor(fracao: number): { fundo: string; texto: string } {
  const i = Math.min(RAMPA_CALOR.length - 1, Math.floor(fracao * RAMPA_CALOR.length))
  return { fundo: RAMPA_CALOR[i], texto: i >= 3 ? '#ffffff' : '#1f1f1f' }
}
