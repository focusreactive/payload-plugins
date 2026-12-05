"use client";

import { ConfirmationModal, toast, useTranslation } from "@payloadcms/ui";
import { usePresetsConfig } from "../usePresetsConfig.js";
import type { Preset } from "../shared/index.js";

type Props = {
  modalSlug: string;
  preset: Preset;
  onDeleted: () => void;
};

export function DeletePresetModal({ modalSlug, preset, onDeleted }: Props) {
  const { slug } = usePresetsConfig();
  const { t } = useTranslation();

  const deletePreset = async () => {
    const res = await fetch(`/api/${slug}/${preset.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      const reason = res?.status === 403 ? "errorForbidden" : "errorFailed";
      toast.error(t(`presetsPlugin:deletePreset:${reason}` as never, { name: preset.name }));
      return;
    }
    onDeleted();
  };

  return (
    <ConfirmationModal
      className="confirmation-modal"
      modalSlug={modalSlug}
      heading={t("presetsPlugin:deletePreset:heading" as never)}
      body={t("presetsPlugin:deletePreset:body" as never, { name: preset.name })}
      confirmingLabel={t("presetsPlugin:deletePreset:confirming" as never)}
      confirmLabel={t("presetsPlugin:deletePreset:confirm" as never)}
      cancelLabel={t("presetsPlugin:deletePreset:cancel" as never)}
      onConfirm={deletePreset}
    />
  );
}
