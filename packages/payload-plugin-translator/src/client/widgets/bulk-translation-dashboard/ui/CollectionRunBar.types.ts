import type { BatchRebuildWords } from "../../../entities/translation/index";

export type CollectionRunBarProps = {
  line: string;
  notes: string;
  pairs: number;
  reason: string | null;
  pending: boolean;
  error: Error | null;
  rebuild: BatchRebuildWords;
  onTranslate: () => void;
  onRebuild: () => void;
};
