import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

type Severity = "low" | "moderate" | "high" | "critical";

interface Advisory {
  url: string;
  title: string;
  severity: Severity;
  vulnerable_versions: string;
}

interface IgnoreEntry {
  package: string;
  advisories: string[];
  reason: string;
  expires: string;
}

interface Dependencies {
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

interface LockWorkspace extends Dependencies {
  name: string;
}

type LockPackage = [spec: string, registry?: string, info?: Dependencies];

interface Lock {
  workspaces: Record<string, LockWorkspace>;
  packages: Record<string, LockPackage>;
}

interface Installed {
  name: string;
  version: string;
  chain: string[];
}

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const IGNORE_FILE = "scripts/audit-ignore.json";
const SEVERITIES: Severity[] = ["critical", "high", "moderate", "low"];
const MIN_REASON_LENGTH = 20;
const MAX_IGNORE_DAYS = 180;
const DAY_MS = 86_400_000;
const GHSA_ID = /^GHSA(-[23456789cfghjmpqrvwx]{4}){3}$/u;

const lock = Bun.JSONC.parse(readFileSync(join(ROOT, "bun.lock"), "utf-8")) as Lock;
const ignoreList = JSON.parse(readFileSync(join(ROOT, IGNORE_FILE), "utf-8")) as IgnoreEntry[];
const today = new Date().toISOString().slice(0, 10);
const latestExpiry = new Date(Date.now() + MAX_IGNORE_DAYS * DAY_MS).toISOString().slice(0, 10);

const isCalendarDate = (value: string) => {
  const date = new Date(`${value}T00:00:00Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
    !Number.isNaN(date.getTime()) &&
    date.toISOString().startsWith(value)
  );
};

const nameAndVersion = (spec: string) => {
  const at = spec.lastIndexOf("@");
  return { name: spec.slice(0, at), version: spec.slice(at + 1) };
};

const keySegments = (key: string) =>
  key.split("/").reduce<string[]>((segments, part) => {
    const last = segments.at(-1);
    if (last?.startsWith("@") && !last.includes("/"))
      segments[segments.length - 1] = `${last}/${part}`;
    else segments.push(part);
    return segments;
  }, []);

const resolve = (fromKey: string, dependency: string) => {
  const scope = keySegments(fromKey);
  for (let depth = scope.length; depth >= 0; depth -= 1) {
    const key = [...scope.slice(0, depth), dependency].join("/");
    if (lock.packages[key]) return key;
  }
  return undefined;
};

const dependencyNames = ({ dependencies, optionalDependencies }: Dependencies = {}) => [
  ...Object.keys(dependencies ?? {}),
  ...Object.keys(optionalDependencies ?? {}),
];

const publishedWorkspaces = Object.entries(lock.workspaces).filter(([path]) => {
  if (path === "") return false;
  const manifest = JSON.parse(readFileSync(join(ROOT, path, "package.json"), "utf-8"));
  return manifest.private !== true;
});

const runtimeTree = () => {
  const installed = new Map<string, Installed>();
  const queue: { key: string; dependencies: string[]; chain: string[] }[] = publishedWorkspaces.map(
    ([, workspace]) => ({
      chain: [workspace.name],
      dependencies: dependencyNames(workspace),
      key: workspace.name,
    })
  );
  const visitedWorkspaces = new Set(queue.map(({ key }) => key));

  for (let item = queue.shift(); item; item = queue.shift()) {
    for (const dependency of item.dependencies) {
      const key = resolve(item.key, dependency);
      const entry = key ? lock.packages[key] : undefined;
      if (!(key && entry) || installed.has(key)) continue;
      const { name, version } = nameAndVersion(entry[0]);
      const chain = [...item.chain, dependency];
      if (version.startsWith("workspace:")) {
        const workspace = lock.workspaces[version.slice("workspace:".length)];
        if (workspace && !visitedWorkspaces.has(workspace.name)) {
          visitedWorkspaces.add(workspace.name);
          queue.push({ chain, dependencies: dependencyNames(workspace), key: workspace.name });
        }
        continue;
      }
      installed.set(key, { chain, name, version });
      queue.push({ chain, dependencies: dependencyNames(entry[2]), key });
    }
  }
  return [...installed.values()];
};

const readAudit = (): Record<string, Advisory[]> => {
  const audit = Bun.spawnSync(["bun", "audit", "--json"], {
    cwd: ROOT,
    stderr: "pipe",
    stdout: "pipe",
  });
  const output = audit.stdout.toString().trim();
  if (output === "" && audit.exitCode === 0) return {};
  try {
    return JSON.parse(output);
  } catch {
    process.stderr.write(
      `bun audit did not return JSON (exit ${audit.exitCode}):\n${audit.stderr}\n`
    );
    process.exit(2);
  }
};

const invalidEntries = ignoreList.filter(
  (entry) =>
    !entry.package ||
    !Array.isArray(entry.advisories) ||
    entry.advisories.length === 0 ||
    !entry.advisories.every((id) => GHSA_ID.test(id)) ||
    (entry.reason?.trim().length ?? 0) < MIN_REASON_LENGTH ||
    !isCalendarDate(entry.expires) ||
    entry.expires > latestExpiry
);
if (invalidEntries.length > 0) {
  process.stderr.write(
    `${IGNORE_FILE}: every entry needs the package, its GHSA ids, a reason of at least ${MIN_REASON_LENGTH} characters and an expires date (YYYY-MM-DD, at most ${MAX_IGNORE_DAYS} days ahead):\n${JSON.stringify(invalidEntries, null, 2)}\n`
  );
  process.exit(2);
}

const advisoryId = (advisory: Advisory) => advisory.url.split("/").at(-1) ?? advisory.url;
const runtime = runtimeTree();
const audit = readAudit();
const failures: string[] = [];
const ignored = new Map<IgnoreEntry, string[]>();
const devOnly = new Map<string, Map<Severity, number>>();
const seen = new Set<string>();
const ignoreKey = (name: string, id: string) => `${name} ${id}`;
const counts = new Map<Severity, number>();

for (const [name, advisories] of Object.entries(audit)) {
  for (const advisory of advisories) {
    counts.set(advisory.severity, (counts.get(advisory.severity) ?? 0) + 1);
    const affected = runtime.filter(
      (item) =>
        item.name === name && Bun.semver.satisfies(item.version, advisory.vulnerable_versions)
    );
    if (affected.length === 0) {
      const bySeverity = devOnly.get(name) ?? new Map<Severity, number>();
      bySeverity.set(advisory.severity, (bySeverity.get(advisory.severity) ?? 0) + 1);
      devOnly.set(name, bySeverity);
      continue;
    }
    const id = advisoryId(advisory);
    seen.add(ignoreKey(name, id));
    const entry = ignoreList.find(
      (candidate) => candidate.package === name && candidate.advisories.includes(id)
    );
    if (entry && entry.expires >= today) {
      ignored.set(entry, [...(ignored.get(entry) ?? []), `${advisory.severity} ${id}`]);
      continue;
    }
    const versions = [...new Set(affected.map((item) => item.version))].join(", ");
    const line = `${advisory.severity.padEnd(8)} ${id} ${name}@${versions} ${advisory.title}\n           via ${affected[0]?.chain.join(" > ")}`;
    failures.push(entry ? `${line}\n           ignore entry expired on ${entry.expires}` : line);
  }
}

const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
const bySeverity = SEVERITIES.map((severity) => `${counts.get(severity) ?? 0} ${severity}`).join(
  ", "
);
process.stdout.write(
  `bun audit: ${total} advisories (${bySeverity}) in ${Object.keys(audit).length} packages.\n` +
    `Runtime tree of ${publishedWorkspaces.length} published workspaces: ${runtime.length} installed packages.\n\n`
);

if (devOnly.size > 0) {
  process.stdout.write(
    "Not in a published package's runtime tree (dev tooling, tests, private apps):\n"
  );
  for (const [name, severities] of [...devOnly].sort(([a], [b]) => a.localeCompare(b))) {
    const summary = SEVERITIES.filter((severity) => severities.has(severity))
      .map((severity) => `${severities.get(severity)} ${severity}`)
      .join(", ");
    process.stdout.write(`  ${name}: ${summary}\n`);
  }
  process.stdout.write("\n");
}

if (ignored.size > 0) {
  process.stdout.write(`Reviewed in ${IGNORE_FILE}:\n`);
  for (const [entry, advisories] of ignored) {
    process.stdout.write(
      `  ${entry.package} until ${entry.expires}: ${advisories.join(", ")}\n    ${entry.reason}\n`
    );
  }
  process.stdout.write("\n");
}

const stale = ignoreList.flatMap((entry) =>
  entry.advisories
    .filter((id) => !seen.has(ignoreKey(entry.package, id)))
    .map((id) => `  ${entry.package} ${id}`)
);
if (stale.length > 0) {
  process.stdout.write(
    `Ids in ${IGNORE_FILE} that no longer match a runtime advisory, remove them:\n${stale.join("\n")}\n\n`
  );
}

if (failures.length > 0) {
  process.stdout.write(
    `Advisories in a published package's runtime tree:\n  ${failures.join("\n  ")}\n\n` +
      `Refresh bun.lock if the dependents already allow a fixed version, or upgrade the dependency of the published package that pulls it in.\n` +
      `If no fix exists, add a reviewed entry to ${IGNORE_FILE}.\n`
  );
  process.exit(1);
}

process.stdout.write("No unreviewed advisory reaches a published package's runtime tree.\n");
