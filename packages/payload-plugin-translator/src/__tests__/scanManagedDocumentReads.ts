import ts from "typescript";

export type Hit = {
  readonly file: string;
  readonly line: number;
  readonly rule: "read" | "skips-globals";
  readonly text: string;
};

const LISTS = new Set(["collections", "globals"]);

const isScanned = (file: string): boolean => {
  return /\.tsx?$/u.test(file) && !file.startsWith("client/") && !file.includes("__tests__/");
};

const isListName = (name: ts.Node | undefined): boolean => {
  if (!name) return false;
  if (ts.isComputedPropertyName(name)) return isListName(name.expression);
  if (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) return LISTS.has(name.text);
  return false;
};

const isAssignmentTarget = (node: ts.Node): boolean => {
  const parent = node.parent;
  return (
    ts.isBinaryExpression(parent) &&
    parent.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
    parent.left === node
  );
};

const readsAList = (node: ts.Node): boolean => {
  if (ts.isPropertyAccessExpression(node)) return LISTS.has(node.name.text);
  if (ts.isElementAccessExpression(node)) return isListName(node.argumentExpression);
  if (ts.isBindingElement(node)) {
    return isListName(node.propertyName ?? (ts.isIdentifier(node.name) ? node.name : undefined));
  }
  if (ts.isShorthandPropertyAssignment(node) || ts.isPropertyAssignment(node)) {
    return isAssignmentTarget(node.parent) && isListName(node.name);
  }
  return false;
};

const namesAnEntryKind = (node: ts.Node): boolean => {
  if (ts.isPropertyAccessExpression(node)) return node.name.text === "kind";
  return ts.isIdentifier(node) && node.text === "kind";
};

const isKindLiteral = (node: ts.Node): boolean => {
  return ts.isStringLiteralLike(node) && (node.text === "collection" || node.text === "global");
};

const bothKindsAreNamed = (clauses: ts.NodeArray<ts.CaseOrDefaultClause>): boolean => {
  const named = new Set(
    clauses.flatMap((clause) => {
      return ts.isCaseClause(clause) && isKindLiteral(clause.expression)
        ? [(clause.expression as ts.StringLiteralLike).text]
        : [];
    })
  );
  return named.has("collection") && named.has("global");
};

const givesNothing = (node: ts.Expression): boolean => {
  if (ts.isArrayLiteralExpression(node)) return node.elements.length === 0;
  return (
    node.kind === ts.SyntaxKind.NullKeyword || (ts.isIdentifier(node) && node.text === "undefined")
  );
};

const hasAnotherArm = (node: ts.Node): boolean => {
  const parent = node.parent;
  if (ts.isIfStatement(parent) && parent.expression === node)
    return parent.elseStatement !== undefined;
  return (
    ts.isConditionalExpression(parent) &&
    parent.condition === node &&
    !givesNothing(parent.whenTrue) &&
    !givesNothing(parent.whenFalse)
  );
};

const comparesKindToAKind = (node: ts.Node): boolean => {
  if (ts.isBinaryExpression(node)) {
    const comparison = [
      ts.SyntaxKind.EqualsEqualsEqualsToken,
      ts.SyntaxKind.ExclamationEqualsEqualsToken,
      ts.SyntaxKind.EqualsEqualsToken,
      ts.SyntaxKind.ExclamationEqualsToken,
    ].includes(node.operatorToken.kind);
    if (!comparison) return false;
    const compares =
      (namesAnEntryKind(node.left) && isKindLiteral(node.right)) ||
      (namesAnEntryKind(node.right) && isKindLiteral(node.left));
    return compares && !hasAnotherArm(node);
  }
  if (ts.isCaseClause(node)) {
    const owner = node.parent.parent;
    return (
      isKindLiteral(node.expression) &&
      namesAnEntryKind(owner.expression) &&
      !bothKindsAreNamed(owner.caseBlock.clauses)
    );
  }
  return false;
};

const callsNamed = (node: ts.Node, name: string): boolean => {
  return (
    ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === name
  );
};

export function scanManagedDocumentReads(file: string, text: string): Hit[] {
  if (!isScanned(file)) return [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const reads: Hit[] = [];
  const skips: Hit[] = [];
  let enumerates = false;

  const hit = (node: ts.Node, rule: Hit["rule"]): Hit => {
    const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
    return { file, line, rule, text: node.getText(source).slice(0, 80) };
  };

  const visit = (node: ts.Node): void => {
    if (readsAList(node)) reads.push(hit(node, "read"));
    if (callsNamed(node, "managedDocumentsOf")) enumerates = true;
    if (comparesKindToAKind(node) || callsNamed(node, "managedCollectionsOf")) {
      skips.push(hit(node, "skips-globals"));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);

  const calledTheCollectionsOnlyEnumerator = skips.some((skip) =>
    skip.text.startsWith("managedCollectionsOf")
  );
  return enumerates || calledTheCollectionsOnlyEnumerator ? [...reads, ...skips] : reads;
}
