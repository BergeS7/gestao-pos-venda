/**
 * prisma/zerar-dev.ts — Zera o banco de DESENVOLVIMENTO e recarrega os dados fictícios
 *
 * Para que serve: tirar do banco de desenvolvimento qualquer dado real que
 * tenha entrado em testes (por exemplo, uma importação feita com a planilha
 * de verdade). Depois de rodar, o banco fica igual a um banco novo: unidades,
 * motivos, os 6 usuários de exemplo e os 20 clientes fictícios do seed.
 *
 * Como rodar (na pasta apps/api), escrevendo o NOME do banco para confirmar:
 *   npm run db:zerar -- --confirmar=gestao_pos_venda
 *
 * TRAVAS DE SEGURANÇA (apaga tudo, sem volta):
 *  - recusa com NODE_ENV=production;
 *  - recusa se o nome em --confirmar não for exatamente o banco da DATABASE_URL;
 *  - não faz backup: se quiser guardar o que existe, rode antes `npm run
 *    db:backup` (o backup fica só no computador, nunca no Git).
 *
 * Passos: apaga as linhas de todas as tabelas (TRUNCATE, mantém a estrutura e
 * as migrações), zera os contadores de id e roda prisma/seed.ts.
 * Documentado em docs/lgpd.md e docs/seguranca.md.
 */

import "dotenv/config";
import { execSync } from "node:child_process";
import pg from "pg";

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Recusado: este script só roda em desenvolvimento (NODE_ENV=production).");
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida no .env.");

  const banco = decodeURIComponent(new URL(url).pathname.slice(1));
  const confirmado = process.argv.find((a) => a.startsWith("--confirmar="))?.split("=")[1];
  if (confirmado !== banco) {
    throw new Error(
      `Para apagar TODOS os dados do banco "${banco}", rode:\n  npm run db:zerar -- --confirmar=${banco}`,
    );
  }

  const conexao = new pg.Client({ connectionString: url });
  await conexao.connect();
  try {
    const tabelas = await conexao.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
    );
    // Nomes vêm do próprio catálogo do PostgreSQL; aspas duplas protegem o identificador
    const lista = tabelas.rows.map((t) => `"${t.tablename.replaceAll('"', "")}"`).join(", ");
    if (lista) await conexao.query(`TRUNCATE ${lista} RESTART IDENTITY CASCADE`);
    console.log(`Banco ${banco}: ${tabelas.rowCount} tabelas esvaziadas.`);
  } finally {
    await conexao.end();
  }

  execSync("npx tsx prisma/seed.ts", { stdio: "inherit" });
  console.log("Dados fictícios recarregados (seed).");
}

main().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
