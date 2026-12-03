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
 *  3. Achou: leva AQUELA aba (ou a janela do PWA) para a conversa, traz para a
 *     frente e fecha a aba nova. O WhatsApp recarrega (2 a 4 s) e continua
 *     logado.
 *     Não achou: deixa a aba nova abrir (sem a marca); ela será reaproveitada
 *     nos próximos cliques.
 *
 * O que a extensão NÃO faz: não lê, não envia e não guarda mensagens; não
 * mexe em nenhum outro site. Só troca o endereço da aba do WhatsApp.
 */

import { abaParaReusar, ehConversaDoRevison, enderecoLimpo } from './regras.js'

/** Abas que a própria extensão está levando para a conversa (para não tratar duas vezes). */
const emAndamento = new Set()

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
        await chrome.tabs.update(existente.id, { url: destino, active: true })
        await chrome.windows.update(existente.windowId, { focused: true })
        await chrome.tabs.remove(detalhes.tabId)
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
