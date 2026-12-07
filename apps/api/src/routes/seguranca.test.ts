/**
 * routes/seguranca.test.ts — Testes de ATAQUE à API (banco de testes)
 *
 * Cada teste simula o que alguém mal-intencionado tentaria e confere que a API
 * resiste. Complementa rotas.test.ts (que testa o uso normal e as permissões
 * básicas). Roda com os usuários fictícios do seed (db/seed), nunca com dados
 * reais. Relatório completo: docs/seguranca.md.
 *
 * Grupos:
 *  1. Sessão: token forjado, "alg none", token velho depois de trocar a senha
 *     ou de desativar o usuário;
 *  2. Força bruta no login (limite por e-mail, inclusive variando maiúsculas);
 *  3. Escalada de privilégio e "mass assignment" (campos extras no corpo);
 *  4. Dados de outra operadora (IDOR) por parâmetros escondidos;
 *  5. Injeção (SQL, cabeçalho HTTP, poluição de protótipo) e corpos estranhos;
 *  6. Cabeçalhos de segurança e mensagens de erro sem detalhes internos;
 *  7. Upload malicioso na importação.
 */

import jwt from "jsonwebtoken";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { config } from "../config.js";
import { zerarLimites } from "../lib/limiteLogin.js";
import { entrar, enviarArquivos, iniciarApi, pararApi, req, USUARIOS_TESTE as U } from "../teste/cliente.js";
import { SENHA_TESTE } from "../teste/ambiente.js";

/** Item da fila, só com o que os testes usam. */
type ItemFila = { id: number; versao: number; operador: { id: number } | null };

/** Monta o cookie de sessão a partir de um token. */
const cookieDe = (token: string) => `sessao=${token}`;

describe.skipIf(!process.env.DATABASE_URL_TESTE)("segurança: ataques à API (banco de testes)", () => {
  const sessao: Record<keyof typeof U, string> = {} as never;

  beforeAll(async () => {
    await iniciarApi();
    zerarLimites();
    for (const chave of Object.keys(U) as (keyof typeof U)[]) sessao[chave] = await entrar(U[chave]);
  });

  afterAll(async () => {
    zerarLimites();
    await pararApi();
  });

  /** Cria um usuário descartável pelo Admin e devolve id, e-mail e cookie. */
  async function usuarioDescartavel(sufixo: string) {
    const email = `ataque.${sufixo}.${Date.now()}@exemplo.local`;
    const criado = await req("POST", "/api/usuarios", {
      cookie: sessao.admin,
      corpo: { nome: `Teste Ataque ${sufixo}`, email, perfil: "GESTOR", senhaProvisoria: SENHA_TESTE },
    });
    expect(criado.status).toBe(201);
    // Primeiro acesso: troca a senha provisória para liberar o uso
    const provisorio = await entrar(email);
    const troca = await req("POST", "/api/auth/senha", {
      cookie: provisorio,
      corpo: { senhaAtual: SENHA_TESTE, novaSenha: "Ataque2026x" },
    });
    expect(troca.status).toBe(200);
    const cookie = (troca.headers.get("set-cookie") ?? "").split(";")[0];
    return { id: criado.corpo.id as number, email, cookie };
  }

  // -------------------------------------------------------------------------
  describe("1. sessão", () => {
    it("token assinado com outra chave não entra", async () => {
      const falso = jwt.sign({ sub: "1", sv: "x" }, "chave-de-quem-nao-devia-ter-0000000000000000");
      expect((await req("GET", "/api/revisoes", { cookie: cookieDe(falso) })).status).toBe(401);
    });

    it('token "alg: none" (sem assinatura) não entra', async () => {
      const cab = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
      const corpo = Buffer.from(JSON.stringify({ sub: "1", sv: "x" })).toString("base64url");
      expect((await req("GET", "/api/revisoes", { cookie: cookieDe(`${cab}.${corpo}.`) })).status).toBe(401);
    });

    it("mesmo com a chave certa, sem a impressão da senha atual não entra (não dá para trocar o id)", async () => {
      const forjado = jwt.sign({ sub: "1", sv: "impressao-errada" }, config.jwtSecret, { algorithm: "HS256" });
      expect((await req("GET", "/api/auth/eu", { cookie: cookieDe(forjado) })).status).toBe(401);
    });

    it("token velho para de valer quando a senha muda ou o usuário é desativado", async () => {
      const u = await usuarioDescartavel("sessao");
      expect((await req("GET", "/api/revisoes", { cookie: u.cookie })).status).toBe(200);

      // Admin redefine a senha: a sessão antiga cai
      const redef = await req("POST", `/api/usuarios/${u.id}/senha`, {
        cookie: sessao.admin,
        corpo: { senhaProvisoria: "Nova2026abc" },
      });
      expect(redef.status).toBe(204);
      expect((await req("GET", "/api/revisoes", { cookie: u.cookie })).status).toBe(401);

      // Entra de novo e é desativado: a sessão cai na hora
      const novo = await entrar(u.email, "Nova2026abc");
      await req("PATCH", `/api/usuarios/${u.id}`, { cookie: sessao.admin, corpo: { ativo: false } });
      expect((await req("GET", "/api/auth/eu", { cookie: novo })).status).toBe(401);
    });

    it("com senha provisória, só dá para trocar a senha (o resto responde 403)", async () => {
      const email = `ataque.provisoria.${Date.now()}@exemplo.local`;
      await req("POST", "/api/usuarios", {
        cookie: sessao.admin,
        corpo: { nome: "Teste Provisoria", email, perfil: "GESTOR", senhaProvisoria: SENHA_TESTE },
      });
      const provisorio = await entrar(email);
      const r = await req("GET", "/api/revisoes", { cookie: provisorio });
      expect(r.status).toBe(403);
      expect(r.corpo.detalhes.codigo).toBe("TROCAR_SENHA");
    });
  });

  // -------------------------------------------------------------------------
  describe("2. força bruta no login", () => {
    it("5 erros bloqueiam o e-mail, mesmo trocando maiúsculas, e a senha certa não passa durante o bloqueio", async () => {
      zerarLimites();
      const variacoes = [U.gestor, U.gestor.toUpperCase(), ` ${U.gestor} `, "Gestor@Exemplo.Local", U.gestor];
      for (const email of variacoes) {
        const r = await req("POST", "/api/auth/login", { corpo: { email, senha: "chute-errado-1" } });
        expect(r.status).toBe(401);
      }
      const certo = await req("POST", "/api/auth/login", { corpo: { email: U.gestor, senha: SENHA_TESTE } });
      expect(certo.status).toBe(429);
      zerarLimites();
    });
  });

  // -------------------------------------------------------------------------
  describe("3. escalada de privilégio", () => {
    it("operadora não cria usuário, não muda o próprio perfil e não redefine senhas", async () => {
      const eu = (await req("GET", "/api/auth/eu", { cookie: sessao.operadoraA })).corpo;
      const tentativas = [
        req("POST", "/api/usuarios", {
          cookie: sessao.operadoraA,
          corpo: { nome: "Invasor", email: "invasor@exemplo.local", perfil: "ADMIN", senhaProvisoria: "Invasor2026" },
        }),
        req("PATCH", `/api/usuarios/${eu.id}`, { cookie: sessao.operadoraA, corpo: { perfil: "ADMIN" } }),
        req("POST", `/api/usuarios/1/senha`, { cookie: sessao.operadoraA, corpo: { senhaProvisoria: "Invasor2026" } }),
      ];
      for (const r of await Promise.all(tentativas)) expect(r.status).toBe(403);
    });

    it("campos extras no corpo são ignorados (não dá para gravar senhaHash, id ou ativo na criação)", async () => {
      const email = `ataque.extras.${Date.now()}@exemplo.local`;
      const r = await req("POST", "/api/usuarios", {
        cookie: sessao.admin,
        corpo: {
          nome: "Teste Extras",
          email,
          perfil: "GESTOR",
          senhaProvisoria: SENHA_TESTE,
          id: 1,
          senhaHash: "$2a$12$hashinventadohashinventadohashinventadohashinventa",
          trocarSenha: false,
        },
      });
      expect(r.status).toBe(201);
      expect(r.corpo.id).not.toBe(1);
      expect(r.corpo).not.toHaveProperty("senhaHash");
      // A senha provisória continua valendo e exige troca no primeiro acesso
      const provisorio = await entrar(email);
      expect((await req("GET", "/api/revisoes", { cookie: provisorio })).status).toBe(403);
    });

    it('"__proto__" no corpo não vira Admin nem quebra a API', async () => {
      const r = await fetch(`${await baseDaApi()}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: `{"email":"${U.operadoraA}","senha":"${SENHA_TESTE}","__proto__":{"perfil":"ADMIN"},"constructor":{"prototype":{"perfil":"ADMIN"}}}`,
      });
      expect(r.status).toBe(200);
      expect((await r.json()).perfil).toBe("OPERADORA");
      expect(({} as Record<string, unknown>).perfil).toBeUndefined();
    });
  });

  // -------------------------------------------------------------------------
  describe("4. dados de outra operadora", () => {
    it("relatório e evolução: o filtro ?operador= de outra pessoa é ignorado", async () => {
      const a = (await req("GET", "/api/auth/eu", { cookie: sessao.operadoraA })).corpo;
      const b = (await req("GET", "/api/auth/eu", { cookie: sessao.operadoraB })).corpo;
      const rel = await req("GET", `/api/relatorios/producao?operador=${b.id}`, { cookie: sessao.operadoraA });
      expect(rel.status).toBe(200);
      for (const linha of rel.corpo.porOperadora) expect(linha.operadora.id).toBe(a.id);
      const evo = await req("GET", `/api/relatorios/evolucao?operador=${b.id}`, { cookie: sessao.operadoraA });
      expect(evo.status).toBe(200);
      expect(JSON.stringify(evo.corpo)).not.toContain(`"id":${b.id},`);
    });

    it("não conclui nem exporta revisão de outra operadora", async () => {
      const a = (await req("GET", "/api/auth/eu", { cookie: sessao.operadoraA })).corpo;
      const todas = await req<{ itens: ItemFila[] }>("GET", "/api/revisoes?porPagina=100", { cookie: sessao.admin });
      const deOutra = todas.corpo.itens.find((r) => r.operador && r.operador.id !== a.id)!;
      const concluir = await req("PATCH", `/api/revisoes/${deOutra.id}/concluir`, {
        cookie: sessao.operadoraA,
        corpo: { versao: deOutra.versao, data: "2026-11-10" },
      });
      expect([400, 404]).toContain(concluir.status);
      expect(concluir.status).not.toBe(200);

      const csv = await req("GET", `/api/revisoes/exportar?operador=${deOutra.operador!.id}`, {
        cookie: sessao.operadoraA,
      });
      expect(csv.status).toBe(200);
      // Só a carteira dela: nenhuma linha com o nome da outra operadora
      const outra = (await req("GET", "/api/operadoras", { cookie: sessao.admin })).corpo.find(
        (o: { id: number }) => o.id === deOutra.operador!.id,
      );
      expect(csv.corpo).not.toContain(outra.nome);
    });

    it("ids estranhos na URL dão 400, não erro interno", async () => {
      for (const id of ["-1", "0", "1e9999", "abc", "1;DROP TABLE clientes", "%00"]) {
        const r = await req("GET", `/api/revisoes/${encodeURIComponent(id)}`, { cookie: sessao.admin });
        expect([400, 404]).toContain(r.status);
      }
    });
  });

  // -------------------------------------------------------------------------
  describe("5. injeção e corpos estranhos", () => {
    it("busca com SQL injection não traz nada a mais e não quebra", async () => {
      const normal = await req("GET", "/api/revisoes?porPagina=100", { cookie: sessao.admin });
      for (const busca of ["' OR 1=1 --", "%' OR '1'='1", "\\'; DROP TABLE clientes; --", "%", "_"]) {
        const r = await req("GET", `/api/revisoes?busca=${encodeURIComponent(busca)}&porPagina=100`, {
          cookie: sessao.admin,
        });
        expect(r.status).toBe(200);
        expect(r.corpo.total).toBeLessThanOrEqual(normal.corpo.total);
        if (busca.includes("OR")) expect(r.corpo.total).toBe(0);
      }
    });

    it("nome do arquivo do Excel não aceita aspas nem quebra de linha vindas do filtro", async () => {
      const r = await req("GET", `/api/relatorios/producao/exportar?unidade=${encodeURIComponent('A"B\\x')}`, {
        cookie: sessao.gestor,
      });
      expect(r.status).toBe(200);
      const disp = r.headers.get("content-disposition") ?? "";
      expect(disp).toMatch(/^attachment; filename="[\w.-]+"$/);
    });

    it("corpo maior que 100 kB dá 413; JSON quebrado dá 400 — sem detalhes internos", async () => {
      const grande = await req("POST", "/api/auth/login", { corpo: { email: U.admin, senha: "x".repeat(200_000) } });
      expect(grande.status).toBe(413);
      const quebrado = await fetch(`${await baseDaApi()}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: '{"email": "a@b.c", "senha": ',
      });
      expect(quebrado.status).toBe(400);
      const texto = await quebrado.text();
      expect(texto).not.toMatch(/at \w+ \(|node_modules|SyntaxError|stack/i);
    });
  });

  // -------------------------------------------------------------------------
  describe("6. cabeçalhos de segurança", () => {
    it("CSP, nosniff, anti-iframe e sem X-Powered-By", async () => {
      const r = await req("GET", "/api/health");
      const h = r.headers;
      expect(h.get("content-security-policy")).toContain("default-src 'self'");
      expect(h.get("content-security-policy")).toContain("frame-ancestors 'none'");
      expect(h.get("x-content-type-options")).toBe("nosniff");
      expect(h.get("x-powered-by")).toBeNull();
      expect(h.get("strict-transport-security")).toContain("max-age=");
    });

    it("CORS não libera origem estranha", async () => {
      const r = await fetch(`${await baseDaApi()}/api/auth/eu`, {
        headers: { origin: "https://site-malicioso.exemplo" },
      });
      expect(r.headers.get("access-control-allow-origin")).not.toBe("https://site-malicioso.exemplo");
      expect(r.headers.get("access-control-allow-origin")).not.toBe("*");
    });
  });

  // -------------------------------------------------------------------------
  describe("7. upload malicioso", () => {
    it("executável com nome de planilha é recusado com 400 (sem erro interno)", async () => {
      const exe = Buffer.concat([Buffer.from("MZ"), Buffer.alloc(2000, 0x90)]);
      const r = await enviarArquivos("/api/importacoes/previa", sessao.gestor, {
        revisoes: { nome: "lista.xlsx", conteudo: exe },
      });
      expect(r.status).toBe(400);
    });

    it("muitos campos de texto no formulário são recusados", async () => {
      const campos: Record<string, string> = {};
      for (let i = 0; i < 50; i++) campos[`campo${i}`] = "x".repeat(100);
      const r = await enviarArquivos(
        "/api/importacoes/previa",
        sessao.gestor,
        { revisoes: { nome: "lista.csv", conteudo: Buffer.from("a;b\n1;2\n") } },
        campos,
      );
      expect(r.status).toBe(400);
    });
  });
});

/** Endereço da API de teste (o mesmo que req() usa), descoberto pelo /health. */
async function baseDaApi(): Promise<string> {
  const { baseAtual } = await import("../teste/cliente.js");
  return baseAtual();
}
