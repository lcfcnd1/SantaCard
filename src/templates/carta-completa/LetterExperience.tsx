import { useEffect, useRef, useState } from "react";
import { letterScript } from "../../shared/catalog";
import { track } from "../../lib/track";
import { exportLetterVideo } from "./exportMp4";
import { LetterStage, type LetterData } from "./LetterStage";

export function LetterExperience({
  data,
  allowDownload,
}: {
  data: LetterData;
  allowDownload: boolean;
}) {
  const reduced = useReducedMotion();
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [settled, setSettled] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const audioRef = useRef<HTMLAudioElement>(null);
  const musicRef = useRef<HTMLAudioElement>(null);
  const timers = useRef<number[]>([]);
  const volumeTick = useRef<number | null>(null);

  useEffect(() => () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    if (volumeTick.current) window.clearInterval(volumeTick.current);
    musicRef.current?.pause();
  }, []);

  function clearTimers() {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    if (volumeTick.current) {
      window.clearInterval(volumeTick.current);
      volumeTick.current = null;
    }
  }

  const audioSeconds = useAudioSeconds(data.audioUrl, data.audioSeconds);
  const staged: LetterData = { ...data, audioSeconds };
  const script = letterScript({
    orderId: staged.orderId,
    photoCount: staged.photoUrls.length,
    messageText: staged.messageText,
    audioUrl: staged.audioUrl,
    audioSeconds: staged.audioSeconds,
    drawingUrl: staged.drawingUrl,
  });

  const voicePage = script.pages.find((page) => page.kind === "audio");

  function play() {
    clearTimers();
    const audio = audioRef.current;
    const music = musicRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    if (music) {
      music.pause();
      music.currentTime = 0;
      music.volume = 0.42;
      void music.play().catch(() => undefined);
    }
    const started = performance.now();
    const durationSec = script.durationMs / 1000;
    const voiceStart = script.audioAt;
    const voiceDuration = voicePage?.duration ?? 0;
    volumeTick.current = window.setInterval(() => {
      if (!music) return;
      const elapsed = (performance.now() - started) / 1000;
      if (elapsed >= durationSec) {
        music.pause();
        return;
      }
      let volume = voiceStart != null && elapsed >= voiceStart && elapsed < voiceStart + voiceDuration ? 0.1 : 0.42;
      const remain = durationSec - elapsed;
      if (remain < 1) volume *= Math.max(0, remain);
      music.volume = volume;
    }, 80);
    setSettled(false);
    setPlaying(false);
    setRun((value) => value + 1);
    requestAnimationFrame(() => {
      setPlaying(true);
      if (audio && script.audioAt != null && !reduced) {
        timers.current.push(window.setTimeout(() => {
          audio.currentTime = 0;
          void audio.play().catch(() => undefined);
        }, script.audioAt * 1000));
      }
      timers.current.push(
        window.setTimeout(() => {
          music?.pause();
          setPlaying(false);
          setSettled(true);
        }, script.durationMs + 200),
      );
    });
  }

  async function download() {
    track("mp4_download", data.orderId);
    setError("");
    setProgress(0);
    try {
      await exportLetterVideo(staged, setProgress);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo armar el video.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="stage-wrap">
      <LetterStage
        key={run}
        data={staged}
        playing={playing && !reduced}
        reduced={reduced}
        resting={!playing && !reduced && !settled}
        settled={settled && !playing && !reduced}
      />
      <audio ref={musicRef} src="/song.mp3" preload="auto" />
      {data.audioUrl ? <audio ref={audioRef} src={data.audioUrl} preload="auto" /> : null}
      <div className="stage-actions">
        <button type="button" onClick={play}>
          {playing ? "Reproduciendo…" : "Abrir la carta"}
        </button>
        {reduced && data.audioUrl ? (
          <button type="button" className="ghost" onClick={() => void audioRef.current?.play()}>
            Escuchar el mensaje
          </button>
        ) : null}
        {allowDownload ? (
          <button type="button" className="ghost" onClick={() => void download()} disabled={progress !== null}>
            {progress === null ? "Descargar MP4" : `Armando ${Math.round(progress * 100)}%`}
          </button>
        ) : null}
      </div>
      {progress !== null ? (
        <div className="progress" aria-hidden="true">
          <span style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      ) : null}
      {error ? <p className="error">{error}</p> : null}
      <p className="note">Dura {Math.round(script.durationMs / 1000)} segundos. {allowDownload ? "El video se arma en este dispositivo y no se sube a ningún lado." : "La marca de agua sale cuando el pago está aprobado."}</p>
    </div>
  );
}

function useAudioSeconds(url: string | null, stored?: number) {
  const [seconds, setSeconds] = useState(stored && stored > 0 ? stored : 0);
  useEffect(() => {
    if (stored && stored > 0) {
      setSeconds(stored);
      return;
    }
    if (!url) {
      setSeconds(0);
      return;
    }
    const audio = new Audio();
    audio.preload = "metadata";
    const apply = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) setSeconds(audio.duration);
    };
    audio.addEventListener("loadedmetadata", apply);
    audio.src = url;
    return () => {
      audio.removeEventListener("loadedmetadata", apply);
      audio.src = "";
    };
  }, [url, stored]);
  return seconds;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);
  return reduced;
}
