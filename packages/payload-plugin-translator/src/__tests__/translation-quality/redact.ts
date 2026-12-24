export function redact(text: string, apiKey: string): string {
  return text.replaceAll(apiKey, "[redacted]");
}
