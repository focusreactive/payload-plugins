import ts from "typescript";

export const RULES = [
  "local-api",
  "payload-db",
  "use-server",
  "raw-html",
  "server-fetch",
  "raw-endpoint",
] as const;

export type Rule = (typeof RULES)[number];

export interface Occurrence {
  rule: Rule;
  file: string;
  line: number;
  code: string;
  allow?: { reason: string; accepted: boolean };
}

export interface RuleScope {
  localApi: boolean;
  rawEndpoint: boolean;
}

const LOCAL_API = new Set([
  "count",
  "countGlobalVersions",
  "countVersions",
  "create",
  "delete",
  "duplicate",
  "find",
  "findByID",
  "findDistinct",
  "findGlobal",
  "findGlobalVersionByID",
  "findGlobalVersions",
  "findVersionByID",
  "findVersions",
  "restoreGlobalVersion",
  "restoreVersion",
  "update",
  "updateGlobal",
]);

const HTML_PROPERTIES = new Set(["innerHTML", "outerHTML"]);
const FETCH_HOSTS = new Set(["globalThis", "window", "self"]);
const MIN_REASON_LENGTH = 10;
const ALLOW = /security-allow\s+([a-z-]+)\s*:\s*(.*?)\s*(?:\*\/\s*\}?)?$/u;
const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\{\s*\/\*|\*)/u;
const MAX_CODE_LENGTH = 200;

const isPayloadFile = (declaration: ts.Node) =>
  declaration.getSourceFile().fileName.includes("/node_modules/payload/");

const isBasePayloadMember = (declaration: ts.Declaration) => {
  const owner = declaration.parent;
  return (
    owner !== undefined &&
    (ts.isClassDeclaration(owner) || ts.isInterfaceDeclaration(owner)) &&
    owner.name?.text === "BasePayload" &&
    isPayloadFile(owner)
  );
};

const isBasePayloadSymbol = (symbol: ts.Symbol | undefined) =>
  Boolean(symbol?.declarations?.some(isBasePayloadMember));

const directivesOf = (statements: ts.NodeArray<ts.Statement>) => {
  const directives: ts.ExpressionStatement[] = [];
  for (const statement of statements) {
    if (!(ts.isExpressionStatement(statement) && ts.isStringLiteral(statement.expression))) {
      break;
    }
    directives.push(statement);
  }
  return directives;
};

const hasDirective = (statements: ts.NodeArray<ts.Statement>, directive: string) =>
  directivesOf(statements).some(
    (statement) => (statement.expression as ts.StringLiteral).text === directive
  );

const unwrap = (expression: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(expression) || ts.isNonNullExpression(expression)
    ? unwrap(expression.expression)
    : expression;

const propertyName = (node: ts.ObjectLiteralElementLike) =>
  node.name && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))
    ? node.name.text
    : undefined;

const deniesAccessOverride = (call: ts.CallExpression) => {
  const [options] = call.arguments;
  if (!(options && ts.isObjectLiteralExpression(options))) {
    return false;
  }
  const properties = options.properties;
  const last = properties.findLastIndex(
    (property) =>
      ts.isSpreadAssignment(property) ||
      (propertyName(property) === "overrideAccess" &&
        ts.isPropertyAssignment(property) &&
        property.initializer.kind === ts.SyntaxKind.FalseKeyword)
  );
  return last >= 0 && !ts.isSpreadAssignment(properties[last] as ts.ObjectLiteralElementLike);
};

const isConstantString = (checker: ts.TypeChecker, expression: ts.Expression): boolean => {
  const node = unwrap(expression);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return true;
  }
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) {
    return isConstantString(checker, node.expression);
  }
  if (!ts.isIdentifier(node)) {
    return false;
  }
  const declaration = checker.getSymbolAtLocation(node)?.valueDeclaration;
  return Boolean(
    declaration &&
    ts.isVariableDeclaration(declaration) &&
    declaration.initializer &&
    ts.isVariableDeclarationList(declaration.parent) &&
    declaration.parent.flags & ts.NodeFlags.Const &&
    isConstantString(checker, declaration.initializer)
  );
};

const isGlobalFetch = (checker: ts.TypeChecker, callee: ts.Expression) => {
  const node = unwrap(callee);
  if (ts.isIdentifier(node) && node.text === "fetch") {
    const declarations = checker.getSymbolAtLocation(node)?.declarations ?? [];
    return declarations.some((declaration) => declaration.getSourceFile().isDeclarationFile);
  }
  return (
    ts.isPropertyAccessExpression(node) &&
    node.name.text === "fetch" &&
    ts.isIdentifier(node.expression) &&
    FETCH_HOSTS.has(node.expression.text)
  );
};

const isEndpointType = (type: ts.Type | undefined): boolean => {
  if (!type) {
    return false;
  }
  if (type.isUnion()) {
    return type.types.some(isEndpointType);
  }
  const symbol = type.aliasSymbol ?? type.getSymbol();
  return Boolean(
    symbol?.name === "Endpoint" &&
    symbol.declarations?.some((declaration) => isPayloadFile(declaration))
  );
};

const isEndpointsArray = (node: ts.Node) => {
  const { parent } = node;
  if (!ts.isArrayLiteralExpression(parent)) {
    return false;
  }
  const holder = parent.parent;
  return ts.isPropertyAssignment(holder) && propertyName(holder) === "endpoints";
};

const isEndpointsPush = (node: ts.Node) => {
  const { parent } = node;
  if (!(ts.isCallExpression(parent) && parent.arguments.includes(node as ts.Expression))) {
    return false;
  }
  const callee = unwrap(parent.expression);
  return (
    ts.isPropertyAccessExpression(callee) &&
    callee.name.text === "push" &&
    ts.isPropertyAccessExpression(unwrap(callee.expression)) &&
    (unwrap(callee.expression) as ts.PropertyAccessExpression).name.text === "endpoints"
  );
};

const allowFor = (lines: readonly string[], line: number, rule: Rule) => {
  for (let index = line - 1; index >= 0 && COMMENT_LINE.test(lines[index] ?? ""); index -= 1) {
    const match = ALLOW.exec(lines[index] ?? "");
    if (match?.[1] === rule) {
      const reason = match[2] ?? "";
      return { reason, accepted: reason.length >= MIN_REASON_LENGTH };
    }
  }
  return undefined;
};

interface Context {
  checker: ts.TypeChecker;
  sourceFile: ts.SourceFile;
  scope: RuleScope;
  client: boolean;
}

const callRules = ({ checker, scope, client }: Context, node: ts.CallExpression): Rule[] => {
  const callee = unwrap(node.expression);
  const method = ts.isPropertyAccessExpression(callee) ? callee : undefined;
  const [url] = node.arguments;
  return [
    scope.localApi &&
    method &&
    LOCAL_API.has(method.name.text) &&
    isBasePayloadSymbol(checker.getSymbolAtLocation(method.name)) &&
    !deniesAccessOverride(node)
      ? "local-api"
      : undefined,
    method?.name.text === "insertAdjacentHTML" ? "raw-html" : undefined,
    !client && isGlobalFetch(checker, callee) && !(url && isConstantString(checker, url))
      ? "server-fetch"
      : undefined,
  ].filter((rule): rule is Rule => rule !== undefined);
};

const isPayloadDb = ({ checker, sourceFile }: Context, node: ts.Node) =>
  (ts.isPropertyAccessExpression(node) &&
    node.name.text === "db" &&
    isBasePayloadSymbol(checker.getSymbolAtLocation(node.name))) ||
  (ts.isBindingElement(node) &&
    ts.isObjectBindingPattern(node.parent) &&
    (node.propertyName ?? node.name).getText(sourceFile) === "db" &&
    isBasePayloadSymbol(checker.getTypeAtLocation(node.parent).getProperty("db")));

const isRawHtml = ({ sourceFile }: Context, node: ts.Node) =>
  ((ts.isJsxAttribute(node) || ts.isPropertyAssignment(node)) &&
    node.name.getText(sourceFile) === "dangerouslySetInnerHTML") ||
  (ts.isBinaryExpression(node) &&
    (node.operatorToken.kind === ts.SyntaxKind.EqualsToken ||
      node.operatorToken.kind === ts.SyntaxKind.PlusEqualsToken) &&
    ts.isPropertyAccessExpression(node.left) &&
    HTML_PROPERTIES.has(node.left.name.text));

const isRawEndpoint = ({ checker, scope }: Context, node: ts.Node) =>
  scope.rawEndpoint &&
  ts.isObjectLiteralExpression(node) &&
  (isEndpointsArray(node) ||
    isEndpointsPush(node) ||
    isEndpointType(checker.getContextualType(node)));

const rulesOf = (context: Context, node: ts.Node): Rule[] => {
  if (ts.isCallExpression(node)) {
    return callRules(context, node);
  }
  if (isPayloadDb(context, node)) {
    return ["payload-db"];
  }
  if (isRawHtml(context, node)) {
    return ["raw-html"];
  }
  return isRawEndpoint(context, node) ? ["raw-endpoint"] : [];
};

const GUARD_MODULE = "@focus-reactive/payload-plugin-guard";

const isGuardAction = (checker: ts.TypeChecker, expression: ts.Expression | undefined) => {
  const call = expression && unwrap(expression);
  if (!(call && ts.isCallExpression(call))) {
    return false;
  }
  const declaration = checker.getSymbolAtLocation(unwrap(call.expression))?.declarations?.[0];
  return (
    declaration !== undefined &&
    ts.isImportSpecifier(declaration) &&
    (declaration.propertyName ?? declaration.name).text === "action" &&
    (declaration.parent.parent.parent.moduleSpecifier as ts.StringLiteral).text === GUARD_MODULE
  );
};

const isExported = (statement: ts.Statement) =>
  ts.canHaveModifiers(statement) &&
  Boolean(ts.getModifiers(statement)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));

const exportsOnlyGuardActions = (checker: ts.TypeChecker, sourceFile: ts.SourceFile) => {
  let actions = 0;
  for (const statement of sourceFile.statements) {
    if (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) {
      continue;
    }
    if (
      ts.isExportDeclaration(statement) ? !statement.isTypeOnly : ts.isExportAssignment(statement)
    ) {
      return false;
    }
    if (!isExported(statement)) {
      continue;
    }
    if (!ts.isVariableStatement(statement)) {
      return false;
    }
    for (const declaration of statement.declarationList.declarations) {
      if (!isGuardAction(checker, declaration.initializer)) {
        return false;
      }
      actions += 1;
    }
  }
  return actions > 0;
};

const useServerDirectives = ({ checker }: Context, node: ts.Node) => {
  if (ts.isSourceFile(node) && exportsOnlyGuardActions(checker, node)) {
    return [];
  }
  const statements = ts.isSourceFile(node)
    ? node.statements
    : ts.isFunctionLike(node) && "body" in node && node.body && ts.isBlock(node.body)
      ? node.body.statements
      : undefined;
  return statements
    ? directivesOf(statements).filter(
        (directive) => (directive.expression as ts.StringLiteral).text === "use server"
      )
    : [];
};

export const scanFile = (
  checker: ts.TypeChecker,
  sourceFile: ts.SourceFile,
  scope: RuleScope
): Occurrence[] => {
  const context: Context = {
    checker,
    sourceFile,
    scope,
    client: hasDirective(sourceFile.statements, "use client"),
  };
  const lines = sourceFile.text.split("\n");
  const occurrences: Occurrence[] = [];
  const report = (rule: Rule, node: ts.Node) => {
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    const allow = allowFor(lines, line, rule);
    occurrences.push({
      rule,
      file: sourceFile.fileName,
      line: line + 1,
      code: node.getText(sourceFile).replace(/\s+/gu, " ").slice(0, MAX_CODE_LENGTH),
      ...(allow ? { allow } : {}),
    });
  };
  const visit = (node: ts.Node) => {
    for (const directive of useServerDirectives(context, node)) {
      report("use-server", directive);
    }
    for (const rule of rulesOf(context, node)) {
      report(rule, node);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return occurrences;
};
