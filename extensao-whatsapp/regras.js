/**
 * extensao-whatsapp/regras.js — Regras puras da extensão "RevisOn WhatsApp"
 *
 * Separadas do service worker (servico.js) para poderem ser testadas sem
 * navegador: node --test extensao-whatsapp/
 *
 * O sistema abre a conversa com um endereço assim:
 *   https://web.whatsapp.com/send?phone=5598900000001&origem=revison
 * O parâmetro "origem=revison" marca que o clique veio do RevisOn: só esses
 * links são desviados para a aba do WhatsApp que já está aberta. Links de
 * WhatsApp vindos de qualquer outro lugar seguem o comportamento normal.
 */

/** Nome e valor do parâmetro que marca os links do RevisOn. */
export const MARCA = { nome: 'origem', valor: 'revison' }

/**
 * true se o endereço é uma conversa do WhatsApp Web aberta pelo RevisOn.
 * @param {string} endereco
 */
export function ehConversaDoRevison(endereco) {
  let url
  try {
    url = new URL(endereco)
  } catch {
    return false
  }
  return (
    url.protocol === 'https:' &&
    url.hostname === 'web.whatsapp.com' &&
    url.pathname === '/send' &&
    url.searchParams.get(MARCA.nome) === MARCA.valor &&
    /^\d{10,15}$/.test(url.searchParams.get('phone') ?? '')
  )
}

/**
 * O endereço que a aba do WhatsApp vai abrir: o mesmo, sem a marca do RevisOn.
 * Mantém o número e, se houver, o texto da mensagem.
 * @param {string} endereco
 */
export function enderecoLimpo(endereco) {
  const url = new URL(endereco)
  url.searchParams.delete(MARCA.nome)
  return url.toString()
}

/**
 * Escolhe a aba do WhatsApp Web que vai receber a conversa: a que já existe,
 * tirando a aba nova que o clique acabou de abrir. Prefere a aba ativa.
 * @param {{ id: number, url?: string, active?: boolean }[]} abas abas com web.whatsapp.com
 * @param {number} idAbaNova
 * @returns {{ id: number } | undefined}
 */
export function abaParaReusar(abas, idAbaNova) {
  const outras = abas.filter((a) => a.id !== idAbaNova)
  return outras.find((a) => a.active) ?? outras[0]
}
