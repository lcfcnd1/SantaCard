import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { readJson } from "../lib/client";

type Sync = {
  status: string;
  viewPath?: string;
  previewPath?: string;
};

export function ReturnPage() {
  const [params] = useSearchParams();
  const [result, setResult] = useState<Sync | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = "Pago · Carta de Papá Noel";
    const paymentId = params.get("payment_id") || params.get("collection_id") || "";
    const previewToken = params.get("borrador") || "";
    if (!paymentId || !previewToken) {
      setError("Mercado Pago no devolvió los datos del pago.");
      return;
    }
    fetch("/api/payments/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ paymentId, previewToken }),
    })
      .then((response) => readJson<Sync>(response))
      .then(setResult)
      .catch((cause: Error) => setError(cause.message));
  }, [params]);

  return (
    <section className="sheet stack">
      <h1>El pago</h1>
      {error ? <p className="error">{error}</p> : null}
      {!error && !result ? <p>Confirmando con Mercado Pago…</p> : null}
      {result?.status === "approved" && result.viewPath ? (
        <>
          <p>Listo. Guardá este link: es la carta lista y podés volver cuando quieras desde Mis encargos con tu email.</p>
          <a className="button" href={result.viewPath}>Abrir la carta</a>
        </>
      ) : null}
      {result && result.status !== "approved" ? (
        <>
          <p>El pago todavía no está acreditado ({result.status}). Cuando Mercado Pago lo confirme, volvé acá o entrá con tu email a Mis encargos.</p>
          {result.previewPath ? <a className="ghost button" href={result.previewPath}>Volver a la vista previa</a> : null}
        </>
      ) : null}
    </section>
  );
}
