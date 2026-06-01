export const DEFAULT_EXCLUDES = [
  ".git/**",
  "**/.git/**",
  "node_modules/**",
  "**/node_modules/**",
  "dist/**",
  "**/dist/**",
  "build/**",
  "**/build/**",
  "coverage/**",
  "**/coverage/**",
  "vendor/**",
  "**/vendor/**",
  "*.lock",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock"
];

export function normalizeGitPath(rawPath: string): string {
  let path = rawPath.trim().replace(/\r/g, "").replace(/\\/g, "/");

  if (path.startsWith('"') && path.endsWith('"')) {
    path = path.slice(1, -1);
  }

  path = path.replace(/\{([^{}]*) => ([^{}]*)\}/g, (_match, _from, to) => to);

  if (path.includes(" => ")) {
    path = path.slice(path.lastIndexOf(" => ") + 4);
  }

  return path
    .replace(/^\{/, "")
    .replace(/\}$/, "")
    .replace(/^\.\/+/, "")
    .replace(/\/+/g, "/");
}

export function moduleForPath(path: string, depth: number): string {
  const normalized = normalizeGitPath(path);
  const parts = normalized.split("/").filter(Boolean);

  if (parts.length === 0) {
    return ".";
  }

  if (parts.length === 1 || depth <= 0) {
    return ".";
  }

  return parts.slice(0, Math.min(depth, parts.length - 1)).join("/");
}

export function makePathFilter(include: string[], exclude: string[]): (path: string) => boolean {
  const includeMatchers = include.map(globToRegExp);
  const excludeMatchers = exclude.map(globToRegExp);

  return (path: string) => {
    const normalized = normalizeGitPath(path);
    const included =
      includeMatchers.length === 0 || includeMatchers.some((matcher) => matcher.test(normalized));
    const excluded = excludeMatchers.some((matcher) => matcher.test(normalized));
    return included && !excluded;
  };
}

function globToRegExp(pattern: string): RegExp {
  let normalized = normalizeGitPath(pattern);

  if (normalized.endsWith("/")) {
    normalized += "**";
  }

  const hasSlash = normalized.includes("/");
  const escaped = normalized
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "\u0000")
    .replace(/\*/g, "[^/]*")
    .replace(/\u0000/g, ".*");

  const source = hasSlash ? `^${escaped}$` : `(^|/)${escaped}$`;
  return new RegExp(source);
}
