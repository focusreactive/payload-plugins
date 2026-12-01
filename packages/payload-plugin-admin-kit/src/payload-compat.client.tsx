"use client";

import { GearIcon, Popup, useTranslation } from "@payloadcms/ui";
import { Fragment, type ReactNode } from "react";

export { BrowseByFolderButton, Link, NavGroup } from "@payloadcms/ui";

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
