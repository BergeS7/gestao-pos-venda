/**
 * lib/copiar.ts — Copiar nome e celular dos clientes (área de transferência)
 *
 * A equipe cola esses contatos no WhatsApp, numa lista de transmissão ou numa
 * planilha. Formato de cada linha: "NOME - (98) 90000-0001".
 *
 *  - textoContato(): um cliente;
 *  - textoContatos(): vários, em ordem alfabética, sem repetir o mesmo
 *    cliente (ele pode aparecer em mais de uma seção da Agenda);
 *  - copiarTexto(): põe o texto na área de transferência.
 *
 * Cliente sem celular sai como "NOME - sem celular", para ninguém sumir da lista.
 * LGPD: copiar tira os dados do sistema; o manual pede para usar só no
 * atendimento e não guardar em planilhas pessoais.
 */

import { celularBR } from './formatar.ts'

/** O mínimo de um cliente para copiar. */
export type Contato = { nome: string; celular: string | null }

/** "MARIA EXEMPLO - (98) 90000-0001" */
export function textoContato({ nome, celular }: Contato): string {
  return `${nome} - ${celular ? celularBR(celular) : 'sem celular'}`
}

/** Vários contatos, um por linha, em ordem alfabética e sem repetir (mesmo nome e celular). */
export function textoContatos(contatos: Contato[]): string {
  const unicos = new Map<string, Contato>()
  for (const c of contatos) unicos.set(`${c.nome}|${c.celular ?? ''}`, c)
  return [...unicos.values()]
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map(textoContato)
    .join('\n')
}

/** Quantos contatos diferentes há na lista (o mesmo critério de textoContatos). */
export function contarContatos(contatos: Contato[]): number {
  return new Set(contatos.map((c) => `${c.nome}|${c.celular ?? ''}`)).size
}

/**
 * Copia o texto para a área de transferência.
 * Usa a API moderna; se o navegador não deixar (página sem HTTPS, por
 * exemplo), cai no método antigo com uma caixa de texto escondida.
 * @returns true se copiou
 */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    const caixa = document.createElement('textarea')
    caixa.value = texto
    caixa.setAttribute('readonly', '')
    caixa.style.position = 'fixed'
    caixa.style.opacity = '0'
    document.body.appendChild(caixa)
    caixa.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    caixa.remove()
    return ok
  }
}
