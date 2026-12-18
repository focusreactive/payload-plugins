import classNames from "classnames";

import type { CollectionRuns } from "../../../entities/translation/index";
import { plural } from "../../../shared/lib/text/plural";
import { Hint } from "../../../shared/ui/Hint/index";
import RunMark, { type RunKind } from "../../../shared/ui/RunMark/index";

import runStatus from "./runStatus.module.scss";
import styles from "./styles.module.scss";

type Mark = {
  kind: RunKind;
  titleEnd: string;
};

const MARKS: readonly Mark[] = [
  { kind: "queued", titleEnd: "queued" },
  { kind: "translating", titleEnd: "translating now" },
  { kind: "failed", titleEnd: "failed" },
];

export function RunMarks({ runs }: { runs: CollectionRuns }) {
  return (
    <ul className={runStatus.marks}>
      {MARKS.filter(({ kind }) => runs[kind] > 0).map(({ kind, titleEnd }) => (
        <li key={kind} className={classNames(runStatus.mark, runStatus[kind])}>
          <Hint text={`${plural(runs[kind], "document", "documents")} ${titleEnd}`}>
            <RunMark kind={kind} />
            {runs[kind]}
            <span className={styles.visuallyHidden}>{kind}</span>
          </Hint>
        </li>
      ))}
    </ul>
  );
}
