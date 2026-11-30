import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ChangeEvent, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useNavigate } from "react-router-dom";
import { BEHAVIORS, TEMPLATE } from "../shared/catalog";
import { readOrderFields } from "../shared/validate";
import { compressPhoto, fetchSiteConfig, readJson } from "../lib/client";
import { track } from "../lib/track";

export function OrderPage() {
  const navigate = useNavigate();
  const [price, setPrice] = useState<string | null>(null);
  const [includeMessage, setIncludeMessage] = useState(false);
  const [includeAudio, setIncludeAudio] = useState(false);
  const [includeDrawing, setIncludeDrawing] = useState(false);
  const drawingRef = useRef<DrawingPadHandle>(null);
  const [audio, setAudio] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    track("start_create");
    document.title = "Encargar la carta · Papá Noel";
    fetchSiteConfig()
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
      messageText: includeMessage ? String(form.get("message") ?? "") : "",
      includeMessage,
      includeAudio,
      hasAudio: includeAudio && Boolean(audio),
      includeDrawing,
      hasDrawing: includeDrawing && (drawingRef.current?.hasInk() ?? false),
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
    setBusy(true);
    try {
      const body = new FormData();
      body.set("email", parsed.value.email);
      body.set("buyerName", parsed.value.buyerName);
      body.set("childName", parsed.value.childName);
      body.set("behavior", parsed.value.behavior);
      body.set("includeMessage", parsed.value.messageText ? "true" : "false");
      body.set("messageText", parsed.value.messageText);
      body.set("includeAudio", parsed.value.hasAudio ? "true" : "false");
      body.set("includeDrawing", includeDrawing ? "true" : "false");
      body.set("consent", "true");
      body.set("company", String(form.get("company") ?? ""));
      for (const photo of photos) {
        body.append("photos", await compressPhoto(photo), "foto.jpg");
      }
      if (parsed.value.hasAudio && audio) {
        body.set("audio", audio, "mensaje.webm");
        body.set("audioSeconds", String(await blobDuration(audio)));
      }
      if (includeDrawing) {
        const drawing = await drawingRef.current?.exportPng();
        if (!drawing) throw new Error("No se pudo guardar el dibujo.");
        body.set("drawing", drawing, "dibujo.png");
      }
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
      <p className="help">
        Pago único de <strong>{price ?? "…"}</strong>. Antes de pagar vas a verla entera, con marca de agua.
      </p>
      <form onSubmit={onSubmit}>
        <div className="honeypot" aria-hidden="true">
          <label>
            Empresa
            <input name="company" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <label>
          Email (para volver a Mis encargos)
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Tu nombre, el que va en la tapa
          <input name="buyerName" type="text" required autoComplete="name" />
        </label>
        <label>
          Nombre de quien recibe la carta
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
          <legend>Personalización</legend>
          <p className="note">Cada una que marques suma su página y su tiempo a la carta.</p>
          <label className="consent">
            <input type="checkbox" checked={includeMessage} onChange={(event) => { setIncludeMessage(event.target.checked); if (event.target.checked) track("toggle_written"); }} />
            <span>Mensaje escrito</span>
          </label>
          {includeMessage ? (
            <label>
              Mensaje
              <textarea name="message" minLength={8} maxLength={400} required placeholder="Algo que solo en casa van a entender." />
            </label>
          ) : null}
          <label className="consent">
            <input type="checkbox" checked={includeAudio} onChange={(event) => { setIncludeAudio(event.target.checked); if (event.target.checked) track("toggle_audio"); }} />
            <span>Audio</span>
          </label>
          {includeAudio ? (
            <Recorder
              audioUrl={audioUrl}
              onBlob={(blob) => {
                if (audioUrl) URL.revokeObjectURL(audioUrl);
                setAudio(blob);
                setAudioUrl(URL.createObjectURL(blob));
              }}
            />
          ) : null}
          <label className="consent">
            <input type="checkbox" checked={includeDrawing} onChange={(event) => { setIncludeDrawing(event.target.checked); if (event.target.checked) track("toggle_drawing"); }} />
            <span>Dibujo</span>
          </label>
          {includeDrawing ? <DrawingPad ref={drawingRef} /> : null}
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

type DrawingPadHandle = {
  hasInk: () => boolean;
  exportPng: () => Promise<Blob>;
};

const DrawingPad = forwardRef<DrawingPadHandle>(function DrawingPad(_props, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ink = useRef(false);
  const active = useRef(false);
  const [stroke, setStroke] = useState(8);
  const [color, setColor] = useState("#8f2d2a");
  const strokeRef = useRef(stroke);
  const colorRef = useRef(color);
  strokeRef.current = stroke;
  colorRef.current = color;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const fit = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      const nextW = Math.round(rect.width * 2);
      const nextH = Math.round(rect.height * 2);
      if (canvas.width === nextW && canvas.height === nextH) return;
      const snapshot = document.createElement("canvas");
      snapshot.width = canvas.width;
      snapshot.height = canvas.height;
      snapshot.getContext("2d")?.drawImage(canvas, 0, 0);
      canvas.width = nextW;
      canvas.height = nextH;
      canvas.getContext("2d")?.drawImage(snapshot, 0, 0, nextW, nextH);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);
    const blockScroll = (event: TouchEvent) => event.preventDefault();
    canvas.addEventListener("touchmove", blockScroll, { passive: false });
    return () => {
      observer.disconnect();
      canvas.removeEventListener("touchmove", blockScroll);
    };
  }, []);

  useImperativeHandle(ref, () => ({
    hasInk: () => ink.current,
    exportPng: () => new Promise((resolve, reject) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        reject(new Error("No se pudo guardar el dibujo."));
        return;
      }
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("No se pudo guardar el dibujo."));
      }, "image/png");
    }),
  }));

  function point(event: ReactPointerEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const scale = canvas.width / rect.width;
    return {
      x: (event.clientX - rect.left) * scale,
      y: (event.clientY - rect.top) * scale,
      width: strokeRef.current * scale,
    };
  }

  function down(event: ReactPointerEvent<HTMLCanvasElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const ctx = event.currentTarget.getContext("2d");
    if (!ctx) return;
    const at = point(event);
    ctx.strokeStyle = colorRef.current;
    ctx.lineWidth = at.width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(at.x, at.y);
    ctx.lineTo(at.x + 0.01, at.y);
    ctx.stroke();
    active.current = true;
    ink.current = true;
  }

  function move(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!active.current) return;
    event.preventDefault();
    const ctx = event.currentTarget.getContext("2d");
    if (!ctx) return;
    const at = point(event);
    ctx.strokeStyle = colorRef.current;
    ctx.lineWidth = at.width;
    ctx.lineTo(at.x, at.y);
    ctx.stroke();
  }

  function up(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!active.current) return;
    active.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  return (
    <div className="sketch">
      <canvas
        ref={canvasRef}
        width={756}
        height={1376}
        aria-label="Dibujo para la carta"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      <div className="sketch-tools">
        <label>
          Grosor
          <input type="range" min={2} max={28} value={stroke} onChange={(event) => setStroke(Number(event.target.value))} />
        </label>
        <label>
          Color
          <input type="color" value={color} onChange={(event) => setColor(event.target.value)} aria-label="Color del trazo" />
        </label>
      </div>
    </div>
  );
});

function blobDuration(blob: Blob) {
  const url = URL.createObjectURL(blob);
  return new Promise<number>((resolve, reject) => {
    const audio = new Audio();
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      const seconds = audio.duration;
      URL.revokeObjectURL(url);
      if (!Number.isFinite(seconds) || seconds <= 0) reject(new Error("No se pudo leer la duración del audio."));
      else resolve(Math.min(TEMPLATE.maxAudioSeconds, seconds));
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la duración del audio."));
    };
    audio.src = url;
  });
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
