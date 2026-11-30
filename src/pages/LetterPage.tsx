import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { LetterExperience } from "../templates/carta-completa/LetterExperience";
import { readJson, type LetterPayload } from "../lib/client";

export function LetterPage() {
  const { token = "" } = useParams();
  const [letter, setLetter] = useState<LetterPayload | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = "Carta de Papá Noel";
    fetch(`/api/view/${token}`)
      .then((response) => readJson<LetterPayload>(response))
      .then(setLetter)
      .catch((cause: Error) => setError(cause.message));
  }, [token]);

  if (error) return <section className="sheet"><h1>Esta carta no está disponible</h1><p>{error}</p></section>;
  if (!letter) return <section className="sheet"><h1>Abriendo la carta…</h1></section>;

  return (
    <>
      <div className="page-intro">
        <h1>La carta ya está lista</h1>
        <p>Quien tenga este link puede verla. El video se baja en este dispositivo.</p>
      </div>
      <div style={{ marginBottom: "3rem" }}>
        <LetterExperience data={letter} allowDownload />
      </div>
    </>
  );
}
