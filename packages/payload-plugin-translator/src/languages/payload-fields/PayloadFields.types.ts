export type PayloadFieldsCursor = {
  data: Record<string, unknown>;
  source: Record<string, unknown>;
};

export type ReportUnknownEmbed = (slug: string) => void;
