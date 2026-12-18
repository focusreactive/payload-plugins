import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { reactCompilerForVite } from "@repo/build-config/reactCompiler";
import { COMPILED_BY_REACT_COMPILER } from "./tsup.config";

const SPECS_THAT_RUN_PAYLOAD = ["tests/realPayload/**/*.int.spec.ts"];

const SPECS_OF_SERVER_CODE = [
  "tests/server/draftField.int.spec.ts",
  "tests/server/draftFieldWithoutLocales.int.spec.ts",
  "tests/server/storedDocument.int.spec.ts",
  "tests/server/latestReads.int.spec.ts",
  "tests/server/unsavedRichTextWithoutSchemaCache.int.spec.ts",
];

const SPECS_WITHOUT_A_DOM = [
  "tests/admin/previewSession.int.spec.ts",
  "tests/instantPreview/unsavedRender.int.spec.ts",
];

const SPECS_THAT_RUN_PAYLOAD_NEXT_TO_A_DOM = [
  "tests/realPayload/realPayloadRichTextLive.int.spec.ts",
  "tests/realPayload/realPayloadDomPage.int.spec.ts",
  "tests/realPayload/realPayloadRichTextOnThePage.int.spec.ts",
];

const SPECS_IN_NODE = [...SPECS_THAT_RUN_PAYLOAD, ...SPECS_OF_SERVER_CODE, ...SPECS_WITHOUT_A_DOM];

export default defineConfig({
  plugins: [reactCompilerForVite(COMPILED_BY_REACT_COMPILER), react()],
  test: {
    globals: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
    projects: [
      {
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["tests/**/*.spec.{ts,tsx}"],
          exclude: SPECS_IN_NODE,
        },
      },
      {
        extends: true,
        test: {
          name: "payload-next-to-a-dom",
          environment: "jsdom",
          include: SPECS_THAT_RUN_PAYLOAD_NEXT_TO_A_DOM,
        },
      },
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: SPECS_IN_NODE,
          exclude: SPECS_THAT_RUN_PAYLOAD_NEXT_TO_A_DOM,
        },
      },
    ],
  },
});
