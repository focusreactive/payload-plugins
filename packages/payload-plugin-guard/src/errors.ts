export class GuardError extends Error {
  readonly status: number;
  readonly publicMessage: string;

  constructor(status: number, publicMessage: string) {
    super(publicMessage);
    this.name = "GuardError";
    this.status = status;
    this.publicMessage = publicMessage;
  }
}
