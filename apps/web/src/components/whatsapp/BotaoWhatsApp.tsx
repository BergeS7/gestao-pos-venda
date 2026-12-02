/**
 * components/whatsapp/BotaoWhatsApp.tsx — Botão que abre a conversa do cliente
 *
 * Abre no aplicativo do computador ou no WhatsApp Web, conforme a escolha da
 * pessoa (lib/whatsapp.ts). No modo aplicativo não abre aba nova: o Windows
 * entrega a conversa ao WhatsApp já aberto.
 */

import type { ReactNode } from 'react'
import { linkWhatsApp, useModoWhatsApp } from '../../lib/whatsapp.ts'

type Props = {
  /** Número com DDI (ex.: "5598900000001"), de celularWhatsApp(). */
  numero: string
  /** Texto para leitores de tela (ex.: "WhatsApp de MARIA"). */
  rotulo: string
  className?: string
  children: ReactNode
}

export default function BotaoWhatsApp({ numero, rotulo, className, children }: Props) {
  const modo = useModoWhatsApp()
  const href = linkWhatsApp(numero, modo)
  // Web: aba nova, sem passar o endereço do sistema para o WhatsApp
  return modo === 'web' ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} aria-label={rotulo}>
      {children}
    </a>
  ) : (
    <a href={href} className={className} aria-label={`${rotulo} (aplicativo)`}>
      {children}
    </a>
  )
}
