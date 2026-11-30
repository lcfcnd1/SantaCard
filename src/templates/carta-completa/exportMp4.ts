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
  const music = await decodeAudio("/song.mp3");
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
  const voicePage = script.pages.find((page) => page.kind === "audio");
  const audioSamples = music
    ? mixScore(music, decoded, voicePage && script.audioAt != null ? script.audioAt : null, voicePage?.duration ?? 0, 48_000, duration)
    : decoded && script.audioAt != null
      ? mixMono(decoded, 48_000, script.audioAt, duration)
      : null;
  const canEncodeAudio = Boolean(audioSamples)
    && typeof AudioEncoder !== "undefined"
    && Boolean((await AudioEncoder.isConfigSupported({
      codec: "mp4a.40.2",
      sampleRate: 48_000,
      numberOfChannels: 1,
      bitrate: 96_000,
    })).supported);
  if (audioSamples && !canEncodeAudio) {
    throw new Error("Este navegador no puede guardar el audio en el MP4. La carta igual se puede ver y escuchar acá.");
  }
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: "avc", width: FRAME.width, height: FRAME.height },
    audio: canEncodeAudio ? { codec: "aac", numberOfChannels: 1, sampleRate: 48_000 } : undefined,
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

  let audioEncoderError: Error | null = null;
  let audioChunks = 0;
  const audioEncoder = await createAudioEncoder(muxer, Boolean(audioSamples), (error) => {
    audioEncoderError = error;
  }, () => {
    audioChunks += 1;
  });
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
      if (audioEncoder.encodeQueueSize > 8) {
        await new Promise<void>((resolve) => {
          const check = () => {
            if (audioEncoder.encodeQueueSize <= 2) resolve();
            else setTimeout(check, 12);
          };
          check();
        });
      }
    }
    await audioEncoder.flush();
    if (audioEncoderError) throw audioEncoderError;
    if (audioChunks < 1) throw new Error("No se pudo codificar el audio de la carta.");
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

async function createAudioEncoder(
  muxer: Muxer<ArrayBufferTarget>,
  wanted: boolean,
  onError: (error: Error) => void,
  onChunk: () => void,
) {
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
      output: (chunk, meta) => {
        muxer.addAudioChunk(chunk, meta);
        onChunk();
      },
      error: (error) => onError(error instanceof Error ? error : new Error(String(error))),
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

const MUSIC_GAIN = 0.42;
const DUCK_GAIN = 0.1;
const FADE_SEC = 1;

function channelSample(buffer: AudioBuffer, sourceIndex: number) {
  if (sourceIndex < 0) return 0;
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const i0 = Math.floor(sourceIndex);
  if (i0 >= left.length) return 0;
  const i1 = Math.min(left.length - 1, i0 + 1);
  const frac = sourceIndex - i0;
  let sample = left[i0] * (1 - frac) + left[i1] * frac;
  if (right) sample = (sample + right[i0] * (1 - frac) + right[i1] * frac) / 2;
  return sample;
}

function mixScore(
  music: AudioBuffer,
  voice: AudioBuffer | null,
  voiceStart: number | null,
  voiceDuration: number,
  sampleRate: number,
  durationSec: number,
) {
  const total = Math.floor(sampleRate * durationSec);
  const output = new Float32Array(total);
  for (let index = 0; index < total; index += 1) {
    const time = index / sampleRate;
    let musicGain = MUSIC_GAIN;
    if (voice && voiceStart != null && time >= voiceStart && time < voiceStart + voiceDuration) musicGain = DUCK_GAIN;
    const remain = durationSec - time;
    const fade = remain < FADE_SEC ? Math.max(0, remain / FADE_SEC) : 1;
    let sample = channelSample(music, time * music.sampleRate) * musicGain * fade;
    if (voice && voiceStart != null) {
      const voiceTime = time - voiceStart;
      if (voiceTime >= 0) sample += channelSample(voice, voiceTime * voice.sampleRate) * fade;
    }
    output[index] = Math.max(-1, Math.min(1, sample));
  }
  return output;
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
