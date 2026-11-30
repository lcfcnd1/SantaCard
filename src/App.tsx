import { useEffect, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { AccountPage } from "./pages/AccountPage";
import { LetterPage } from "./pages/LetterPage";
import { OrderPage } from "./pages/OrderPage";
import { PreviewPage } from "./pages/PreviewPage";
import { ReturnPage } from "./pages/ReturnPage";

export function App() {
  return (
    <>
      <Routes>
        <Route path="/encargar" element={<OrderPage />} />
        <Route path="/vista-previa/:token" element={<PreviewPage />} />
        <Route path="/carta/:token" element={<LetterPage />} />
        <Route path="/cuenta" element={<AccountPage />} />
        <Route path="/pago/retorno" element={<ReturnPage />} />
        <Route path="*" element={<Missing />} />
      </Routes>
      <Dock />
    </>
  );
}

function Dock() {
  const { pathname } = useLocation();
  const onAccount = pathname === "/cuenta" || pathname.startsWith("/cuenta/");
  const onOrder = pathname === "/encargar" || pathname.startsWith("/encargar/");
  return (
    <nav className="dock" aria-label="Acciones">
      <a className="dock-link" href="/">Inicio</a>
      {onAccount ? null : <a className="dock-link" href="/cuenta">Mis encargos</a>}
      {onOrder ? null : <a className="button dock-button" href="/encargar">Encargar</a>}
    </nav>
  );
}

function Missing() {
  const [path] = useState(() => window.location.pathname);
  useEffect(() => {
    document.title = "Carta de Papá Noel";
  }, []);
  return (
    <section className="sheet">
      <h1>No encontramos esa página</h1>
      <p className="help">{path}</p>
      <a className="button" href="/">Volver al inicio</a>
    </section>
  );
}
