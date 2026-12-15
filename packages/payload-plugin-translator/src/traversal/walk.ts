import type {
  Crossing,
  FoldAddress,
  IdPath,
  PathSegments,
  RegisteredLanguage,
  Slot,
} from "./contract.js";
import {
  CannotEnterLanguageError,
  TooManyCrossingsError,
  TraversalCycleError,
} from "./errors/index.js";
import { createRegistry, type Registry } from "./registry.js";

type LeafVisit = {
  language: RegisteredLanguage;
  node: unknown;
  cursor: unknown;
  value: unknown;
  slot?: Slot;
  idPath: IdPath;
  foldPath: FoldAddress;
  crossings: number;
  cross(crossing: Crossing): void;
};

type Visitor = {
  leaf(visit: LeafVisit): void;
};

type WalkOptions = {
  languages: readonly RegisteredLanguage[];
  entry: Crossing;
  visit: Visitor;
  maxCrossings?: number;
};

const DEFAULT_MAX_CROSSINGS = 8;

const extend = (path: IdPath, segments: PathSegments): IdPath =>
  segments.length === 0 ? path : [...path, ...segments];

/**
 * A node already stepped on the way here. The cursor is part of it because a language whose schema
 * lives beside the data walks the same schema node once per element — repetition is only a cycle
 * when the data position repeats too.
 */
type Frame = { node: unknown; cursor: unknown };

const isOnPath = (ancestors: readonly Frame[], node: unknown, cursor: unknown): boolean =>
  ancestors.some((frame) => Object.is(frame.node, node) && Object.is(frame.cursor, cursor));

function enterOrFail(
  language: RegisteredLanguage,
  crossing: Crossing,
  value: unknown,
  path: IdPath
): { nodes: readonly unknown[]; cursor: unknown } {
  let entered: { nodes: readonly unknown[]; cursor: unknown } | null;
  try {
    entered = language.enter({ value, context: crossing.context });
  } catch (error) {
    throw new CannotEnterLanguageError(crossing.languageId, path, error);
  }
  if (entered === null) throw new CannotEnterLanguageError(crossing.languageId, path);
  return entered;
}

type Activation = {
  registry: Registry;
  crossing: Crossing;
  value: unknown;
  visit: Visitor;
  path: IdPath;
  crossings: number;
  maxCrossings: number;
  foldPath: FoldAddress | null;
};

function activate(activation: Activation): void {
  const { registry, crossing, value, visit, path, crossings, maxCrossings, foldPath } = activation;
  if (crossings > maxCrossings) throw new TooManyCrossingsError(path, maxCrossings);

  const language = registry.get(crossing.languageId);
  const handedOver = crossing.placement === undefined ? value : crossing.placement.value;
  const entered = enterOrFail(language, crossing, handedOver, path);

  const descend = (
    nodes: readonly unknown[],
    cursor: unknown,
    here: IdPath,
    ancestors: readonly Frame[]
  ): void => {
    for (const node of nodes) {
      if (isOnPath(ancestors, node, cursor)) throw new TraversalCycleError(here);

      const step = language.step(node, cursor);
      if (step.kind === "skip") continue;

      if (step.kind === "children") {
        const deeper = [...ancestors, { node, cursor }];
        for (const child of step.items) {
          descend(child.nodes, child.cursor, extend(here, child.segments), deeper);
        }
        continue;
      }

      const idPath = extend(here, step.segments);
      const folded = foldPath ?? idPath;
      visit.leaf({
        language,
        node,
        cursor,
        value: step.value,
        slot: step.slot,
        idPath,
        foldPath: folded,
        crossings,
        cross: (next) =>
          activate({
            registry,
            crossing: next,
            value: step.value,
            visit,
            path: idPath,
            crossings: crossings + 1,
            maxCrossings,
            foldPath: folded,
          }),
      });
    }
  };

  descend(entered.nodes, entered.cursor, path, []);
}

export function walkLanguages(options: WalkOptions): void {
  const registry = createRegistry(options.languages);
  const maxCrossings = options.maxCrossings ?? DEFAULT_MAX_CROSSINGS;
  activate({
    registry,
    crossing: options.entry,
    value: undefined,
    visit: options.visit,
    path: [],
    crossings: 0,
    maxCrossings,
    foldPath: null,
  });
}
