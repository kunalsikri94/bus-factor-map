import { describe, expect, it } from "vitest";
import { makePathFilter, moduleForPath, normalizeGitPath } from "../src/path-utils.js";

describe("path utilities", () => {
  it("normalizes git rename paths", () => {
    expect(normalizeGitPath("src/{old => new}/file.ts")).toBe("src/new/file.ts");
    expect(normalizeGitPath("{old-name.ts => new-name.ts}")).toBe("new-name.ts");
    expect(normalizeGitPath("src/old.ts => src/new.ts")).toBe("src/new.ts");
  });

  it("groups files into modules by depth", () => {
    expect(moduleForPath("src/core/graph/owner.ts", 2)).toBe("src/core");
    expect(moduleForPath("README.md", 2)).toBe(".");
    expect(moduleForPath("src/core/graph/owner.ts", 1)).toBe("src");
  });

  it("filters include and exclude globs", () => {
    const filter = makePathFilter(["src/**"], ["**/*.snap", "generated/**"]);

    expect(filter("src/analyze.ts")).toBe(true);
    expect(filter("src/view.snap")).toBe(false);
    expect(filter("generated/file.ts")).toBe(false);
    expect(filter("README.md")).toBe(false);
  });
});
