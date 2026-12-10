/**
 * lib/planilha.ts — Visual padrão das planilhas Excel que o RevisOn gera
 *
 * Usado por todos os arquivos .xlsx baixados do sistema:
 *  - Produção do mês (services/relatoriosExcel.ts);
 *  - Fila de revisões (routes/revisoes.ts, /exportar?formato=xlsx);
 *  - Dados do titular, LGPD (services/privacidadeExcel.ts).
 *
 * O que toda aba ganha (criarTabela):
 *  - Cabeçalho do relatório: título (linha 1), "Gerado em ... por ..." e os
 *    filtros (linha 2), no vermelho da marca;
 *  - Tabela com cabeçalho vermelho, linhas alternadas, bordas finas, filtro
 *    em cada coluna (autofiltro) e cabeçalho congelado ao rolar;
 *  - Formatos: inteiros com separador de milhar, porcentagens com 1 casa,
 *    datas dd/mm/aaaa (data e hora para momentos);
 *  - Linha de total em negrito com fundo cinza;
 *  - Pronta para imprimir: paisagem, cabe na largura da folha, cabeçalho da
 *    tabela repetido em cada página e rodapé "Página X de Y".
 *
 * DATAS: as datas "só dia" do banco (dataVenda, dataAgendada...) estão à
 * meia-noite UTC e vão direto. Momentos (criadoEm de uma ligação) passam por
 * momentoLocal(), que converte para o horário do Maranhão (UTC-3, sem horário
 * de verão), porque o Excel não guarda fuso.
 */

import ExcelJS from "exceljs";

/** Vermelho da marca RevisOn (o mesmo de $primary no Sass), em ARGB. */
export const COR_MARCA = "FFDD2026";
/** Cinza claro das linhas alternadas e da linha de total. */
const COR_ZEBRA = "FFF6F6F6";
const COR_TOTAL = "FFE9E9E9";
const COR_BORDA = "FFD0D0D0";

/** Nome que aparece como autor do arquivo e no rodapé. */
export const AUTOR_PLANILHA = "RevisOn — Gestão Pós-Venda · Maranhão Motos";

/** Tipos de coluna, que definem formato e alinhamento. */
export type TipoColuna = "texto" | "inteiro" | "porcentagem" | "data" | "dataHora";

export type ColunaPlanilha = {
  titulo: string;
  tipo?: TipoColuna;
  /** Largura em caracteres (padrão: 14 para números/datas, 22 para texto). */
  largura?: number;
};

export type Celula = string | number | Date | null | undefined;

const FORMATO: Record<TipoColuna, string | undefined> = {
  texto: undefined,
  inteiro: "#,##0",
  porcentagem: "0.0%",
  data: "dd/mm/yyyy",
  dataHora: "dd/mm/yyyy hh:mm",
};

/** Diferença do horário do Maranhão (America/Fortaleza) para o UTC, em ms. */
const FUSO_MS = -3 * 60 * 60 * 1000;

/** Converte um momento (Date em UTC) para a hora do Maranhão, para gravar no Excel. */
export function momentoLocal(data: Date | null | undefined): Date | null {
  return data ? new Date(data.getTime() + FUSO_MS) : null;
}

/** "10/12/2026 14:05", na hora do Maranhão. */
export function agoraPorExtenso(agora = new Date()): string {
  return agora.toLocaleString("pt-BR", {
    timeZone: "America/Fortaleza",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Cria o livro (arquivo) com autor e data preenchidos. */
export function novoLivro(): ExcelJS.Workbook {
  const livro = new ExcelJS.Workbook();
  livro.creator = AUTOR_PLANILHA;
  livro.created = new Date();
  return livro;
}

/** Bordas finas e cinza, usadas em toda célula da tabela. */
const BORDAS: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: COR_BORDA } },
  bottom: { style: "thin", color: { argb: COR_BORDA } },
  left: { style: "thin", color: { argb: COR_BORDA } },
  right: { style: "thin", color: { argb: COR_BORDA } },
};

export type OpcoesTabela = {
  /** Nome da aba (até 31 caracteres, regra do Excel). */
  aba: string;
  /** Título grande da linha 1. */
  titulo: string;
  /** Linha 2: "Gerado em ... por ..." e filtros (montada por linhaDeOrigem). */
  subtitulo: string;
  colunas: ColunaPlanilha[];
  linhas: Celula[][];
  /** Linha de total, em negrito com fundo cinza (opcional). */
  total?: Celula[];
  /** Põe o filtro (setinha) em cada coluna do cabeçalho (padrão: sim). */
  filtro?: boolean;
  /** Mostra barras dentro das células de porcentagem (padrão: sim). */
  barrasNasPorcentagens?: boolean;
  /** Texto quando não há linhas (padrão: "Nenhum registro para os filtros escolhidos."). */
  vazio?: string;
};

/** "Gerado em 10/12/2026 14:05 por Gestor Exemplo · Filtros: ..." */
export function linhaDeOrigem(usuario: string, filtros: string[]): string {
  const partes = [`Gerado em ${agoraPorExtenso()} por ${usuario}`];
  partes.push(filtros.length ? `Filtros: ${filtros.join(", ")}` : "Sem filtros");
  return partes.join(" · ");
}

/** Linha (1-based) onde começa o cabeçalho da tabela em toda aba. */
export const LINHA_CABECALHO = 4;
/** Primeira linha de dados (logo abaixo do cabeçalho). */
export const PRIMEIRA_LINHA = LINHA_CABECALHO + 1;

/**
 * Cria uma aba com o visual padrão (ver o topo do arquivo) e devolve a aba,
 * para quem quiser acrescentar algo abaixo da tabela.
 */
export function criarTabela(livro: ExcelJS.Workbook, o: OpcoesTabela): ExcelJS.Worksheet {
  const aba = livro.addWorksheet(o.aba, {
    views: [{ state: "frozen", ySplit: LINHA_CABECALHO, showGridLines: false }],
    pageSetup: {
      orientation: "landscape",
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: `${LINHA_CABECALHO}:${LINHA_CABECALHO}`,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
    headerFooter: { oddFooter: `&L${AUTOR_PLANILHA}&RPágina &P de &N` },
  });
  const n = o.colunas.length;

  // Linhas 1 e 2: título e origem, ocupando a largura da tabela
  aba.mergeCells(1, 1, 1, Math.max(n, 1));
  aba.mergeCells(2, 1, 2, Math.max(n, 1));
  const titulo = aba.getCell(1, 1);
  titulo.value = o.titulo;
  titulo.font = { bold: true, size: 15, color: { argb: COR_MARCA } };
  aba.getRow(1).height = 24;
  const origem = aba.getCell(2, 1);
  origem.value = o.subtitulo;
  origem.font = { italic: true, size: 9, color: { argb: "FF666666" } };

  // Cabeçalho da tabela
  const cabecalho = aba.getRow(LINHA_CABECALHO);
  o.colunas.forEach((c, i) => {
    const celula = cabecalho.getCell(i + 1);
    celula.value = c.titulo;
    celula.font = { bold: true, color: { argb: "FFFFFFFF" } };
    celula.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COR_MARCA } };
    celula.alignment = {
      vertical: "middle",
      horizontal: (c.tipo ?? "texto") === "texto" ? "left" : "center",
      wrapText: true,
    };
    celula.border = BORDAS;
  });
  cabecalho.height = 32;

  // Corpo: uma linha por registro, alternando o fundo
  const linhas = o.linhas.length ? o.linhas : [[o.vazio ?? "Nenhum registro para os filtros escolhidos."]];
  linhas.forEach((valores, k) => {
    const linha = aba.getRow(LINHA_CABECALHO + 1 + k);
    o.colunas.forEach((c, i) => {
      const celula = linha.getCell(i + 1);
      celula.value = valores[i] ?? null;
      celula.border = BORDAS;
      if (k % 2 === 1) celula.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COR_ZEBRA } };
    });
  });
  if (!o.linhas.length) aba.getCell(LINHA_CABECALHO + 1, 1).font = { italic: true, color: { argb: "FF666666" } };

  // Total
  const ultimaLinhaDados = LINHA_CABECALHO + linhas.length;
  if (o.total && o.linhas.length) {
    const linha = aba.getRow(ultimaLinhaDados + 1);
    o.colunas.forEach((_, i) => {
      const celula = linha.getCell(i + 1);
      celula.value = o.total![i] ?? null;
      celula.font = { bold: true };
      celula.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COR_TOTAL } };
      celula.border = { ...BORDAS, top: { style: "medium", color: { argb: "FF999999" } } };
    });
  }

  // Formato e largura de cada coluna
  o.colunas.forEach((c, i) => {
    const tipo = c.tipo ?? "texto";
    const coluna = aba.getColumn(i + 1);
    coluna.width = c.largura ?? (tipo === "texto" ? 22 : 14);
    if (FORMATO[tipo]) coluna.numFmt = FORMATO[tipo]!;
    if (tipo !== "texto") coluna.alignment = { horizontal: "center" };
  });

  // Filtro em cada coluna (só nas linhas de dados, sem o total)
  if (o.linhas.length && o.filtro !== false) {
    aba.autoFilter = { from: { row: LINHA_CABECALHO, column: 1 }, to: { row: ultimaLinhaDados, column: n } };
  }

  // Barras nas porcentagens: dá para ver de longe quem está acima ou abaixo
  if (o.linhas.length && o.barrasNasPorcentagens !== false) {
    o.colunas.forEach((c, i) => {
      if (c.tipo !== "porcentagem") return;
      const letra = aba.getColumn(i + 1).letter;
      aba.addConditionalFormatting({
        ref: `${letra}${LINHA_CABECALHO + 1}:${letra}${ultimaLinhaDados}`,
        rules: [
          {
            type: "dataBar",
            priority: 1,
            minLength: 0,
            maxLength: 100,
            cfvo: [
              { type: "num", value: 0 },
              { type: "num", value: 1 },
            ],
            color: { argb: "FFF2A1A3" },
            gradient: false,
          } as unknown as ExcelJS.ConditionalFormattingRule,
        ],
      });
    });
  }

  return aba;
}

/** Grava o livro num Buffer, pronto para mandar na resposta HTTP. */
export async function paraBuffer(livro: ExcelJS.Workbook): Promise<Buffer> {
  return Buffer.from(await livro.xlsx.writeBuffer());
}

/** Cabeçalho Content-Type de .xlsx. */
export const TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
