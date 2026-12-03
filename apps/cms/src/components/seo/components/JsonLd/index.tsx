import { stripMarkers } from "@focus-reactive/payload-plugin-visual-editing";
import React from "react";

interface JsonLdProps {
  data: Record<string, unknown>;
}

const SCRIPT_BREAKING: Record<string, string> = {
  "&": "\\u0026",
  "<": "\\u003c",
  ">": "\\u003e",
  "\u2028": "\\u2028",
  "\u2029": "\\u2029",
};

const toScriptJson = (data: unknown) =>
  JSON.stringify(data, null, process.env.NODE_ENV === "development" ? 2 : 0).replace(
    /[<>&\u2028\u2029]/gu,
    (char) => SCRIPT_BREAKING[char] ?? char
  );

export function JsonLd({ data }: JsonLdProps) {
  if (!data) {
    return null;
  }

  const json = { __html: toScriptJson(stripMarkers(data)) };
  // security-allow raw-html: JSON with every character that can end the script element escaped
  return <script dangerouslySetInnerHTML={json} type="application/ld+json" />;
}
