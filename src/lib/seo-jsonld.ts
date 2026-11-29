import seo from "@/data/seo.json";
import { practiceAreas } from "@/data/practiceAreas";

/** Dados estruturados (JSON-LD) próprios de cada página, além do LegalService do index.html. */
export interface BlocoJsonLd {
    id: string;
    dados: Record<string, unknown>;
}

/** O título da página no seo.json sem o " | Ian Granja" do fim, para usar como <h1>. */
export function tituloSeo(caminho: string): string | undefined {
    const pagina = (seo.pages as Record<string, { title: string }>)[caminho];
    return pagina?.title.split(" | ")[0];
}

/** IDs dos <script> gerenciados aqui: o SeoManager troca todos a cada mudança de rota. */
export const IDS_JSONLD_PAGINA = ["ld-breadcrumb", "ld-servico"] as const;

export function jsonLdDaPagina(caminho: string): BlocoJsonLd[] {
    const area = practiceAreas.find((item) => `/atuacao/${item.slug}` === caminho);
    if (!area) return [];
    const url = `${seo.siteUrl}${caminho}`;

    return [
        {
            id: "ld-breadcrumb",
            dados: {
                "@context": "https://schema.org",
                "@type": "BreadcrumbList",
                itemListElement: [
                    { "@type": "ListItem", position: 1, name: "Início", item: `${seo.siteUrl}/` },
                    { "@type": "ListItem", position: 2, name: "Áreas de atuação", item: `${seo.siteUrl}/atuacao` },
                    { "@type": "ListItem", position: 3, name: area.title, item: url },
                ],
            },
        },
        {
            id: "ld-servico",
            dados: {
                "@context": "https://schema.org",
                "@type": "Service",
                name: `${area.title} em Petrolina-PE`,
                serviceType: area.title,
                description: area.description,
                url,
                provider: { "@id": `${seo.siteUrl}/#escritorio` },
                areaServed: { "@type": "City", name: "Petrolina" },
            },
        },
    ];
}
