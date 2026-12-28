import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";

import ts from "typescript";

import { hasClientDirective, type Occurrence, type RuleScope, scanFile } from "./rules";

const SOURCE = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/u;
const DECLARATION_OR_CONFIG = /(?:\.d\.[cm]?ts$|\.config\.[cm]?[jt]s$)/u;
const TEST_FILE = /(?:\.(?:test|spec)\.[cm]?[jt]sx?$|\/__(?:tests|mocks|fixtures)__\/)/u;
const TEST_DIRECTORIES = new Set(["e2e", "test", "tests"]);
const NOT_SHIPPED_DIRECTORIES = new Set(["node_modules", "dist", "build", "coverage", "scripts"]);

export interface Workspace {
  key: string;
  dir: string;
  scope: RuleScope;
}

interface Files {
  sources: string[];
  tests: string[];
}

const collectFiles = (dir: string, inTests = false): Files => {
  const files: Files = { sources: [], tests: [] };
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (NOT_SHIPPED_DIRECTORIES.has(name) || name.startsWith(".")) {
        continue;
      }
      const nested = collectFiles(path, inTests || TEST_DIRECTORIES.has(name));
      files.sources.push(...nested.sources);
      files.tests.push(...nested.tests);
    } else if (SOURCE.test(name) && !DECLARATION_OR_CONFIG.test(name)) {
      const isTest = inTests || TEST_FILE.test(path.split(sep).join("/"));
      (isTest ? files.tests : files.sources).push(path);
    }
  }
  return files;
};

// Programs of different workspaces share the parsed and bound declaration files of node_modules; the TypeScript language service does the same.
const cachingHost = (cache: Map<string, ts.SourceFile>) => (options: ts.CompilerOptions) => {
  const host = ts.createCompilerHost(options, true);
  const getSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (fileName, languageVersion, onError, shouldCreate) => {
    const shareable = fileName.includes("/node_modules/");
    const settings =
      typeof languageVersion === "object"
        ? languageVersion
        : { languageVersion, impliedNodeFormat: undefined };
    const key = `${fileName}|${settings.languageVersion}|${settings.impliedNodeFormat}`;
    const cached = shareable ? cache.get(key) : undefined;
    if (cached) {
      return cached;
    }
    const file = getSourceFile(fileName, languageVersion, onError, shouldCreate);
    if (file && shareable) {
      cache.set(key, file);
    }
    return file;
  };
  return host;
};

type Edges = Map<string, string[]>;

const importedSpecifiers = (sourceFile: ts.SourceFile, withTypes: boolean) =>
  sourceFile.statements.flatMap((statement) => {
    const specifier =
      ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)
        ? statement.moduleSpecifier
        : undefined;
    const typeOnly =
      (ts.isImportDeclaration(statement) && statement.importClause?.isTypeOnly) ||
      (ts.isExportDeclaration(statement) && statement.isTypeOnly);
    return specifier && ts.isStringLiteral(specifier) && (withTypes || !typeOnly)
      ? [specifier.text]
      : [];
  });

const isReExportOnly = (sourceFile: ts.SourceFile) =>
  sourceFile.statements.every(
    (statement) =>
      ts.isImportDeclaration(statement) ||
      ts.isInterfaceDeclaration(statement) ||
      ts.isTypeAliasDeclaration(statement) ||
      (ts.isExportDeclaration(statement) && statement.moduleSpecifier !== undefined)
  );

const importEdges = (
  program: ts.Program,
  options: ts.CompilerOptions,
  host: ts.ModuleResolutionHost,
  withTypes: boolean
): Edges => {
  const edges: Edges = new Map();
  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile || sourceFile.fileName.includes("/node_modules/")) {
      continue;
    }
    edges.set(
      sourceFile.fileName,
      importedSpecifiers(sourceFile, withTypes).flatMap((specifier) => {
        const target = ts.resolveModuleName(specifier, sourceFile.fileName, options, host)
          .resolvedModule?.resolvedFileName;
        return target ? [target] : [];
      })
    );
  }
  return edges;
};

const reachableFrom = (roots: Iterable<string>, edges: Edges) => {
  const reached = new Set<string>(roots);
  for (const file of reached) {
    for (const target of edges.get(file) ?? []) {
      reached.add(target);
    }
  }
  return reached;
};

interface Manifest {
  main?: string;
  bin?: string | Record<string, string>;
  exports?: unknown;
}

const targetsOf = (value: unknown): string[] => {
  if (typeof value === "string") {
    return [value];
  }
  return value && typeof value === "object" ? Object.values(value).flatMap(targetsOf) : [];
};

const BUILT_MODULE = /^(?:\.\/)?dist\/(.+)\.[cm]?js$/u;
const FRAMEWORK_ENTRY =
  /^src\/(?:app\/|pages\/|(?:payload\.config|middleware|proxy|instrumentation)\.[cm]?[jt]sx?$)/u;

const publishedModules = (dir: string) => {
  const path = join(dir, "package.json");
  if (!existsSync(path)) {
    return [];
  }
  const { main, bin, exports } = JSON.parse(readFileSync(path, "utf-8")) as Manifest;
  return [
    ...new Set(
      targetsOf([main, bin, exports]).flatMap((target) => BUILT_MODULE.exec(target)?.[1] ?? [])
    ),
  ];
};

const sourceOf = (dir: string, module: string, sources: string[]) => {
  const named = sources.map((file) => ({
    file,
    name: relative(join(dir, "src"), file).split(sep).join("/").replace(SOURCE, ""),
  }));
  const exact = named.filter(({ name }) => name === module);
  // A bundled entry can have another folder in dist than in src.
  const matches =
    exact.length > 0
      ? exact
      : named.filter(({ name }) => basename(name) === basename(module) && module !== "index");
  if (matches.length === 0) {
    throw new Error(`${dir}/package.json publishes dist/${module}, which has no source in src`);
  }
  return matches.map(({ file }) => file);
};

// Nothing inside the workspace has to import these files: other projects or the framework load them.
const entryPoints = (dir: string, edges: Edges, sources: string[]) => [
  ...publishedModules(dir).flatMap((module) => sourceOf(dir, module, sources)),
  ...[...edges.keys()].filter((file) =>
    FRAMEWORK_ENTRY.test(relative(dir, file).split(sep).join("/"))
  ),
];

// A file that only tests import is test support, whatever its name, unless it is an entry point.
const testSupport = (edges: Edges, tests: string[], entries: string[]) => {
  const importers = new Map<string, string[]>();
  for (const [file, targets] of edges) {
    for (const target of targets) {
      importers.set(target, [...(importers.get(target) ?? []), file]);
    }
  }
  const testOnly = new Set(importers.keys());
  for (const entry of entries) {
    testOnly.delete(entry);
  }
  const known = new Set(tests);
  for (let changed = true; changed;) {
    changed = false;
    for (const file of testOnly) {
      const outsider = importers
        .get(file)
        ?.some((importer) => !(known.has(importer) || testOnly.has(importer)));
      if (outsider) {
        testOnly.delete(file);
        changed = true;
      }
    }
  }
  return testOnly;
};

// Payload generates this file to hand admin components to the browser bundle.
const PAYLOAD_IMPORT_MAP = "/admin/importMap.js";

// Code that only a "use client" module reaches runs in the browser; a client module that server code imports also renders on the server.
const clientCode = (
  program: ts.Program,
  options: ts.CompilerOptions,
  host: ts.ModuleResolutionHost,
  tests: Set<string>
) => {
  const edges = importEdges(program, options, host, false);
  const directive = program
    .getSourceFiles()
    .filter((file) => !file.isDeclarationFile && hasClientDirective(file));
  const isBarrel = new Map(
    program.getSourceFiles().map((file) => [file.fileName, isReExportOnly(file)])
  );
  const client = reachableFrom(
    directive.map((file) => file.fileName),
    edges
  );
  const importedByServer = new Set<string>();
  const through = (target: string, seen = new Set<string>()) => {
    if (seen.has(target)) {
      return;
    }
    seen.add(target);
    importedByServer.add(target);
    if (isBarrel.get(target)) {
      for (const next of edges.get(target) ?? []) {
        through(next, seen);
      }
    }
  };
  for (const [file, targets] of edges) {
    if (
      client.has(file) ||
      isBarrel.get(file) ||
      tests.has(file) ||
      file.endsWith(PAYLOAD_IMPORT_MAP)
    ) {
      continue;
    }
    for (const target of targets) {
      through(target);
    }
  }
  return new Set([...client].filter((file) => !importedByServer.has(file)));
};

export const createScanner = () => {
  const hostFor = cachingHost(new Map());
  return (workspace: Workspace): Occurrence[] => {
    const configPath = join(workspace.dir, "tsconfig.json");
    const parsed = existsSync(configPath)
      ? ts.getParsedCommandLineOfConfigFile(
          configPath,
          {},
          { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => undefined }
        )
      : undefined;
    const options: ts.CompilerOptions = {
      ...parsed?.options,
      noEmit: true,
      allowJs: true,
      checkJs: false,
    };
    const { sources, tests } = collectFiles(workspace.dir);
    const host = hostFor(options);
    const program = ts.createProgram({ rootNames: [...sources, ...tests], options, host });
    const checker = program.getTypeChecker();
    const client = clientCode(program, options, host, new Set(tests));
    const allEdges = importEdges(program, options, host, true);
    const support = testSupport(allEdges, tests, entryPoints(workspace.dir, allEdges, sources));
    return sources.flatMap((file) => {
      const sourceFile = program.getSourceFile(file);
      return sourceFile && !support.has(sourceFile.fileName)
        ? scanFile(checker, sourceFile, workspace.scope, client.has(sourceFile.fileName)).map(
            (occurrence) => ({
              ...occurrence,
              file: relative(workspace.dir, occurrence.file).split(sep).join("/"),
            })
          )
        : [];
    });
  };
};
