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
 * O número da conversa (só dígitos, com DDI), ou null se o endereço não é uma
 * conversa do RevisOn. Usado para abrir a conversa sem recarregar (pagina.js).
 * @param {string} endereco
 * @returns {string | null}
 */
export function numeroDaConversa(endereco) {
  if (!ehConversaDoRevison(endereco)) return null
  return new URL(endereco).searchParams.get('phone')
}

/**
 * Escolhe a aba do WhatsApp Web que vai receber a conversa: a que já existe,
 * tirando a aba nova que o clique acabou de abrir.
 *
 * Ordem de preferência:
 *  1. a janela do WhatsApp instalado como aplicativo (PWA): quem instalou o
 *     PWA quer as conversas lá, e não numa aba do navegador;
 *  2. a aba ativa (a que está na frente na sua janela);
 *  3. qualquer outra aba do WhatsApp Web.
 *
 * @param {{ id: number, windowId?: number, url?: string, active?: boolean }[]} abas abas com web.whatsapp.com
 * @param {number} idAbaNova
 * @param {Set<number>} [janelasDeAplicativo] ids das janelas do tipo "app" (PWA instalado)
 * @returns {{ id: number, windowId?: number } | undefined}
 */
export function abaParaReusar(abas, idAbaNova, janelasDeAplicativo = new Set()) {
  const outras = abas.filter((a) => a.id !== idAbaNova)
  return (
    outras.find((a) => a.windowId !== undefined && janelasDeAplicativo.has(a.windowId)) ??
    outras.find((a) => a.active) ??
    outras[0]
  )
}
