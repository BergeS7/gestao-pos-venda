/**
 * components/BotaoCopiar.tsx — Botão "copiar" com confirmação
 *
 * Copia o texto (calculado na hora do clique) e, por 2 segundos, troca o
 * ícone por um "✓ Copiado" (ou "Não copiou"). A confirmação também é
 * anunciada para leitores de tela (aria-live).
 *
 * Dois jeitos:
 *  - só ícone (padrão): para cada cliente, ao lado do celular;
 *  - com texto (prop `texto`): botão geral, ex.: "Copiar contatos (12)".
 */

import { useEffect, useState } from 'react'
import { copiarTexto } from '../lib/copiar.ts'

type Props = {
  /** O que copiar (função: só monta o texto no clique). */
  conteudo: () => string
  /** Descrição para leitores de tela e dica do mouse (ex.: "Copiar nome e celular de MARIA"). */
  rotulo: string
  /** Texto visível no botão. Sem ele, o botão é só o ícone. */
  texto?: string
  className?: string
}

export default function BotaoCopiar({ conteudo, rotulo, texto, className }: Props) {
  const [estado, setEstado] = useState<'ok' | 'erro'>()

  // Volta ao normal 2 s depois de copiar
  useEffect(() => {
    if (!estado) return
    const t = setTimeout(() => setEstado(undefined), 2000)
    return () => clearTimeout(t)
  }, [estado])

  async function copiar() {
    setEstado((await copiarTexto(conteudo())) ? 'ok' : 'erro')
  }

  const icone = estado === 'ok' ? 'bi-check2' : estado === 'erro' ? 'bi-x-lg' : 'bi-copy'
  const aviso = estado === 'ok' ? 'Copiado' : estado === 'erro' ? 'Não copiou' : ''

  return (
    <button type="button" className={className} onClick={copiar} aria-label={rotulo} title={rotulo}>
      <i className={`bi ${icone}`} aria-hidden="true" />
      {texto && <span className="ms-1">{aviso || texto}</span>}
      {!texto && aviso && <span className="ms-1 small">{aviso}</span>}
      <span className="visually-hidden" aria-live="polite">
        {aviso}
      </span>
    </button>
  )
}
