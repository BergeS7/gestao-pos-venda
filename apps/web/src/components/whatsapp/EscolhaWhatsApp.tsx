/**
 * components/whatsapp/EscolhaWhatsApp.tsx — "Abrir WhatsApp no: Aplicativo | Navegador"
 *
 * Fica na Agenda do dia e na tela do cliente. A escolha vale para todos os
 * botões de WhatsApp do sistema, neste computador (lib/whatsapp.ts).
 * Quem escolhe "Aplicativo" precisa do WhatsApp para Windows instalado e logado.
 */

import { gravarModoWhatsApp, useModoWhatsApp, type ModoWhatsApp } from '../../lib/whatsapp.ts'

/** As duas opções, com o texto de ajuda de cada uma. */
const OPCOES: { modo: ModoWhatsApp; rotulo: string; ajuda: string }[] = [
  {
    modo: 'app',
    rotulo: 'Aplicativo',
    ajuda: 'Abre a conversa no WhatsApp do computador, na mesma janela. Precisa do aplicativo instalado e logado.',
  },
  { modo: 'web', rotulo: 'Navegador', ajuda: 'Abre o WhatsApp Web numa aba nova a cada clique.' },
]

export default function EscolhaWhatsApp() {
  const modo = useModoWhatsApp()
  const atual = OPCOES.find((o) => o.modo === modo)!

  return (
    <div className="d-flex flex-wrap align-items-center gap-2 small">
      <span className="text-secondary">
        <i className="bi bi-whatsapp text-success me-1" aria-hidden="true" />
        Abrir WhatsApp no:
      </span>
      <div className="btn-group btn-group-sm" role="group" aria-label="Onde abrir o WhatsApp">
        {OPCOES.map((o) => (
          <button
            key={o.modo}
            type="button"
            className={`btn ${o.modo === modo ? 'btn-success' : 'btn-outline-secondary'}`}
            aria-pressed={o.modo === modo}
            onClick={() => gravarModoWhatsApp(o.modo)}
          >
            {o.rotulo}
          </button>
        ))}
      </div>
      <span className="text-secondary">{atual.ajuda}</span>
    </div>
  )
}
