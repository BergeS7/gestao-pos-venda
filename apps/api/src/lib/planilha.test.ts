/**
 * lib/planilha.test.ts — Testes do visual padrão das planilhas e dos ajudantes de formato
 * (sem banco: montam a planilha em memória e conferem o que sai).
 */

import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { criarTabela, momentoLocal, novoLivro, paraBuffer } from "./planilha.js";
import { mesCurto, mesPorExtenso } from "../services/relatoriosExcel.js";
import { documentoFormatado } from "../services/privacidadeExcel.js";

describe("planilha", () => {
  it("criarTabela: título, cabeçalho na linha 4, formatos, total e filtro", async () => {
    const livro = novoLivro();
    criarTabela(livro, {
      aba: "Teste",
      titulo: "Título",
      subtitulo: "Gerado em ...",
      colunas: [{ titulo: "Nome" }, { titulo: "Qtd", tipo: "inteiro" }, { titulo: "Taxa", tipo: "porcentagem" }],
      linhas: [
        ["A", 1200, 0.25],
        ["B", 3, null],
      ],
      total: ["Total", 1203, null],
    });
    // Ida e volta pelo arquivo, como o usuário recebe
    const lido = new ExcelJS.Workbook();
    await lido.xlsx.load(new Uint8Array(await paraBuffer(livro)).buffer);
    const aba = lido.getWorksheet("Teste")!;
    expect(aba.getCell("A1").value).toBe("Título");
    expect(aba.getCell("B4").value).toBe("Qtd");
    expect(aba.getCell("B5").numFmt).toBe("#,##0");
    expect(aba.getCell("C5").numFmt).toBe("0.0%");
    expect(aba.getCell("C6").value).toBeNull(); // taxa sem base fica em branco
    expect(aba.getCell("A7").value).toBe("Total");
    expect(aba.autoFilter).toBe("A4:C6"); // o total fica fora do filtro
  });

  it("criarTabela sem linhas mostra o aviso em vez de uma tabela vazia", () => {
    const livro = novoLivro();
    const aba = criarTabela(livro, {
      aba: "V",
      titulo: "T",
      subtitulo: "",
      colunas: [{ titulo: "X" }],
      linhas: [],
      vazio: "Nada aqui.",
    });
    expect(aba.getCell("A5").value).toBe("Nada aqui.");
  });

  it("momentoLocal converte para a hora do Maranhão (UTC-3)", () => {
    expect(momentoLocal(new Date("2026-12-10T13:00:00Z"))!.toISOString()).toBe("2026-12-10T10:00:00.000Z");
    expect(momentoLocal(null)).toBeNull();
  });

  it("meses e documento por extenso", () => {
    expect(mesPorExtenso("2026-11")).toBe("novembro de 2026");
    expect(mesCurto("2026-03")).toBe("mar/26");
    expect(documentoFormatado("12345678901")).toBe("123.456.789-01");
    expect(documentoFormatado("12345678000190")).toBe("12.345.678/0001-90");
    expect(documentoFormatado(null)).toBe("");
  });
});
