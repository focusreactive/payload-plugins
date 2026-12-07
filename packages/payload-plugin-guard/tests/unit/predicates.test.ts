import type { PayloadRequest, Where } from "payload";
import { describe, expect, it } from "vitest";

import { and, anyone, filter, forVersions, gate, nobody, not, or } from "../../src";

const args = (user: object | null = null) => ({ req: { user } as unknown as PayloadRequest });

const yes = gate(() => true);
const no = gate(() => false);
const tenant = filter(() => ({ tenant: { equals: "t1" } }));
const published = filter(() => ({ _status: { equals: "published" } }));

const missing = (req: PayloadRequest) => (req.user as { id?: number } | null)?.id;

describe("gate and filter", () => {
  it("only lets a gate return a boolean", async () => {
    expect(await yes(args())).toBe(true);
    const wrong = gate(() => ({ id: { equals: 1 } }) as never);
    await expect(wrong(args())).rejects.toThrow(/non-boolean/u);
    const truthy = gate(() => 1 as never);
    await expect(truthy(args())).rejects.toThrow(/non-boolean/u);
  });

  it("only lets a filter return a boolean or a non-empty where", async () => {
    expect(await tenant(args())).toEqual({ tenant: { equals: "t1" } });
    expect(await filter(() => false)(args())).toBe(false);
    await expect(filter(() => ({}))(args())).rejects.toThrow(/non-empty where/u);
    await expect(filter(() => undefined as never)(args())).rejects.toThrow(/non-empty where/u);
  });

  it("refuses a where with an undefined leaf", async () => {
    for (const where of [
      (req: PayloadRequest) => ({ owner: { equals: missing(req) } }),
      (req: PayloadRequest) => ({ owner: missing(req) }),
      (req: PayloadRequest) => ({
        and: [{ status: { equals: "a" } }, { owner: { in: [missing(req)] } }],
      }),
    ]) {
      await expect(filter(({ req }) => where(req) as Where)(args())).rejects.toThrow(/undefined/u);
    }
    expect(
      await filter(({ req }) => ({ owner: { equals: missing(req) ?? null } }))(args())
    ).toEqual({
      owner: { equals: null },
    });
  });

  it("gives nobody and anyone fixed answers", async () => {
    expect(await nobody(args({ id: 1 }))).toBe(false);
    expect(await anyone(args())).toBe(true);
  });
});

describe("combinators", () => {
  it("and() stops at false and joins wheres", async () => {
    expect(await and(yes, yes)(args())).toBe(true);
    expect(await and(yes, no, tenant)(args())).toBe(false);
    expect(await and(yes, tenant)(args())).toEqual({ tenant: { equals: "t1" } });
    expect(await and(tenant, published)(args())).toEqual({
      and: [{ tenant: { equals: "t1" } }, { _status: { equals: "published" } }],
    });
  });

  it("or() stops at true and joins wheres", async () => {
    expect(await or(no, yes, tenant)(args())).toBe(true);
    expect(await or(no, no)(args())).toBe(false);
    expect(await or(no, tenant)(args())).toEqual({ tenant: { equals: "t1" } });
    expect(await or(tenant, published)(args())).toEqual({
      or: [{ tenant: { equals: "t1" } }, { _status: { equals: "published" } }],
    });
  });

  it("gives a gate only when every input is a gate", async () => {
    expect(await not(and(yes, no))(args())).toBe(true);
    expect(await not(or(no, no))(args())).toBe(true);
    expect(() => not(and(yes, tenant) as never)).toThrow(/only a gate/u);
  });

  it("refuses functions that were not made by gate() or filter()", () => {
    expect(() => and(yes, (() => Promise.resolve(true)) as never)).toThrow(/only predicates/u);
    expect(() => or()).toThrow(/at least one/u);
  });
});

describe("forVersions", () => {
  it("prefixes document paths for the versions collection", async () => {
    const owned = filter(
      (): Where => ({
        or: [
          { id: { equals: 7 } },
          { and: [{ "author.name": { equals: "a" } }, { title: { exists: true } }] },
        ],
      })
    );
    expect(await forVersions(owned)(args())).toEqual({
      or: [
        { parent: { equals: 7 } },
        {
          and: [{ "version.author.name": { equals: "a" } }, { "version.title": { exists: true } }],
        },
      ],
    });
    expect(await forVersions(yes)(args())).toBe(true);
  });
});
