/**
 * config.ts — Configurações da API
 *
 * Centraliza tudo o que vem de variáveis de ambiente (arquivo `.env`).
 * O resto do código importa `config` daqui em vez de ler `process.env`
 * diretamente. Assim:
 *  - existe um único lugar para ver quais configurações a API usa;
 *  - os valores padrão ficam documentados;
 *  - os tipos já chegam convertidos (ex.: a porta como número).
 *
 * Para mudar um valor localmente, edite `apps/api/.env`.
 * O modelo com todas as variáveis está em `apps/api/.env.example`.
 */

// Carrega o arquivo .env para dentro de process.env.
// Precisa rodar antes de qualquer leitura de process.env abaixo.
import "dotenv/config";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Pasta do build do frontend: apps/web/dist (vale tanto rodando de src/ quanto de dist/). */
const WEB_DIST_PADRAO = resolve(dirname(fileURLToPath(import.meta.url)), "../../web/dist");

/** Configurações tipadas da aplicação. */
export const config = {
  /** Porta HTTP em que a API escuta. Padrão: 3333. */
  port: Number(process.env.PORT ?? 3333),

  /**
   * Endereço de rede em que a API escuta (segurança, 2026-12-07).
   * Padrão em desenvolvimento: 127.0.0.1, só o próprio computador. O celular
   * e os outros aparelhos da rede chegam à API pelo proxy do Vite (/api), e
   * ninguém fala direto com a porta 3333.
   * Padrão em produção: 0.0.0.0 (todas as redes), porque o proxy com HTTPS ou
   * o provedor (Render, Docker) precisam alcançar a API. Defina HOST para
   * mudar, por exemplo HOST=127.0.0.1 quando o proxy roda no mesmo servidor.
   */
  host: process.env.HOST ?? (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1"),

  /**
   * Endereço do frontend autorizado a chamar a API (CORS).
   * Padrão: o servidor de desenvolvimento do Vite (porta 5173).
   */
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",

  /** Ambiente de execução: "development" ou "production". */
  nodeEnv: process.env.NODE_ENV ?? "development",

  /**
   * URL de conexão com o PostgreSQL. Obrigatória: sem ela a API não sobe.
   * Localmente é criada por scripts/setup-db-local.ps1.
   */
  databaseUrl: obrigatoria("DATABASE_URL"),

  /**
   * Chave secreta que assina os tokens de login (JWT), Etapa 9. Obrigatória.
   * Precisa ser longa e aleatória (32+ caracteres) e NUNCA ir para o Git:
   * quem conhece esta chave consegue se passar por qualquer usuário.
   * Trocar a chave desconecta todo mundo (os tokens antigos deixam de valer).
   */
  jwtSecret: chaveSecreta("JWT_SECRET"),

  /** Tempo de validade do login, em horas. Padrão: 10 (um turno de trabalho com folga). */
  sessaoHoras: Number(process.env.SESSAO_HORAS ?? 10),

  /**
   * Pasta com o build do frontend (npm run build em apps/web), Etapa 11.
   * Em produção a API entrega as telas e a API no MESMO endereço: o cookie de
   * sessão (SameSite=Strict) só funciona assim, sem CORS e sem dois domínios.
   */
  webDist: process.env.WEB_DIST ?? WEB_DIST_PADRAO,
};

/**
 * A API serve o frontend? Sim em produção, quando o build existe.
 * SERVIR_FRONTEND=true força (para testar localmente); =false desliga
 * (se o frontend for hospedado em outro lugar).
 */
export const servirFrontend =
  process.env.SERVIR_FRONTEND === "true" ||
  (process.env.SERVIR_FRONTEND !== "false" && config.nodeEnv === "production" && existsSync(config.webDist));

/** Lê uma chave secreta obrigatória e recusa chaves curtas demais (fáceis de adivinhar). */
function chaveSecreta(nome: string): string {
  const valor = obrigatoria(nome);
  if (valor.length < 32) {
    throw new Error(
      `${nome} precisa ter pelo menos 32 caracteres. Gere uma com: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`,
    );
  }
  return valor;
}

/**
 * Lê uma variável de ambiente obrigatória. Se ela faltar, encerra com uma
 * mensagem clara já na inicialização, em vez de falhar depois, no meio de
 * uma requisição.
 */
function obrigatoria(nome: string): string {
  const valor = process.env[nome];
  if (!valor) {
    throw new Error(
      `Variável de ambiente ${nome} não definida. Confira o arquivo apps/api/.env (modelo em .env.example).`,
    );
  }
  return valor;
}
