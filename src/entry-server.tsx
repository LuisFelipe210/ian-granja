// Entrada usada só no build (vite build --ssr). Gera o HTML de cada página pública para que buscadores
// e robôs de IA, que não executam JavaScript, leiam o conteúdo. O navegador hidrata esse HTML (main.tsx).
import { PassThrough } from "node:stream";
import { renderToPipeableStream } from "react-dom/server";
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from "react-router-dom/server";
import { Moldura, Raiz } from "./Rotas";

export { jsonLdDaPagina } from "./lib/seo-jsonld";

const handler = createStaticHandler([{ path: "*", element: <Raiz /> }]);

export async function renderizar(caminho: string): Promise<string> {
    const contexto = await handler.query(new Request(`https://www.iangranja.adv.br${caminho}`));
    if (contexto instanceof Response) throw new Error(`entry-server: ${caminho} respondeu com redirecionamento.`);
    const router = createStaticRouter(handler.dataRoutes, contexto);

    return new Promise((resolve, reject) => {
        let html = "";
        const saida = new PassThrough();
        saida.on("data", (parte: Buffer) => (html += parte.toString("utf8")));
        saida.on("end", () => resolve(html));
        const { pipe } = renderToPipeableStream(
            <Moldura>
                <StaticRouterProvider router={router} context={contexto} hydrate={false} />
            </Moldura>,
            {
                // Espera as páginas carregadas sob demanda (lazy) antes de devolver o HTML completo.
                onAllReady: () => pipe(saida),
                onShellError: reject,
                onError: (erro) => reject(erro),
            },
        );
    });
}
