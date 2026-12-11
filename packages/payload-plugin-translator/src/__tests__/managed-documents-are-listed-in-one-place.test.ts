import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { ALLOWED } from "./managedDocumentsAllowList.js";
import { scanManagedDocumentReads, type Hit } from "./scanManagedDocumentReads.js";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");

const filesIn = (dir: string): string[] => {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? filesIn(full) : [full];
  });
};

const theRealTree = (): Hit[] => {
  return filesIn(SRC).flatMap((file) => {
    return scanManagedDocumentReads(relative(SRC, file), readFileSync(file, "utf-8"));
  });
};

const rulesOf = (file: string, text: string): string[] => {
  return scanManagedDocumentReads(file, text).map(({ rule }) => rule);
};

const enumerating = (body: string): string => `
  import { managedDocumentsOf } from "./managedDocuments.js";
  export const modifier = (config, managed) => {
    for (const entry of managedDocumentsOf(config, managed)) {
      ${body}
    }
    return config;
  };
`;

describe("one place lists the managed documents", () => {
  describe("what the scan reports", () => {
    const reads: Array<[string, string, string]> = [
      [
        "a hand-walk of the config",
        "server/modules/x.ts",
        "for (const c of config.collections ?? []) {}",
      ],
      ["a destructuring", "server/modules/x.ts", "const { collections = [] } = config;"],
      [
        "a destructured parameter",
        "server/modules/x.ts",
        "export const f = ({ globals }: C) => globals;",
      ],
      [
        "a destructuring assignment",
        "server/modules/x.ts",
        "let collections; ({ collections } = config);",
      ],
      [
        "a computed-key binding",
        "server/modules/x.ts",
        'const { ["collections"]: list } = config;',
      ],
      ["a renamed destructuring", "server/modules/x.ts", "const { collections: list } = config;"],
      ["an element read with a literal key", "server/modules/x.ts", 'const l = config["globals"];'],
      ["a read of the managed set", "server/modules/x.ts", "const s = managed.collections;"],
      ["a read under composition", "composition/modules/x.ts", "const s = internals.collections;"],
    ];

    it.each(reads)("reports %s", (_name, file, text) => {
      expect(rulesOf(file, text)).toContain("read");
    });

    it.each([
      ["skips what is not a collection", 'if (entry.kind !== "collection") continue;'],
      ["skips a global by naming it", 'if (entry.kind === "global") continue;'],
      [
        "serves a collection only, with no else",
        'if (entry.kind === "collection") { use(entry); }',
      ],
      [
        "drops a global by answering an empty list",
        'use(entry.kind === "collection" ? [entry] : []);',
      ],
    ])("reports a modifier that %s, whatever it then adds", (_name, skip) => {
      const text = enumerating(`${skip} entry.config.hooks = {}; entry.config.custom = {};`);
      expect(rulesOf("server/modules/x.ts", text)).toContain("skips-globals");
    });

    it.each([
      ["an if with an else", 'if (entry.kind === "collection") { a(entry); } else { b(entry); }'],
      ["a ternary", 'entry.kind === "collection" ? a(entry) : b(entry);'],
      [
        "a switch naming both kinds",
        'switch (entry.kind) { case "collection": a(entry); break; case "global": b(entry); break; }',
      ],
    ])("does not report %s", (_name, body) => {
      expect(rulesOf("server/modules/x.ts", enumerating(body))).toEqual([]);
    });

    it.each([
      ["a filter callback", 'managedDocumentsOf(c, m).filter((e) => e.kind === "collection")'],
      [
        "a switch case",
        'managedDocumentsOf(c, m).map((e) => { switch (e.kind) { case "collection": return 1; default: return 2; } })',
      ],
      ["a call of the collections-only enumerator", "managedCollectionsOf(c, m)"],
    ])("reports %s", (_name, text) => {
      expect(rulesOf("server/modules/x.ts", text)).toContain("skips-globals");
    });

    it("does not report a comparison in a file that enumerates nothing", () => {
      expect(rulesOf("server/modules/x.ts", 'const a = (e) => e.kind === "collection";')).toEqual(
        []
      );
    });

    it("does not report an enumeration that serves both kinds", () => {
      const text = "for (const entry of managedDocumentsOf(config, managed)) { use(entry); }";
      expect(rulesOf("server/modules/x.ts", text)).toEqual([]);
    });

    it("leaves the client and the tests out", () => {
      expect(rulesOf("client/app/x.ts", "const s = config.collections;")).toEqual([]);
      expect(rulesOf("server/modules/__tests__/x.ts", "const s = config.collections;")).toEqual([]);
    });
  });

  describe("the real tree", () => {
    const hits = theRealTree();
    const hitsIn = (file: string, rule: Hit["rule"]): Hit[] => {
      return hits.filter((hit) => hit.file === file && hit.rule === rule);
    };

    it("reads the lists nowhere outside the allow-list", () => {
      const outside = hits
        .filter((hit) => !ALLOWED.some(({ file, rule }) => file === hit.file && rule === hit.rule))
        .map(({ file, line, text }) => `${file}:${line} ${text}`);
      expect(outside).toEqual([]);
    });

    it("finds in each allowed file exactly the reads its entry expects", () => {
      const off = ALLOWED.filter(({ file, rule, hits: expected }) => {
        return hitsIn(file, rule).length !== expected;
      }).map(({ file, rule, hits: expected }) => {
        return `${file} (${rule}): expected ${expected}, found ${hitsIn(file, rule).length}`;
      });
      expect(off).toEqual([]);
    });

    it("keeps no allow-list entry that matches nothing", () => {
      const stale = ALLOWED.filter(({ file, rule }) => {
        return hitsIn(file, rule).length === 0;
      }).map(({ file, rule }) => `${file} (${rule})`);
      expect(stale).toEqual([]);
    });

    it("gives every entry a reason", () => {
      expect(ALLOWED.filter(({ reason }) => reason.trim().length < 20)).toEqual([]);
    });

    it("names the build item of every skip of globals", () => {
      const unnamed = ALLOWED.filter(
        ({ rule, item }) => rule === "skips-globals" && item === undefined
      );
      expect(unnamed).toEqual([]);
    });

    it("lists each file once per rule", () => {
      const keys = ALLOWED.map(({ file, rule }) => `${file}:${rule}`);
      expect(new Set(keys).size).toBe(keys.length);
    });
  });
});
