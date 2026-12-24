import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const CLIENT = join(dirname(fileURLToPath(import.meta.url)), "..");

const sourcesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (/^__.*__$/u.test(entry.name)) return [];
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return sourcesIn(full);
    return /\.(tsx?|scss)$/u.test(entry.name) ? [full] : [];
  });

const files = sourcesIn(CLIENT).map((file) => ({
  path: relative(CLIENT, file).split(sep).join("/"),
  source: readFileSync(file, "utf-8"),
}));

const code = files.filter(({ path }) => /\.tsx?$/u.test(path));
const stylesheets = files.filter(({ path }) => path.endsWith(".scss"));

const pathsMatching = (pattern: RegExp, among = code) =>
  among.filter(({ source }) => pattern.test(source)).map(({ path }) => path);

const outside = (folder: string) => (path: string) => !path.startsWith(folder);

const BULK_PANEL_ICON_IMPORTS_TO_MIGRATE: string[] = [];
const BULK_PANEL_BUTTON_RULES_TO_MIGRATE: string[] = [];
const BULK_PANEL_RADIOS_TO_MIGRATE: string[] = [];

describe("the design system's parts are drawn once", () => {
  it("has client files to scan", () => {
    expect(code.length).toBeGreaterThan(50);
    expect(stylesheets.length).toBeGreaterThan(20);
  });

  it("draws icon buttons only in the shared layer", () => {
    expect(pathsMatching(/\$isIconButton/u).filter(outside("shared/ui/"))).toEqual([]);
    expect(
      pathsMatching(/import\s*\{[^}]*\b(CloseIcon|MoreIcon)\b/u).filter(outside("shared/ui/"))
    ).toEqual(BULK_PANEL_ICON_IMPORTS_TO_MIGRATE);
  });

  it("draws the translate icon only in the translate button", () => {
    expect(pathsMatching(/\bLanguageTranslateIcon\b/u).filter(outside("shared/"))).toEqual([]);
    expect(
      pathsMatching(/import\s*\{[^}]*\bLanguageTranslateIcon\b/u).filter(
        outside("shared/ui/TranslateButton/")
      )
    ).toEqual([]);
  });

  it("draws radios only in the choice group", () => {
    expect(pathsMatching(/type="radio"/u).filter(outside("shared/ui/ChoiceGroup/"))).toEqual(
      BULK_PANEL_RADIOS_TO_MIGRATE
    );
  });

  it("draws the split button and its arrow only in its own part, with menus from two popover parts", () => {
    expect(
      pathsMatching(/from\s*"@radix-ui\/react-popover"/u).filter(
        (path) => outside("shared/ui/MoreMenu/")(path) && outside("shared/ui/InfoPopover/")(path)
      )
    ).toEqual([]);
    expect(
      pathsMatching(/^\.split\b/mu, stylesheets).filter(outside("shared/ui/SplitButton/"))
    ).toEqual([]);
    expect(
      pathsMatching(/import\s*\{[^}]*\bChevronDownIcon\b/u).filter(
        outside("shared/ui/SplitButton/")
      )
    ).toEqual([]);
  });

  it("draws hover hints only in the hint part", () => {
    expect(
      pathsMatching(/from\s*["']@radix-ui\/react-tooltip["']/u).filter(outside("shared/ui/Hint/"))
    ).toEqual([]);
  });

  it("keeps no close or remove button rule in a widget or feature stylesheet", () => {
    expect(
      pathsMatching(/^\s*\.(close|remove)\b/mu, stylesheets).filter(
        (path) => path.startsWith("widgets/") || path.startsWith("features/")
      )
    ).toEqual(BULK_PANEL_BUTTON_RULES_TO_MIGRATE);
  });
});

describe("the drawer stays the plugin's own", () => {
  it("uses nothing of Payload's modal store", () => {
    expect(
      pathsMatching(
        /\b(useModal|ConfirmationModal|ModalProvider)\b|import\s*\{[^}]*\bModal\b[^}]*\}\s*from\s*["']@payloadcms\/ui["']|@faceless-ui\/modal/u
      )
    ).toEqual([]);
  });

  it("stops Escape only in the confirmation dialog", () => {
    expect(
      pathsMatching(/\bonEscapeKeyDown\b|\bstopPropagation\b/u).filter(
        outside("shared/ui/ConfirmDialog/")
      )
    ).toEqual([]);
  });

  it("listens for keys only in the drawer and, before every page listener, in its dialog", () => {
    expect(pathsMatching(/addEventListener\(\s*["']keydown["']/u)).toEqual([
      "shared/ui/ConfirmDialog/useDialogKeys.ts",
      "shared/ui/SideDrawer/SideDrawer.tsx",
    ]);
    const dialogKeys = code.find(({ path }) => path === "shared/ui/ConfirmDialog/useDialogKeys.ts");
    expect(dialogKeys?.source).toMatch(
      /window\.addEventListener\(\s*["']keydown["'],\s*\w+,\s*\{\s*capture:\s*true\s*\}/u
    );
  });

  it("keeps the alert dialog, its portal and its layer in one part", () => {
    expect(pathsMatching(/alertdialog/u).filter(outside("shared/ui/ConfirmDialog/"))).toEqual([]);
    expect(pathsMatching(/createPortal\(/u)).toEqual([
      "shared/ui/ConfirmDialog/ConfirmDialog.tsx",
      "shared/ui/SideDrawer/SideDrawer.tsx",
    ]);
    const dialogStyles = stylesheets.filter(({ path }) =>
      path.startsWith("shared/ui/ConfirmDialog/")
    );
    expect(dialogStyles.length).toBeGreaterThan(0);
    expect(pathsMatching(/position:\s*fixed|z-index/u, dialogStyles)).toEqual([]);
  });

  it("builds the dialog only on React and the parts it is made of", () => {
    const allowed =
      /^(react|react-dom|\.\/[\w.]+|\.\.\/(SideDrawer|ReasonedButton|Button)\/index)$/u;
    const imports = code
      .filter(({ path }) => path.startsWith("shared/ui/ConfirmDialog/"))
      .flatMap(({ source }) => [...source.matchAll(/from\s+["']([^"']+)["']/gu)].map((m) => m[1]));
    expect(imports.filter((specifier) => !allowed.test(specifier ?? ""))).toEqual([]);
  });

  it("lets no not-operable button explain itself behind a popover", () => {
    const buttons = code.filter(({ path }) =>
      /^shared\/ui\/(TranslateButton|ReasonedButton)\//u.test(path)
    );
    expect(buttons.length).toBeGreaterThan(0);
    expect(
      pathsMatching(
        /from\s+["'](@radix-ui\/[^"']+|[^"']*\/(InfoPopover|MoreMenu)\/[^"']*)["']/u,
        buttons
      )
    ).toEqual([]);
  });

  it("has no inline confirmation beside the dialog", () => {
    expect(pathsMatching(/ui\/Confirm\/index["']/u)).toEqual([]);
    expect(files.filter(({ path }) => path.startsWith("shared/ui/Confirm/"))).toEqual([]);
  });
});

describe("what a list matches is read in one place", () => {
  it("has no read of Payload's REST for ids beside the collection-documents entity", () => {
    expect(pathsMatching(/\bfindMatchingIds\b/u)).toEqual([]);
    expect(pathsMatching(/select\[id\]/u)).toEqual([]);
  });
});

describe("Payload's list selection is read, never written", () => {
  it("calls neither setSelection nor toggleAll anywhere in the client", () => {
    expect(pathsMatching(/\b(setSelection|toggleAll)\(/u)).toEqual([]);
  });
});
