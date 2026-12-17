"use client";

import { ReasonedIconButton } from "../../../shared/ui/ReasonedIconButton/index";

type RetryFailedProps = {
  failed: number;
  busy: boolean;
  onRetry: () => void;
};

export function RetryFailed({ failed, busy, onRetry }: RetryFailedProps) {
  return (
    <ReasonedIconButton
      icon="retry"
      label={busy ? "Retrying…" : `Retry ${failed} failed`}
      reason={null}
      busy={busy}
      onClick={onRetry}
    />
  );
}
