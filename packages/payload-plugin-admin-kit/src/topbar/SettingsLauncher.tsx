"use client";

import { useRouter } from "next/navigation.js";
import { useId, useState } from "react";

import type { ResolvedSettingsEntry } from "../settings/entries.js";
import { useKitText } from "../ui/KitText.js";
import { SettingsDialog } from "./SettingsDialog.js";
import "./TopBar.css";
import { useModalDialog } from "./useModalDialog.js";

export type SettingsLauncherProps = {
  entries: ResolvedSettingsEntry[];
  dashboard: boolean;
  hasNew: boolean;
  endpoint: string;
  preferencesEndpoint: string;
};

const GearIcon = () => (
  <svg aria-hidden="true" fill="none" height="16" viewBox="0 0 16 16" width="16">
    <path
      d="M6.7 1.5h2.6l.4 1.8 1.2.7 1.8-.6 1.3 2.3-1.4 1.2v1.4l1.4 1.2-1.3 2.3-1.8-.6-1.2.7-.4 1.8H6.7l-.4-1.8-1.2-.7-1.8.6L2 9.5l1.4-1.2V6.9L2 5.7 3.3 3.4l1.8.6 1.2-.7z"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeWidth="1.2"
    />
    <circle cx="8" cy="7.6" r="2" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

export const SettingsLauncher = ({
  entries,
  dashboard,
  hasNew,
  endpoint,
  preferencesEndpoint,
}: SettingsLauncherProps) => {
  const router = useRouter();
  const headingId = useId();
  const [opened, setOpened] = useState(false);
  const [fresh, setFresh] = useState<number>();
  const text = useKitText();
  const dot = (fresh ?? (hasNew ? 1 : 0)) > 0;

  const { open, show, close, trigger, dialogProps } = useModalDialog(
    ".admin-kit-settings__body a, .admin-kit-settings__body button"
  );

  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label={text(dot ? "settingsButtonNew" : "settingsButton")}
        className="admin-kit-icon-button admin-kit-settings-trigger"
        onClick={() => {
          setOpened(true);
          show();
        }}
        ref={trigger}
        title={text("settingsButton")}
        type="button"
      >
        <GearIcon />
        {dot ? <span aria-hidden="true" className="admin-kit-settings-trigger__dot" /> : null}
      </button>
      <dialog aria-labelledby={headingId} className="admin-kit-settings" {...dialogProps}>
        {opened ? (
          <SettingsDialog
            dashboard={dashboard}
            endpoint={endpoint}
            entries={entries}
            headingId={headingId}
            onClose={close}
            onFresh={setFresh}
            onNavigate={(href) => {
              close();
              router.push(href);
            }}
            open={open}
            preferencesEndpoint={preferencesEndpoint}
          />
        ) : null}
      </dialog>
    </>
  );
};
