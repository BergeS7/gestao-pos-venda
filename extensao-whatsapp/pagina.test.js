/**
 * extensao-whatsapp/pagina.test.js — Testes de abrirConversaSemRecarregar
 *
 * A função roda dentro da página do WhatsApp Web e usa window.require (as
 * funções internas dele). Aqui um "WhatsApp de mentira" faz esse papel, para
 * conferir o caminho feliz e as reservas (número sem WhatsApp, WhatsApp
 * mudado por dentro). Não testa o WhatsApp de verdade: isso só no navegador.
 *
 * Rodar (na raiz do repositório): npm run test:extensao
 */

import { strict as assert } from 'node:assert'
import { afterEach, describe, it } from 'node:test'
import { abrirConversaSemRecarregar } from './pagina.js'

/**
 * Monta um window.require de mentira.
 * @param {{ existe?: boolean, quebrado?: boolean }} opcoes
 */
function whatsappDeMentira({ existe = true, quebrado = false } = {}) {
  const aberturas = []
  const modulos = {
    WAWebWidFactory: { createWid: (texto) => ({ texto }) },
    WAWebQueryExistsJob: { queryWidExists: async (wid) => (existe ? { wid: { lid: wid.texto } } : null) },
    WAWebFindChatAction: { findOrCreateLatestChat: async (wid) => ({ chat: { id: wid }, created: false }) },
    WAWebCmd: { Cmd: { openChatBottom: async ({ chat }) => (aberturas.push(chat), true) } },
  }
  globalThis.window = {
    require: (nome) => {
      if (quebrado && nome === 'WAWebCmd') throw new Error('módulo não existe')
      return modulos[nome]
    },
  }
  return aberturas
}

afterEach(() => {
  delete globalThis.window
})

describe('abrirConversaSemRecarregar', () => {
  it('número com WhatsApp: abre a conversa', async () => {
    const aberturas = whatsappDeMentira()
    assert.equal(await abrirConversaSemRecarregar('5598900000001'), 'aberta')
    assert.deepEqual(aberturas, [{ id: { lid: '5598900000001@c.us' } }])
  })

  it('número sem WhatsApp: não abre nada', async () => {
    const aberturas = whatsappDeMentira({ existe: false })
    assert.equal(await abrirConversaSemRecarregar('5598900000001'), 'nao-existe')
    assert.equal(aberturas.length, 0)
  })

  it('WhatsApp mudou por dentro: falhou (a extensão volta ao jeito antigo)', async () => {
    whatsappDeMentira({ quebrado: true })
    assert.equal(await abrirConversaSemRecarregar('5598900000001'), 'falhou')
  })

  it('página sem as funções internas ou número estranho: falhou', async () => {
    globalThis.window = {}
    assert.equal(await abrirConversaSemRecarregar('5598900000001'), 'falhou')
    whatsappDeMentira()
    assert.equal(await abrirConversaSemRecarregar('abc'), 'falhou')
  })
})
