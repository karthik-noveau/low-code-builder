import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  buildBriefDraft,
  MAX_BRIEF_LENGTH,
  reviewSiteBrief,
} from "../../src/brand/site-brief";
import { decodeProject } from "../../backend/project";
import { renderPage } from "../../src/studio/export";
import {
  MAX_SITE_PAGES,
  validateProject,
  type TemplateId,
} from "../../src/studio/model";
import { createProject } from "../../src/studio/templates";

describe("business brief intake", () => {
  it.each([
    ["A shop with loyalty points", "volt"],
    ["Grocery store", "freshbasket"],
    ["A café with reservations", "table"],
    ["A clinic taking appointments", "glow"],
    ["Repair visits with technicians", "fixright"],
    ["Evening classes", "brightminds"],
    ["Gym memberships", "pulse"],
    ["An events business", "studio"],
    ["A photography portfolio", "folio"],
    ["An ecommerce site", "botanical"],
    ["A supplier portal", "blank"],
    ["A bookshopper newsletter", "blank"],
  ])("suggests a reusable starting point for %s", (input, expected) => {
    expect(reviewSiteBrief(input).suggestedTemplate).toBe(expected);
  });

  it("keeps free text and unknown directives available for review, separate from public content", () => {
    const text =
      "A field service business\r\nIntegration: sync with our custom ERP\r\nPages: Coverage, Team\r\nAccent color: #AbC";
    const brief = reviewSiteBrief(text);
    expect(brief).toMatchObject({
      pages: ["Coverage", "Team"],
      accent: "#aabbcc",
      issues: [],
      notes: [
        "A field service business",
        "Integration: sync with our custom ERP",
      ],
    });
    const draft = buildBriefDraft(brief, "blank", "North Works").project!;
    expect(draft.template).toBe("blank");
    expect(JSON.stringify(draft)).not.toContain("custom ERP");
    expect(draft.theme.accent).toBe("#aabbcc");
  });

  it.each([
    "  ",
    "x".repeat(MAX_BRIEF_LENGTH + 1),
    "Pages:",
    "Pages: A,,B",
    "Accent: blue",
    "Accent: #ff00ff99",
    "Accent: #abc\nAccent: #def",
  ])("holds creation on an invalid or ambiguous input (%#)", (input) => {
    const brief = reviewSiteBrief(input);
    expect(brief.issues.length).toBeGreaterThan(0);
    expect(buildBriefDraft(brief, "blank", "Atlas").project).toBeUndefined();
  });

  it("accepts equivalent accents and normalizes case and repeated page names", () => {
    const brief = reviewSiteBrief(
      "Page: Home\nPages: Journal, JOURNAL\nAccent: #BAD\nAccent Colour: #bbaadd",
    );
    const { issues, project } = buildBriefDraft(brief, "blank", "Atlas");
    expect(issues).toEqual([]);
    expect(project?.pages.map((p) => p.name)).toEqual(["Home", "Journal"]);
    expect(project?.theme.accent).toBe("#bbaadd");
  });

  it("keeps stable, distinct public addresses including reserved and international titles", () => {
    const brief = reviewSiteBrief(
      "Pages: Index, Offline, Thanks, A+B, A B, यात्रा, यात्रा विवरण, " +
        "a".repeat(79) +
        " final",
    );
    const draft = buildBriefDraft(brief, "blank", "Atlas").project!;
    expect(draft.pages.map((p) => p.slug)).toEqual([
      "",
      "offline-2",
      "thanks-2",
      "a-b",
      "a-b-2",
      "page",
      "page-2",
      "a".repeat(79),
    ]);
    expect(validateProject(draft)).toBe(true);
  });

  it("counts template pages in the save limit and allows the exact boundary", () => {
    const template: TemplateId = "glow";
    const available = MAX_SITE_PAGES - createProject(template).pages.length;
    const titles = Array.from({ length: available }, (_, i) => "Program " + i);
    const text = "Pages: " + titles.join(", ");
    const exact = buildBriefDraft(reviewSiteBrief(text), template, "Fern");
    expect(exact.project?.pages).toHaveLength(MAX_SITE_PAGES);
    const over = buildBriefDraft(
      reviewSiteBrief(text + ", One more"),
      template,
      "Fern",
    );
    expect(over.project).toBeUndefined();
    expect(over.issues[0]).toContain("50 pages");
  });

  it("round-trips through cloud validation and renders editable pages with navigation and working template forms", () => {
    const brief = reviewSiteBrief(
      "A salon taking appointments\nPages: Aftercare\nAccent: #005577",
    );
    const draft = buildBriefDraft(
      brief,
      brief.suggestedTemplate,
      "Elm",
    ).project!;
    const { project } = decodeProject(gzipSync(JSON.stringify(draft)));
    expect(project).toEqual(draft);
    expect(project.app?.forms.length).toBeGreaterThan(0);
    const aftercare = project.pages.find((p) => p.slug === "aftercare")!;
    expect(aftercare.sections[0].root).toBeDefined();
    const html = renderPage(project, aftercare);
    expect(html).toMatch(/<h1[^>]*>Aftercare<\/h1>/);
    expect(html).toContain("#005577");
    expect(renderPage(project, project.pages[0])).toContain("aftercare.html");
  });
});
