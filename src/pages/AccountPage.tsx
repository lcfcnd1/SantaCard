import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { readJson } from "../lib/client";

type AccountOrder = {
  childName: string;
  status: string;
  createdAt: string;
  viewPath: string | null;
};

export function AccountPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [orders, setOrders] = useState<AccountOrder[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = "Mis encargos · Carta de Papá Noel";
    if (!token) return;
    fetch(`/api/account?token=${encodeURIComponent(token)}`)
      .then((response) => readJson<{ orders: AccountOrder[] }>(response))
      .then((data) => setOrders(data.orders))
      .catch((cause: Error) => setError(cause.message));
  }, [token]);

  async function requestLink(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSent(false);
    try {
      const response = await fetch("/api/magic", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      await readJson(response);
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo enviar.");
    }
  }

  return (
    <section className="sheet">
      <p className="kicker">Sin contraseña</p>
      <h1>Mis encargos</h1>
      {token ? (
        orders ? (
          orders.length ? (
            <ul className="orders">
              {orders.map((order) => (
                <li key={`${order.createdAt}-${order.childName}`}>
                  <span>
                    <strong>{order.childName}</strong>
                    <br />
                    <span className="note">{order.status === "paid" ? "Paga" : "Todavía sin acreditar"} · {new Date(order.createdAt).toLocaleDateString("es-AR")}</span>
                  </span>
                  {order.viewPath ? <a className="button" href={order.viewPath}>Abrir</a> : <span className="note">Sin link todavía</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p>No hay encargos con este acceso.</p>
          )
        ) : (
          <p>{error || "Buscando tus encargos…"}</p>
        )
      ) : (
        <form onSubmit={requestLink}>
          <p className="help">Te mandamos un link a tu email. No hace falta contraseña.</p>
          <label>
            Email
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <button type="submit">Enviar acceso</button>
          {sent ? <p>Si ese email tiene encargos, el mensaje ya salió. Si no llega, revisá el correo no deseado.</p> : null}
        </form>
      )}
      {error && !token ? <p className="error">{error}</p> : null}
    </section>
  );
}
