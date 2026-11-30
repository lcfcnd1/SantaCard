import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { BEHAVIORS, TEMPLATE, formatArs } from "../shared/catalog";
import { readOrderFields } from "../shared/validate";
import { compressPhoto, readJson } from "../lib/client";

export function OrderPage() {
  const navigate = useNavigate();
  const [price, setPrice] = useState(formatArs(15000));
  const [mode, setMode] = useState<"texto" | "audio">("texto");
  const [audio, setAudio] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = "Encargar la carta · Papá Noel";
    fetch("/api/config")
      .then((response) => readJson<{ priceLabel: string }>(response))
      .then((data) => setPrice(data.priceLabel))
      .catch(() => setError("No llegamos al servidor. Si estás en local, tiene que estar corriendo el API."));
  }, []);

  useEffect(() => () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
  }, [audioUrl]);

  function onPhotos(event: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.target.files ?? []).slice(0, TEMPLATE.maxPhotos);
    setPreviews((current) => {
      current.forEach((url) => URL.revokeObjectURL(url));
      return picked.map((file) => URL.createObjectURL(file));
    });
    setPhotos(picked);
    if ((event.target.files?.length ?? 0) > TEMPLATE.maxPhotos) {
      setError("Solo se usan las primeras 5 fotos.");
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const parsed = readOrderFields({
      email: String(form.get("email") ?? ""),
      buyerName: String(form.get("buyerName") ?? ""),
      childName: String(form.get("childName") ?? ""),
      behavior: String(form.get("behavior") ?? ""),
      messageText: mode === "texto" ? String(form.get("message") ?? "") : "",
      hasAudio: mode === "audio",
      consent: form.get("consent") === "on",
      honeypot: String(form.get("company") ?? ""),
    });
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    if (photos.length < 1) {
      setError("Elegí entre 1 y 5 fotos. Cada una es una página.");
      return;
    }
    if (mode === "audio" && !audio) {
      setError("Grabá el audio o pasá a un mensaje escrito.");
      return;
    }
    setBusy(true);
    try {
      const body = new FormData();
      body.set("email", parsed.value.email);
      body.set("buyerName", parsed.value.buyerName);
      body.set("childName", parsed.value.childName);
      body.set("behavior", parsed.value.behavior);
      body.set("messageText", parsed.value.messageText);
      body.set("consent", "true");
      body.set("company", String(form.get("company") ?? ""));
      for (const photo of photos) {
        body.append("photos", await compressPhoto(photo), "foto.jpg");
      }
      if (mode === "audio" && audio) body.set("audio", audio, "mensaje.webm");
      const response = await fetch("/api/orders", { method: "POST", body });
      const data = await readJson<{ previewPath: string }>(response);
      navigate(data.previewPath);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar.");
      setBusy(false);
    }
  }

  return (
    <section className="sheet">
      <p className="kicker">{TEMPLATE.name}</p>
      <h1>Encargar la carta</h1>
      <p className="help">Pago único de {price}. Antes de pagar vas a verla entera, con marca de agua.</p>
      <form onSubmit={onSubmit}>
        <div className="honeypot" aria-hidden="true">
          <label>
            Empresa
            <input name="company" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <label>
          Email de quien encarga
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Tu nombre, el que va en la tapa
          <input name="buyerName" type="text" required autoComplete="name" />
        </label>
        <label>
          Nombre del niño o la niña
          <input name="childName" type="text" required />
        </label>
        <fieldset className="choices">
          <legend>Cómo se portó este año</legend>
          {Object.entries(BEHAVIORS).map(([value, item]) => (
            <label key={value}>
              <input type="radio" name="behavior" value={value} required />
              {item.label}
            </label>
          ))}
        </fieldset>
        <label className="file">
          Fotos, hasta 5. Cada una es una página
          <input
            name="photos"
            type="file"
            accept="image/*"
            multiple
            required={photos.length === 0}
            onChange={onPhotos}
          />
        </label>
        {previews.length > 0 ? (
          <div className="photo-grid">
            {previews.map((url, index) => (
              <img key={url} src={url} alt={`Foto ${index + 1}`} />
            ))}
          </div>
        ) : null}
        <fieldset>
          <legend>Mensaje de casa</legend>
          <div className="mode">
            <label>
              <input type="radio" name="mode" checked={mode === "texto"} onChange={() => setMode("texto")} />
              Escrito
            </label>
            <label>
              <input type="radio" name="mode" checked={mode === "audio"} onChange={() => setMode("audio")} />
              Audio
            </label>
          </div>
          {mode === "texto" ? (
            <label>
              Mensaje
              <textarea name="message" minLength={8} maxLength={400} required placeholder="Algo que solo en casa van a entender." />
            </label>
          ) : (
            <Recorder
              audioUrl={audioUrl}
              onBlob={(blob) => {
                if (audioUrl) URL.revokeObjectURL(audioUrl);
                setAudio(blob);
                setAudioUrl(URL.createObjectURL(blob));
              }}
            />
          )}
        </fieldset>
        <label className="consent">
          <input name="consent" type="checkbox" required />
          <span>Soy madre, padre o adulto responsable y autorizo a usar estas fotos y este audio solo para armar esta carta.</span>
        </label>
        {error ? <p className="error">{error}</p> : null}
        <button type="submit" disabled={busy}>{busy ? "Guardando…" : "Ver la vista previa"}</button>
      </form>
    </section>
  );
}

function Recorder({ audioUrl, onBlob }: { audioUrl: string; onBlob: (blob: Blob) => void }) {
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [recording, setRecording] = useState(false);
  const recorderRef = useState<{ stop: () => void } | null>(null);

  async function start() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size) chunks.push(event.data);
      });
      const started = Date.now();
      const tick = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - started) / 1000);
        setSeconds(elapsed);
        if (elapsed >= TEMPLATE.maxAudioSeconds && recorder.state === "recording") recorder.stop();
      }, 250);
      recorder.addEventListener("stop", () => {
        window.clearInterval(tick);
        stream.getTracks().forEach((track) => track.stop());
        onBlob(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
        setRecording(false);
      }, { once: true });
      recorder.start();
      recorderRef[1]({ stop: () => recorder.stop() });
      setRecording(true);
      setSeconds(0);
    } catch {
      setError("No se pudo usar el micrófono.");
    }
  }

  return (
    <div className="audio-box">
      {recording ? (
        <button type="button" className="ghost" onClick={() => recorderRef[0]?.stop()}>
          Detener ({seconds}s)
        </button>
      ) : (
        <button type="button" className="ghost" onClick={() => void start()}>
          Grabar
        </button>
      )}
      <p className="note">Hasta {TEMPLATE.maxAudioSeconds} segundos. Se corta solo.</p>
      {audioUrl ? <audio controls src={audioUrl} /> : null}
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}
