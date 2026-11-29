import { lazy, Suspense, type ReactNode } from "react";
import { Routes, Route } from "react-router-dom";
import { MotionConfig } from "motion/react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import Index from "./pages/Index";
import { ScrollToTop } from "@/components/ScrollToTop";
import { WhatsAppFloat } from "@/components/WhatsAppFloat";
import { SeoManager } from "@/components/SeoManager";

const Sobre = lazy(() => import("./pages/Sobre"));
const Atuacao = lazy(() => import("./pages/Atuacao"));
const AtuacaoDetalhes = lazy(() => import("./pages/AtuacaoDetalhes"));
const FAQ = lazy(() => import("./pages/FAQ"));
const Contato = lazy(() => import("./pages/Contato"));
const Privacidade = lazy(() => import("./pages/Privacidade"));
const NotFound = lazy(() => import("./pages/NotFound"));
const CalculadoraJuros = lazy(() => import("./pages/CalculadoraJuros"));
const CalculadoraAdvogado = lazy(() => import("./pages/CalculadoraAdvogado"));

/**
 * Conteúdo do site. Fica dentro de um data router para que as telas possam usar useBlocker.
 * Rota única `{ path: "*", element: <Raiz /> }`, a mesma no navegador (App.tsx) e no build (entry-server.tsx).
 */
export const Raiz = () => (
    <>
        <ScrollToTop />
        <SeoManager />
        <Suspense fallback={<div className="min-h-screen bg-ink" />}>
            <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/sobre" element={<Sobre />} />
                <Route path="/atuacao" element={<Atuacao />} />
                <Route path="/atuacao/:slug" element={<AtuacaoDetalhes />} />
                <Route path="/faq" element={<FAQ />} />
                <Route path="/contato" element={<Contato />} />
                <Route path="/privacidade" element={<Privacidade />} />
                <Route path="/calculadora-juros-abusivos" element={<CalculadoraJuros />} />
                {/* Uso interno do advogado: fora do menu e do sitemap, com noindex e sub-rotas próprias. */}
                <Route path="/ferramentas/calculadora-revisional/*" element={<CalculadoraAdvogado />} />
                <Route path="*" element={<NotFound />} />
            </Routes>
        </Suspense>
        <WhatsAppFloat />
    </>
);

/**
 * O que envolve o roteador. Precisa ser igual no navegador e no build, senão a hidratação não bate
 * com o HTML gerado.
 */
export const Moldura = ({ children }: { children: ReactNode }) => (
    <MotionConfig reducedMotion="user">
        <Sonner />
        {children}
    </MotionConfig>
);
