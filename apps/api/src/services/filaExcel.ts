/**
 * services/filaExcel.ts — Fila de revisões em Excel (.xlsx)
 *
 * Baixada na tela "Fila de revisões" (botão Exportar → Excel), rota
 * GET /api/revisoes/exportar?formato=xlsx. O CSV continua em ?formato=csv
 * (para importar em outros sistemas). Visual padrão: lib/planilha.ts.
 *
 * Diferenças para o CSV:
 *  - datas são datas de verdade (o Excel ordena e filtra por elas);
 *  - cabeçalho com quem gerou, quando e com quais filtros;
 *  - filtro em cada coluna, cabeçalho congelado, pronta para imprimir;
 *  - aba "Resumo" com a quantidade por situação e por operadora.
 *
 * LGPD: como o CSV, NÃO leva CPF. A exportação fica na auditoria (rota).
 */

import { celularBR, ROTULO_SITUACAO } from "../lib/formatar.js";
import { criarTabela, linhaDeOrigem, novoLivro, paraBuffer } from "../lib/planilha.js";
import type { listarParaExportar } from "./revisoes.js";

export type LinhaFila = Awaited<ReturnType<typeof listarParaExportar>>[number];

/** Conta quantas linhas há em cada grupo, do maior para o menor. */
function contarPor(linhas: LinhaFila[], chave: (l: LinhaFila) => string): [string, number][] {
  const mapa = new Map<string, number>();
  for (const l of linhas) mapa.set(chave(l), (mapa.get(chave(l)) ?? 0) + 1);
  return [...mapa.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"));
}

/**
 * Monta a planilha da fila.
 * @param linhas revisões já filtradas (e já limitadas à carteira, se for operadora)
 * @param opcoes quem baixou e os filtros, em texto
 */
export async function gerarExcelFila(
  linhas: LinhaFila[],
  opcoes: { usuario: string; filtros: string[] },
): Promise<Buffer> {
  const livro = novoLivro();
  const origem = linhaDeOrigem(opcoes.usuario, opcoes.filtros);

  criarTabela(livro, {
    aba: "Fila de revisões",
    titulo: `Fila de revisões — ${linhas.length} ${linhas.length === 1 ? "revisão" : "revisões"}`,
    subtitulo: origem,
    colunas: [
      { titulo: "Cliente", largura: 32 },
      { titulo: "Celular", largura: 17 },
      { titulo: "Município", largura: 16 },
      { titulo: "Unidade", largura: 9 },
      { titulo: "Chassi", largura: 20 },
      { titulo: "Modelo", largura: 18 },
      { titulo: "Cor", largura: 14 },
      { titulo: "Data venda", tipo: "data", largura: 12 },
      { titulo: "Revisão (km)", tipo: "inteiro", largura: 11 },
      { titulo: "Situação", largura: 18 },
      { titulo: "Operadora", largura: 20 },
      { titulo: "Próximo contato", tipo: "data", largura: 13 },
      { titulo: "Data agendada", tipo: "data", largura: 13 },
    ],
    linhas: linhas.map((r) => [
      r.veiculo.cliente.nome,
      celularBR(r.veiculo.cliente.celular),
      r.veiculo.cliente.municipio,
      r.unidade?.sigla,
      r.veiculo.chassi,
      r.veiculo.modelo,
      r.veiculo.cor,
      // Datas "só dia" (meia-noite UTC): vão direto, sem conversão de fuso
      r.veiculo.dataVenda,
      r.km,
      ROTULO_SITUACAO[r.situacao],
      r.operador?.nome ?? "Sem operadora",
      r.proximoContato,
      r.dataAgendada,
    ]),
  });

  // Resumo: por situação e por operadora, lado a lado não cabe na impressão,
  // então uma tabela abaixo da outra
  const porSituacao = contarPor(linhas, (l) => ROTULO_SITUACAO[l.situacao]);
  const porOperadora = contarPor(linhas, (l) => l.operador?.nome ?? "Sem operadora");
  criarTabela(livro, {
    aba: "Resumo",
    titulo: "Resumo da fila exportada",
    subtitulo: origem,
    colunas: [
      { titulo: "Agrupado por", largura: 16 },
      { titulo: "Grupo", largura: 30 },
      { titulo: "Revisões", tipo: "inteiro" },
      { titulo: "% da fila", tipo: "porcentagem" },
    ],
    linhas: [
      ...porSituacao.map(([nome, n]) => ["Situação", nome, n, n / linhas.length]),
      ...porOperadora.map(([nome, n]) => ["Operadora", nome, n, n / linhas.length]),
    ],
    total: ["Total", "", linhas.length, linhas.length ? 1 : null],
    filtro: false,
    vazio: "A fila exportada está vazia.",
  });

  return paraBuffer(livro);
}
