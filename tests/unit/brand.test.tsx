// @vitest-environment happy-dom
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { PublicSite } from "../../src/brand/PublicSite";
import { StartPage } from "../../src/brand/StartPage";
import { HomePage } from "../../src/brand/HomePage";
import {
  Dashboard,
  NewWebsite,
  AuthPage,
} from "../../src/brand/WorkspacePages";
import {
  BRAND_SITE,
  movedPaths,
  safeDestination,
  publicPaths,
  previewPaths,
  privatePaths,
} from "../../src/brand/navigation";
import * as cloud from "../../src/cloud/client";

vi.mock("../../src/cloud/client", async (original) => ({
  ...(await original<typeof import("../../src/cloud/client")>()),
  initializeCloud: vi.fn(),
  listSites: vi.fn(),
  createSite: vi.fn(),
  saveDraft: vi.fn(),
  signIn: vi.fn(),
}));
const account = { id: "qa-local", email: "qa@local.test" };
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  history.replaceState({}, "", "/");
  vi.mocked(cloud.initializeCloud).mockResolvedValue({
    config: { enabled: true, mode: "local" },
    account,
  });
});
afterEach(cleanup);

describe("branded public pages", () => {
  it.each(publicPaths)(
    "renders %s with a single main heading and working internal links",
    (path) => {
      const { container } = render(<PublicSite path={path} />);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      for (const anchor of container.querySelectorAll("a[href]")) {
        const href = anchor.getAttribute("href")!;
        if (href.startsWith(BRAND_SITE)) continue;
        if (!href.startsWith("/")) continue;
        expect([...publicPaths, ...privatePaths, ...previewPaths]).toContain(
          href.split(/[?#]/)[0],
        );
      }
    },
  );
  it("filters templates by category and search with an actionable empty state", () => {
    render(<PublicSite path="/templates" />);
    fireEvent.click(screen.getByRole("button", { name: "Food" }));
    expect(
      screen.getByRole("link", { name: "Preview Sunday Table" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("link", { name: "Preview Botanical" }),
    ).toBeNull();
    fireEvent.change(
      screen.getByRole("textbox", { name: "Search templates" }),
      { target: { value: "missing" } },
    );
    expect(
      screen.queryByRole("link", { name: "Preview Sunday Table" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /See all templates/ }));
    expect(
      screen.getByRole("link", { name: "Preview Botanical" }),
    ).toBeTruthy();
  });
  it("lets a visitor pick a business on the home page and carries it to sign-up", () => {
    render(<HomePage />);
    fireEvent.click(screen.getByRole("radio", { name: "Restaurant" }));
    expect(screen.getByText("Template · Sunday Table")).toBeTruthy();
    expect(
      (
        screen.getByRole("combobox", {
          name: "Kind of business",
        }) as HTMLSelectElement
      ).value,
    ).toBe("table");
    fireEvent.change(screen.getByRole("textbox", { name: "Business name" }), {
      target: { value: "Fern & Co." },
    });
    expect(screen.getByText("fern-and-co.skynoveau.site")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: /Preview this template/ })
        .getAttribute("href"),
    ).toBe("/templates/table");
  });
  it("opens the Build menu and previews the business you point at", () => {
    render(<PublicSite path="/templates" />);
    const build = screen.getByRole("button", { name: /Build/ });
    fireEvent.click(build);
    expect(build.getAttribute("aria-expanded")).toBe("true");
    fireEvent.mouseEnter(screen.getByRole("link", { name: /Salon & clinic/ }));
    expect(
      screen
        .getByRole("link", { name: "Start with Glow Studio" })
        .getAttribute("href"),
    ).toBe("/new?template=glow");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(build.getAttribute("aria-expanded")).toBe("false");
  });
  it("opens mobile navigation with the correct accessible state", () => {
    render(<PublicSite path="/templates" />);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    expect(
      screen
        .getByRole("button", { name: "Close navigation" })
        .getAttribute("aria-expanded"),
    ).toBe("true");
  });
  it("starts the builder at sign-in, not a second marketing home", () => {
    // The brand site tells the story; "/" is the workspace's front door.
    expect(publicPaths).not.toContain("/");
    expect(privatePaths).toContain("/");
    for (const [path, to] of Object.entries(movedPaths)) {
      expect(publicPaths).not.toContain(path);
      expect(to.startsWith(BRAND_SITE)).toBe(true);
    }
  });
  it("signs up with the business name in one step and opens it", async () => {
    vi.mocked(cloud.initializeCloud).mockResolvedValue({
      config: { enabled: true, mode: "local" },
    });
    vi.mocked(cloud.signIn).mockResolvedValue(undefined);
    render(<StartPage />);
    fireEvent.change(
      await screen.findByRole("textbox", { name: "Business name" }),
      { target: { value: "Fern & Co." } },
    );
    // The tiles pick up the name before any account exists.
    expect(screen.getAllByText("Fern & Co.").length).toBeGreaterThan(0);
    expect(screen.getByText("fernandco.com")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Restaurant" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "new@local.test" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "a-long-test-pass" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Start building/ }));
    await waitFor(() =>
      expect(cloud.signIn).toHaveBeenCalledWith(
        "register",
        "new@local.test",
        "a-long-test-pass",
      ),
    );
  });
  it("keeps sign-in redirects inside the workspace", () => {
    expect(safeDestination("/editor?site=abc")).toBe("/editor?site=abc");
    for (const path of [
      "//evil.test",
      "/editor\\evil",
      "/editor-other",
      "https://evil.test",
    ])
      expect(safeDestination(path)).toBe("/workspace");
  });
});

describe("workspace pages", () => {
  it("shows saved projects and filters published websites", async () => {
    vi.mocked(cloud.listSites).mockResolvedValue({
      sites: [
        {
          id: "one",
          name: "Fern House",
          template: "botanical",
          status: "published",
          version: 3,
          updatedAt: new Date().toISOString(),
          publishedRelease: "live",
        },
        {
          id: "two",
          name: "Sunday",
          template: "table",
          status: "draft",
          version: 1,
          updatedAt: new Date().toISOString(),
        },
      ],
    });
    render(<Dashboard />);
    expect(
      (
        await screen.findByRole("link", { name: "Edit Fern House" })
      ).getAttribute("href"),
    ).toBe("/editor?site=one");
    fireEvent.click(
      screen.getByRole("button", { name: "Published", exact: true }),
    );
    expect(screen.queryByRole("link", { name: "Edit Sunday" })).toBeNull();
    fireEvent.change(screen.getByRole("textbox", { name: "Search websites" }), {
      target: { value: "absent" },
    });
    expect(screen.getByText(/No websites match/)).toBeTruthy();
  });
  it("creates the selected template, backs up the browser draft and saves it before opening", async () => {
    history.replaceState({}, "", "/new?template=table");
    localStorage.setItem("forma-studio-project-v1", '{"previous":"draft"}');
    const site = {
      id: "new-site",
      name: "Olive",
      version: 0,
      status: "draft",
      updatedAt: new Date().toISOString(),
    };
    vi.mocked(cloud.createSite).mockResolvedValue({ site });
    vi.mocked(cloud.saveDraft).mockRejectedValue(
      new Error("Connection interrupted"),
    );
    render(<NewWebsite />);
    await waitFor(() =>
      expect(
        screen
          .getByRole("button", { name: "Create your website" })
          .hasAttribute("disabled"),
      ).toBe(false),
    );
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Olive" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Create your website" }),
    );
    await screen.findByRole("alert");
    expect(cloud.createSite).toHaveBeenCalledWith("Olive");
    const saved = vi.mocked(cloud.saveDraft).mock.calls[0][1];
    expect(saved.template).toBe("table");
    expect(saved.name).toBe("Olive");
    expect(localStorage.getItem("forma-workspace-recovery")).toBe(
      '{"previous":"draft"}',
    );
    expect(
      JSON.parse(localStorage.getItem("forma-studio-project-v1")!),
    ).toEqual(saved);
    expect(
      screen.getByRole("link", { name: /Continue with your browser draft/ }),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Create your website" }),
    );
    await waitFor(() => expect(cloud.saveDraft).toHaveBeenCalledTimes(2));
    expect(cloud.createSite).toHaveBeenCalledTimes(1);
    expect(vi.mocked(cloud.saveDraft).mock.calls[1][1]).toEqual(saved);
  });
  it("requires a current, valid brief review and keeps the template path independent", async () => {
    render(<NewWebsite />);
    fireEvent.click(screen.getByRole("button", { name: "Site brief" }));
    const create = screen.getByRole("button", { name: "Create your website" });
    const brief = screen.getByLabelText("Business brief");
    expect(create.hasAttribute("disabled")).toBe(true);
    expect(
      screen
        .getByRole("button", { name: "Review brief" })
        .hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.change(brief, {
      target: { value: "Pages: Journal\nAccent: green" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review brief" }));
    expect(screen.getByRole("alert").textContent).toContain("hex accent color");
    expect(create.hasAttribute("disabled")).toBe(true);
    fireEvent.change(brief, { target: { value: "Pages: Journal" } });
    fireEvent.click(screen.getByRole("button", { name: "Review brief" }));
    await waitFor(() => expect(create.hasAttribute("disabled")).toBe(false));
    expect(
      screen.getByRole("list", { name: "Draft pages" }).textContent,
    ).toContain("Journal");
    fireEvent.change(brief, { target: { value: "Pages: Careers" } });
    expect(screen.queryByRole("list", { name: "Draft pages" })).toBeNull();
    expect(create.hasAttribute("disabled")).toBe(true);
    fireEvent.click(
      screen.getByRole("button", { name: "Templates", exact: true }),
    );
    expect(
      screen.getByRole("radio", { name: /Botanical/ }).getAttribute("value"),
    ).toBe("botanical");
    expect(create.hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Site brief" }));
    expect(
      (screen.getByLabelText("Business brief") as HTMLTextAreaElement).value,
    ).toBe("Pages: Careers");
    expect(create.hasAttribute("disabled")).toBe(true);
  });

  it("previews the requested page and saves the same customized brief project on a cloud retry", async () => {
    history.replaceState({}, "", "/new?mode=brief&name=North");
    const site = {
      id: "from-brief",
      name: "North",
      version: 0,
      status: "draft",
      updatedAt: "2026-12-01",
    };
    vi.mocked(cloud.createSite).mockResolvedValue({ site });
    vi.mocked(cloud.saveDraft).mockRejectedValue(new Error("Save interrupted"));
    localStorage.setItem("forma-studio-project-v1", '{"old":true}');
    const { container } = render(<NewWebsite />);
    fireEvent.change(screen.getByLabelText("Business brief"), {
      target: {
        value:
          "Our photography portfolio\nPages: Commissions\nAccent: #abc\nConnect a custom CRM.",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review brief" }));
    const starter = screen.getByRole("combobox", {
      name: "Starting point",
    }) as HTMLSelectElement;
    expect(starter.value).toBe("folio");
    fireEvent.change(starter, { target: { value: "blank" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Preview page" }), {
      target: { value: "commissions" },
    });
    expect(container.querySelector(".ns-viewport h1")?.textContent).toBe(
      "Commissions",
    );
    expect(screen.getByText("Connect a custom CRM.")).toBeTruthy();
    const create = screen.getByRole("button", { name: "Create your website" });
    await waitFor(() => expect(create.hasAttribute("disabled")).toBe(false));
    fireEvent.click(create);
    await screen.findByRole("alert");
    const saved = vi.mocked(cloud.saveDraft).mock.calls[0][1];
    expect(saved).toMatchObject({
      name: "North",
      template: "blank",
      theme: { accent: "#aabbcc" },
    });
    expect(saved.pages.map((p) => p.slug)).toEqual(["", "commissions"]);
    expect(
      JSON.parse(localStorage.getItem("forma-studio-project-v1")!),
    ).toEqual(saved);
    expect(localStorage.getItem("forma-workspace-recovery")).toBe(
      '{"old":true}',
    );
    vi.mocked(cloud.saveDraft).mockResolvedValueOnce({ site });
    fireEvent.click(create);
    await waitFor(() => expect(cloud.saveDraft).toHaveBeenCalledTimes(2));
    expect(cloud.createSite).toHaveBeenCalledTimes(1);
    expect(vi.mocked(cloud.saveDraft).mock.calls[1][1]).toEqual(saved);
  });

  it("opens an anonymous brief draft in the editor using browser storage", async () => {
    vi.mocked(cloud.initializeCloud).mockResolvedValue({
      config: { enabled: false },
    });
    history.replaceState({}, "", "/new?mode=brief&name=North");
    render(<NewWebsite />);
    fireEvent.change(screen.getByLabelText("Business brief"), {
      target: { value: "Pages: Journal" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review brief" }));
    const create = screen.getByRole("button", { name: "Create your website" });
    await waitFor(() => expect(create.hasAttribute("disabled")).toBe(false));
    fireEvent.click(create);
    const saved = JSON.parse(localStorage.getItem("forma-studio-project-v1")!);
    expect(saved.pages[1]).toMatchObject({ name: "Journal", slug: "journal" });
    expect(cloud.createSite).not.toHaveBeenCalled();
  });

  it("keeps an oversized pasted brief intact so the author can shorten it", async () => {
    history.replaceState({}, "", "/new?mode=brief");
    render(<NewWebsite />);
    const input = screen.getByLabelText(
      "Business brief",
    ) as HTMLTextAreaElement;
    expect(input.hasAttribute("maxlength")).toBe(false);
    const text = "a".repeat(16001);
    fireEvent.change(input, { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "Review brief" }));
    expect((await screen.findByRole("alert")).textContent).toContain("16,000");
    expect(input.value).toBe(text);
    expect(
      screen
        .getByRole("button", { name: "Create your website" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });

  it("shows sign-in errors without discarding the email", async () => {
    vi.mocked(cloud.initializeCloud).mockResolvedValue({
      config: { enabled: true, mode: "local" },
    });
    vi.mocked(cloud.signIn).mockRejectedValue(
      new Error("Incorrect email or password."),
    );
    render(<AuthPage />);
    fireEvent.change(
      await screen.findByRole("textbox", { name: "Email address" }),
      { target: { value: "qa@local.test" } },
    );
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "local-test-password" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Log in", exact: true }),
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Incorrect email",
    );
    expect(
      (
        screen.getByRole("textbox", {
          name: "Email address",
        }) as HTMLInputElement
      ).value,
    ).toBe("qa@local.test");
  });
});
