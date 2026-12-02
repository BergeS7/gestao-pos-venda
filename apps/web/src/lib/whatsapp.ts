/**
 * lib/whatsapp.ts — Onde abrir as conversas de WhatsApp (preferência de cada pessoa)
 *
 * O PROBLEMA: cada clique no WhatsApp abria uma aba nova. A equipe queria um
 * WhatsApp só, já logado, que mostrasse a conversa do cliente clicado. Um
 * SITE não consegue isso: o WhatsApp Web, por segurança (cabeçalho
 * Cross-Origin-Opener-Policy), não deixa outra página reaproveitar a aba dele.
 *
 * AS DUAS SAÍDAS (cada pessoa escolhe no componente EscolhaWhatsApp):
 *   - "web" (padrão): WhatsApp Web. No computador o link vai direto para
 *     web.whatsapp.com/send com a marca "origem=revison"; com a extensão
 *     "RevisOn WhatsApp" instalada (pasta extensao-whatsapp/), a conversa
 *     abre na MESMA aba do WhatsApp Web. Sem a extensão, abre uma aba nova.
 *     No celular continua o wa.me, que abre o aplicativo do WhatsApp.
 *   - "app": aplicativo WhatsApp para Windows, pelo link "whatsapp://send"
 *     (precisa estar instalado e logado; uma janela só).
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

/** Marca que a extensão "RevisOn WhatsApp" procura no endereço (extensao-whatsapp/regras.js). */
export const MARCA_EXTENSAO = 'origem=revison'

/** Escolha feita nesta aba, usada só quando o navegador não deixa guardar. */
let modoEmMemoria: ModoWhatsApp = 'web'

/** Lê a escolha guardada ("web" se não houver). */
export function lerModoWhatsApp(): ModoWhatsApp {
  try {
    return localStorage.getItem(CHAVE) === 'app' ? 'app' : 'web'
  } catch {
    return modoEmMemoria
  }
}

/** Guarda a escolha e avisa os botões abertos na tela. */
export function gravarModoWhatsApp(modo: ModoWhatsApp): void {
  modoEmMemoria = modo
  try {
    localStorage.setItem(CHAVE, modo)
  } catch {
    /* sem armazenamento (janela anônima): a escolha vale só até recarregar */
  }
  window.dispatchEvent(new Event(EVENTO))
}

/** Hook: a escolha atual, atualizada quando muda (nesta aba ou em outra). */
export function useModoWhatsApp(): ModoWhatsApp {
  return useSyncExternalStore((avisar) => {
    window.addEventListener(EVENTO, avisar)
    window.addEventListener('storage', avisar) // mudança feita em outra aba
    return () => {
      window.removeEventListener(EVENTO, avisar)
      window.removeEventListener('storage', avisar)
    }
  }, lerModoWhatsApp)
}

/** true em celular e tablet (lá o wa.me abre o aplicativo do WhatsApp). */
export function ehCelular(): boolean {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
}

/**
 * Endereço que abre a conversa com o número (com DDI, ex.: "5598900000001").
 *   app                → whatsapp://send?phone=...                          (WhatsApp para Windows)
 *   web, computador    → https://web.whatsapp.com/send?phone=...&origem=revison (extensão reaproveita a aba)
 *   web, celular       → https://wa.me/...                                  (abre o aplicativo do celular)
 */
export function linkWhatsApp(numero: string, modo: ModoWhatsApp, celular = ehCelular()): string {
  if (modo === 'app') return `whatsapp://send?phone=${numero}`
  return celular ? `https://wa.me/${numero}` : `https://web.whatsapp.com/send?phone=${numero}&${MARCA_EXTENSAO}`
}
