type TranslateScope = {
  locales: number;
  documents: number;
  limit: number;
  adding: boolean;
  reading: boolean;
  unreadable: number;
};

export function translateReason({
  locales,
  documents,
  limit,
  adding,
  reading,
  unreadable,
}: TranslateScope): string | null {
  if (adding) return "Adding the documents the list shows…";
  if (reading) return "Reading the translations…";
  if (unreadable > 0) return "The translations of some selected documents could not be read";
  if (documents === 0) return "Select a document that is not already being translated";
  if (locales === 0) return "Tick a locale";
  return documents > limit ? `Translate at most ${limit} documents at a time` : null;
}
