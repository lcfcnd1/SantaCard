const KEY = "santa_sid";

function sessionId() {
  try {
    const current = localStorage.getItem(KEY);
    if (current) return current;
    const next = crypto.randomUUID().replace(/-/g, "");
    localStorage.setItem(KEY, next);
    return next;
  } catch {
    return "";
  }
}

export function track(name: string, orderId?: string) {
  const id = sessionId();
  if (!id) return;
  const body = JSON.stringify({ sessionId: id, name, orderId: orderId || null });
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/events", new Blob([body], { type: "application/json" }));
      return;
    }
  } catch {
    /* fetch below */
  }
  void fetch("/api/events", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => undefined);
}
