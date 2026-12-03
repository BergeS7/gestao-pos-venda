/**
 * extensao-whatsapp/servico.js — Service worker da extensão "RevisOn WhatsApp"
 *
 * O PROBLEMA: cada clique no WhatsApp do RevisOn abria uma aba nova. Um site
 * não consegue reaproveitar a aba do WhatsApp Web (ele bloqueia isso por
 * segurança), mas uma extensão consegue, porque enxerga as abas.
 *
 * COMO FUNCIONA:
 *  1. O RevisOn abre a conversa numa aba nova, com a marca "origem=revison"
 *     no endereço (ver regras.js).
 *  2. Antes de essa aba carregar, a extensão procura outra aba do WhatsApp Web.
 *     Se o WhatsApp estiver instalado como aplicativo (PWA) e aberto, a janela
 *     dele tem preferência (regras.js, abaParaReusar).
 *  3. Achou: abre a conversa NAQUELA aba (ou na janela do PWA) SEM RECARREGAR,
 *     usando funções internas do WhatsApp Web (pagina.js), traz para a frente
 *     e fecha a aba nova. Se o WhatsApp mudou por dentro (ou o número não tem
 *     WhatsApp), usa o jeito antigo: troca o endereço da aba, que recarrega
 *     (2 a 4 s) e continua logada.
 *     Não achou: deixa a aba nova abrir (sem a marca); ela será reaproveitada
 *     nos próximos cliques.
 *
 * O que a extensão NÃO faz: não lê, não envia e não guarda mensagens; não
 * mexe em nenhum outro site. Só abre a conversa na aba do WhatsApp.
 */

import { abrirConversaSemRecarregar } from './pagina.js'
import { abaParaReusar, ehConversaDoRevison, enderecoLimpo, numeroDaConversa } from './regras.js'

/** Abas que a própria extensão está levando para a conversa (para não tratar duas vezes). */
const emAndamento = new Set()

/**
 * Executa abrirConversaSemRecarregar (pagina.js) dentro da página do WhatsApp.
 * @param {number} idAba
 * @param {string | null} numero
 * @returns {Promise<import('./pagina.js').ResultadoAbertura>}
 */
async function abrirNaPagina(idAba, numero) {
  if (!numero) return 'falhou'
  try {
    const [execucao] = await chrome.scripting.executeScript({
      target: { tabId: idAba },
      world: 'MAIN', // as funções internas do WhatsApp só existem no "mundo" da página
      func: abrirConversaSemRecarregar,
      args: [numero],
    })
    return execucao?.result ?? 'falhou'
  } catch (erro) {
    console.warn('RevisOn WhatsApp: não deu para abrir sem recarregar', erro)
    return 'falhou'
  }
}

chrome.webNavigation.onBeforeNavigate.addListener(
  async (detalhes) => {
    // Só a página principal da aba, só links marcados pelo RevisOn
    if (detalhes.frameId !== 0 || !ehConversaDoRevison(detalhes.url)) return
    if (emAndamento.has(detalhes.tabId)) return

    const destino = enderecoLimpo(detalhes.url)
    const abas = await chrome.tabs.query({ url: 'https://web.whatsapp.com/*' })
    // Janelas de aplicativo instalado (PWA): chrome.windows.getAll só as
    // devolve se o tipo 'app' for pedido explicitamente.
    const janelas = await chrome.windows.getAll({ windowTypes: ['app'] })
    const janelasDeAplicativo = new Set(janelas.map((j) => j.id))
    const existente = abaParaReusar(abas, detalhes.tabId, janelasDeAplicativo)

    try {
      if (existente) {
        emAndamento.add(existente.id)
        // A aba nova não é usada: fecha logo, antes de o WhatsApp carregar nela
        // (se o usuário já fechou, tudo bem: segue abrindo a conversa)
        await chrome.tabs.remove(detalhes.tabId).catch(() => {})
        const resultado = await abrirNaPagina(existente.id, numeroDaConversa(detalhes.url))
        // Reserva: o jeito antigo, trocando o endereço (a página recarrega)
        if (resultado !== 'aberta') await chrome.tabs.update(existente.id, { url: destino })
        await chrome.tabs.update(existente.id, { active: true })
        await chrome.windows.update(existente.windowId, { focused: true })
      } else {
        // Primeira conversa: esta aba vira "a aba do WhatsApp" dos próximos cliques
        emAndamento.add(detalhes.tabId)
        await chrome.tabs.update(detalhes.tabId, { url: destino })
      }
    } catch (erro) {
      // Aba fechada no meio do caminho, por exemplo: a aba nova segue normal
      console.warn('RevisOn WhatsApp:', erro)
    } finally {
      // Libera depois que a navegação começou
      setTimeout(() => {
        if (existente) emAndamento.delete(existente.id)
        emAndamento.delete(detalhes.tabId)
      }, 2000)
    }
  },
  { url: [{ hostEquals: 'web.whatsapp.com', pathEquals: '/send', queryContains: 'origem=revison' }] },
)
