import type { CSSProperties } from "react";
import { behaviorLine, letterScript, type LetterPage } from "../../shared/catalog";

export type LetterData = {
  childName: string;
  buyerName: string;
  behavior: string;
  messageText: string;
  photoUrls: string[];
  audioUrl: string | null;
  audioSeconds?: number;
  drawingUrl?: string | null;
  orderId?: string;
  watermark: boolean;
  folio: string;
};

type Props = {
  data: LetterData;
  playing: boolean;
  reduced: boolean;
  resting: boolean;
  settled: boolean;
};

const YEAR_EMOJIS = [
  { emoji: "❄️", left: "12%", top: "8%", delay: "0s" },
  { emoji: "🔔", left: "46%", top: "6%", delay: "0.4s" },
  { emoji: "⭐", left: "78%", top: "9%", delay: "0.2s" },
  { emoji: "🍬", left: "8%", top: "22%", delay: "0.8s" },
  { emoji: "🎁", left: "82%", top: "24%", delay: "0.15s" },
  { emoji: "🎄", left: "14%", top: "82%", delay: "0.55s" },
  { emoji: "❄️", left: "46%", top: "86%", delay: "1s" },
  { emoji: "⭐", left: "76%", top: "80%", delay: "0.35s" },
];

function pageStyle(total: number, index: number, turn: number | null): CSSProperties {
  return {
    zIndex: total - index,
    animationDelay: turn == null ? undefined : `${turn}s`,
  };
}

export function LetterStage({ data, playing, reduced, resting, settled }: Props) {
  const photos = data.photoUrls.slice(0, 5);
  const script = letterScript({
    orderId: data.orderId,
    photoCount: photos.length,
    messageText: data.messageText,
    audioUrl: data.audioUrl,
    audioSeconds: data.audioSeconds,
    drawingUrl: data.drawingUrl,
  });
  const from = data.buyerName.trim() || "tu familia";
  const state = [
    "letter",
    playing ? "is-playing" : "",
    reduced ? "is-reduced" : "",
    resting ? "is-resting" : "",
    settled ? "is-settled" : "",
    data.watermark ? "is-watermarked" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={state}>
      <div className="stars" />
      <div className="book">
        {script.pages.map((page, index) => renderPage(page, pageStyle(script.pages.length, index, page.turn), data, photos, from))}
      </div>
      {data.watermark ? (
        <div className="watermark">
          <span>Vista previa</span>
        </div>
      ) : null}
    </div>
  );
}

function renderPage(page: LetterPage, style: CSSProperties, data: LetterData, photos: string[], from: string) {
  if (page.kind === "cover") {
    return (
      <article key="cover" className="cover" style={style}>
        <img className="cover-art" src="/cover-santa.jpg" alt="" />
        <div className="cover-copy">
          <h2>Feliz Navidad!</h2>
          <p>Te lo desea {from}</p>
        </div>
      </article>
    );
  }
  if (page.kind === "sign") {
    return (
      <article key="sign" className="page page-sign" style={style}>
        <img className="cover-art" src="/cover-santa.jpg" alt="" />
        <div className="sign-copy">
          <p className="sign-kicker">Polo Norte</p>
          <p className="sign">Papá Noel</p>
          <p className="folio">N.º {data.folio}</p>
        </div>
      </article>
    );
  }
  if (page.kind === "photo") {
    return (
      <article key={`photo-${page.photoIndex}`} className="page page-image" style={style}>
        <img src={photos[page.photoIndex]} alt="" />
      </article>
    );
  }
  if (page.kind === "drawing" && data.drawingUrl) {
    return (
      <article key="drawing" className="page page-drawing" style={style}>
        <img src={data.drawingUrl} alt="Dibujo de la carta" />
      </article>
    );
  }
  if (page.kind === "year") return <Festive key="year" className="page page-year" style={style} kicker="Este año" line={behaviorLine(data.behavior)} />;
  if (page.kind === "message") return <Festive key="message" className="page page-message" style={style} kicker="De tu casa" line={data.messageText} />;
  if (page.kind === "audio") return <Festive key="audio" className="page page-audio" style={style} kicker="Audio" line="Escuchá lo que te dejaron en casa." />;
  return null;
}

function Festive({ className, style, kicker, line }: { className: string; style: CSSProperties; kicker: string; line: string }) {
  return (
    <article className={className} style={style}>
      <div className="float-layer" aria-hidden="true">
        {YEAR_EMOJIS.map((item) => (
          <span key={`${item.emoji}-${item.left}-${item.top}`} className="emoji" style={{ left: item.left, top: item.top, animationDelay: item.delay }}>
            {item.emoji}
          </span>
        ))}
      </div>
      <div className="year-copy">
        <p className="year-kicker">{kicker}</p>
        <p className="year-line">{line}</p>
      </div>
    </article>
  );
}
