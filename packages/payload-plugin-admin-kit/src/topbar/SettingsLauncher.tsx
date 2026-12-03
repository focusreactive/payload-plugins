"use client";

import { useTranslation } from "@payloadcms/ui";
import { useRouter } from "next/navigation.js";
import { type RefObject, useEffect, useId, useRef, useState } from "react";

import { NAMESPACE } from "../constants.js";
import type { ResolvedSettingsEntry } from "../settings/entries.js";
import { SettingsDialog } from "./SettingsDialog.js";
import "./TopBar.css";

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

const useShowModal = (dialog: RefObject<HTMLDialogElement | null>, open: boolean) => {
  useEffect(() => {
    const element = dialog.current;
    if (!(open && element)) {
      return;
    }
    if (!element.open) {
      element.showModal();
    }
    const first = element.querySelector<HTMLElement>(
      ".admin-kit-settings__body a, .admin-kit-settings__body button"
    );
    (first ?? element.querySelector<HTMLElement>("button"))?.focus();
  }, [dialog, open]);
};

export const SettingsLauncher = ({
  entries,
  dashboard,
  hasNew,
  endpoint,
  preferencesEndpoint,
}: SettingsLauncherProps) => {
  const { t } = useTranslation();
  const router = useRouter();
  const headingId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const [fresh, setFresh] = useState<number>();
  const text = (key: string) => t(`${NAMESPACE}:${key}` as never) as string;
  const dot = (fresh ?? (hasNew ? 1 : 0)) > 0;

  useShowModal(dialog, open);

  const close = () => dialog.current?.close();

  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label={text(dot ? "settingsButtonNew" : "settingsButton")}
        className="admin-kit-icon-button admin-kit-settings-trigger"
        onClick={() => {
          setOpened(true);
          setOpen(true);
        }}
        ref={trigger}
        title={text("settingsButton")}
        type="button"
      >
        <GearIcon />
        {dot ? <span aria-hidden="true" className="admin-kit-settings-trigger__dot" /> : null}
      </button>
      <dialog
        aria-labelledby={headingId}
        className="admin-kit-settings"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            close();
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
            close();
          }
        }}
        ref={dialog}
      >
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
