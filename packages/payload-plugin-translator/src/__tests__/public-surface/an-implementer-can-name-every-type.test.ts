import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { checker, ENTRY_POINTS, exportsOf, resolved, sourceOf, SRC } from "./entry-points.js";

const published = new Map<ts.Symbol, string>();
for (const entry of ENTRY_POINTS) {
  for (const each of exportsOf(entry)) {
    published.set(resolved(each), each.getName());
  }
}

const isOurs = (symbol: ts.Symbol): boolean => {
  if (symbol.flags & ts.SymbolFlags.TypeParameter) return false;
  return (symbol.declarations ?? []).some((declaration) =>
    declaration.getSourceFile().fileName.startsWith(SRC + path.sep)
  );
};

const referencesIn = (node: ts.Node): ts.Symbol[] => {
  const symbol = ts.isTypeReferenceNode(node) && checker.getSymbolAtLocation(node.typeName);
  const children: ts.Node[] = [];
  ts.forEachChild(node, (child) => {
    children.push(child);
  });
  return [...(symbol ? [resolved(symbol)] : []), ...children.flatMap(referencesIn)];
};

const signatureOf = (member: ts.TypeElement): ts.SignatureDeclarationBase | null => {
  if (ts.isMethodSignature(member)) return member;
  if (ts.isPropertySignature(member) && member.type && ts.isFunctionTypeNode(member.type)) {
    return member.type;
  }
  return null;
};

type Signature = { where: string; signature: ts.SignatureDeclarationBase };

const membersOf = (declaration: ts.Declaration): readonly ts.TypeElement[] => {
  if (ts.isInterfaceDeclaration(declaration)) return declaration.members;
  if (ts.isTypeAliasDeclaration(declaration) && ts.isTypeLiteralNode(declaration.type)) {
    return declaration.type.members;
  }
  return [];
};

const signaturesOf = (declaration: ts.Declaration, name: string): Signature[] => {
  if (ts.isTypeAliasDeclaration(declaration) && ts.isFunctionTypeNode(declaration.type)) {
    return [{ where: name, signature: declaration.type }];
  }
  return membersOf(declaration).flatMap((member) => {
    const signature = signatureOf(member);
    return signature ? [{ where: `${name}.${member.name?.getText()}`, signature }] : [];
  });
};

const positionsOf = (signature: ts.SignatureDeclarationBase): ts.TypeNode[] => {
  return [...signature.parameters.map((each) => each.type), signature.type].filter(
    (node) => node !== undefined
  );
};

const unnamed = (): string[] => {
  const holes = [...published].flatMap(([symbol, name]) =>
    (symbol.declarations ?? [])
      .flatMap((declaration) => signaturesOf(declaration, name))
      .flatMap(({ where, signature }) =>
        positionsOf(signature)
          .flatMap(referencesIn)
          .filter((reference) => isOurs(reference) && !published.has(reference))
          .map((reference) => `${where} → ${reference.getName()}`)
      )
  );
  return [...new Set(holes)].sort();
};

describe("an implementer can name every type", () => {
  it("reads every entry point", () => {
    expect(ENTRY_POINTS.filter((entry) => !sourceOf(entry))).toEqual([]);
  });

  it("finds the published contracts it reads", () => {
    expect(published.size).toBeGreaterThan(0);
  });

  it("publishes every type a class implementing a published contract has to write", () => {
    expect(unnamed()).toEqual([]);
  });
});
