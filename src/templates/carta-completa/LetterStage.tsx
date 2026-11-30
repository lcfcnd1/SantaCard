import type { CSSProperties } from "react";
import { behaviorLine, letterTimeline } from "../../shared/catalog";

export type LetterData = {
  childName: string;
  buyerName: string;
  behavior: string;
  messageText: string;
  photoUrls: string[];
  audioUrl: string | null;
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

export function LetterStage({ data, playing, reduced, resting, settled }: Props) {
  const photos = data.photoUrls.slice(0, 5);
  const timeline = letterTimeline(photos.length);
  const from = data.buyerName.trim() || "tu familia";
  const timing = {
    "--t-cover": `${timeline.coverTurn}s`,
    "--t-year": `${timeline.yearTurn}s`,
    "--t-message": `${timeline.messageTurn}s`,
    "--t-sign": `${timeline.signTurn}s`,
  } as CSSProperties;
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
    <div className={state} style={timing}>
      <div className="stars" />
      <div className="book">
        <article className="page page-sign">
          <img className="cover-art" src="/cover-santa.jpg" alt="" />
          <div className="sign-copy">
            <p className="sign-kicker">Polo Norte</p>
            <p className="sign">Papá Noel</p>
            <p className="folio">N.º {data.folio}</p>
          </div>
        </article>
        <article className="page page-message">
          <div className="float-layer" aria-hidden="true">
            {YEAR_EMOJIS.map((item) => (
              <span
                key={`${item.emoji}-${item.left}-${item.top}`}
                className="emoji"
                style={{ left: item.left, top: item.top, animationDelay: item.delay }}
              >
                {item.emoji}
              </span>
            ))}
          </div>
          <div className="year-copy">
            <p className="year-kicker">De tu casa</p>
            <p className="year-line">
              {data.audioUrl ? "Escuchá lo que te dejaron en casa." : data.messageText}
            </p>
          </div>
        </article>
        <article className="page page-year">
          <div className="float-layer" aria-hidden="true">
            {YEAR_EMOJIS.map((item) => (
              <span
                key={`${item.emoji}-${item.left}-${item.top}`}
                className="emoji"
                style={{ left: item.left, top: item.top, animationDelay: item.delay }}
              >
                {item.emoji}
              </span>
            ))}
          </div>
          <div className="year-copy">
            <p className="year-kicker">Este año</p>
            <p className="year-line">{behaviorLine(data.behavior)}</p>
          </div>
        </article>
        {photos.map((url, index) => (
          <article
            key={url}
            className="page page-image"
            style={{
              zIndex: 20 - index,
              animationDelay: `${timeline.imageTurns[index]}s`,
            }}
          >
            <img src={url} alt="" />
          </article>
        ))}
        <article className="cover">
          <img className="cover-art" src="/cover-santa.jpg" alt="" />
          <div className="cover-copy">
            <h2>Feliz Navidad!</h2>
            <p>Te lo desea {from}</p>
          </div>
        </article>
      </div>
      {data.watermark ? (
        <div className="watermark">
          <span>Vista previa</span>
        </div>
      ) : null}
    </div>
  );
}
