import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { JsonFormClient } from "../../src/components/JsonFormClient";
import type { TypedRoot } from "../../src/field/typedJson";

const { Children, Nothing, ROOT } = vi.hoisted(() => ({
  Children: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  Nothing: () => null,
  ROOT: [
    { name: "title", type: "text", value: "Hello" },
    {
      name: "hero",
      type: "group",
      fields: [
        { name: "heading", type: "text", value: "Hi" },
        {
          name: "parts",
          type: "tabs",
          fields: [
            { name: "one", type: "tab", fields: [{ name: "body", type: "text", value: "" }] },
          ],
        },
      ],
    },
    { name: "links", type: "array", fields: [{ name: "url", type: "text" }], rows: [] },
  ] satisfies TypedRoot,
}));

vi.mock("@payloadcms/ui", () => ({
  Button: ({ children }: { children: ReactNode }) => <button type="button">{children}</button>,
  Collapsible: ({
    actions,
    children,
    header,
  }: {
    actions?: ReactNode;
    children?: ReactNode;
    header?: ReactNode;
  }) => (
    <div>
      {header}
      {actions}
      {children}
    </div>
  ),
  ConfirmationModal: Nothing,
  DraggableSortable: Children,
  DraggableSortableItem: ({ children }: { children: (props: object) => ReactNode }) =>
    children({ attributes: {}, isDragging: false, listeners: {}, setNodeRef: () => undefined }),
  FieldDescription: Nothing,
  FieldLabel: ({ label }: { label?: string }) => <span>{label}</span>,
  GearIcon: Nothing,
  ListViewIcon: Nothing,
  MoreIcon: Nothing,
  Popup: ({ render }: { render: (args: { close: () => void }) => ReactNode }) => (
    <div data-row-menu="">{render({ close: () => undefined })}</div>
  ),
  PopupList: {
    Button: ({ children }: { children: ReactNode }) => <button type="button">{children}</button>,
    ButtonGroup: Children,
  },
  TabComponent: Nothing,
  TextInput: ({ path, readOnly }: { path: string; readOnly?: boolean }) => (
    <input name={path} readOnly={readOnly} />
  ),
  XIcon: Nothing,
  useCollapsible: () => ({ isWithinCollapsible: false }),
  useConfig: () => ({ config: { admin: { custom: { jsonFormBuilder: {} } } } }),
  useDrawerSlug: (slug: string) => slug,
  useField: () => ({ setValue: vi.fn(), showError: false, value: ROOT }),
  useForm: () => ({ dispatchFields: vi.fn(), getDataByPath: vi.fn(), setModified: vi.fn() }),
  useModal: () => ({ openModal: vi.fn() }),
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("../../src/components/JsonBuilder.js", () => ({
  JsonBuilder: () => <div data-json-builder="" />,
}));

vi.mock("../../src/components/JsonRichText.js", () => ({ JsonRichText: Nothing }));

const render = (readOnly: boolean) =>
  renderToStaticMarkup(
    <JsonFormClient
      field={{ name: "content", type: "json" } as never}
      mayBuild
      path="content"
      readOnly={readOnly}
    />
  );

describe("a form on a document the user may not update", () => {
  it("shows the sections with read-only inputs and no section menu", () => {
    const markup = render(true);

    expect(markup).toContain('name="content.title"');
    expect(markup).toContain('name="content.hero.heading"');
    expect(markup).toContain('name="content.hero.parts.one.body"');
    expect(markup).not.toMatch(/<input(?![^>]*readOnly)[^>]*>/u);
    expect(markup).not.toContain("data-row-menu");
  });

  it("offers no builder controls to a user who may build", () => {
    const markup = render(true);

    expect(markup).not.toContain("Field settings");
    expect(markup).not.toContain("Add field");
    expect(markup).not.toContain("data-json-builder");
    expect(markup).toContain("JSON");
  });

  it("keeps the inputs, menus and builder for a builder who may update the document", () => {
    const markup = render(false);

    expect(markup).toMatch(/<input(?![^>]*readOnly)[^>]*name="content.title"/u);
    expect(markup.match(/data-row-menu/gu)).toHaveLength(3);
    expect(markup).toContain("Field settings");
    expect(markup).toContain("Add field");
    expect(markup).toContain("data-json-builder");
  });
});
