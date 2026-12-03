/**
 * extensao-whatsapp/conteudo-pwa.js — Roda DENTRO da página do WhatsApp Web
 *
 * O PROBLEMA: com o WhatsApp instalado como aplicativo do navegador (PWA) e a
 * opção "Abrir links compatíveis" LIGADA, o navegador entrega o clique do
 * RevisOn direto à janela do PWA. Nenhuma aba nova é aberta, então o
 * service worker (servico.js) não fica sabendo. Se o PWA já estava aberto, o
 * WhatsApp só traz a janela para a frente e ignora o número.
 *
 * A SOLUÇÃO: o navegador avisa a página de cada "lançamento" do PWA pela API
 * window.launchQueue, com o endereço que foi clicado (targetURL). Este script
 * escuta esse aviso e, se o endereço é uma conversa marcada pelo RevisOn
 * (origem=revison), leva a janela para a conversa. A janela recarrega
 * (2 a 4 s), como na aba do navegador, e continua logada.
 *
 * Roda no "mundo principal" da página (manifest: "world": "MAIN"), porque o
 * aviso de lançamento é entregue à página. É um script comum (não módulo),
 * por isso a regra é escrita aqui, e não importada de regras.js. Ela segue a
 * mesma regra de ehConversaDoRevison (regras.js).
 *
 * O que NÃO faz: não lê, não envia e não guarda mensagens nem contatos. Só
 * troca o endereço da página quando o clique veio do RevisOn.
 *
 * Testes: conteudo-pwa.test.js (npm run test:extensao).
 */

;(function () {
  'use strict'

  /**
   * Para onde a janela deve ir neste lançamento, ou null para não fazer nada.
   *
   * - O endereço precisa ser https://web.whatsapp.com/send com número
   *   (10 a 15 dígitos) e a marca origem=revison;
   * - Se a página acabou de abrir JUSTAMENTE nesse endereço (PWA estava
   *   fechado), a conversa já está abrindo: não recarrega de novo.
   *
   * @param {string | undefined} alvo endereço clicado (launchParams.targetURL)
   * @param {string} atual endereço atual da página (location.href)
   * @returns {string | null} o endereço sem a marca do RevisOn
   */
  function destinoDoLancamento(alvo, atual) {
    if (!alvo || alvo === atual) return null
    let url
    try {
      url = new URL(alvo)
    } catch {
      return null
    }
    const ehDoRevison =
      url.protocol === 'https:' &&
      url.hostname === 'web.whatsapp.com' &&
      url.pathname === '/send' &&
      url.searchParams.get('origem') === 'revison' &&
      /^\d{10,15}$/.test(url.searchParams.get('phone') ?? '')
    if (!ehDoRevison) return null
    url.searchParams.delete('origem')
    return url.toString()
  }

  // Exposto só para os testes (Node); no navegador, liga o aviso de lançamento.
  if (typeof module !== 'undefined') {
    module.exports = { destinoDoLancamento }
    return
  }
  if (!('launchQueue' in window)) return

  window.launchQueue.setConsumer((parametros) => {
    const destino = destinoDoLancamento(parametros?.targetURL, location.href)
    if (destino) location.assign(destino)
  })
})()
