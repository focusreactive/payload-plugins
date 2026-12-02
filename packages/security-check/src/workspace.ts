import { existsSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import ts from "typescript";

import { type Occurrence, type RuleScope, scanFile } from "./rules";

const SOURCE = /\.(?:ts|tsx|mts|cts)$/u;
const SKIPPED = /(?:\.d\.ts$|\.(?:test|spec)\.tsx?$|\/__(?:tests|mocks|fixtures)__\/)/u;

export interface Workspace {
  key: string;
  dir: string;
  scope: RuleScope;
  skip: RegExp | undefined;
}

const sourceFiles = (dir: string, skip: RegExp | undefined): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === "node_modules") {
      return [];
    }
    if (statSync(path).isDirectory()) {
      return sourceFiles(path, skip);
    }
    const normalized = path.split(sep).join("/");
    return SOURCE.test(name) && !SKIPPED.test(normalized) && !skip?.test(normalized) ? [path] : [];
  });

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

export const createScanner = () => {
  const hostFor = cachingHost(new Map());
  return (workspace: Workspace): Occurrence[] => {
    const srcDir = join(workspace.dir, "src");
    const configPath = join(workspace.dir, "tsconfig.json");
    const parsed = existsSync(configPath)
      ? ts.getParsedCommandLineOfConfigFile(
          configPath,
          {},
          { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => undefined }
        )
      : undefined;
    const options: ts.CompilerOptions = { ...parsed?.options, noEmit: true, allowJs: false };
    const files = sourceFiles(srcDir, workspace.skip);
    const program = ts.createProgram({ rootNames: files, options, host: hostFor(options) });
    const checker = program.getTypeChecker();
    return files.flatMap((file) => {
      const sourceFile = program.getSourceFile(file);
      return sourceFile
        ? scanFile(checker, sourceFile, workspace.scope).map((occurrence) => ({
            ...occurrence,
            file: relative(workspace.dir, occurrence.file).split(sep).join("/"),
          }))
        : [];
    });
  };
};
