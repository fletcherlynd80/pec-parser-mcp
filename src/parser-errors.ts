export type PecErrorCode =
  | "INVALID_INPUT"
  | "INVALID_BASE64"
  | "INPUT_TOO_LARGE"
  | "MALFORMED_EML"
  | "MALFORMED_DATICERT"
  | "INTERNAL";

/**
 * Typed error shared by all modules. Messages are static descriptions and must
 * never embed message content, addresses or attachment names.
 */
export class PecParserError extends Error {
  readonly code: PecErrorCode;

  constructor(
    code: PecErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "PecParserError";
    this.code = code;
  }
}

export function toToolError(err: unknown): {
  code: PecErrorCode;
  message: string;
} {
  if (err instanceof PecParserError) {
    return { code: err.code, message: err.message };
  }
  // Unknown errors may carry message content in their text: never forward it.
  return {
    code: "INTERNAL",
    message: "Internal error while processing the message",
  };
}
