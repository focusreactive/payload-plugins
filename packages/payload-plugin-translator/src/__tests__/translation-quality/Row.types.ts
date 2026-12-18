export type Row = {
  model: string;
  language: string;
  "paragraphs usable": string;
  "missing-segment": number;
  "repeated-segment": number;
  "unknown-segment": number;
  malformed: number;
  "no-text": number;
  other: number;
  "call failed": number;
  "plain untouched": string;
};
