import { act, render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  MENU_CONTENT_ATTR,
  useMenuOpenWhileEdited,
} from "@/collections/Header/ui/components/useMenuOpenWhileEdited";

const Menu = ({ staysOpenWhileEdited }: { staysOpenWhileEdited: boolean }) => {
  const { menu, openItem, openOrClose } = useMenuOpenWhileEdited(staysOpenWhileEdited);

  return (
    <nav ref={menu} data-open={openItem}>
      <button type="button" data-does="open" onClick={() => openOrClose("more")} />
      <button type="button" data-does="close" onClick={() => openOrClose("")} />
      <div {...{ [MENU_CONTENT_ATTR]: "" }}>
        <a data-row="docs" href="#docs">
          Docs
        </a>
      </div>
    </nav>
  );
};

const menuOf = (staysOpenWhileEdited: boolean) => {
  const { container } = render(<Menu staysOpenWhileEdited={staysOpenWhileEdited} />);
  const nav = container.querySelector("nav") as HTMLElement;
  const press = (does: string) =>
    act(() => (nav.querySelector(`[data-does="${does}"]`) as HTMLButtonElement).click());
  const row = nav.querySelector("[data-row]") as HTMLElement;
  return { openItem: () => nav.dataset.open, press, row };
};

describe("the dropdown of the header while a row inside it is edited", () => {
  it("stays open in the preview when it is asked to close, and closes once the row is no longer the active one", async () => {
    const menu = menuOf(true);
    menu.press("open");
    menu.row.setAttribute("data-ve-row-active", "");

    menu.press("close");
    expect(menu.openItem()).toBe("more");

    act(() => menu.row.removeAttribute("data-ve-row-active"));
    await waitFor(() => expect(menu.openItem()).toBe(""));
  });

  it("closes in the preview once the active row it held is removed from the page", async () => {
    const menu = menuOf(true);
    menu.press("open");
    menu.row.setAttribute("data-ve-row-active", "");
    menu.press("close");
    await act(() => Promise.resolve());
    expect(menu.openItem()).toBe("more");

    act(() => menu.row.remove());

    await waitFor(() => expect(menu.openItem()).toBe(""));
  });

  it("closes as ever in the preview when no row inside it is active", () => {
    const menu = menuOf(true);
    menu.press("open");

    menu.press("close");

    expect(menu.openItem()).toBe("");
  });

  it("closes as ever on the published site, whatever its rows carry", () => {
    const menu = menuOf(false);
    menu.press("open");
    menu.row.setAttribute("data-ve-row-active", "");

    menu.press("close");

    expect(menu.openItem()).toBe("");
  });
});
