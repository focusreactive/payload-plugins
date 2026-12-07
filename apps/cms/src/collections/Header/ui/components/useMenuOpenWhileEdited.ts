import { useEffect, useRef, useState } from "react";

const CLOSED = "";

const ACTIVE_ROW_ATTR = "data-ve-row-active";

export const MENU_CONTENT_ATTR = "data-menu-content";

const ACTIVE_ROW_IN_A_MENU = `[${MENU_CONTENT_ATTR}] [${ACTIVE_ROW_ATTR}]`;

export const holdsAnEditedRow = (menu: Element | null): boolean =>
  menu?.querySelector(ACTIVE_ROW_IN_A_MENU) != null;

export function useMenuOpenWhileEdited(staysOpenWhileEdited: boolean) {
  const menu = useRef<HTMLElement>(null);
  const isCloseWaiting = useRef(false);
  const [openItem, setOpenItem] = useState(CLOSED);

  useEffect(() => {
    const root = menu.current;
    if (!staysOpenWhileEdited || !root) return;
    const closeOnceLeft = () => {
      if (!isCloseWaiting.current || holdsAnEditedRow(root)) return;
      isCloseWaiting.current = false;
      setOpenItem(CLOSED);
    };
    const edits = new MutationObserver(closeOnceLeft);
    edits.observe(root, { attributeFilter: [ACTIVE_ROW_ATTR], childList: true, subtree: true });
    return () => edits.disconnect();
  }, [staysOpenWhileEdited]);

  const openOrClose = (item: string) => {
    isCloseWaiting.current =
      staysOpenWhileEdited && item === CLOSED && holdsAnEditedRow(menu.current);
    if (!isCloseWaiting.current) setOpenItem(item);
  };

  return { menu, openItem, openOrClose };
}
