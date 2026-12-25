"use client";

import { GearIcon, Popup, useTranslation } from "@payloadcms/ui";
import { type ComponentProps, Fragment, type ReactNode } from "react";

export { Link } from "@payloadcms/ui";

// Payload leaves the base path out of admin URLs, because Next's own link adds it.
export const PlainLink = ({ href, ...props }: ComponentProps<"a">) => (
  <a {...props} href={`${process.env.NEXT_BASE_PATH ?? ""}${href}`} />
);

export const SettingsMenuButton = ({ settingsMenu }: { settingsMenu?: ReactNode[] }) => {
  const { t } = useTranslation();
  if (!settingsMenu || settingsMenu.length === 0) {
    return null;
  }
  return (
    <Popup
      button={<GearIcon ariaLabel={t("general:menu")} />}
      className="settings-menu-button"
      horizontalAlign="left"
      id="settings-menu"
      size="small"
      verticalAlign="bottom"
    >
      {settingsMenu.map((item, index) => (
        <Fragment key={`settings-menu-item-${index}`}>{item}</Fragment>
      ))}
    </Popup>
  );
};
