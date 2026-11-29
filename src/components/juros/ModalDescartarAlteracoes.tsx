import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle } from "lucide-react";
import { useTravarRolagem } from "@/lib/use-travar-rolagem";
import { useFocoModal } from "@/lib/use-foco-modal";

/** Pergunta antes de sair de uma tela com alterações não salvas (mesmo visual do modal de exclusão). */
export function ModalDescartarAlteracoes({
    aberto,
    onSair,
    onContinuar,
}: {
    aberto: boolean;
    onSair: () => void;
    onContinuar: () => void;
}) {
    useTravarRolagem(aberto);
    const idTitulo = useId();
    const idDescricao = useId();
    const painelRef = useRef<HTMLDivElement>(null);
    const continuarRef = useRef<HTMLButtonElement>(null);
    useFocoModal(aberto, painelRef, continuarRef);

    useEffect(() => {
        if (!aberto) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onContinuar();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [aberto, onContinuar]);

    if (!aberto) return null;

    return createPortal(
        <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={idTitulo}
            aria-describedby={idDescricao}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4"
        >
            <div aria-hidden onClick={onContinuar} className="fixed inset-0 bg-ink-deep/55" />
            <div ref={painelRef} className="relative z-10 w-full max-w-md border border-ink/20 bg-card shadow-2xl">
                <div className="border-b border-ink/10 px-5 py-4">
                    <h2 id={idTitulo} className="flex items-center gap-2 text-base font-semibold text-ink">
                        <AlertTriangle aria-hidden className="size-5 shrink-0 text-gold-deep" />
                        Sair sem salvar?
                    </h2>
                </div>
                <p id={idDescricao} className="px-5 py-4 text-sm text-ink">
                    Há alterações no cadastro que ainda não foram salvas. Se sair agora, elas serão perdidas.
                </p>
                <div className="flex justify-end gap-2 border-t border-ink/10 px-5 py-3">
                    <button
                        type="button"
                        onClick={onSair}
                        className="inline-flex h-9 items-center border border-ink/25 px-3 text-xs font-semibold text-ink hover:bg-ink/5"
                    >
                        Sair sem salvar
                    </button>
                    <button
                        ref={continuarRef}
                        type="button"
                        onClick={onContinuar}
                        className="inline-flex h-9 items-center bg-gold px-4 text-xs font-semibold text-ink transition-colors duration-150 hover:bg-gold-light"
                    >
                        Continuar editando
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
}
