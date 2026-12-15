import { readFile } from "node:fs/promises";
import { transformAsync } from "@babel/core";

type ReactCompilerOptions = {
  include: RegExp;
  exclude?: RegExp;
  target: "18" | "19";
};

type CompiledSource = { code: string; map: string | null };

const isTsx = (path: string): boolean => path.endsWith(".tsx");

const compile = async (
  source: string,
  path: string,
  target: ReactCompilerOptions["target"]
): Promise<CompiledSource> => {
  const compiled = await transformAsync(source, {
    filename: path,
    babelrc: false,
    configFile: false,
    sourceMaps: true,
    parserOpts: { plugins: isTsx(path) ? ["typescript", "jsx"] : ["typescript"] },
    plugins: [["babel-plugin-react-compiler", { target }]],
  });
  if (!compiled?.code) throw new Error(`React Compiler returned nothing for ${path}`);
  return { code: compiled.code, map: compiled.map ? JSON.stringify(compiled.map) : null };
};

const withInlineMap = ({ code, map }: CompiledSource): string =>
  map
    ? `${code}\n//# sourceMappingURL=data:application/json;base64,${Buffer.from(map).toString("base64")}`
    : code;

export const reactCompilerForEsbuild = ({ include, exclude, target }: ReactCompilerOptions) => ({
  name: "react-compiler",
  setup(build: {
    onLoad: (
      options: { filter: RegExp },
      load: (args: {
        path: string;
      }) => Promise<{ contents: string; loader: "ts" | "tsx" } | undefined>
    ) => void;
  }) {
    build.onLoad({ filter: include }, async ({ path }) => {
      if (exclude?.test(path)) return;
      return {
        contents: withInlineMap(await compile(await readFile(path, "utf-8"), path, target)),
        loader: isTsx(path) ? "tsx" : "ts",
      };
    });
  },
});

export const reactCompilerForVite = ({ include, exclude, target }: ReactCompilerOptions) => ({
  name: "react-compiler",
  enforce: "pre" as const,
  async transform(source: string, id: string) {
    const [path = id] = id.split("?");
    if (!include.test(path) || exclude?.test(path)) return null;
    return compile(source, path, target);
  },
});
