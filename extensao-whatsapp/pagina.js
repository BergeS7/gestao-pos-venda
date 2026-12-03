/**
 * extensao-whatsapp/pagina.js — Abre a conversa SEM RECARREGAR o WhatsApp Web
 *
 * A função abaixo é executada pelo service worker (servico.js) DENTRO da
 * página do WhatsApp Web (aba ou janela do PWA), com
 * chrome.scripting.executeScript({ world: 'MAIN' }). Ela usa funções internas
 * do próprio WhatsApp Web, as mesmas que ele usa quando você clica numa
 * conversa da lista:
 *
 *   WAWebWidFactory.createWid('<número>@c.us')       → identificador do número
 *   WAWebQueryExistsJob.queryWidExists(wid)          → o número tem WhatsApp? (null se não)
 *   WAWebFindChatAction.findOrCreateLatestChat(wid)  → a conversa (cria se for a primeira)
 *   WAWebCmd.Cmd.openChatBottom({ chat })            → mostra a conversa na tela
 *
 * ATENÇÃO (decisão do usuário em 2026-12-03, sabendo dos riscos):
 *  - Essas funções NÃO são públicas. O WhatsApp pode mudar os nomes em
 *    qualquer atualização. Quando isso acontecer, a função devolve "falhou" e
 *    a extensão volta ao jeito antigo (troca o endereço, e a página recarrega).
 *    Nomes conferidos no WhatsApp Web em 2026-12-03.
 *  - Usar funções internas vai contra os termos de uso do WhatsApp. Aqui só se
 *    ABRE a conversa: nada é lido, enviado ou guardado.
 *
 * Por ser executada na página, a função precisa ser autossuficiente: não pode
 * usar nada de fora dela (nem imports). Testes: pagina.test.js.
 */

/**
 * Resultado de abrirConversaSemRecarregar:
 *  - 'aberta':     a conversa está na tela, sem recarregar;
 *  - 'nao-existe': o número não tem WhatsApp (o service worker usa o jeito
 *                  antigo, e o próprio WhatsApp mostra o aviso);
 *  - 'falhou':     a página ainda não carregou ou o WhatsApp mudou por dentro.
 * @typedef {'aberta' | 'nao-existe' | 'falhou'} ResultadoAbertura
 */

/**
 * Abre a conversa com o número na página do WhatsApp Web, sem recarregar.
 * @param {string} numero só dígitos, com DDI (ex.: "5598900000001")
 * @returns {Promise<ResultadoAbertura>}
 */
export async function abrirConversaSemRecarregar(numero) {
  try {
    const exigir = window.require
    if (typeof exigir !== 'function' || !/^\d{10,15}$/.test(numero)) return 'falhou'

    const wid = exigir('WAWebWidFactory').createWid(`${numero}@c.us`)
    const existe = await exigir('WAWebQueryExistsJob').queryWidExists(wid)
    if (!existe?.wid) return 'nao-existe'

    const { chat } = await exigir('WAWebFindChatAction').findOrCreateLatestChat(existe.wid)
    const abriu = await exigir('WAWebCmd').Cmd.openChatBottom({ chat })
    return abriu ? 'aberta' : 'falhou'
  } catch {
    return 'falhou'
  }
}
