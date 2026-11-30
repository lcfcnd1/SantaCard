import { clientFallbackPriceLabel } from "../shared/catalog";

export type SiteConfig = {
  priceArs: number;
  priceLabel: string;
  templateName: string;
};

export async function readJson<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "No se pudo completar la operación.");
  return data;
}

export async function fetchSiteConfig(): Promise<SiteConfig> {
  const response = await fetch("/api/config");
  return readJson<SiteConfig>(response);
}

export function initialPriceLabel() {
  return clientFallbackPriceLabel();
}

export type LetterPayload = {
  childName: string;
  behavior: string;
  messageText: string;
  photoUrls: string[];
  buyerName: string;
  audioUrl: string | null;
  audioSeconds?: number;
  drawingUrl?: string | null;
  orderId?: string;
  watermark: boolean;
  folio: string;
  status: string;
  priceLabel: string;
};

export function compressPhoto(file: File) {
  return new Promise<Blob>((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      const max = 1400;
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("No se pudo preparar la foto."));
        return;
      }
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);
          if (!blob) reject(new Error("No se pudo preparar la foto."));
          else resolve(blob);
        },
        "image/jpeg",
        0.82,
      );
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("La foto no se pudo leer."));
    };
    image.src = url;
  });
}
