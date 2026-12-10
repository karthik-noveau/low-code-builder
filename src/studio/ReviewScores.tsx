import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import type { Project } from "./model";
import type { ScoreCheck, Scorecard } from "./scorecard";

const tone = (score: number) =>
  score >= 90 ? "good" : score >= 60 ? "fair" : "poor";

function Ring({ label, score }: { label: string; score: number }) {
  const circumference = 2 * Math.PI * 22;
  return (
    <div className={`score-ring is-${tone(score)}`}>
      <svg viewBox="0 0 52 52" aria-hidden="true">
        <circle cx="26" cy="26" r="22" className="score-track" />
        <circle
          cx="26"
          cy="26"
          r="22"
          className="score-value"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - score / 100)}
        />
      </svg>
      <strong aria-label={`${label} score ${score} out of 100`}>{score}</strong>
      <span>{label}</span>
    </div>
  );
}

/**
 * Search and speed scores at the top of "Review site", with what to fix.
 * The scorer renders every page, so it loads only when the review opens.
 */
export function ReviewScores({
  project,
  onOpen,
}: {
  project: Project;
  onOpen: (check: ScoreCheck) => void;
}) {
  const [card, setCard] = useState<Scorecard | null>(null);
  useEffect(() => {
    let live = true;
    void import("./scorecard").then(({ scoreProject }) => {
      if (live) setCard(scoreProject(project));
    });
    return () => {
      live = false;
    };
  }, [project]);
  if (!card)
    return (
      <div className="review-scores is-loading" role="status">
        Scoring search and speed…
      </div>
    );
  const failing = card.checks.filter((check) => !check.pass);
  // These two also come up in the review list below, so list them once.
  const listed = failing.filter(
    (check) =>
      check.id !== "seo-share-image" &&
      !check.id.startsWith("seo-unique-description-"),
  );
  return (
    <section className="review-scores" aria-label="Search and speed">
      <div className="review-score-rings">
        <Ring label="Search" score={card.seo} />
        <Ring label="Speed" score={card.speed} />
        <p>
          {listed.length
            ? `${listed.length} ${listed.length === 1 ? "fix" : "fixes"} would raise your scores. Titles, descriptions and headings help people find you; lighter pages open faster on phones.`
            : failing.length
              ? "Fixing the items below would raise your search score."
              : "Every page has a clear title, description and main heading, and loads light."}
        </p>
      </div>
      {listed.length > 0 && (
        <div className="review-items">
          {listed.map((check) => (
            <button key={check.id} onClick={() => onOpen(check)}>
              <span className={`review-kind kind-${check.category}`}>
                <Icon
                  name={check.category === "seo" ? "search" : "zap"}
                  size={16}
                />
              </span>
              <div>
                <strong>{check.title}</strong>
                <p>{check.detail}</p>
              </div>
              <Icon name="arrow" size={15} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
