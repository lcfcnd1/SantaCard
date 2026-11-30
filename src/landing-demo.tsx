import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { letterScript } from "./shared/catalog";
import { LetterStage, type LetterData } from "./templates/carta-completa/LetterStage";
import "./styles/letter.css";

const DEMO_PHOTOS = [
  "https://images.pexels.com/photos/19510845/pexels-photo-19510845/free-photo-of-happy-family-standing-beside-lake-on-beach.jpeg?auto=compress&w=800&h=1200&dpr=1",
  "https://images.pexels.com/videos/8524227/adoption-affection-afro-child-8524227.jpeg",
];

const DEMO: LetterData = {
  childName: "Sofía",
  buyerName: "Martina",
  behavior: "muy_bien",
  messageText: "Gracias por cada momento de este año. Te queremos muchísimo.",
  photoUrls: DEMO_PHOTOS,
  audioUrl: null,
  watermark: false,
  folio: "2480",
  orderId: "demo",
};

function LandingLetterDemo() {
  const reduced = useReducedMotion();
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (reduced) return;
    const timeline = letterScript({
      orderId: DEMO.orderId,
      photoCount: DEMO.photoUrls.length,
      messageText: DEMO.messageText,
      audioUrl: DEMO.audioUrl,
      drawingUrl: DEMO.drawingUrl,
    });
    let openTimer = 0;
    let pauseTimer = 0;

    function start() {
      setSettled(false);
      setPlaying(false);
      setRun((value) => value + 1);
      window.requestAnimationFrame(() => {
        setPlaying(true);
        openTimer = window.setTimeout(() => {
          setPlaying(false);
          setSettled(true);
          pauseTimer = window.setTimeout(start, 1400);
        }, timeline.durationMs + 180);
      });
    }

    start();
    return () => {
      window.clearTimeout(openTimer);
      window.clearTimeout(pauseTimer);
    };
  }, [reduced]);

  return (
    <figure className="hero-demo" aria-labelledby="demo-titulo">
      <figcaption id="demo-titulo">Vista previa</figcaption>
      <LetterStage
          key={run}
          data={DEMO}
          playing={playing && !reduced}
          reduced={reduced}
          resting={!playing && !settled && !reduced}
          settled={settled && !playing && !reduced}
        />
    </figure>
  );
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

const root = document.getElementById("landing-letter-root");
if (root) {
  root.removeAttribute("aria-busy");
  createRoot(root).render(<LandingLetterDemo />);
}