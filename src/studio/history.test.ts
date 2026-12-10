// @vitest-environment happy-dom
import { beforeEach, expect, it } from "vitest";
import { createProject } from "./templates";
import { useStudio } from "./store";
import type { Project } from "./model";

const s = () => useStudio.getState();
function load(project: Project) {
  useStudio.setState({
    project,
    past: [],
    future: [],
    selected: null,
    selectedBlock: null,
    activePage: project.pages[0].id,
    saveError: "",
  });
}
beforeEach(() => localStorage.clear());

it("starts a new undo step when typing right after an undo", () => {
  const p = createProject();
  load(p);
  const sec = p.pages[0].sections.find((x) => x.title !== undefined)!;
  s().updateSection(sec.id, { name: "A" });
  s().updateSection(sec.id, { title: "T1" });
  s().undo();
  s().updateSection(sec.id, { title: "T2" });
  s().undo();
  const back = s().project.pages[0].sections.find((x) => x.id === sec.id)!;
  expect(back.name).toBe("A");
});

it("opening another website leaves nothing to undo back to", () => {
  load(createProject("botanical", "First"));
  s().openProject(createProject("blank", "Second"));
  expect(s().past).toEqual([]);
  s().undo();
  expect(s().project.template).toBe("blank");
});
