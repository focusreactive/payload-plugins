"use client";

import { SearchIcon, useTranslation } from "@payloadcms/ui";
import { useRouter } from "next/navigation.js";
import {
  Fragment,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { NAMESPACE, SEARCH_QUERY } from "../constants.js";
import type { Image, SearchGroup, SearchResponse } from "../types.js";
import "./TopBar.css";

export type GoToItem = { href: string; label: string };

type Option = { key: string; title: string; subtitle?: string; image?: Image; href: string };
type Section = { key: string; label: string; options: Option[] };
type Status = "idle" | "loading" | "error";

const DEBOUNCE_MS = 200;

const useText = () => {
  const { t } = useTranslation();
  return (key: string, values?: Record<string, unknown>) =>
    t(`${NAMESPACE}:${key}` as never, values as never) as string;
};

const highlight = (text: string, query: string): ReactNode => {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return text;
  }
  const parts: ReactNode[] = [];
  const haystack = text.toLowerCase();
  let from = 0;
  let at = haystack.indexOf(needle);
  while (at !== -1) {
    parts.push(text.slice(from, at), <mark key={at}>{text.slice(at, at + needle.length)}</mark>);
    from = at + needle.length;
    at = haystack.indexOf(needle, from);
  }
  parts.push(text.slice(from));
  return parts;
};

const matches = (text: string, query: string) =>
  text.toLowerCase().includes(query.trim().toLowerCase());

const useRemoteResults = (endpoint: string, query: string) => {
  const [groups, setGroups] = useState<SearchResponse["groups"]>([]);
  const [status, setStatus] = useState<Status>("idle");

  useEffect(() => {
    const q = query.trim();
    if (q.length < SEARCH_QUERY.min) {
      setGroups([]);
      setStatus("idle");
      return;
    }
    setStatus("loading");
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`${endpoint}?q=${encodeURIComponent(q)}`, {
          credentials: "include",
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(String(response.status));
        }
        const body = (await response.json()) as SearchResponse;
        setGroups(body.groups);
        setStatus("idle");
      } catch {
        if (!controller.signal.aborted) {
          setGroups([]);
          setStatus("error");
        }
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [endpoint, query]);

  return { groups, status };
};

const ResultVisual = ({ image }: { image?: Image }) =>
  image ? (
    <img alt="" className="admin-kit-search__thumb" src={image.src} />
  ) : (
    <span aria-hidden="true" className="admin-kit-search__glyph">
      <svg fill="none" height="14" viewBox="0 0 16 16" width="14">
        <path
          d="M4 2.5h5.5L12 5v8.5H4zM9.5 2.5V5H12M6 8h4M6 10.5h4"
          stroke="currentColor"
          strokeLinejoin="round"
          strokeWidth="1.2"
        />
      </svg>
    </span>
  );

const useSections = (
  goTo: GoToItem[],
  create: GoToItem[],
  query: string,
  groups: SearchGroup[]
) => {
  const text = useText();
  const local = (key: string, items: GoToItem[]) => ({
    key,
    label: text(key === "go-to" ? "searchGoTo" : "searchCreate"),
    options: items
      .filter((item) => matches(item.label, query))
      .map((item) => ({ key: `${key}:${item.href}`, title: item.label, href: item.href })),
  });
  const named = create.map((item) => ({
    ...item,
    label: text("createItem", { label: item.label }),
  }));
  return [
    local("go-to", goTo),
    local("create", named),
    ...groups.map((group) => ({
      key: group.group,
      label: group.label,
      options: group.items.map((item) => ({ ...item, key: `${group.group}:${item.id}` })),
    })),
  ].filter((section) => section.options.length > 0);
};

const ResultSections = ({
  sections,
  listId,
  active,
  query,
  onHover,
  onGo,
}: {
  sections: Section[];
  listId: string;
  active: number;
  query: string;
  onHover: (index: number) => void;
  onGo: (option: Option) => void;
}) => {
  let index = -1;
  return sections.map((section) => (
    <div
      aria-labelledby={`${listId}-${section.key}`}
      className="admin-kit-search__group"
      key={section.key}
      role="group"
    >
      <div className="admin-kit-search__heading" id={`${listId}-${section.key}`}>
        {section.label}
      </div>
      {section.options.map((option) => {
        index += 1;
        const position = index;
        return (
          <div
            aria-selected={position === active}
            className="admin-kit-search__option"
            id={`${listId}-option-${position}`}
            key={option.key}
            onClick={() => onGo(option)}
            onMouseMove={() => onHover(position)}
            role="option"
          >
            <ResultVisual image={option.image} />
            <span className="admin-kit-search__title">{highlight(option.title, query)}</span>
            {option.subtitle ? (
              <span className="admin-kit-search__subtitle">
                {highlight(option.subtitle, query)}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  ));
};

const SearchFoot = () => {
  const text = useText();
  const hints: [string[], string][] = [
    [["↑", "↓"], text("searchMove")],
    [["↵"], text("searchOpen")],
    [["Esc"], text("searchClose")],
  ];
  return (
    <div aria-hidden="true" className="admin-kit-search__foot">
      {hints.map(([keys, label]) => (
        <span key={label}>
          {keys.map((key) => (
            <Fragment key={key}>
              <kbd>{key}</kbd>{" "}
            </Fragment>
          ))}
          {label}
        </span>
      ))}
    </div>
  );
};

type PanelProps = {
  endpoint: string;
  goTo: GoToItem[];
  create: GoToItem[];
  onGo: (option: Option) => void;
};

const SearchPanel = ({ endpoint, goTo, create, onGo }: PanelProps) => {
  const text = useText();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const { groups, status } = useRemoteResults(endpoint, query);
  const sections = useSections(goTo, create, query, groups);
  const options = sections.flatMap((section) => section.options);
  const searched = query.trim().length >= SEARCH_QUERY.min;

  useEffect(() => {
    setActive(0);
  }, [query, groups]);

  useEffect(() => {
    document.querySelector(`[id="${listId}-option-${active}"]`)?.scrollIntoView?.({
      block: "nearest",
    });
  }, [active, listId]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step !== undefined && options.length > 0) {
      event.preventDefault();
      setActive((current) => (current + step + options.length) % options.length);
    }
    const option = options[active];
    if (event.key === "Enter" && option) {
      event.preventDefault();
      onGo(option);
    }
  };

  return (
    <>
      <div className="admin-kit-search__field">
        <SearchIcon />
        <input
          aria-activedescendant={options.length > 0 ? `${listId}-option-${active}` : undefined}
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded="true"
          aria-label={text("searchLabel")}
          autoComplete="off"
          autoFocus
          maxLength={SEARCH_QUERY.max}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={text("searchPlaceholder")}
          role="combobox"
          type="search"
          value={query}
        />
        <kbd>Esc</kbd>
      </div>
      <div
        aria-busy={status === "loading"}
        aria-label={text("searchLabel")}
        className="admin-kit-search__results"
        id={listId}
        role="listbox"
      >
        <ResultSections
          active={active}
          listId={listId}
          onGo={onGo}
          onHover={setActive}
          query={query}
          sections={sections}
        />
        <p aria-live="polite" className="admin-kit-search__status">
          {status === "error" ? text("searchFailed") : null}
          {status === "idle" && searched && options.length === 0
            ? text("searchEmpty", { query: query.trim() })
            : null}
        </p>
      </div>
      <SearchFoot />
    </>
  );
};

const useShortcut = (onOpen: () => void): string => {
  const [shortcut, setShortcut] = useState("⌘K");
  useEffect(() => {
    if (!/Mac|iP(hone|ad)/u.test(navigator.platform)) {
      setShortcut("Ctrl K");
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpen();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onOpen]);
  return shortcut;
};

export const SearchDialog = ({ endpoint, goTo, create }: Omit<PanelProps, "onGo">) => {
  const text = useText();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const show = useCallback(() => setOpen(true), []);
  const shortcut = useShortcut(show);

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
    }
  }, [open]);

  const onGo = (option: Option) => {
    dialog.current?.close();
    router.push(option.href);
  };

  return (
    <>
      <button
        aria-haspopup="dialog"
        className="admin-kit-search-trigger"
        onClick={show}
        ref={trigger}
        type="button"
      >
        <SearchIcon />
        <span className="admin-kit-search-trigger__label">{text("searchButton")}</span>
        <kbd>{shortcut}</kbd>
      </button>
      <dialog
        aria-label={text("searchLabel")}
        className="admin-kit-search"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            dialog.current?.close();
          }
        }}
        onClose={() => {
          setOpen(false);
          trigger.current?.focus();
        }}
        onKeyDown={(event) => {
          // Inside Payload's admin the native Escape never closes the dialog, so close it here.
          if (event.key === "Escape") {
            event.preventDefault();
            dialog.current?.close();
          }
        }}
        ref={dialog}
      >
        {open ? <SearchPanel create={create} endpoint={endpoint} goTo={goTo} onGo={onGo} /> : null}
      </dialog>
    </>
  );
};
