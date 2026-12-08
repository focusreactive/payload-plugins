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
const HTTP_MODULES = new Set([
  "@actions/http-client",
  "axios",
  "bent",
  "cross-fetch",
  "follow-redirects",
  "got",
  "http",
  "http2",
  "https",
  "isomorphic-fetch",
  "ky",
  "ky-universal",
  "make-fetch-happen",
  "needle",
  "node-fetch",
  "ofetch",
  "phin",
  "request",
  "request-promise",
  "superagent",
  "undici",
  "urllib",
  "wretch",
]);
const HTTP_CONSTRUCTORS = new Set(["EventSource", "WebSocket", "XMLHttpRequest"]);
const URL_KEYS = new Set(["baseURL", "host", "hostname", "href", "origin", "prefixUrl", "url"]);
const PAYLOAD_VALUE = /(?:^|\.)payload$/u;
const PAYLOAD_PROPERTY = /\.payload$/u;
const JAVASCRIPT = /\.[cm]?jsx?$/u;
const FIXED_ORIGIN = /^(?:\/[^/\\]|https?:\/\/[^/?#\\@]+[/?#])/u;
const MIN_REASON_LENGTH = 10;
const ALLOW = /security-allow\s+([a-z-]+)\s*:\s*([\s\S]*)/u;
const COMMENT_MARKS = /^\/[/*]|\*\/$|^\s*\*(?!\/)/gmu;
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

const isLiteralStringType = (type: ts.Type): boolean =>
  type.isStringLiteral() || (type.isUnion() && type.types.every(isLiteralStringType));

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
  if (isLiteralStringType(checker.getTypeAtLocation(node))) {
    return true;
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

interface Head {
  text: string;
  complete: boolean;
}

const constantText = (checker: ts.TypeChecker, expression: ts.Expression): string | undefined => {
  const node = unwrap(expression);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) {
    return constantText(checker, node.expression);
  }
  const type = checker.getTypeAtLocation(node);
  return type.isStringLiteral() ? type.value : undefined;
};

const constantHead = (checker: ts.TypeChecker, expression: ts.Expression): Head => {
  const node = unwrap(expression);
  if (ts.isTemplateExpression(node)) {
    let text = node.head.text;
    for (const span of node.templateSpans) {
      const value = constantText(checker, span.expression);
      if (value === undefined) {
        return { text, complete: false };
      }
      text += value + span.literal.text;
    }
    return { text, complete: true };
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = constantHead(checker, node.left);
    if (!left.complete) {
      return left;
    }
    const right = constantHead(checker, node.right);
    return { text: left.text + right.text, complete: right.complete };
  }
  const text = constantText(checker, node);
  return { text: text ?? "", complete: text !== undefined };
};

// Only the part of a URL after a fixed origin varies, so the request cannot be sent to another host.
const hasFixedTarget = (checker: ts.TypeChecker, url: ts.Expression) =>
  isConstantString(checker, url) || FIXED_ORIGIN.test(constantHead(checker, url).text);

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

interface Span {
  pos: number;
  end: number;
}

// JSX text is not trivia, so comments come from the syntax tree, never from scanning lines of text.
const commentsOf = (sourceFile: ts.SourceFile) => {
  const { text } = sourceFile;
  const comments = new Map<number, Span>();
  const holders: Span[] = [];
  const add = (ranges: ts.CommentRange[] | undefined) => {
    for (const range of ranges ?? []) {
      comments.set(range.pos, range);
    }
  };
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) {
      return;
    }
    add(ts.getLeadingCommentRanges(text, node.pos));
    if (ts.isJsxExpression(node) && !node.expression) {
      const pos = node.getStart(sourceFile);
      holders.push({ pos, end: node.end });
      add(ts.getTrailingCommentRanges(text, pos + 1));
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return { comments: [...comments.values()], holders };
};

const reasonOf = (text: string, rule: Rule) => {
  const match = ALLOW.exec(text.replace(COMMENT_MARKS, ""));
  if (match?.[1] !== rule) {
    return undefined;
  }
  const reason = (match[2] ?? "").replace(/\s+/gu, " ").trim();
  return { reason, accepted: reason.length >= MIN_REASON_LENGTH };
};

const overlapping = (spans: Span[], { pos, end }: Span) =>
  spans.filter((span) => span.pos < end && span.end > pos);

const newlineStarts = (text: string) => {
  const starts = [0];
  for (let index = text.indexOf("\n"); index !== -1; index = text.indexOf("\n", index + 1)) {
    starts.push(index + 1);
  }
  return starts;
};

// Lines are counted by "\n" as editors show them; TypeScript's own line map also breaks at U+2028 and a lone "\r".
const linesOf = (sourceFile: ts.SourceFile) => {
  const { text } = sourceFile;
  const starts = newlineStarts(text);
  const { comments, holders } = commentsOf(sourceFile);
  const spanOf = (line: number): Span => ({
    pos: starts[line] ?? 0,
    end: starts[line + 1] ?? text.length,
  });
  const onlyComments = (line: number) => {
    const span = spanOf(line);
    const covered = [...overlapping(comments, span), ...overlapping(holders, span)].toSorted(
      (a, b) => a.pos - b.pos
    );
    let rest = "";
    let cursor = span.pos;
    for (const cover of covered) {
      rest += text.slice(cursor, Math.max(cursor, cover.pos));
      cursor = Math.max(cursor, cover.end);
    }
    rest += text.slice(cursor, span.end);
    return covered.length > 0 && rest.trim() === "";
  };
  return {
    lineAt: (pos: number) => starts.findLastIndex((start) => start <= pos),
    allowFor: (line: number, rule: Rule) => {
      for (let above = line - 1; above >= 0 && onlyComments(above); above -= 1) {
        for (const comment of overlapping(comments, spanOf(above))) {
          const allow = reasonOf(text.slice(comment.pos, comment.end), rule);
          if (allow) {
            return allow;
          }
        }
      }
      return undefined;
    },
  };
};

interface Context {
  checker: ts.TypeChecker;
  sourceFile: ts.SourceFile;
  scope: RuleScope;
  client: boolean;
}

const isCallee = (node: ts.Node) => {
  if (!node.parent) {
    return false;
  }
  let current = node;
  while (
    ts.isParenthesizedExpression(current.parent) ||
    ts.isNonNullExpression(current.parent) ||
    ts.isAsExpression(current.parent) ||
    ts.isSatisfiesExpression(current.parent)
  ) {
    current = current.parent;
  }
  return ts.isCallExpression(current.parent) && current.parent.expression === current;
};

const isMemberAccess = (
  node: ts.Node
): node is ts.PropertyAccessExpression | ts.ElementAccessExpression =>
  ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node);

const literalKey = (node: ts.PropertyAccessExpression | ts.ElementAccessExpression) => {
  if (ts.isPropertyAccessExpression(node)) {
    return node.name.text;
  }
  const key = unwrap(node.argumentExpression);
  return ts.isStringLiteral(key) || ts.isNoSubstitutionTemplateLiteral(key) ? key.text : undefined;
};

const isAny = (type: ts.Type) => Boolean(type.flags & ts.TypeFlags.Any);

// An untyped receiver is judged by its name: a bare `payload` only where the file has no types at all.
const isPayloadName = (sourceFile: ts.SourceFile, expression: ts.Expression) =>
  (JAVASCRIPT.test(sourceFile.fileName) ? PAYLOAD_VALUE : PAYLOAD_PROPERTY).test(
    unwrap(expression).getText(sourceFile)
  );

interface Holder {
  receiver: ts.Expression | undefined;
  type: ts.Type;
}

const payloadMemberNamed = (
  { sourceFile }: Context,
  { receiver, type }: Holder,
  names: Set<string>,
  name: string
) =>
  names.has(name) &&
  (isAny(type)
    ? receiver !== undefined && isPayloadName(sourceFile, receiver)
    : isBasePayloadSymbol(type.getProperty(name)));

const isDynamicPayloadKey = ({ checker }: Context, node: ts.ElementAccessExpression) => {
  const key = checker.getTypeAtLocation(node.argumentExpression);
  const receiver = checker.getTypeAtLocation(node.expression);
  const keys = key.isUnion() ? key.types : [key];
  return (
    [...LOCAL_API].some((name) => isBasePayloadSymbol(receiver.getProperty(name))) &&
    keys.some(
      (candidate) =>
        !candidate.isStringLiteral() || LOCAL_API.has(candidate.value) || candidate.value === "db"
    )
  );
};

const isLocalApiAccess = (
  context: Context,
  node: ts.PropertyAccessExpression | ts.ElementAccessExpression
) => {
  const name = literalKey(node);
  const type = context.checker.getTypeAtLocation(node.expression);
  if (name === undefined) {
    return ts.isElementAccessExpression(node) && isDynamicPayloadKey(context, node);
  }
  return payloadMemberNamed(context, { receiver: node.expression, type }, LOCAL_API, name);
};

type Destructured = ts.BindingElement | ts.ShorthandPropertyAssignment | ts.PropertyAssignment;

const destructuredFrom = (node: Destructured) => {
  const holder = node.parent;
  if (ts.isObjectBindingPattern(holder)) {
    return {
      source: ts.isVariableDeclaration(holder.parent) ? holder.parent.initializer : undefined,
      holder,
    };
  }
  if (
    ts.isObjectLiteralExpression(holder) &&
    ts.isBinaryExpression(holder.parent) &&
    holder.parent.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
    holder.parent.left === holder
  ) {
    return { source: holder.parent.right, holder };
  }
  return undefined;
};

const destructuredKey = (node: Destructured) => {
  if (ts.isBindingElement(node) && node.dotDotDotToken) {
    return undefined;
  }
  const key = ts.isBindingElement(node) ? (node.propertyName ?? node.name) : node.name;
  return ts.isIdentifier(key) || ts.isStringLiteral(key) ? key.text : undefined;
};

const isDestructuredPayloadMember = (context: Context, node: Destructured, names: Set<string>) => {
  const from = destructuredFrom(node);
  const key = destructuredKey(node);
  if (!(from && key)) {
    return false;
  }
  const type = context.checker.getTypeAtLocation(
    from.source && !ts.isObjectBindingPattern(from.holder) ? from.source : from.holder
  );
  return payloadMemberNamed(context, { receiver: from.source, type }, names, key);
};

const moduleOfSpecifier = (specifier: ts.Expression | undefined) =>
  specifier && ts.isStringLiteralLike(specifier)
    ? specifier.text.replace(/^node:/u, "")
    : undefined;

const requiredModule = (expression: ts.Expression | undefined): string | undefined => {
  if (!expression) {
    return undefined;
  }
  const node = unwrap(expression);
  if (ts.isAwaitExpression(node)) {
    return requiredModule(node.expression);
  }
  if (ts.isPropertyAccessExpression(node)) {
    return requiredModule(node.expression);
  }
  if (ts.isCallExpression(node)) {
    const callee = unwrap(node.expression);
    return (ts.isIdentifier(callee) && callee.text === "require") ||
      callee.kind === ts.SyntaxKind.ImportKeyword
      ? moduleOfSpecifier(node.arguments[0])
      : undefined;
  }
  return undefined;
};

const moduleOfDeclaration = (declaration: ts.Declaration): string | undefined => {
  if (ts.isImportSpecifier(declaration)) {
    return moduleOfSpecifier(declaration.parent.parent.parent.moduleSpecifier);
  }
  if (ts.isImportClause(declaration)) {
    return moduleOfSpecifier(declaration.parent.moduleSpecifier);
  }
  if (ts.isNamespaceImport(declaration)) {
    return moduleOfSpecifier(declaration.parent.parent.moduleSpecifier);
  }
  if (
    ts.isImportEqualsDeclaration(declaration) &&
    ts.isExternalModuleReference(declaration.moduleReference)
  ) {
    return moduleOfSpecifier(declaration.moduleReference.expression);
  }
  let node: ts.Node = declaration;
  while (
    ts.isBindingElement(node) ||
    ts.isObjectBindingPattern(node) ||
    ts.isArrayBindingPattern(node)
  ) {
    node = node.parent;
  }
  return ts.isVariableDeclaration(node) ? requiredModule(node.initializer) : undefined;
};

const rootOf = (expression: ts.Expression): ts.Expression => {
  const node = unwrap(expression);
  return isMemberAccess(node) ? rootOf(node.expression) : node;
};

const isHttpClient = (checker: ts.TypeChecker, callee: ts.Expression) => {
  const root = rootOf(callee);
  if (!ts.isIdentifier(root)) {
    return false;
  }
  const declaration = checker.getSymbolAtLocation(root)?.declarations?.[0];
  const specifier = declaration ? moduleOfDeclaration(declaration) : undefined;
  return specifier !== undefined && HTTP_MODULES.has(specifier);
};

const isConstantRequest = (checker: ts.TypeChecker, argument: ts.Expression | undefined) => {
  if (!argument) {
    return true;
  }
  const node = unwrap(argument);
  if (!ts.isObjectLiteralExpression(node)) {
    return hasFixedTarget(checker, node);
  }
  return node.properties.every(
    (property) =>
      !ts.isSpreadAssignment(property) &&
      (!URL_KEYS.has(propertyName(property) ?? "") ||
        (ts.isPropertyAssignment(property) && isConstantString(checker, property.initializer)))
  );
};

const isGlobalSymbol = (checker: ts.TypeChecker, node: ts.Identifier) =>
  (checker.getSymbolAtLocation(node)?.declarations ?? []).some(
    (declaration) => declaration.getSourceFile().isDeclarationFile
  );

const isGlobalFetchKey = (node: ts.PropertyAccessExpression | ts.ElementAccessExpression) =>
  literalKey(node) === "fetch" &&
  ts.isIdentifier(unwrap(node.expression)) &&
  FETCH_HOSTS.has((unwrap(node.expression) as ts.Identifier).text);

const isGlobalFetch = (checker: ts.TypeChecker, callee: ts.Expression) => {
  const node = unwrap(callee);
  return ts.isIdentifier(node)
    ? node.text === "fetch" && isGlobalSymbol(checker, node)
    : isMemberAccess(node) && isGlobalFetchKey(node);
};

const callRules = (context: Context, node: ts.CallExpression): Rule[] => {
  const { checker, scope, client } = context;
  const callee = unwrap(node.expression);
  const [url] = node.arguments;
  const rules = new Set<Rule>();
  if (
    scope.localApi &&
    isMemberAccess(callee) &&
    isLocalApiAccess(context, callee) &&
    !deniesAccessOverride(node)
  ) {
    rules.add("local-api");
  }
  if (isMemberAccess(callee) && literalKey(callee) === "insertAdjacentHTML") {
    rules.add("raw-html");
  }
  if (
    !client &&
    (isGlobalFetch(checker, callee)
      ? !(url && hasFixedTarget(checker, url))
      : isHttpClient(checker, callee) && !isConstantRequest(checker, url))
  ) {
    rules.add("server-fetch");
  }
  return [...rules];
};

const DB = new Set(["db"]);

const isPayloadDb = (context: Context, node: ts.Node) =>
  isMemberAccess(node)
    ? payloadMemberNamed(
        context,
        {
          receiver: node.expression,
          type: context.checker.getTypeAtLocation(node.expression),
        },
        DB,
        literalKey(node) ?? ""
      )
    : (ts.isBindingElement(node) ||
        ts.isShorthandPropertyAssignment(node) ||
        ts.isPropertyAssignment(node)) &&
      isDestructuredPayloadMember(context, node, DB);

const isRawHtml = ({ sourceFile }: Context, node: ts.Node) =>
  ((ts.isJsxAttribute(node) || ts.isPropertyAssignment(node)) &&
    node.name.getText(sourceFile) === "dangerouslySetInnerHTML") ||
  (ts.isBinaryExpression(node) &&
    (node.operatorToken.kind === ts.SyntaxKind.EqualsToken ||
      node.operatorToken.kind === ts.SyntaxKind.PlusEqualsToken) &&
    isMemberAccess(node.left) &&
    HTML_PROPERTIES.has(literalKey(node.left) ?? ""));

const isRawEndpoint = ({ checker, scope }: Context, node: ts.Node) =>
  scope.rawEndpoint &&
  ts.isObjectLiteralExpression(node) &&
  (isEndpointsArray(node) ||
    isEndpointsPush(node) ||
    isEndpointType(checker.getContextualType(node)));

const isRawFetchReference = ({ checker, client }: Context, node: ts.Node) => {
  if (client || isCallee(node)) {
    return false;
  }
  if (ts.isIdentifier(node)) {
    const { parent } = node;
    return (
      node.text === "fetch" &&
      !(ts.isPropertyAccessExpression(parent) && parent.name === node) &&
      !ts.isTypeQueryNode(parent) &&
      !ts.isImportSpecifier(parent) &&
      isGlobalSymbol(checker, node)
    );
  }
  return isMemberAccess(node) && isGlobalFetchKey(node);
};

const isLocalApiReference = (context: Context, node: ts.Node) =>
  context.scope.localApi &&
  (isMemberAccess(node)
    ? !isCallee(node) && isLocalApiAccess(context, node)
    : (ts.isBindingElement(node) ||
        ts.isShorthandPropertyAssignment(node) ||
        ts.isPropertyAssignment(node)) &&
      isDestructuredPayloadMember(context, node, LOCAL_API));

const isHttpConstruction = ({ checker, client }: Context, node: ts.Node) => {
  if (client || !ts.isNewExpression(node)) {
    return false;
  }
  const constructor = unwrap(node.expression);
  if (
    !(
      ts.isIdentifier(constructor) &&
      HTTP_CONSTRUCTORS.has(constructor.text) &&
      isGlobalSymbol(checker, constructor)
    )
  ) {
    return false;
  }
  const [url] = node.arguments ?? [];
  return constructor.text === "XMLHttpRequest" || !(url && hasFixedTarget(checker, url));
};

const rulesOf = (context: Context, node: ts.Node): Rule[] => {
  if (ts.isCallExpression(node)) {
    return callRules(context, node);
  }
  return [
    isLocalApiReference(context, node) ? "local-api" : undefined,
    isPayloadDb(context, node) ? "payload-db" : undefined,
    isRawHtml(context, node) ? "raw-html" : undefined,
    isRawEndpoint(context, node) ? "raw-endpoint" : undefined,
    isRawFetchReference(context, node) || isHttpConstruction(context, node)
      ? "server-fetch"
      : undefined,
  ].filter((rule): rule is Rule => rule !== undefined);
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

export const hasClientDirective = (sourceFile: ts.SourceFile) =>
  hasDirective(sourceFile.statements, "use client");

export const scanFile = (
  checker: ts.TypeChecker,
  sourceFile: ts.SourceFile,
  scope: RuleScope,
  clientCode: boolean
): Occurrence[] => {
  const context: Context = {
    checker,
    sourceFile,
    scope,
    client: clientCode,
  };
  const lines = linesOf(sourceFile);
  const occurrences: Occurrence[] = [];
  const report = (rule: Rule, node: ts.Node) => {
    const line = lines.lineAt(node.getStart(sourceFile));
    const allow = lines.allowFor(line, rule);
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
