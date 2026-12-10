/**
 * services/privacidadeExcel.ts — "Dados do titular" em Excel (LGPD, pedido de acesso)
 *
 * Baixado na tela Privacidade (LGPD), só Admin, rota
 * GET /api/privacidade/titulares/:id/exportar. Responde ao pedido de acesso do
 * cliente (art. 18, II da LGPD) num formato que ele consegue LER: abas com
 * os dados cadastrais, as motos e revisões e o histórico de ligações.
 * O arquivo JSON da mesma tela continua existindo para a portabilidade
 * (art. 18, V), porque é o formato que outro sistema consegue importar.
 *
 * Aqui o CPF/CNPJ vai COMPLETO: o arquivo é para o próprio titular.
 * Cada download fica na auditoria (DADOS_TITULAR_CONSULTADOS, em dadosDoTitular).
 * Visual padrão: lib/planilha.ts. Procedimento: docs/lgpd.md, seção 3.
 */

import { celularBR, ROTULO_SITUACAO } from "../lib/formatar.js";
import { criarTabela, linhaDeOrigem, momentoLocal, novoLivro, paraBuffer } from "../lib/planilha.js";
import type { dadosDoTitular } from "./privacidade.js";

type Titular = Awaited<ReturnType<typeof dadosDoTitular>>;

/** Resultado da ligação, em português. */
const ROTULO_RESULTADO: Record<string, string> = {
  SIM: "Agendou",
  NAO: "Não agendou",
  RETORNAR: "Ligar de novo",
};

/** "12345678901" → "123.456.789-01"; "12345678000190" → "12.345.678/0001-90". */
export function documentoFormatado(doc: string | null | undefined): string {
  const d = (doc ?? "").replace(/\D/g, "");
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return doc ?? "";
}

/**
 * Monta a planilha com tudo o que o sistema guarda sobre o cliente.
 * @param titular resultado de dadosDoTitular (já auditado)
 * @param usuario nome de quem gerou (Admin)
 */
export async function gerarExcelTitular(titular: Titular, usuario: string): Promise<Buffer> {
  const livro = novoLivro();
  const origem = linhaDeOrigem(usuario, [`Pedido de acesso do titular (LGPD), cliente nº ${titular.id}`]);

  criarTabela(livro, {
    aba: "Cadastro",
    titulo: `Dados guardados sobre ${titular.nome}`,
    subtitulo: origem,
    colunas: [
      { titulo: "Dado", largura: 30 },
      { titulo: "Valor", largura: 50 },
    ],
    linhas: [
      ["Nome", titular.nome],
      ["CPF/CNPJ", documentoFormatado(titular.cpfCnpj) || "Não informado"],
      ["Celular", celularBR(titular.celular) || "Não informado"],
      ["Município", titular.municipio ?? "Não informado"],
      ["Cadastrado em", momentoLocal(titular.criadoEm)],
      ["Última atualização", momentoLocal(titular.atualizadoEm)],
      ["Anonimizado em", titular.anonimizadoEm ? momentoLocal(titular.anonimizadoEm) : "Não"],
      ["Origem dos dados", "Relatórios de vendas e de ordens de serviço da Maranhão Motos (sistema Cloud)"],
      ["Para que são usados", "Lembrar o cliente das revisões da moto e agendar o atendimento na oficina"],
    ],
    filtro: false,
  }).eachRow((linha) => {
    // As datas da coluna Valor: formato de data e hora
    const celula = linha.getCell(2);
    if (celula.value instanceof Date) celula.numFmt = "dd/mm/yyyy hh:mm";
    celula.alignment = { horizontal: "left", wrapText: true };
  });

  const revisoes = titular.veiculos.flatMap((v) => v.revisoes.map((r) => ({ v, r })));
  criarTabela(livro, {
    aba: "Motos e revisões",
    titulo: "Motos e revisões",
    subtitulo: origem,
    colunas: [
      { titulo: "Chassi", largura: 20 },
      { titulo: "Modelo", largura: 18 },
      { titulo: "Cor", largura: 14 },
      { titulo: "Data venda", tipo: "data", largura: 12 },
      { titulo: "Revisão (km)", tipo: "inteiro", largura: 11 },
      { titulo: "Situação", largura: 18 },
      { titulo: "Unidade", largura: 9 },
      { titulo: "Operadora", largura: 20 },
      { titulo: "Próximo contato", tipo: "data", largura: 13 },
      { titulo: "Data agendada", tipo: "data", largura: 13 },
    ],
    linhas: revisoes.map(({ v, r }) => [
      v.chassi,
      v.modelo,
      v.cor,
      v.dataVenda,
      r.km,
      ROTULO_SITUACAO[r.situacao],
      r.unidade?.sigla,
      r.operador?.nome,
      r.proximoContato,
      r.dataAgendada,
    ]),
    vazio: "Nenhuma moto ou revisão registrada.",
  });

  const ligacoes = revisoes.flatMap(({ v, r }) => r.tentativas.map((t) => ({ v, r, t })));
  criarTabela(livro, {
    aba: "Ligações",
    titulo: "Histórico de contatos",
    subtitulo: origem,
    colunas: [
      { titulo: "Data e hora", tipo: "dataHora", largura: 16 },
      { titulo: "Moto (chassi)", largura: 20 },
      { titulo: "Revisão (km)", tipo: "inteiro", largura: 11 },
      { titulo: "Atendeu?", largura: 10 },
      { titulo: "Resultado", largura: 14 },
      { titulo: "Motivo", largura: 28 },
      { titulo: "Agendado para", tipo: "data", largura: 13 },
      { titulo: "Ligar de novo em", tipo: "data", largura: 13 },
      { titulo: "Observações", largura: 40 },
      { titulo: "Quem ligou", largura: 20 },
    ],
    linhas: ligacoes.map(({ v, r, t }) => [
      momentoLocal(t.criadoEm),
      v.chassi,
      r.km,
      t.conseguiuFalar ? "Sim" : "Não",
      ROTULO_RESULTADO[t.resultado] ?? t.resultado,
      t.motivo?.descricao,
      t.dataAgendada,
      t.proximoContato,
      t.observacoes,
      t.usuario?.nome,
    ]),
    vazio: "Nenhuma ligação registrada.",
  });

  return paraBuffer(livro);
}
