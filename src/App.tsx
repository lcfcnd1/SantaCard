import { useEffect, useState } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { AccountPage } from "./pages/AccountPage";
import { LetterPage } from "./pages/LetterPage";
import { OrderPage } from "./pages/OrderPage";
import { PreviewPage } from "./pages/PreviewPage";
import { ReturnPage } from "./pages/ReturnPage";

export function App() {
  return (
    <>
      <header className="topbar">
        <a href="/">Carta de Papá Noel</a>
        <Link to="/cuenta">Mis encargos</Link>
      </header>
      <Routes>
        <Route path="/encargar" element={<OrderPage />} />
        <Route path="/vista-previa/:token" element={<PreviewPage />} />
        <Route path="/carta/:token" element={<LetterPage />} />
        <Route path="/cuenta" element={<AccountPage />} />
        <Route path="/pago/retorno" element={<ReturnPage />} />
        <Route path="*" element={<Missing />} />
      </Routes>
    </>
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
