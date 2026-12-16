import classNames from "classnames";
import type { ReactElement } from "react";

import type { CollectionRuns } from "../../../entities/translation/index";
import { FailedIcon } from "../../../shared/lib/assets/icons/FailedIcon";
import { QueuedIcon } from "../../../shared/lib/assets/icons/QueuedIcon";
import { TranslatingIcon } from "../../../shared/lib/assets/icons/TranslatingIcon";
import { plural } from "../../../shared/lib/text/plural";
import { Hint } from "../../../shared/ui/Hint/index";

import runStatus from "./runStatus.module.scss";
import styles from "./styles.module.scss";

type Mark = {
  kind: "queued" | "translating" | "failed";
  Icon: () => ReactElement;
  titleEnd: string;
};

const MARKS: readonly Mark[] = [
  { kind: "queued", Icon: QueuedIcon, titleEnd: "queued" },
  { kind: "translating", Icon: TranslatingIcon, titleEnd: "translating now" },
  { kind: "failed", Icon: FailedIcon, titleEnd: "failed" },
];

export function RunMarks({ runs }: { runs: CollectionRuns }) {
  return (
    <ul className={runStatus.marks}>
      {MARKS.filter(({ kind }) => runs[kind] > 0).map(({ kind, Icon, titleEnd }) => (
        <li key={kind} className={classNames(runStatus.mark, runStatus[kind])}>
          <Hint text={`${plural(runs[kind], "document", "documents")} ${titleEnd}`}>
            <span className={runStatus.glyph} aria-hidden="true">
              <Icon />
            </span>
            {runs[kind]}
            <span className={styles.visuallyHidden}>{kind}</span>
          </Hint>
        </li>
      ))}
    </ul>
  );
}
