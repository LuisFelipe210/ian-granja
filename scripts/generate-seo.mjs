// Roda depois do `vite build` e do `vite build --ssr src/entry-server.tsx --outDir dist-ssr`.
// Para cada rota de src/data/seo.json, grava dist/<rota>/index.html com:
//   - título, descrição, canonical e Open Graph daquela página;
//   - os dados estruturados (JSON-LD) da página;
//   - o conteúdo da página já renderizado dentro de <div id="root">.
// Assim buscadores, robôs de IA e prévias de link (WhatsApp, Instagram) leem tudo sem executar JavaScript.
// Também gera dist/404.html (servido pela Vercel com status 404), a casca vazia do sistema interno e o sitemap.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = resolve(root, "dist");
const seo = JSON.parse(readFileSync(join(root, "src/data/seo.json"), "utf8"));
const template = readFileSync(join(dist, "index.html"), "utf8");
const { renderizar, jsonLdDaPagina } = await import(pathToFileURL(join(root, "dist-ssr/entry-server.js")).href);

const SISTEMA = "/ferramentas/calculadora-revisional";

const escapeHtml = (text) =>
    text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&#39;");

const escapeXml = (text) =>
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** JSON dentro de <script>: "<" escapado para nenhum texto fechar a tag. */
const jsonNoScript = (dados) => JSON.stringify(dados).replace(/</g, "\\u003c");

/** Troca um trecho do HTML usando função (imune a sequências `$` como `R$`) e falha se não existir. */
const replaceOnce = (html, pattern, replacer, label) => {
    if (!pattern.test(html)) {
        throw new Error(`generate-seo: não encontrei ${label} em dist/index.html`);
    }
    return html.replace(pattern, replacer);
};

const attr = (selector, attribute) => new RegExp(`(<(?:meta|link) ${selector} ${attribute}=")[^"]*(")`);

const ROOT_VAZIO = /<div id="root"><\/div>/;

/** Cabeçalho da página: título, descrição, robots, canonical (ou nenhum) e Open Graph. */
const cabecalho = (html, { url, title, description, robots, canonical }) => {
    const t = escapeHtml(title);
    const d = escapeHtml(description);
    const u = escapeHtml(url);
    html = replaceOnce(html, /<title>[\s\S]*?<\/title>/, () => `<title>${t}</title>`, "<title>");
    html = replaceOnce(html, attr('name="description"', "content"), (_m, a, b) => `${a}${d}${b}`, "meta description");
    html = replaceOnce(html, attr('name="robots"', "content"), (_m, a, b) => `${a}${robots}${b}`, "meta robots");
    html = canonical
        ? replaceOnce(html, attr('rel="canonical"', "href"), (_m, a, b) => `${a}${u}${b}`, "link canonical")
        : replaceOnce(html, /\s*<link rel="canonical"[^>]*>/, () => "", "link canonical");
    html = replaceOnce(html, attr('property="og:title"', "content"), (_m, a, b) => `${a}${t}${b}`, "og:title");
    html = replaceOnce(html, attr('property="og:description"', "content"), (_m, a, b) => `${a}${d}${b}`, "og:description");
    html = replaceOnce(html, attr('property="og:url"', "content"), (_m, a, b) => `${a}${u}${b}`, "og:url");
    html = replaceOnce(html, attr('name="twitter:title"', "content"), (_m, a, b) => `${a}${t}${b}`, "twitter:title");
    html = replaceOnce(html, attr('name="twitter:description"', "content"), (_m, a, b) => `${a}${d}${b}`, "twitter:description");
    return html;
};

const gravar = (caminho, html) => {
    const file = caminho === "/" ? join(dist, "index.html") : resolve(dist, `.${caminho}`, "index.html");
    if (file !== join(dist, "index.html") && !file.startsWith(dist + sep)) {
        throw new Error(`generate-seo: caminho fora de dist/: ${caminho}`);
    }
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html);
};

const paths = Object.keys(seo.pages);

// 1) Páginas públicas: cabeçalho, JSON-LD e conteúdo renderizado.
for (const path of paths) {
    const page = seo.pages[path];
    let html = cabecalho(template, {
        url: `${seo.siteUrl}${path === "/" ? "/" : path}`,
        title: page.title,
        description: page.description,
        robots: "index, follow",
        canonical: true,
    });
    const blocos = jsonLdDaPagina(path)
        .map(({ id, dados }) => `    <script type="application/ld+json" id="${id}">${jsonNoScript(dados)}</script>\n`)
        .join("");
    if (blocos) html = replaceOnce(html, /<\/head>/, () => `${blocos}</head>`, "</head>");
    const conteudo = await renderizar(path);
    html = replaceOnce(html, ROOT_VAZIO, () => `<div id="root">${conteudo}</div>`, '<div id="root">');
    gravar(path, html);
}

// 2) 404: a Vercel serve dist/404.html com status 404 para qualquer endereço sem arquivo.
{
    let html = cabecalho(template, {
        url: `${seo.siteUrl}/404`,
        title: `Página não encontrada | ${seo.siteName}`,
        description: "A página que você procurou não existe ou foi movida.",
        robots: "noindex, follow",
        canonical: false,
    });
    const conteudo = await renderizar("/404-pagina-nao-encontrada");
    html = replaceOnce(html, ROOT_VAZIO, () => `<div id="root">${conteudo}</div>`, '<div id="root">');
    writeFileSync(join(dist, "404.html"), html);
}

// 3) Sistema interno: casca vazia (montada no navegador), fora do Google. O vercel.json manda as sub-rotas para cá.
gravar(
    SISTEMA,
    cabecalho(template, {
        url: `${seo.siteUrl}${SISTEMA}`,
        title: "Sistema | Calculadora revisional",
        description: "Ferramenta interna.",
        robots: "noindex, nofollow",
        canonical: false,
    }),
);

// 4) Sitemap: lastmod é a data da última mudança real de cada página (campo "updated" do seo.json).
const today = new Date().toISOString().slice(0, 10);
const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...paths.map(
        (path) =>
            `  <url><loc>${escapeXml(`${seo.siteUrl}${path === "/" ? "/" : path}`)}</loc><lastmod>${seo.pages[path].updated ?? today}</lastmod></url>`,
    ),
    "</urlset>",
    "",
].join("\n");

writeFileSync(join(dist, "sitemap.xml"), sitemap);

console.log(`generate-seo: ${paths.length} páginas, 404.html, casca do sistema e sitemap.xml gravados em dist/`);
