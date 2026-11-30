import type { CSSProperties } from "react";
import { BEATS, behaviorLine } from "../../shared/catalog";

export type LetterData = {
  childName: string;
  behavior: string;
  messageText: string;
  photoUrl: string;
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

export function LetterStage({ data, playing, reduced, resting, settled }: Props) {
  const timing = {
    "--t-open": `${BEATS.open}s`,
    "--t-year": `${BEATS.year - 0.85}s`,
    "--t-message": `${BEATS.message - 0.85}s`,
    "--t-sign": `${BEATS.sign - 0.85}s`,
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
          <p className="page-kicker">Polo Norte</p>
          <p className="sign">Papá Noel</p>
          <p className="folio">N.º {data.folio}</p>
        </article>
        <article className="page page-message">
          <p className="page-kicker">De tu casa</p>
          {data.audioUrl ? (
            <p className="listen">Escuchá lo que te dejaron en casa.</p>
          ) : (
            <p className="message">{data.messageText}</p>
          )}
        </article>
        <article className="page page-year">
          <div className="scene" aria-hidden="true">
            <span className="moon" />
            <span className="tree" />
            <span className="tree tree-small" />
          </div>
          <p className="caption">
            <span>Este año</span>
            {behaviorLine(data.behavior)}
          </p>
        </article>
        <article className="page page-photo">
          <img src={data.photoUrl} alt="" />
          <p className="caption">
            <span>Nochebuena</span>
            Para {data.childName}
          </p>
        </article>
        <article className="cover">
          <p className="cover-kicker">Nochebuena</p>
          <h2>Para {data.childName}</h2>
          <div className="seal" aria-hidden="true">N</div>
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
