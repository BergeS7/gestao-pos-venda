/**
 * services/relatoriosExcel.ts — Relatório de produção em Excel (.xlsx)
 *
 * Baixado no Dashboard ("Exportar Excel"), rota GET /api/relatorios/producao/exportar.
 * Visual padrão das planilhas: lib/planilha.ts.
 *
 * ABAS (nesta ordem):
 *  1. Resumo        — os números do mês em destaque (clientes, falou, agendou,
 *                     concluiu e as quatro taxas), período e filtros;
 *  2. Produção      — operadora × unidade, como a planilha que a equipe usava;
 *  3. Por unidade   — totais de STI, ZDC e BRT;
 *  4. Por operadora — totais de cada operadora;
 *  5. Evolução      — as quatro taxas e os agendados de cada operadora nos
 *                     últimos meses (o mesmo do gráfico do Dashboard);
 *  6. Causas        — falou e não agendou: motivo por operadora × unidade;
 *  7. Motivos       — resumo das causas, do motivo mais citado ao menos.
 *
 * As taxas vêm como fração (0,25) e aparecem como porcentagem (25,0%), com
 * barras dentro da célula para comparar de longe. Taxa sem base (divisão por
 * zero) fica em branco, nunca 0%.
 */

import type ExcelJS from "exceljs";
import {
  criarTabela,
  linhaDeOrigem,
  novoLivro,
  paraBuffer,
  PRIMEIRA_LINHA,
  type Celula,
  type ColunaPlanilha,
} from "../lib/planilha.js";
import type { Contagem, MesEvolucao, Relatorio } from "./relatorios.js";

/** Colunas de contagem e taxa, na ordem da planilha manual da equipe. */
const COLUNAS_CONTAGEM: (ColunaPlanilha & { campo: keyof Contagem })[] = [
  { titulo: "Total de clientes", campo: "total", tipo: "inteiro" },
  { titulo: "Conseguiu falar", campo: "falou", tipo: "inteiro" },
  { titulo: "Não conseguiu", campo: "naoFalou", tipo: "inteiro" },
  { titulo: "Agendados", campo: "agendados", tipo: "inteiro" },
  { titulo: "Concluídos", campo: "concluidos", tipo: "inteiro" },
  { titulo: "% contato", campo: "taxaContato", tipo: "porcentagem" },
  { titulo: "% agendamento", campo: "taxaAgendamento", tipo: "porcentagem" },
  { titulo: "% conclusão", campo: "taxaConclusao", tipo: "porcentagem" },
  { titulo: "% concluídos da base", campo: "taxaConcluidosBase", tipo: "porcentagem" },
];

/** "2026-11" → "novembro de 2026". */
export function mesPorExtenso(mes: string): string {
  const [ano, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(ano, m - 1, 15)).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "2026-11" → "nov/26", para cabeçalhos curtos. */
export function mesCurto(mes: string): string {
  const [ano, m] = mes.split("-").map(Number);
  const nome = new Date(Date.UTC(ano, m - 1, 15)).toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" });
  return `${nome.replace(".", "")}/${String(ano).slice(2)}`;
}

function valores(c: Contagem): (number | null)[] {
  return COLUNAS_CONTAGEM.map((col) => c[col.campo]);
}

export type OpcoesExcelProducao = {
  /** Filtros escolhidos, em texto (ex.: "Unidade STI"). */
  filtros: string[];
  /** Nome de quem baixou (vai no cabeçalho de cada aba). */
  usuario: string;
  /** Meses para a aba Evolução (do mais antigo ao mais novo). Sem isso, a aba não sai. */
  evolucao?: MesEvolucao[];
};

/**
 * Aba "Resumo": um quadro de indicadores, um por linha, com o valor ao lado.
 * Fica fora do padrão de tabela (criarTabela) porque é um quadro, não uma lista.
 */
function abaResumo(livro: ExcelJS.Workbook, relatorio: Relatorio, origem: string) {
  const t = relatorio.total;
  const linhas: [string, Celula, string][] = [
    ["Clientes trabalhados", t.total, "inteiro"],
    ["Conseguiu falar", t.falou, "inteiro"],
    ["Não conseguiu falar", t.naoFalou, "inteiro"],
    ["Agendados", t.agendados, "inteiro"],
    ["Concluídos (fez a revisão)", t.concluidos, "inteiro"],
    ["Taxa de contato", t.taxaContato, "porcentagem"],
    ["Taxa de agendamento (de quem falou)", t.taxaAgendamento, "porcentagem"],
    ["Taxa de conclusão (de quem agendou)", t.taxaConclusao, "porcentagem"],
    ["Concluídos da base", t.taxaConcluidosBase, "porcentagem"],
  ];
  const aba = criarTabela(livro, {
    aba: "Resumo",
    titulo: `Pós-venda — ${mesPorExtenso(relatorio.mes)}`,
    subtitulo: origem,
    colunas: [
      { titulo: "Indicador", largura: 40 },
      { titulo: "Valor", tipo: "inteiro", largura: 16 },
    ],
    linhas: linhas.map(([nome, valor]) => [nome, valor]),
    filtro: false,
    barrasNasPorcentagens: false,
  });
  // Formato de cada valor (a coluna mistura números e porcentagens)
  linhas.forEach(([, , tipo], i) => {
    const celula = aba.getCell(PRIMEIRA_LINHA + i, 2);
    celula.numFmt = tipo === "porcentagem" ? "0.0%" : "#,##0";
    celula.font = { bold: true, size: 12 };
  });

  // Destaques abaixo do quadro: melhor unidade e motivo mais citado
  const destaques: string[] = [];
  const melhorUnidade = [...relatorio.porUnidade]
    .filter((u) => u.taxaAgendamento !== null)
    .sort((a, b) => (b.taxaAgendamento ?? 0) - (a.taxaAgendamento ?? 0))[0];
  if (melhorUnidade)
    destaques.push(
      `Maior taxa de agendamento: ${melhorUnidade.unidade.sigla} (${((melhorUnidade.taxaAgendamento ?? 0) * 100).toFixed(1).replace(".", ",")}%)`,
    );
  const motivo = relatorio.causasResumo[0];
  if (motivo) destaques.push(`Motivo mais citado para não agendar: ${motivo.motivo} (${motivo.quantidade})`);
  const inicio = PRIMEIRA_LINHA + linhas.length + 1;
  destaques.forEach((texto, i) => {
    const celula = aba.getCell(inicio + i, 1);
    celula.value = `• ${texto}`;
    celula.font = { size: 10, color: { argb: "FF444444" } };
  });
}

/** Aba "Evolução": uma linha por operadora × indicador, uma coluna por mês. */
function abaEvolucao(livro: ExcelJS.Workbook, meses: MesEvolucao[], origem: string) {
  const nomes = new Map<string, string>();
  for (const m of meses) for (const o of m.porOperadora) nomes.set(String(o.operadora.id), o.operadora.nome);
  const indicadores: { rotulo: string; campo: keyof Contagem; tipo: "inteiro" | "porcentagem" }[] = [
    { rotulo: "Agendados", campo: "agendados", tipo: "inteiro" },
    { rotulo: "% contato", campo: "taxaContato", tipo: "porcentagem" },
    { rotulo: "% agendamento", campo: "taxaAgendamento", tipo: "porcentagem" },
    { rotulo: "% conclusão", campo: "taxaConclusao", tipo: "porcentagem" },
  ];
  const linhas: Celula[][] = [];
  const tipos: string[] = [];
  const ordem = [...nomes.entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  for (const ind of indicadores) {
    for (const [id, nome] of ordem) {
      linhas.push([
        nome,
        ind.rotulo,
        ...meses.map((m) => m.porOperadora.find((o) => String(o.operadora.id) === id)?.[ind.campo] ?? null),
      ]);
      tipos.push(ind.tipo);
    }
    linhas.push(["Equipe toda", ind.rotulo, ...meses.map((m) => m.total[ind.campo])]);
    tipos.push(ind.tipo);
  }
  const aba = criarTabela(livro, {
    aba: "Evolução",
    titulo: `Evolução por operadora — ${mesPorExtenso(meses[0].mes)} a ${mesPorExtenso(meses.at(-1)!.mes)}`,
    subtitulo: origem,
    colunas: [
      { titulo: "Operadora", largura: 26 },
      { titulo: "Indicador", largura: 16 },
      ...meses.map((m) => ({ titulo: mesCurto(m.mes), tipo: "inteiro" as const, largura: 10 })),
    ],
    linhas,
    barrasNasPorcentagens: false,
  });
  // Cada linha no formato do seu indicador; "Equipe toda" em negrito
  linhas.forEach((l, i) => {
    const linha = aba.getRow(PRIMEIRA_LINHA + i);
    for (let c = 3; c <= 2 + meses.length; c++) linha.getCell(c).numFmt = tipos[i] === "porcentagem" ? "0.0%" : "#,##0";
    if (l[0] === "Equipe toda") linha.font = { bold: true };
  });
}

/**
 * Monta a planilha de produção do mês.
 * @returns o arquivo .xlsx em memória
 */
export async function gerarExcelProducao(relatorio: Relatorio, opcoes: OpcoesExcelProducao): Promise<Buffer> {
  const livro = novoLivro();
  const periodo = mesPorExtenso(relatorio.mes);
  const origem = linhaDeOrigem(opcoes.usuario, [`Mês ${periodo}`, ...opcoes.filtros]);
  const totalGeral = valores(relatorio.total);

  abaResumo(livro, relatorio, origem);

  criarTabela(livro, {
    aba: "Produção",
    titulo: `Produção da equipe de pós-venda — ${periodo}`,
    subtitulo: origem,
    colunas: [{ titulo: "Operadora", largura: 28 }, { titulo: "Unidade", largura: 10 }, ...COLUNAS_CONTAGEM],
    linhas: relatorio.linhas.map((l) => [l.operadora.nome, l.unidade.sigla, ...valores(l)]),
    total: ["Total geral", "", ...totalGeral],
  });

  criarTabela(livro, {
    aba: "Por unidade",
    titulo: `Por unidade — ${periodo}`,
    subtitulo: origem,
    colunas: [{ titulo: "Unidade", largura: 28 }, ...COLUNAS_CONTAGEM],
    linhas: relatorio.porUnidade.map((u) => [`${u.unidade.sigla} — ${u.unidade.nome}`, ...valores(u)]),
    total: ["Total geral", ...totalGeral],
  });

  criarTabela(livro, {
    aba: "Por operadora",
    titulo: `Por operadora — ${periodo}`,
    subtitulo: origem,
    colunas: [{ titulo: "Operadora", largura: 28 }, ...COLUNAS_CONTAGEM],
    linhas: relatorio.porOperadora.map((o) => [o.operadora.nome, ...valores(o)]),
    total: ["Total geral", ...totalGeral],
  });

  if (opcoes.evolucao?.length) abaEvolucao(livro, opcoes.evolucao, origem);

  // Causas: da combinação mais frequente para a menos frequente
  const totalCausas = relatorio.causas.reduce((s, c) => s + c.quantidade, 0);
  const causas = [...relatorio.causas].sort((a, b) => b.quantidade - a.quantidade);
  criarTabela(livro, {
    aba: "Causas",
    titulo: `Falou e não agendou: causas — ${periodo}`,
    subtitulo: origem,
    colunas: [
      { titulo: "Operadora", largura: 26 },
      { titulo: "Unidade", largura: 10 },
      { titulo: "Motivo", largura: 36 },
      { titulo: "Quantidade", tipo: "inteiro" },
      { titulo: "% do total", tipo: "porcentagem" },
    ],
    linhas: causas.map((c) => [c.operadora.nome, c.unidade.sigla, c.motivo, c.quantidade, c.quantidade / totalCausas]),
    total: ["Total geral", "", "", totalCausas, totalCausas ? 1 : null],
    vazio: "Nenhuma ligação em que o cliente falou e não agendou neste mês.",
  });

  criarTabela(livro, {
    aba: "Motivos",
    titulo: `Motivos para não agendar — ${periodo}`,
    subtitulo: origem,
    colunas: [
      { titulo: "Motivo", largura: 40 },
      { titulo: "Quantidade", tipo: "inteiro" },
      { titulo: "% do total", tipo: "porcentagem" },
    ],
    linhas: relatorio.causasResumo.map((r) => [r.motivo, r.quantidade, r.percentual]),
    total: ["Total geral", totalCausas, totalCausas ? 1 : null],
    vazio: "Nenhuma ligação em que o cliente falou e não agendou neste mês.",
  });

  return paraBuffer(livro);
}
