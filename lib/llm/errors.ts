export class LlmRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;
  readonly provider: string;

  constructor(
    provider: string,
    message: string,
    status: number,
    code: string,
    retryable: boolean
  ) {
    super(message);
    this.name = "LlmRequestError";
    this.provider = provider;
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}
