import ColorIndicator from "../ColorIndicator/index";
import type { RunKind } from "./RunMark.types";

type RunMarkProps = {
  kind: RunKind;
  className?: string;
};

export default function RunMark({ kind, className }: RunMarkProps) {
  switch (kind) {
    case "queued":
      return <ColorIndicator $color="ring" className={className} />;
    case "translating":
      return <ColorIndicator $color="blue" $animated className={className} />;
    case "failed":
      return <ColorIndicator $color="red" className={className} />;
  }
}
