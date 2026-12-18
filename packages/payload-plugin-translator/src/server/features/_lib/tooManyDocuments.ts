/** Said to a caller whose request would queue, or stop, more documents than one request may name. */
export function tooManyDocuments(asked: number, allowed: number): string {
  return `This request names ${asked} documents; one request may name ${allowed}. Nothing was done. Ask for fewer, or raise \`maxDocumentsPerRequest\`.`;
}
