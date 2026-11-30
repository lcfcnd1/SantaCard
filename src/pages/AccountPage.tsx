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
  const [orders, setOrders] = useState<AccountOrder[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.title = "Mis encargos · Carta de Papá Noel";
    if (!token) return;
    setLoading(true);
    fetch(`/api/account?token=${encodeURIComponent(token)}`)
      .then((response) => readJson<{ orders: AccountOrder[] }>(response))
      .then((data) => setOrders(data.orders))
      .catch((cause: Error) => setError(cause.message))
      .finally(() => setLoading(false));
  }, [token]);

  async function loadByEmail(event: FormEvent) {
    event.preventDefault();
    setError("");
    setOrders(null);
    setLoading(true);
    try {
      const response = await fetch("/api/account", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await readJson<{ orders: AccountOrder[] }>(response);
      setOrders(data.orders);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No pudimos buscar tus encargos.");
    } finally {
      setLoading(false);
    }
  }

  const list = orders;

  return (
    <section className="sheet">
      <p className="kicker">Sin contraseña</p>
      <h1>Mis encargos</h1>
      {token ? (
        list ? (
          list.length ? (
            <OrderList orders={list} />
          ) : (
            <p>No hay encargos con este acceso.</p>
          )
        ) : (
          <p>{error || (loading ? "Buscando tus encargos…" : "")}</p>
        )
      ) : (
        <>
          <form onSubmit={loadByEmail}>
            <p className="help">Ingresá el email del encargo y ves tus cartas al instante. No hace falta contraseña.</p>
            <label>
              Email
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </label>
            <button type="submit" disabled={loading}>
              {loading ? "Buscando…" : "Ver encargos"}
            </button>
          </form>
          {list ? (
            list.length ? (
              <OrderList orders={list} />
            ) : (
              <p className="note">No encontramos encargos con ese email.</p>
            )
          ) : null}
        </>
      )}
      {error && !token ? <p className="error">{error}</p> : null}
    </section>
  );
}

function OrderList({ orders }: { orders: AccountOrder[] }) {
  return (
    <ul className="orders">
      {orders.map((order) => (
        <li key={`${order.createdAt}-${order.childName}`}>
          <span>
            <strong>{order.childName}</strong>
            <br />
            <span className="note">
              {order.status === "paid" ? "Paga" : "Todavía sin acreditar"} ·{" "}
              {new Date(order.createdAt).toLocaleDateString("es-AR")}
            </span>
          </span>
          {order.viewPath ? (
            <a className="button" href={order.viewPath}>
              Abrir
            </a>
          ) : (
            <span className="note">Sin link todavía</span>
          )}
        </li>
      ))}
    </ul>
  );
}