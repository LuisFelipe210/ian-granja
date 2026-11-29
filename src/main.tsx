import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App.tsx";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/literata/opsz.css";
import "./index.css";

const raiz = document.getElementById("root")!;
// Páginas públicas chegam com o HTML pronto (gerado no build): o React só "hidrata".
// O sistema interno chega vazio e é montado do zero.
if (raiz.hasChildNodes()) {
    hydrateRoot(raiz, <App />);
} else {
    createRoot(raiz).render(<App />);
}
