/**
 * extensao-whatsapp/conteudo-pwa.test.js — Testes do script da janela do PWA
 *
 * conteudo-pwa.js é um script comum (roda dentro da página do WhatsApp), não
 * um módulo. Aqui ele é carregado com node:vm, com um "module" de mentira,
 * para pegar a função destinoDoLancamento.
 *
 * Rodar (na raiz do repositório): npm run test:extensao
 */

import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import vm from 'node:vm'

const codigo = readFileSync(new URL('./conteudo-pwa.js', import.meta.url), 'utf8')
const contexto = { module: { exports: {} }, URL }
vm.runInNewContext(codigo, contexto)
const { destinoDoLancamento } = contexto.module.exports

const PAGINA = 'https://web.whatsapp.com/'
const CLIQUE = 'https://web.whatsapp.com/send?phone=5598900000001&origem=revison'

describe('destinoDoLancamento', () => {
  it('clique do RevisOn com o PWA aberto: vai para a conversa, sem a marca', () => {
    assert.equal(destinoDoLancamento(CLIQUE, PAGINA), 'https://web.whatsapp.com/send?phone=5598900000001')
  })

  it('PWA abriu agora nesse mesmo endereço: não recarrega de novo', () => {
    assert.equal(destinoDoLancamento(CLIQUE, CLIQUE), null)
  })

  it('lançamento sem endereço ou de outro lugar: não faz nada', () => {
    assert.equal(destinoDoLancamento(undefined, PAGINA), null)
    assert.equal(destinoDoLancamento('https://web.whatsapp.com/', PAGINA), null)
    assert.equal(destinoDoLancamento('https://web.whatsapp.com/send?phone=5598900000001', PAGINA), null)
  })

  it('endereços estranhos: não faz nada', () => {
    assert.equal(destinoDoLancamento('https://web.whatsapp.com.golpe.com/send?phone=5598900000001&origem=revison', PAGINA), null)
    assert.equal(destinoDoLancamento('https://web.whatsapp.com/send?origem=revison', PAGINA), null)
    assert.equal(destinoDoLancamento('não é endereço', PAGINA), null)
  })
})
