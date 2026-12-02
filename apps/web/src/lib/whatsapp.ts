/**
 * lib/whatsapp.ts — Onde abrir as conversas de WhatsApp (preferência de cada pessoa)
 *
 * O PROBLEMA: o botão do WhatsApp abria o link wa.me numa aba nova a cada
 * clique. A equipe queria um WhatsApp só, já logado, que mostrasse a conversa
 * do cliente clicado. No NAVEGADOR isso não dá: o WhatsApp Web, por segurança
 * (cabeçalho Cross-Origin-Opener-Policy), corta a ligação com a página que o
 * abriu, e o sistema não consegue reaproveitar a aba dele.
 *
 * A SOLUÇÃO: o aplicativo WhatsApp para Windows. Com o link "whatsapp://send",
 * o Windows entrega a conversa ao aplicativo já aberto e logado: uma janela
 * só, sem abas novas. Cada pessoa escolhe na tela (componente EscolhaWhatsApp):
 *   - "app": aplicativo do computador (precisa estar instalado e logado);
 *   - "web": WhatsApp Web numa aba nova (o padrão, funciona em qualquer lugar,
 *     inclusive no celular).
 *
 * A escolha fica guardada no navegador de cada pessoa (localStorage). Se o
 * navegador não deixar guardar (janela anônima), vale o padrão "web".
 */

import { useSyncExternalStore } from 'react'

/** Onde abrir a conversa. */
export type ModoWhatsApp = 'web' | 'app'

/** Chave no localStorage e nome do evento que avisa as outras telas da mudança. */
const CHAVE = 'revison.whatsapp'
const EVENTO = 'revison-whatsapp'

/** Lê a escolha guardada ("web" se não houver ou não der para ler). */
export function lerModoWhatsApp(): ModoWhatsApp {
  try {
    return localStorage.getItem(CHAVE) === 'app' ? 'app' : 'web'
  } catch {
    return 'web'
  }
}

/** Guarda a escolha e avisa os botões abertos na tela. */
export function gravarModoWhatsApp(modo: ModoWhatsApp): void {
  try {
    localStorage.setItem(CHAVE, modo)
  } catch {
    /* sem armazenamento (janela anônima): a escolha vale só até recarregar */
  }
  modoEmMemoria = modo
  window.dispatchEvent(new Event(EVENTO))
}

/** Última escolha conhecida (usada quando o localStorage não funciona). */
let modoEmMemoria: ModoWhatsApp | undefined

/** Hook: a escolha atual, atualizada quando muda (nesta aba ou em outra). */
export function useModoWhatsApp(): ModoWhatsApp {
  return useSyncExternalStore(
    (avisar) => {
      window.addEventListener(EVENTO, avisar)
      window.addEventListener('storage', avisar) // mudança feita em outra aba
      return () => {
        window.removeEventListener(EVENTO, avisar)
        window.removeEventListener('storage', avisar)
      }
    },
    () => modoEmMemoria ?? lerModoWhatsApp(),
  )
}

/**
 * Endereço que abre a conversa com o número (com DDI, ex.: "5598900000001").
 *   app → whatsapp://send?phone=...   (aplicativo do computador, mesma janela)
 *   web → https://wa.me/...           (WhatsApp Web, aba nova)
 */
export function linkWhatsApp(numero: string, modo: ModoWhatsApp): string {
  return modo === 'app' ? `whatsapp://send?phone=${numero}` : `https://wa.me/${numero}`
}
