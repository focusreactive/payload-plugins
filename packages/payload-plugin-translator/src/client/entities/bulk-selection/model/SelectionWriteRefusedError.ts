export class SelectionWriteRefusedError extends Error {
  constructor() {
    super("The browser refused to store the selection; it is unchanged.");
    this.name = "SelectionWriteRefusedError";
  }
}
