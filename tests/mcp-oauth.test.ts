import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { handleOAuthRequest } from "../api/oauth.ts";
import { handleMcpHttpRequest } from "../api/mcp.ts";
import { assinar, cifrar, decifrar, retornoPermitido } from "../src/lib/mcp/oauth.ts";

const SEGREDO = "segredo-oauth-teste";
const ENV = { MCP_OAUTH_SECRET: SEGREDO, VITE_SUPABASE_URL: "https://db.test", VITE_SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" };
const RETORNO = "https://claude.ai/api/mcp/auth_callback";

function resposta() {
    const r = { code: 0, body: undefined as unknown, headers: {} as Record<string, string> };
    const api = {
        status(c: number) {
            r.code = c;
            return api;
        },
        setHeader(k: string, v: string) {
            r.headers[k] = v;
        },
        json(b: unknown) {
            r.body = b;
            return b;
        },
        send(b: string) {
            r.body = b;
            return b;
        },
        end() {
            return undefined;
        },
    };
    return { r, api };
}

/**
 * Supabase simulado: senha certa = "senha-certa"; autorizados = lista (mutável).
 * Como o real, gira o refresh token: cada um vale uma vez só.
 */
function supabase(autorizados = ["contato@iangranja.adv.br"]) {
    const renovacoes = new Map<string, string>();
    let n = 0;
    const sessao = (email: string) => {
        const refresh = `rt-${++n}`;
        renovacoes.set(refresh, email);
        return Response.json({ access_token: `tok-${email}`, refresh_token: refresh, expires_in: 3600, user: { id: "user-1", email } });
    };
    return (async (url: unknown, init?: RequestInit) => {
        const u = String(url);
        if (u.includes("/auth/v1/token?grant_type=password")) {
            const { email, password } = JSON.parse(String(init?.body));
            if (password !== "senha-certa") return Response.json({ error: "invalid_grant" }, { status: 400 });
            return sessao(email);
        }
        if (u.includes("/auth/v1/token?grant_type=refresh_token")) {
            const { refresh_token } = JSON.parse(String(init?.body));
            const email = renovacoes.get(refresh_token);
            if (!email) return Response.json({ error: "invalid_grant" }, { status: 400 });
            renovacoes.delete(refresh_token);
            return sessao(email);
        }
        if (u.includes("/rpc/is_escritorio_autorizado")) {
            const token = String((init?.headers as Record<string, string>).Authorization).replace("Bearer tok-", "");
            return Response.json(autorizados.includes(token));
        }
        return Response.json([]);
    }) as typeof fetch;
}

async function chamar(rota: string, req: { method?: string; query?: Record<string, string>; body?: unknown }, fetchFn = supabase(), agoraS?: number) {
    const { r, api } = resposta();
    await handleOAuthRequest(
        { method: req.method ?? "GET", headers: { host: "www.iangranja.adv.br" }, query: { rota, ...(req.query ?? {}) }, body: req.body },
        api,
        { env: ENV, fetchFn, agoraS },
    );
    return r;
}

function pkce() {
    const verificador = randomBytes(32).toString("base64url");
    return { verificador, desafio: createHash("sha256").update(verificador).digest("base64url") };
}

function camposLogin(desafio: string) {
    return {
        response_type: "code",
        client_id: "ig_cliente",
        redirect_uri: RETORNO,
        code_challenge: desafio,
        code_challenge_method: "S256",
        state: "estado-123",
    };
}

async function obterCodigo(desafio: string, fetchFn = supabase()) {
    const r = await chamar("authorize", { method: "POST", body: { ...camposLogin(desafio), email: "contato@iangranja.adv.br", senha: "senha-certa" } }, fetchFn);
    assert.equal(r.code, 200, String(r.body));
    const url = /url=([^"]+)"/.exec(String(r.body))![1].replace(/&amp;/g, "&");
    const destino = new URL(url);
    assert.equal(destino.origin + destino.pathname, RETORNO);
    assert.equal(destino.searchParams.get("state"), "estado-123");
    return destino.searchParams.get("code")!;
}

describe("OAuth do conector MCP", () => {
    it("publica os metadados de descoberta", async () => {
        const prm = (await chamar("prm", {})).body as Record<string, unknown>;
        assert.equal(prm.resource, "https://www.iangranja.adv.br/api/mcp");
        assert.deepEqual(prm.authorization_servers, ["https://www.iangranja.adv.br"]);
        const asm = (await chamar("asm", {})).body as Record<string, unknown>;
        assert.equal(asm.token_endpoint, "https://www.iangranja.adv.br/api/oauth/token");
        assert.deepEqual(asm.code_challenge_methods_supported, ["S256"]);
    });

    it("registro aceita só endereços de retorno do Claude ou do computador local", async () => {
        const ok = await chamar("register", { method: "POST", body: { redirect_uris: [RETORNO], client_name: "Claude" } });
        assert.equal(ok.code, 201);
        assert.match(String((ok.body as { client_id: string }).client_id), /^ig_/);
        const ruim = await chamar("register", { method: "POST", body: { redirect_uris: ["https://evil.example/cb"] } });
        assert.equal(ruim.code, 400);
        assert.equal(retornoPermitido("http://localhost:43210/callback"), true);
        assert.equal(retornoPermitido("https://claude.ai.evil.com/api/mcp/auth_callback"), false);
        assert.equal(retornoPermitido("http://evil.com/cb"), false);
    });

    it("tela de login, senha errada e conta sem acesso", async () => {
        const { desafio } = pkce();
        const tela = await chamar("authorize", { query: camposLogin(desafio) });
        assert.equal(tela.code, 200);
        assert.match(String(tela.body), /<form method="post" action="\/api\/oauth\/authorize">/);
        assert.match(String(tela.body), /name="state" value="estado-123"/);

        const errada = await chamar("authorize", { method: "POST", body: { ...camposLogin(desafio), email: "contato@iangranja.adv.br", senha: "x" } });
        assert.equal(errada.code, 401);
        assert.match(String(errada.body), /incorretos/);

        const semAcesso = await chamar(
            "authorize",
            { method: "POST", body: { ...camposLogin(desafio), email: "outro@x.com", senha: "senha-certa" } },
            supabase([]),
        );
        assert.equal(semAcesso.code, 403);
    });

    it("recusa retorno fora da lista e login sem PKCE", async () => {
        const fora = await chamar("authorize", { query: { ...camposLogin(pkce().desafio), redirect_uri: "https://evil.example/cb" } });
        assert.equal(fora.code, 400);
        assert.doesNotMatch(String(fora.body), /evil\.example/);
        const semPkce = await chamar("authorize", { query: { ...camposLogin("curto"), code_challenge_method: "plain" } });
        assert.equal(semPkce.code, 400);
        assert.match(String(semPkce.body), /error=invalid_request/);
    });

    it("código + PKCE vira a sessão do usuário, que o conector aceita com RLS", async () => {
        const sb = supabase();
        const { verificador, desafio } = pkce();
        const codigo = await obterCodigo(desafio, sb);

        const errado = await chamar(
            "token",
            { method: "POST", body: { grant_type: "authorization_code", code: codigo, client_id: "ig_cliente", redirect_uri: RETORNO, code_verifier: pkce().verificador } },
            sb,
        );
        assert.equal(errado.code, 400);
        const outroRetorno = await chamar(
            "token",
            { method: "POST", body: { grant_type: "authorization_code", code: codigo, client_id: "ig_cliente", redirect_uri: "http://localhost:1/cb", code_verifier: verificador } },
            sb,
        );
        assert.equal(outroRetorno.code, 400);

        const ok = await chamar(
            "token",
            {
                method: "POST",
                body: `grant_type=authorization_code&code=${encodeURIComponent(codigo)}&client_id=ig_cliente&redirect_uri=${encodeURIComponent(RETORNO)}&code_verifier=${verificador}`,
            },
            sb,
        );
        assert.equal(ok.code, 200);
        const tokens = ok.body as { access_token: string; refresh_token: string; token_type: string; expires_in: number };
        assert.equal(tokens.token_type, "Bearer");
        assert.equal(tokens.access_token, "tok-contato@iangranja.adv.br", "o acesso é a sessão do próprio usuário");
        assert.equal(tokens.expires_in, 3600);
        assert.doesNotMatch(tokens.refresh_token, /rt-\d/, "o refresh token do Supabase vai cifrado");

        // O conector aceita a sessão, mesmo com MCP_AUTH_TOKEN configurado, e age com o token do usuário.
        const anterior = { ...process.env };
        process.env.MCP_AUTH_TOKEN = "outro-token-fixo";
        try {
            const { r, api } = resposta();
            await handleMcpHttpRequest(
                { method: "GET", headers: { host: "www.iangranja.adv.br", authorization: `Bearer ${tokens.access_token}` } },
                api,
                { fetchFn: sb },
            );
            assert.equal(r.code, 200);

            const negado = resposta();
            await handleMcpHttpRequest({ method: "GET", headers: { host: "www.iangranja.adv.br" } }, negado.api, { fetchFn: sb });
            assert.equal(negado.r.code, 401);
            assert.equal(
                negado.r.headers["WWW-Authenticate"],
                'Bearer resource_metadata="https://www.iangranja.adv.br/.well-known/oauth-protected-resource"',
            );

            const falso = resposta();
            await handleMcpHttpRequest(
                { method: "GET", headers: { host: "www.iangranja.adv.br", authorization: "Bearer tok-intruso@x.com" } },
                falso.api,
                { fetchFn: sb },
            );
            assert.equal(falso.r.code, 401);
        } finally {
            process.env = anterior;
        }
    });

    it("o código só vale uma vez", async () => {
        const sb = supabase();
        const { verificador, desafio } = pkce();
        const codigo = await obterCodigo(desafio, sb);
        const corpo = { grant_type: "authorization_code", code: codigo, client_id: "ig_cliente", redirect_uri: RETORNO, code_verifier: verificador };
        assert.equal((await chamar("token", { method: "POST", body: corpo }, sb)).code, 200);
        assert.equal((await chamar("token", { method: "POST", body: corpo }, sb)).code, 400, "segunda troca do mesmo código");
    });

    it("renovação gira o token, recusa o antigo e corta quem saiu da lista", async () => {
        const autorizados = ["contato@iangranja.adv.br"];
        const sb = supabase(autorizados);
        const { verificador, desafio } = pkce();
        const codigo = await obterCodigo(desafio, sb);
        const ok = await chamar(
            "token",
            { method: "POST", body: { grant_type: "authorization_code", code: codigo, client_id: "ig_cliente", redirect_uri: RETORNO, code_verifier: verificador } },
            sb,
        );
        const r1 = (ok.body as { refresh_token: string }).refresh_token;

        const renovado = await chamar("token", { method: "POST", body: { grant_type: "refresh_token", refresh_token: r1 } }, sb);
        assert.equal(renovado.code, 200);
        const r2 = (renovado.body as { refresh_token: string }).refresh_token;
        assert.notEqual(r2, r1);

        const repetido = await chamar("token", { method: "POST", body: { grant_type: "refresh_token", refresh_token: r1 } }, sb);
        assert.equal(repetido.code, 400, "token de renovação já usado");

        autorizados.length = 0;
        const semAcesso = await chamar("token", { method: "POST", body: { grant_type: "refresh_token", refresh_token: r2 } }, sb);
        assert.equal(semAcesso.code, 400, "quem saiu da lista do escritório não renova");

        const { r, api } = resposta();
        await handleMcpHttpRequest(
            { method: "GET", headers: { host: "www.iangranja.adv.br", authorization: "Bearer tok-contato@iangranja.adv.br" } },
            api,
            { fetchFn: sb },
        );
        assert.equal(r.code, 401, "e o token de acesso que ainda não venceu também para de valer");
    });

    it("recusa token de renovação do formato antigo (sem sessão do Supabase)", async () => {
        const antigo = assinar(
            { t: "renovacao", exp: Math.floor(Date.now() / 1000) + 3600, email: "contato@iangranja.adv.br", sub: "user-1", cid: "ig_cliente" },
            SEGREDO,
        );
        const r = await chamar("token", { method: "POST", body: { grant_type: "refresh_token", refresh_token: antigo } });
        assert.equal(r.code, 400);
    });

    it("cifra do refresh token: ida e volta, e recusa segredo ou dado adulterado", () => {
        const c = cifrar("rt-segredo", SEGREDO);
        assert.equal(decifrar(c, SEGREDO), "rt-segredo");
        assert.equal(decifrar(c, "outro-segredo"), null);
        assert.equal(decifrar(c.slice(0, -2) + (c.endsWith("A") ? "BB" : "AA"), SEGREDO), null);
        assert.equal(decifrar(undefined, SEGREDO), null);
    });

    it("código expira em 5 minutos", async () => {
        const sb = supabase();
        const { verificador, desafio } = pkce();
        const codigo = await obterCodigo(desafio, sb);
        const tarde = await chamar(
            "token",
            { method: "POST", body: { grant_type: "authorization_code", code: codigo, client_id: "ig_cliente", redirect_uri: RETORNO, code_verifier: verificador } },
            sb,
            Math.floor(Date.now() / 1000) + 6 * 60,
        );
        assert.equal(tarde.code, 400);
    });
});
