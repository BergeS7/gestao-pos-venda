/**
 * routes/privacidade.ts — Rotas de LGPD (direitos do titular), só Admin
 *
 * Montadas em /api/privacidade, com exigirLogin + exigirPerfil(ADMIN) no app.ts.
 *
 *   GET  /titulares?busca=...           clientes por CPF/CNPJ ou nome (documento mascarado)
 *   GET  /titulares/:id                 tudo o que o sistema guarda sobre o cliente (auditado)
 *   GET  /titulares/:id/exportar        o mesmo em Excel legível, para entregar ao cliente (auditado)
 *   POST /titulares/:id/anonimizar      apaga os dados pessoais { confirmacao: "ANONIMIZAR" }
 *
 * Regras em services/privacidade.ts; procedimento em docs/lgpd.md.
 */

import { Router } from "express";
import { usuarioLogado } from "../middleware/auth.js";
import { validar } from "../lib/validar.js";
import { anonimizarSchema, buscaTitularSchema, idClienteSchema } from "../schemas/privacidade.js";
import { anonimizarCliente, buscarTitulares, dadosDoTitular } from "../services/privacidade.js";
import { gerarExcelTitular } from "../services/privacidadeExcel.js";
import { TIPO_XLSX } from "../lib/planilha.js";

export const privacidadeRouter = Router();

privacidadeRouter.get("/titulares", async (req, res) => {
  const { busca } = validar(buscaTitularSchema, req.query);
  res.json(await buscarTitulares(busca));
});

privacidadeRouter.get("/titulares/:id", async (req, res) => {
  const id = validar(idClienteSchema, req.params.id);
  res.json(await dadosDoTitular(id, usuarioLogado(req)));
});

/** Excel para entregar ao titular (pedido de acesso). O download fica na auditoria. */
privacidadeRouter.get("/titulares/:id/exportar", async (req, res) => {
  const id = validar(idClienteSchema, req.params.id);
  const usuario = usuarioLogado(req);
  const arquivo = await gerarExcelTitular(await dadosDoTitular(id, usuario), usuario.nome);
  res.setHeader("Content-Type", TIPO_XLSX);
  // Nome só com o id (número): nada de dado pessoal no nome do arquivo
  res.setHeader("Content-Disposition", `attachment; filename="dados-titular-${id}.xlsx"`);
  res.send(arquivo);
});

privacidadeRouter.post("/titulares/:id/anonimizar", async (req, res) => {
  const id = validar(idClienteSchema, req.params.id);
  validar(anonimizarSchema, req.body);
  res.json(await anonimizarCliente(id, usuarioLogado(req).id, "PEDIDO_DO_TITULAR"));
});
