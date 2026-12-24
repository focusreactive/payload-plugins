"use client";

import { toast, useConfig } from "@payloadcms/ui";
import { usePathname, useRouter } from "next/navigation.js";
import {
  type MouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { SETTINGS_REQUEST_MS } from "../constants";
import { type SettingsState, type SettingsWidget, slugOfId } from "../dashboard/layout";
import type { LayoutIntent } from "../settings/endpoint";
import type { ResolvedSettingsEntry } from "../settings/entries";
import { useKitText } from "../ui/KitText";

type Status = "loading" | "error" | "ready";

const EntryGlyph = () => (
  <svg aria-hidden="true" fill="none" height="16" viewBox="0 0 16 16" width="16">
    <path
      d="M4 2.5h5.5L12 5v8.5H4zM9.5 2.5V5H12M6 8h4M6 10.5h4"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeWidth="1.2"
    />
  </svg>
);

const CloseIcon = () => (
  <svg aria-hidden="true" fill="none" height="16" viewBox="0 0 16 16" width="16">
    <path d="m4 4 8 8m0-8-8 8" stroke="currentColor" strokeLinecap="round" strokeWidth="1.4" />
  </svg>
);

const Administration = ({
  entries,
  onNavigate,
}: {
  entries: ResolvedSettingsEntry[];
  onNavigate: (href: string) => void;
}) => {
  const text = useKitText();
  const headingId = useId();
  const follow = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    onNavigate(href);
  };

  return (
    <section aria-labelledby={headingId} className="admin-kit-settings__section">
      <h3 className="admin-kit-settings__section-label" id={headingId}>
        {text("settingsAdministration")}
      </h3>
      <ul className="admin-kit-settings__links">
        {entries.map((entry) => (
          <li key={entry.id}>
            <a
              className="admin-kit-settings__link"
              href={entry.href}
              onClick={(event) => follow(event, entry.href)}
            >
              <span aria-hidden="true" className="admin-kit-settings__icon">
                {entry.icon ?? <EntryGlyph />}
              </span>
              <span className="admin-kit-settings__text">
                <span className="admin-kit-settings__label">{entry.label}</span>
                {entry.description ? (
                  <span className="admin-kit-settings__description">{entry.description}</span>
                ) : null}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
};

const WidgetSwitch = ({
  widget,
  on,
  fresh,
  shownIn,
  onToggle,
}: {
  widget: SettingsWidget;
  on: boolean;
  fresh: boolean;
  shownIn: string[];
  onToggle: () => void;
}) => {
  const text = useKitText();
  const id = useId();
  const notes = [
    { key: "description", note: widget.description },
    {
      key: "shown-in",
      note:
        shownIn.length > 0 ? text("settingsShownIn", { widgets: shownIn.join(", ") }) : undefined,
    },
  ].filter(({ note }) => note);
  return (
    <li className="admin-kit-settings__row" data-new={fresh || undefined}>
      <span className="admin-kit-settings__text">
        <span className="admin-kit-settings__label" id={`${id}-label`}>
          {widget.label}
          {fresh ? (
            <span className="admin-kit-settings__badge">{text("settingsNewBadge")}</span>
          ) : null}
        </span>
        {notes.map(({ key, note }) => (
          <span className="admin-kit-settings__description" id={`${id}-${key}`} key={key}>
            {note}
          </span>
        ))}
      </span>
      <button
        aria-checked={on}
        aria-describedby={notes.map(({ key }) => `${id}-${key}`).join(" ") || undefined}
        aria-labelledby={`${id}-label`}
        className="admin-kit-switch"
        onClick={onToggle}
        role="switch"
        type="button"
      >
        <span aria-hidden="true" className="admin-kit-switch__thumb" />
      </button>
    </li>
  );
};

type Pending = Record<string, { on: boolean; token: number }>;

const trim = (path: string) => path.replace(/\/+$/u, "");

const useRequestChain = (endpoint: string) => {
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  return useCallback(
    (init?: RequestInit) => {
      const send = async () => {
        const response = await fetch(endpoint, {
          credentials: "include",
          signal: AbortSignal.timeout(SETTINGS_REQUEST_MS),
          ...init,
        });
        if (!response.ok) {
          throw new Error(String(response.status));
        }
        // The kit's own settings endpoint answers with this shape.
        return (await response.json()) as SettingsState;
      };
      const previous = queue.current;
      const answer = (async () => {
        await previous;
        return await send();
      })();
      queue.current = (async () => {
        try {
          await answer;
        } catch {
          return;
        }
      })();
      return answer;
    },
    [endpoint]
  );
};

const useDashboardSettings = (endpoint: string, open: boolean) => {
  const text = useKitText();
  const router = useRouter();
  const pathname = usePathname();
  const { config } = useConfig();
  const [state, setState] = useState<SettingsState>();
  const [loaded, setLoaded] = useState<SettingsState>();
  const [status, setStatus] = useState<Status>("loading");
  const [pending, setPending] = useState<Pending>({});
  const tokens = useRef(0);
  const request = useRequestChain(endpoint);

  const read = useCallback(async () => {
    setStatus("loading");
    try {
      const answer = await request();
      setState(answer);
      setStatus("ready");
      return answer;
    } catch {
      setStatus("error");
      return undefined;
    }
  }, [request]);

  const load = useCallback(async () => setLoaded(await read()), [read]);

  useEffect(() => {
    if (open) {
      load();
    }
  }, [open, load]);

  const settle = (key: string, token: number) =>
    setPending((current) => {
      if (current[key]?.token !== token) {
        return current;
      }
      const { [key]: _settled, ...rest } = current;
      return rest;
    });

  const send = async (intent: LayoutIntent) => {
    try {
      setState(
        await request({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(intent),
        })
      );
      setStatus("ready");
    } catch {
      toast.error(text("settingsSaveFailed"));
      // A write that failed here, by the time limit too, may still have been saved.
      await read();
    }
    if (trim(pathname ?? "") === trim(config.routes.admin)) {
      router.refresh();
    }
  };

  const toggle = async (widget: SettingsWidget, on: boolean) => {
    tokens.current += 1;
    const token = tokens.current;
    setPending((current) => ({ ...current, [widget.key]: { on, token } }));
    await send({ intent: on ? "show" : "hide", widget: widget.key });
    settle(widget.key, token);
  };

  const reset = () => send({ intent: "reset" });

  return { state, loaded, status, pending, load, toggle, reset };
};

const freshKeys = (state: SettingsState, pending: Pending) => {
  const labels = new Set(state.widgets.map((widget) => widget.key));
  return state.newDefaults.filter((key) => labels.has(key) && !(key in pending));
};

const WidgetGroup = ({ label, children }: { label: string; children: ReactNode }) => {
  const headingId = useId();
  return (
    <>
      <h4 className="admin-kit-settings__group-label" id={headingId}>
        {label}
      </h4>
      <ul aria-labelledby={headingId} className="admin-kit-settings__rows">
        {children}
      </ul>
    </>
  );
};

const WidgetRows = ({
  state,
  loaded,
  pending,
  onToggle,
  onReset,
}: {
  state: SettingsState;
  loaded: SettingsState | undefined;
  pending: Pending;
  onToggle: (widget: SettingsWidget, on: boolean) => void;
  onReset: () => void;
}) => {
  const text = useKitText();
  const shown = new Set(state.layout.map((item) => slugOfId(item.id)));
  const labels = new Map(state.widgets.map((widget) => [widget.key, widget.label]));
  const fresh = freshKeys(state, pending);
  const isOn = (widget: SettingsWidget) => pending[widget.key]?.on ?? shown.has(widget.slug);
  const groupNow = () => ({
    loaded,
    on: new Set(state.widgets.filter(isOn).map(({ key }) => key)),
  });
  const [grouping, setGrouping] = useState(groupNow);
  if (grouping.loaded !== loaded) {
    setGrouping(groupNow());
  }

  const groups = [
    {
      label: text("settingsOnDashboard"),
      widgets: state.widgets.filter(({ key }) => grouping.on.has(key)),
    },
    {
      label: text("settingsAvailable"),
      widgets: state.widgets.filter(({ key }) => !grouping.on.has(key)),
    },
  ].filter(({ widgets }) => widgets.length > 0);
  const bands = state.widgets.filter((widget) => widget.items && isOn(widget));

  return (
    <>
      {fresh.length > 0 ? (
        <p className="admin-kit-settings__new">
          {text("settingsNew", { widgets: fresh.map((key) => labels.get(key)).join(", ") })}
        </p>
      ) : null}
      {groups.map(({ label, widgets }) => (
        <WidgetGroup key={label} label={label}>
          {widgets.map((widget) => (
            <WidgetSwitch
              fresh={fresh.includes(widget.key)}
              key={widget.key}
              on={isOn(widget)}
              onToggle={() => onToggle(widget, !isOn(widget))}
              shownIn={bands
                .filter(({ items }) => items?.includes(widget.key))
                .map((band) => band.label)}
              widget={widget}
            />
          ))}
        </WidgetGroup>
      ))}
      <button
        className="admin-kit-settings__reset"
        disabled={!state.saved}
        onClick={onReset}
        type="button"
      >
        {text("settingsReset")}
      </button>
    </>
  );
};

const DashboardSection = ({
  open,
  endpoint,
  onFresh,
}: {
  open: boolean;
  endpoint: string;
  onFresh: (count: number) => void;
}) => {
  const text = useKitText();
  const headingId = useId();
  const { state, loaded, status, pending, load, toggle, reset } = useDashboardSettings(
    endpoint,
    open
  );
  const busy = status === "loading" || Object.keys(pending).length > 0;
  const freshCount = state ? freshKeys(state, pending).length : undefined;

  useEffect(() => {
    if (freshCount !== undefined) {
      onFresh(freshCount);
    }
  }, [freshCount, onFresh]);

  let body: ReactNode;
  if (status === "error") {
    body = (
      <p className="admin-kit-settings__status" role="alert">
        {text("settingsLoadFailed")}{" "}
        <button className="admin-kit-settings__retry" onClick={load} type="button">
          {text("settingsRetry")}
        </button>
      </p>
    );
  } else if (state && open) {
    body = (
      <WidgetRows
        loaded={loaded}
        onReset={reset}
        onToggle={toggle}
        pending={pending}
        state={state}
      />
    );
  } else {
    body = (
      <ul aria-hidden="true" className="admin-kit-settings__rows">
        {[0, 1, 2].map((row) => (
          <li className="admin-kit-settings__row admin-kit-settings__row--skeleton" key={row} />
        ))}
      </ul>
    );
  }

  return (
    <section aria-busy={busy} aria-labelledby={headingId} className="admin-kit-settings__section">
      <h3 className="admin-kit-settings__section-label" id={headingId}>
        {text("settingsDashboard")}
      </h3>
      <p className="admin-kit-settings__intro">{text("settingsDashboardIntro")}</p>
      {body}
    </section>
  );
};

export type SettingsDialogProps = {
  open: boolean;
  entries: ResolvedSettingsEntry[];
  dashboard: boolean;
  endpoint: string;
  headingId: string;
  onClose: () => void;
  onFresh: (count: number) => void;
  onNavigate: (href: string) => void;
};

export const SettingsDialog = ({
  open,
  entries,
  dashboard,
  endpoint,
  headingId,
  onClose,
  onFresh,
  onNavigate,
}: SettingsDialogProps) => {
  const text = useKitText();
  return (
    <>
      <header className="admin-kit-settings__head">
        <h2 className="admin-kit-settings__title" id={headingId}>
          {text("settingsTitle")}
        </h2>
        <button
          aria-label={text("settingsClose")}
          className="admin-kit-icon-button admin-kit-settings__close"
          onClick={onClose}
          type="button"
        >
          <CloseIcon />
        </button>
      </header>
      <div className="admin-kit-settings__body">
        {entries.length > 0 ? <Administration entries={entries} onNavigate={onNavigate} /> : null}
        {dashboard ? <DashboardSection endpoint={endpoint} onFresh={onFresh} open={open} /> : null}
      </div>
    </>
  );
};
