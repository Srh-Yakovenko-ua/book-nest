export class SourceListEmptiedError extends Error {
  constructor() {
    super("The source list no longer holds any of the selected books");
    this.name = "SourceListEmptiedError";
  }
}
