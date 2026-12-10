import { useEffect, useRef } from "react";
import { Icon } from "../studio/Icon";
import type { Project, TemplateId } from "../studio/model";
import { BUSINESS_TYPES } from "./business-types";
import { MAX_BRIEF_LENGTH, type SiteBrief } from "./site-brief";
import "./brief.css";

interface Props {
  text: string;
  review?: SiteBrief;
  template: TemplateId;
  project?: Project;
  issues: string[];
  onEdit: (value: string) => void;
  onReview: () => void;
  onTemplate: (template: TemplateId) => void;
}

export function BriefComposer({
  text,
  review,
  template,
  project,
  issues,
  onEdit,
  onReview,
  onTemplate,
}: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (review) heading.current?.focus();
  }, [review]);
  return (
    <div className="ns-brief">
      <label htmlFor="site-brief">Business brief</label>
      <p id="brief-hint">
        Describe the business. To request pages or a brand color, add a line for
        each as shown below.
      </p>
      <textarea
        id="site-brief"
        aria-describedby="brief-hint brief-format"
        rows={5}
        value={text}
        placeholder="I run a photography studio and want to showcase my work."
        onChange={(event) => onEdit(event.target.value)}
      />
      <div className="ns-brief-format" id="brief-format">
        <code>Pages: About, Selected work, Contact</code>
        <code>Accent: #315B78</code>
      </div>
      {text.length > MAX_BRIEF_LENGTH && (
        <p role="status">
          Remove {(text.length - MAX_BRIEF_LENGTH).toLocaleString()} characters
          to fit this brief.
        </p>
      )}
      {!review && (
        <button
          className="ns-review-button"
          type="button"
          disabled={!text.trim()}
          onClick={onReview}
        >
          Review brief <Icon name="arrow" size={15} />
        </button>
      )}
      {review && (
        <section aria-label="Brief review" className="ns-brief-review">
          <h2 ref={heading} tabIndex={-1}>
            <Icon name="checklist" size={17} /> Draft plan
          </h2>
          <label htmlFor="brief-template">Starting point</label>
          <select
            id="brief-template"
            value={template}
            onChange={(event) => onTemplate(event.target.value as TemplateId)}
          >
            <option value="blank">Blank site</option>
            {BUSINESS_TYPES.map((type) => (
              <option key={type.id} value={type.id}>
                {type.label}
              </option>
            ))}
          </select>
          {issues.length > 0 && (
            <ul role="alert" className="ns-brief-issues">
              {issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          )}
          {project && (
            <>
              <h3>
                Pages in your draft <span>{project.pages.length}</span>
              </h3>
              <ul aria-label="Draft pages" className="ns-page-chips">
                {project.pages.map((p) => (
                  <li key={p.id}>{p.name}</li>
                ))}
              </ul>
              {review.accent && (
                <p className="ns-brief-accent">
                  <i style={{ backgroundColor: review.accent }} /> Accent color{" "}
                  <code>{review.accent}</code>
                </p>
              )}
            </>
          )}
          {review.notes.length > 0 && (
            <details className="ns-brief-notes">
              <summary>Requirements to review ({review.notes.length})</summary>
              <p>
                These lines guide the starting-point suggestion. Check each
                requirement in the editor.
              </p>
              <ul>
                {review.notes.map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
    </div>
  );
}
