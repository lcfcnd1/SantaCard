import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { LetterExperience } from "../templates/carta-completa/LetterExperience";
import { readJson, type LetterPayload } from "../lib/client";

export function PreviewPage() {
  const { token = "" } = useParams();
  const [letter, setLetter] = useState<LetterPayload | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = "Vista previa · Carta de Papá Noel";
    fetch(`/api/preview/${token}`)
      .then((response) => readJson<LetterPayload>(response))
      .then(setLetter)
      .catch((cause: Error) => setError(cause.message));
  }, [token]);

  async function pay() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ previewToken: token }),
      });
      const data = await readJson<{ initPoint?: string; viewPath?: string }>(response);
      window.location.assign(data.initPoint || data.viewPath || "/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo iniciar el pago.");
      setBusy(false);
    }
  }

  if (error && !letter) {
    return <section className="sheet"><h1>No está la vista previa</h1><p className="error">{error}</p></section>;
  }
  if (!letter) return <section className="sheet"><h1>Abriendo la vista previa…</h1></section>;

  return (
    <>
      <div className="page-intro">
        <h1>Vista previa</h1>
        <p>Esta versión lleva marca de agua. El link para compartir llega cuando Mercado Pago acredita los {letter.priceLabel}.</p>
        {letter.status === "paid" ? (
          <p className="note">Este encargo ya está pago. El link limpio llegó al email y también está en Mis encargos.</p>
        ) : (
          <button type="button" onClick={() => void pay()} disabled={busy}>
            {busy ? "Yendo a Mercado Pago…" : `Pagar ${letter.priceLabel}`}
          </button>
        )}
        {error ? <p className="error">{error}</p> : null}
      </div>
      <div style={{ marginBottom: "2rem" }}>
        <LetterExperience data={letter} allowDownload={false} />
      </div>
    </>
  );
}
