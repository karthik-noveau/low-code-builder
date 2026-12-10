import { upgradeProject } from "../blocks/legacy";
import { uniqueSlug } from "../studio/collections";
import { MAX_SITE_PAGES, slugify, type TemplateId } from "../studio/model";
import { createSection, page } from "../studio/sites/kit";
import { classicProject } from "../studio/templates";

export const MAX_BRIEF_LENGTH = 16000;

// A specific business activity takes precedence over a generic shop mention.
const businessPatterns: [TemplateId, RegExp][] = [
  ["volt", /\b(loyalty|rewards?)\b/i],
  ["freshbasket", /\b(grocery|groceries|supermarket)\b/i],
  [
    "table",
    /\b(restaurants?|caf[eé]s?|table reservations?|takeaway)(?![\p{L}\p{N}_])/iu,
  ],
  ["glow", /\b(salons?|clinics?|appointments?|spas?)\b/i],
  ["fixright", /\b(technicians?|repairs?|field services?|home services?)\b/i],
  ["brightminds", /\b(tuition|classes|courses?|admissions?)\b/i],
  ["pulse", /\b(gyms?|fitness|memberships?)\b/i],
  ["studio", /\b(events?|workshops?|rsvps?)\b/i],
  ["folio", /\b(portfolios?|photograph(?:er|ers|y)|design studio)\b/i],
  ["botanical", /\b(shops?|stores?|products?|e-?commerce)\b/i],
];

export interface SiteBrief {
  suggestedTemplate: TemplateId;
  pages: string[];
  accent?: string;
  notes: string[];
  issues: string[];
}

export function reviewSiteBrief(input: string): SiteBrief {
  const brief: SiteBrief = {
    suggestedTemplate: "blank",
    pages: [],
    notes: [],
    issues: [],
  };
  if (!input.trim() || input.length > MAX_BRIEF_LENGTH) {
    brief.issues.push(
      !input.trim()
        ? "Write a brief to review."
        : "Shorten the brief to 16,000 characters.",
    );
    return brief;
  }
  const titles = new Set<string>();
  for (const line of input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)) {
    const directive = /^(pages?|accent(?: colo[u]?r)?)\s*:\s*(.*)$/i.exec(line);
    if (!directive) {
      brief.notes.push(line);
      continue;
    }
    const value = directive[2].trim();
    if (directive[1].toLowerCase().startsWith("page")) {
      const names = value.split(",").map((name) => name.trim());
      if (names.some((name) => !name))
        brief.issues.push("Give each page in the list a name.");
      for (const name of names) {
        const key = name.toLowerCase();
        if (name && !titles.has(key)) brief.pages.push(name);
        titles.add(key);
      }
    } else {
      if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) {
        brief.issues.push("Use a hex accent color such as #315B78.");
        continue;
      }
      const hex = value.slice(1).toLowerCase();
      const color =
        "#" + (hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex);
      if (brief.accent && color !== brief.accent)
        brief.issues.push("Choose one accent color for this draft.");
      brief.accent = color;
    }
  }
  brief.issues = [...new Set(brief.issues)];
  const description = brief.notes.join("\n");
  brief.suggestedTemplate =
    businessPatterns.find(([, pattern]) => pattern.test(description))?.[0] ??
    "blank";
  return brief;
}

export function buildBriefDraft(
  brief: SiteBrief,
  template: TemplateId,
  name: string,
) {
  const project = classicProject(template, name);
  const issues = [...brief.issues];
  const existingNames = new Set(
    project.pages.flatMap((p) => [p.name.toLowerCase(), p.slug]),
  );
  existingNames.add("index");
  const additions = brief.pages.filter(
    (title) => !existingNames.has(title.toLowerCase()),
  );
  if (project.pages.length + additions.length > MAX_SITE_PAGES) {
    issues.push(
      `This starting point includes ${project.pages.length} pages. Shorten the list to keep the draft within ${MAX_SITE_PAGES} pages.`,
    );
  }
  if (issues.length) return { issues, project: undefined };

  if (brief.accent) project.theme.accent = brief.accent;
  const usedSlugs = new Set([
    "index",
    "thanks",
    "offline",
    ...project.pages.map((p) => p.slug),
  ]);
  for (const title of additions) {
    // Trim after truncation so a long title cannot produce a trailing hyphen.
    const stem = slugify(title).slice(0, 80).replace(/-$/, "");
    const slug = uniqueSlug(stem, usedSlugs);
    usedSlugs.add(slug);
    const heading = createSection("text", {
      name: title,
      title,
      body: "",
      eyebrow: "",
      buttonLabel: "",
    });
    project.pages.push(page(title, slug, "", [heading], project.name));
  }
  return { issues, project: upgradeProject(project) };
}
