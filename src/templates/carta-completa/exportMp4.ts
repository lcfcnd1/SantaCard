import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { letterScript } from "../../shared/catalog";
import type { LetterData } from "./LetterStage";
import { FRAME, loadCoverArt, loadPhoto, paintFrame } from "./paint";

const FPS = 24;

export async function exportLetterVideo(data: LetterData, onProgress: (value: number) => void) {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") {
    throw new Error("Este navegador no puede armar el MP4. La carta se puede ver y compartir desde esta página.");
  }
  await document.fonts.load("560 108px Fraunces");
  await document.fonts.load("italic 560 42px Fraunces");
  await document.fonts.ready;
  await loadCoverArt();

  const photos = await Promise.all((data.photoUrls.length ? data.photoUrls : []).map((url) => loadPhoto(url)));
  if (!photos.length) throw new Error("La carta no tiene fotos.");
  const canvas = document.createElement("canvas");
  canvas.width = FRAME.width;
  canvas.height = FRAME.height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("No se pudo preparar el cuadro.");

  const decoded = data.audioUrl ? await decodeAudio(data.audioUrl) : null;
  const drawing = data.drawingUrl ? await loadPhoto(data.drawingUrl).catch(() => null) : null;
  const script = letterScript({
    orderId: data.orderId,
    photoCount: photos.length,
    messageText: data.messageText,
    audioUrl: decoded ? data.audioUrl : null,
    audioSeconds: decoded?.duration,
    drawingUrl: drawing ? data.drawingUrl : null,
  });
  const duration = script.durationMs / 1000;
  const audioSamples = decoded && script.audioAt != null ? mixMono(decoded, 48_000, script.audioAt, duration) : null;
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: "avc", width: FRAME.width, height: FRAME.height },
    audio: audioSamples
      ? { codec: "aac", numberOfChannels: 1, sampleRate: 48000 }
      : undefined,
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });

  let encoderError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (error) => {
      encoderError = error instanceof Error ? error : new Error(String(error));
    },
  });

  const codec = await pickCodec();
  if (!codec) {
    throw new Error("Este navegador no puede armar el MP4. La carta se puede ver y compartir desde esta página.");
  }

  videoEncoder.configure({
    codec,
    width: FRAME.width,
    height: FRAME.height,
    bitrate: 2_500_000,
    framerate: FPS,
    avc: { format: "avc" },
  });

  const audioEncoder = await createAudioEncoder(muxer, Boolean(audioSamples));
  const frames = Math.round(duration * FPS);

  for (let index = 0; index < frames; index += 1) {
    if (encoderError) throw encoderError;
    paintFrame(ctx, {
      ...data,
      audioUrl: decoded ? data.audioUrl : null,
      audioSeconds: decoded?.duration,
      drawingUrl: drawing ? data.drawingUrl : null,
    }, photos, index / FPS, "video", drawing);
    const frame = new VideoFrame(canvas, {
      timestamp: Math.round((index * 1_000_000) / FPS),
      duration: Math.round(1_000_000 / FPS),
    });
    videoEncoder.encode(frame, { keyFrame: index % 48 === 0 });
    frame.close();
    if (videoEncoder.encodeQueueSize > 3) await waitFor(videoEncoder);
    if (index % 6 === 0) onProgress(index / frames);
  }

  await videoEncoder.flush();
  if (audioEncoder && audioSamples) {
    const frameSize = 1024;
    for (let offset = 0; offset < audioSamples.length; offset += frameSize) {
      const copy = new Float32Array(frameSize);
      copy.set(audioSamples.subarray(offset, offset + frameSize));
      const audioData = new AudioData({
        format: "f32",
        sampleRate: 48000,
        numberOfFrames: frameSize,
        numberOfChannels: 1,
        timestamp: Math.round((offset / 48000) * 1_000_000),
        data: copy,
      });
      audioEncoder.encode(audioData);
      audioData.close();
    }
    await audioEncoder.flush();
  }

  muxer.finalize();
  photos.forEach((item) => item.close());
  drawing?.close();
  onProgress(1);
  const blob = new Blob([target.buffer], { type: "video/mp4" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "carta-papa-noel.mp4";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function pickCodec() {
  const base = {
    width: FRAME.width,
    height: FRAME.height,
    bitrate: 2_500_000,
    framerate: FPS,
    avc: { format: "avc" as const },
  };
  return ["avc1.420028", "avc1.4d0028", "avc1.42E028"].reduce<Promise<string | null>>(async (found, codec) => {
    if (await found) return found;
    try {
      const result = await VideoEncoder.isConfigSupported({ ...base, codec });
      return result.supported ? codec : null;
    } catch {
      return null;
    }
  }, Promise.resolve(null));
}

async function createAudioEncoder(muxer: Muxer<ArrayBufferTarget>, wanted: boolean) {
  if (!wanted || typeof AudioEncoder === "undefined") return null;
  try {
    const supported = await AudioEncoder.isConfigSupported({
      codec: "mp4a.40.2",
      sampleRate: 48000,
      numberOfChannels: 1,
      bitrate: 96_000,
    });
    if (!supported.supported) return null;
    const encoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: () => undefined,
    });
    encoder.configure({
      codec: "mp4a.40.2",
      sampleRate: 48000,
      numberOfChannels: 1,
      bitrate: 96_000,
    });
    return encoder;
  } catch {
    return null;
  }
}

async function decodeAudio(url: string) {
  try {
    const bytes = await fetch(url).then((response) => response.arrayBuffer());
    const context = new AudioContext();
    const decoded = await context.decodeAudioData(bytes.slice(0));
    await context.close();
    return decoded;
  } catch {
    return null;
  }
}

function mixMono(buffer: AudioBuffer, sampleRate: number, startSec: number, durationSec: number) {
  const total = Math.floor(sampleRate * durationSec);
  const output = new Float32Array(total);
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const start = Math.floor(startSec * sampleRate);
  for (let index = start; index < total; index += 1) {
    const sourceIndex = ((index - start) * buffer.sampleRate) / sampleRate;
    const i0 = Math.floor(sourceIndex);
    if (i0 >= left.length) break;
    const i1 = Math.min(left.length - 1, i0 + 1);
    const frac = sourceIndex - i0;
    let sample = left[i0] * (1 - frac) + left[i1] * frac;
    if (right) sample = (sample + right[i0] * (1 - frac) + right[i1] * frac) / 2;
    output[index] = Math.max(-1, Math.min(1, sample));
  }
  return output;
}

function waitFor(encoder: VideoEncoder) {
  return new Promise<void>((resolve) => {
    const check = () => {
      if (encoder.encodeQueueSize <= 2) resolve();
      else setTimeout(check, 16);
    };
    check();
  });
}
