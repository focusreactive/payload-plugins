"use client";

import { toast, useConfig, useTranslation } from "@payloadcms/ui";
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

import { NAMESPACE } from "../constants.js";
import {
  type LayoutValue,
  recordedDefaults,
  type SettingsState,
  type SettingsWidget,
  slugOfId,
  toggleWidget,
} from "../dashboard/layout.js";
import type { ResolvedSettingsEntry } from "../settings/entries.js";

type Status = "loading" | "error" | "ready";

const useText = () => {
  const { t } = useTranslation();
  return (key: string, values?: Record<string, unknown>) =>
    t(`${NAMESPACE}:${key}` as never, values as never) as string;
};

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
  const text = useText();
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
  busy,
  onToggle,
}: {
  widget: SettingsWidget;
  on: boolean;
  fresh: boolean;
  busy: boolean;
  onToggle: () => void;
}) => {
  const text = useText();
  const id = useId();
  return (
    <li className="admin-kit-settings__row" data-new={fresh || undefined}>
      <span className="admin-kit-settings__text">
        <span className="admin-kit-settings__label" id={`${id}-label`}>
          {widget.label}
          {fresh ? (
            <span className="admin-kit-settings__badge">{text("settingsNewBadge")}</span>
          ) : null}
        </span>
        {widget.description ? (
          <span className="admin-kit-settings__description" id={`${id}-description`}>
            {widget.description}
          </span>
        ) : null}
      </span>
      <button
        aria-checked={on}
        aria-describedby={widget.description ? `${id}-description` : undefined}
        aria-disabled={busy || undefined}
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

const postLayout = async (endpoint: string, value: LayoutValue) => {
  const response = await fetch(endpoint, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ value }),
  });
  if (!response.ok) {
    throw new Error(String(response.status));
  }
};

const useDashboardSettings = (endpoint: string, open: boolean) => {
  const [state, setState] = useState<SettingsState>();
  const [status, setStatus] = useState<Status>("loading");
  const loads = useRef(0);

  const load = useCallback(async () => {
    loads.current += 1;
    const current = loads.current;
    setStatus("loading");
    try {
      const response = await fetch(endpoint, { credentials: "include" });
      if (!response.ok) {
        throw new Error(String(response.status));
      }
      const next = (await response.json()) as SettingsState;
      if (current === loads.current) {
        setState(next);
        setStatus("ready");
      }
    } catch {
      if (current === loads.current) {
        setStatus("error");
      }
    }
  }, [endpoint]);

  useEffect(() => {
    if (open) {
      void load();
    }
  }, [open, load]);

  return { state, setState, status, load, loads };
};

const trim = (path: string) => path.replace(/\/+$/u, "");

const useLayoutWrites = ({
  state,
  setState,
  status,
  load,
  loads,
  preferencesEndpoint,
}: ReturnType<typeof useDashboardSettings> & { preferencesEndpoint: string }) => {
  const text = useText();
  const router = useRouter();
  const pathname = usePathname();
  const { config } = useConfig();
  const [writing, setWriting] = useState(false);
  const busy = writing || status === "loading";

  const write = async (value: LayoutValue, rollback: SettingsState) => {
    const started = loads.current;
    try {
      await postLayout(preferencesEndpoint, value);
      if (trim(pathname ?? "") === trim(config.routes.admin)) {
        router.refresh();
      }
      return true;
    } catch {
      setState(rollback);
      toast.error(text("settingsSaveFailed"));
      return false;
    } finally {
      // A load that began during the write (the modal reopened) may have read the layout before it.
      if (loads.current !== started) {
        void load();
      }
    }
  };

  const toggle = async (widget: SettingsWidget, on: boolean) => {
    if (!state || busy) {
      return;
    }
    const slugs = new Map(state.widgets.map((item) => [item.key, item.slug]));
    const layout = toggleWidget(state.layout, widget, {
      on,
      roleSlugs: state.roleDefaults.map((key) => slugs.get(key) ?? key),
      now: Date.now(),
    });
    const recorded = recordedDefaults({
      recorded: state.recorded,
      roleDefaults: state.roleDefaults,
      newDefaults: state.newDefaults,
      toggled: widget.key,
    });
    setState({
      ...state,
      layout,
      recorded,
      saved: true,
      newDefaults: state.newDefaults.filter((key) => key !== widget.key),
    });
    setWriting(true);
    try {
      await write({ layouts: layout, adminKit: { defaults: recorded } }, state);
    } finally {
      setWriting(false);
    }
  };

  const reset = async () => {
    if (!state || busy) {
      return;
    }
    setWriting(true);
    try {
      if (await write({ layouts: null, adminKit: { defaults: state.roleDefaults } }, state)) {
        await load();
      }
    } finally {
      setWriting(false);
    }
  };

  return { busy, toggle, reset };
};

const WidgetRows = ({
  state,
  busy,
  onToggle,
  onReset,
}: {
  state: SettingsState;
  busy: boolean;
  onToggle: (widget: SettingsWidget, on: boolean) => void;
  onReset: () => void;
}) => {
  const text = useText();
  const shown = new Set(state.layout.map((item) => slugOfId(item.id)));
  const labels = new Map(state.widgets.map((widget) => [widget.key, widget.label]));
  const fresh = state.newDefaults.filter((key) => labels.has(key));

  return (
    <>
      {fresh.length > 0 ? (
        <p className="admin-kit-settings__new">
          {text("settingsNew", { widgets: fresh.map((key) => labels.get(key)).join(", ") })}
        </p>
      ) : null}
      <ul className="admin-kit-settings__rows">
        {state.widgets.map((widget) => (
          <WidgetSwitch
            busy={busy}
            fresh={fresh.includes(widget.key)}
            key={widget.key}
            on={shown.has(widget.slug)}
            onToggle={() => onToggle(widget, !shown.has(widget.slug))}
            widget={widget}
          />
        ))}
      </ul>
      <button
        className="admin-kit-settings__reset"
        disabled={!state.saved || busy}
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
  preferencesEndpoint,
  onFresh,
}: {
  open: boolean;
  endpoint: string;
  preferencesEndpoint: string;
  onFresh: (count: number) => void;
}) => {
  const text = useText();
  const headingId = useId();
  const settings = useDashboardSettings(endpoint, open);
  const { state, status, load } = settings;
  const { busy, toggle, reset } = useLayoutWrites({ ...settings, preferencesEndpoint });

  useEffect(() => {
    if (state) {
      onFresh(state.newDefaults.length);
    }
  }, [state, onFresh]);

  let body: ReactNode;
  if (status === "error") {
    body = (
      <p className="admin-kit-settings__status" role="alert">
        {text("settingsLoadFailed")}{" "}
        <button className="admin-kit-settings__retry" onClick={() => void load()} type="button">
          {text("settingsRetry")}
        </button>
      </p>
    );
  } else if (state) {
    body = (
      <WidgetRows
        busy={busy}
        onReset={() => void reset()}
        onToggle={(widget, on) => void toggle(widget, on)}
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
  preferencesEndpoint: string;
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
  preferencesEndpoint,
  headingId,
  onClose,
  onFresh,
  onNavigate,
}: SettingsDialogProps) => {
  const text = useText();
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
        {dashboard ? (
          <DashboardSection
            endpoint={endpoint}
            open={open}
            onFresh={onFresh}
            preferencesEndpoint={preferencesEndpoint}
          />
        ) : null}
      </div>
    </>
  );
};
