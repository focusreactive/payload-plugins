"use client";

import * as Tooltip from "@radix-ui/react-tooltip";
import type { ReactNode } from "react";

import bubble from "../Bubble/styles.module.scss";

import styles from "./styles.module.scss";

const HOVER_DELAY_MS = 350;

export function Hint({ text, children }: { text: string; children: ReactNode }) {
  return (
    <Tooltip.Provider delayDuration={HOVER_DELAY_MS}>
      <Tooltip.Root disableHoverableContent>
        <Tooltip.Trigger asChild>
          <span className={styles.hint}>{children}</span>
        </Tooltip.Trigger>
        {text !== "" && (
          <Tooltip.Portal>
            <Tooltip.Content
              className={bubble.bubble}
              side="top"
              sideOffset={6}
              collisionPadding={12}
            >
              {text}
              <Tooltip.Arrow className={bubble.arrow} />
            </Tooltip.Content>
          </Tooltip.Portal>
        )}
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
