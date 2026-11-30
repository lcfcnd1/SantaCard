import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { LetterExperience } from "../templates/carta-completa/LetterExperience";
import { fetchSiteConfig, readJson, type LetterPayload } from "../lib/client";
import { track } from "../lib/track";

export function PreviewPage() {
  const { token = "" } = useParams();
  const [letter, setLetter] = useState<LetterPayload | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [livePrice, setLivePrice] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Vista previa · Carta de Papá Noel";
    fetchSiteConfig()
      .then((config) => setLivePrice(config.priceLabel))
      .catch(() => undefined);
    fetch(`/api/preview/${token}`)
      .then((response) => readJson<LetterPayload>(response))
      .then((data) => {
        setLetter(data);
        track("preview_view", data.orderId);
      })
      .catch((cause: Error) => setError(cause.message));
  }, [token]);

  async function pay() {
    setBusy(true);
    setError("");
    track("checkout_click", letter?.orderId);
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

  const priceLabel = livePrice ?? letter.priceLabel;

  return (
    <>
      <div className="page-intro">
        <h1>Vista previa</h1>
        <p>Esta versión lleva marca de agua. Al acreditarse el pago de {priceLabel ?? "…"}, el link listo aparece en pantalla para que lo guardes.</p>
        {letter.status === "paid" ? (
          <p className="note">Este encargo ya está pago. Abrí la carta desde el link guardado o desde Mis encargos con tu email.</p>
        ) : null}
        {error ? <p className="error">{error}</p> : null}
      </div>
      <div style={{ marginBottom: "2rem" }}>
        <LetterExperience data={letter} allowDownload={false} />
      </div>
      {letter.status === "paid" ? null : (
        <button type="button" className="pay-float" onClick={() => void pay()} disabled={busy || !priceLabel}>
          {busy ? "Yendo a Mercado Pago…" : `Pagar ${priceLabel ?? "…"}`}
        </button>
      )}
    </>
  );
}
