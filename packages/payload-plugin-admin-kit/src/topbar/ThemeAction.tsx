"use client";

import { useTheme, useTranslation } from "@payloadcms/ui";

import { NAMESPACE } from "../constants.js";
import "./TopBar.css";

const MoonIcon = () => (
  <svg fill="none" height="16" viewBox="0 0 16 16" width="16">
    <path
      d="M13.5 9.6A5.6 5.6 0 0 1 6.4 2.5a5.6 5.6 0 1 0 7.1 7.1Z"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeWidth="1.3"
    />
  </svg>
);

const SunIcon = () => (
  <svg fill="none" height="16" viewBox="0 0 16 16" width="16">
    <circle cx="8" cy="8" r="2.8" stroke="currentColor" strokeWidth="1.3" />
    <path
      d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth="1.3"
    />
  </svg>
);

export const ThemeAction = () => {
  const { theme, setTheme } = useTheme();
  const { t } = useTranslation();
  const dark = theme === "dark";
  const label = t(`${NAMESPACE}:${dark ? "themeToLight" : "themeToDark"}` as never);

  return (
    <button
      aria-label={label}
      className="admin-kit-icon-button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      title={label}
      type="button"
    >
      {dark ? <SunIcon /> : <MoonIcon />}
    </button>
  );
};
