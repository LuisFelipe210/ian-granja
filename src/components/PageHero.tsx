import { Fragment, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

const EASE = [0.16, 1, 0.3, 1] as const;

interface RiseProps {
    children: ReactNode;
    /** Atraso em segundos. */
    delay?: number;
    className?: string;
}

/** Uma linha de título que sobe de trás de uma máscara ao carregar. */
export const Rise = ({ children, delay = 0, className }: RiseProps) => {
    const reduce = useReducedMotion();

    return (
        <span className={cn("-mx-[0.2em] -mb-[0.12em] block overflow-hidden px-[0.2em] pb-[0.12em]", className)}>
            <motion.span
                className="block"
                initial={reduce ? false : { y: "108%" }}
                animate={{ y: 0 }}
                transition={{ duration: 0.95, ease: EASE, delay }}
            >
                {children}
            </motion.span>
        </span>
    );
};

interface PageHeroProps {
    /** Linhas do título; cada uma sobe em sequência. */
    title: ReactNode[];
    lead?: string;
    /** Conteúdo acima do título, como a trilha de navegação. */
    before?: ReactNode;
    /** Coluna à direita, como uma folha ou o retrato. */
    aside?: ReactNode;
    /** Ilustração decorativa numa coluna estreita à direita; some em telas pequenas. */
    art?: ReactNode;
    /** Troca o tamanho padrão do título, para palavras longas que não cabem na coluna. */
    titleClassName?: string;
    /**
     * Título da página para buscadores (ex.: "Advogado de Direito Bancário em Petrolina-PE"). Quando vem,
     * é ele o <h1>, numa linha pequena acima, e o título grande vira texto de destaque.
     */
    h1?: string;
    children?: ReactNode;
}

/** Cabeçalho das páginas internas: mesa azul, título largo e, se houver, uma folha ao lado. */
export const PageHero = ({ title, lead, before, aside, art, titleClassName, h1, children }: PageHeroProps) => {
    const TagTitulo = h1 ? "p" : "h1";
    return (
    <section className="overflow-hidden bg-ink text-paper">
        <div
            className={cn(
                "container grid gap-x-12 gap-y-14 pb-16 pt-32 md:pb-24 md:pt-44 lg:grid-cols-12",
                art ? "lg:items-center" : "lg:items-start",
            )}
        >
            <div className={aside ? "lg:col-span-6" : art ? "lg:col-span-8" : "lg:col-span-10"}>
                {before}
                {h1 && <h1 className="mb-5 text-sm font-semibold text-gold-light">{h1}</h1>}
                <TagTitulo className={cn("display", titleClassName ?? "text-[clamp(2.5rem,5.6vw,4.75rem)]")}>
                    {title.map((line, i) => (
                        // O espaço entre as linhas não aparece (são blocos), mas evita "Perguntasfrequentes"
                        // para quem lê só o texto, como buscadores e robôs de IA.
                        <Fragment key={i}>
                            {i > 0 && " "}
                            <Rise delay={i * 0.09}>{line}</Rise>
                        </Fragment>
                    ))}
                </TagTitulo>
                {lead && <p className="mt-8 max-w-[54ch] text-lg leading-relaxed text-paper/80">{lead}</p>}
                {children}
            </div>
            {aside && <div className="lg:col-span-6">{aside}</div>}
            {art && <div className="hidden lg:col-span-4 lg:block">{art}</div>}
        </div>
    </section>
    );
};
