import type { Payload } from "payload";

import { documentKeyText } from "../../../../core/domain/document-address/index.js";
import type { TaskRunner } from "../TaskRunner.interface.js";
import type { TaskRunnerContext } from "../TaskRunnerProvider.interface.js";
import type { EnqueueAssignment } from "../types.js";
import type { AuthorisedWork } from "../../../shared/access/authorised.js";
import type { RequestScope } from "../../../shared/payload/RequestScope.shapes.js";
import { swallowOrThrow } from "../../../shared/payload/swallowOrThrow.js";

const NEVER_RETRIED = 0;

/**
 * Runs each task inline on `enqueue`, so a translation is finished by the time the call resolves.
 */
export class SyncTaskRunner implements TaskRunner {
  private readonly payload: Payload;
  private readonly context: TaskRunnerContext;

  constructor(payload: Payload, context: TaskRunnerContext) {
    this.payload = payload;
    this.context = context;
  }

  async enqueue(inputs: AuthorisedWork[], scope: RequestScope = {}): Promise<EnqueueAssignment[]> {
    const assigned: EnqueueAssignment[] = [];
    const served = new Set<string>();

    for (const input of inputs) {
      const key = `${documentKeyText(input.document)}:${input.targetLng}`;
      if (served.has(key)) continue;
      served.add(key);

      const handle = crypto.randomUUID();
      assigned.push({ work: input, handle });
      const run = { handle, targetLng: input.targetLng };
      await this.context.report(this.payload, run, { state: "queued", work: input }, scope);

      await swallowOrThrow(
        scope,
        async () => {
          await this.context.handler(
            this.payload,
            { handle, targetLng: input.targetLng, previousAttempts: NEVER_RETRIED },
            scope
          );
          await this.context.report(this.payload, run, { state: "delivered" }, scope);
        },
        async (error) => {
          await this.context.report(this.payload, run, { state: "failed", error }, scope);
        }
      );
    }

    return assigned;
  }
}
