import { APIError } from "payload";

export class GuardError extends APIError {
  readonly publicMessage: string;

  constructor(status: number, publicMessage: string) {
    super(publicMessage, status, null, status < 500);
    this.name = "GuardError";
    this.publicMessage = publicMessage;
  }
}
