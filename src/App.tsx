import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Moldura, Raiz } from "./Rotas";

const router = createBrowserRouter([{ path: "*", element: <Raiz /> }]);

const App = () => (
    <Moldura>
        <RouterProvider router={router} />
    </Moldura>
);

export default App;
