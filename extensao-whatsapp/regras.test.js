/**
 * extensao-whatsapp/regras.test.js — Testes das regras da extensão
 *
 * Rodar (na raiz do repositório): npm run test:extensao
 * Usa o executor de testes que já vem no Node (node --test), sem dependências.
 */

import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { abaParaReusar, ehConversaDoRevison, enderecoLimpo, numeroDaConversa } from './regras.js'

describe('ehConversaDoRevison', () => {
  it('reconhece a conversa aberta pelo RevisOn', () => {
    assert.equal(ehConversaDoRevison('https://web.whatsapp.com/send?phone=5598900000001&origem=revison'), true)
  })

  it('ignora links de WhatsApp que não vieram do RevisOn', () => {
    assert.equal(ehConversaDoRevison('https://web.whatsapp.com/send?phone=5598900000001'), false)
    assert.equal(ehConversaDoRevison('https://web.whatsapp.com/'), false)
    assert.equal(ehConversaDoRevison('https://wa.me/5598900000001?origem=revison'), false)
  })

  it('ignora endereços estranhos (outro site, sem número, http)', () => {
    assert.equal(ehConversaDoRevison('https://web.whatsapp.com.golpe.com/send?phone=5598900000001&origem=revison'), false)
    assert.equal(ehConversaDoRevison('https://web.whatsapp.com/send?origem=revison'), false)
    assert.equal(ehConversaDoRevison('http://web.whatsapp.com/send?phone=5598900000001&origem=revison'), false)
    assert.equal(ehConversaDoRevison('não é endereço'), false)
  })
})

describe('enderecoLimpo', () => {
  it('tira a marca e mantém número e texto', () => {
    assert.equal(
      enderecoLimpo('https://web.whatsapp.com/send?phone=5598900000001&origem=revison&text=Ol%C3%A1'),
      'https://web.whatsapp.com/send?phone=5598900000001&text=Ol%C3%A1',
    )
  })
})

describe('numeroDaConversa', () => {
  it('devolve o número do link do RevisOn', () => {
    assert.equal(numeroDaConversa('https://web.whatsapp.com/send?phone=5598900000001&origem=revison'), '5598900000001')
  })

  it('link que não é do RevisOn: null', () => {
    assert.equal(numeroDaConversa('https://web.whatsapp.com/send?phone=5598900000001'), null)
  })
})

describe('abaParaReusar', () => {
  it('prefere a aba do WhatsApp ativa e nunca a aba nova', () => {
    const abas = [
      { id: 9, active: true }, // a aba nova (o clique)
      { id: 3, active: false },
      { id: 5, active: true },
    ]
    assert.deepEqual(abaParaReusar(abas, 9), { id: 5, active: true })
  })

  it('prefere a janela do WhatsApp instalado como aplicativo (PWA)', () => {
    const abas = [
      { id: 9, windowId: 1, active: true }, // a aba nova (o clique)
      { id: 5, windowId: 1, active: true }, // aba do WhatsApp Web no navegador
      { id: 7, windowId: 4, active: true }, // janela do PWA
    ]
    assert.deepEqual(abaParaReusar(abas, 9, new Set([4])), { id: 7, windowId: 4, active: true })
  })

  it('sem PWA aberto: segue a aba do navegador', () => {
    const abas = [{ id: 9, windowId: 1 }, { id: 5, windowId: 1, active: true }]
    assert.deepEqual(abaParaReusar(abas, 9, new Set([4])), { id: 5, windowId: 1, active: true })
  })

  it('sem outra aba do WhatsApp: nenhuma', () => {
    assert.equal(abaParaReusar([{ id: 9 }], 9), undefined)
  })
})
