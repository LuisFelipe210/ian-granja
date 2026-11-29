import { useEffect, type RefObject } from "react";

const SELETOR_FOCAVEL =
    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/**
 * Foco de um modal aberto: leva o foco para `focoInicial` ao abrir, prende o Tab dentro de `painel`
 * enquanto estiver aberto e devolve o foco a quem estava com ele antes (o botão que abriu o modal).
 */
export function useFocoModal(
    aberto: boolean,
    painel: RefObject<HTMLElement | null>,
    focoInicial: RefObject<HTMLElement | null>,
): void {
    useEffect(() => {
        if (!aberto || typeof document === "undefined") return;
        const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const t = setTimeout(() => focoInicial.current?.focus(), 30);

        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "Tab" || !painel.current) return;
            const focaveis = Array.from(painel.current.querySelectorAll<HTMLElement>(SELETOR_FOCAVEL));
            if (focaveis.length === 0) {
                e.preventDefault();
                return;
            }
            const primeiro = focaveis[0];
            const ultimo = focaveis[focaveis.length - 1];
            const ativo = document.activeElement;
            const fora = !painel.current.contains(ativo);
            if (e.shiftKey && (ativo === primeiro || fora)) {
                e.preventDefault();
                ultimo.focus();
            } else if (!e.shiftKey && (ativo === ultimo || fora)) {
                e.preventDefault();
                primeiro.focus();
            }
        };
        document.addEventListener("keydown", onKey);

        return () => {
            clearTimeout(t);
            document.removeEventListener("keydown", onKey);
            // Quem abriu o modal pode ter saído da tela (ex.: depois de excluir, a página muda).
            if (anterior?.isConnected) anterior.focus();
        };
        // Os refs são estáveis; o efeito depende só de abrir/fechar.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [aberto]);
}
