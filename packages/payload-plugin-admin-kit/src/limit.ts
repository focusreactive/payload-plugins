export class AggregateLimitError extends Error {
  readonly collection: string;
  readonly maxRows: number;

  constructor(collection: string, maxRows: number) {
    super(`More than ${maxRows} ${collection} documents to aggregate`);
    this.name = "AggregateLimitError";
    this.collection = collection;
    this.maxRows = maxRows;
  }
}
