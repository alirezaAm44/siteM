import type { FastifyError, FastifyInstance } from "fastify";

/**
 * Error handling infrastructure (Phase 1).
 * Single error envelope for the whole API (docs/API_DOCUMENTATION.md §1):
 *   { "error": { "code": "...", "message": "...", "details": {...} } }
 * Internal errors never leak stacks/SQL to clients; the real error is logged
 * server-side with the request id.
 */

export const ERROR_CODES = {
  VALIDATION: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
} as const;
export type ErrorCode = keyof typeof ERROR_CODES;

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.statusCode = ERROR_CODES[code];
    if (details !== undefined) this.details = details;
  }
}

export function registerErrorHandler(app: FastifyInstance): void {
  app.setNotFoundHandler((request, reply) => {
    void reply.status(404).send({
      error: {
        code: "NOT_FOUND" satisfies ErrorCode,
        message: `Route ${request.method} ${request.url} not found`,
      },
    });
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof ApiError) {
      void reply.status(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      });
      return;
    }

    // Fastify schema validation errors -> 400 VALIDATION (no internals leaked)
    if (error.validation) {
      void reply.status(400).send({
        error: {
          code: "VALIDATION" satisfies ErrorCode,
          message: "Request validation failed",
          details: {
            issues: error.validation.map((v) => ({
              path: v.instancePath || v.params?.missingProperty || "",
              message: v.message ?? "invalid",
            })),
          },
        },
      });
      return;
    }

    const statusCode =
      typeof error.statusCode === "number" && error.statusCode >= 400 && error.statusCode < 600
        ? error.statusCode
        : 500;

    if (statusCode >= 500) {
      // Logged with request context; client receives a generic message only.
      request.log.error(error, "unhandled error");
      void reply.status(500).send({
        error: {
          code: "INTERNAL" satisfies ErrorCode,
          message: "Internal server error",
        },
      });
      return;
    }

    void reply.status(statusCode).send({
      error: {
        code:
          statusCode === 404
            ? ("NOT_FOUND" satisfies ErrorCode)
            : statusCode === 409
              ? ("CONFLICT" satisfies ErrorCode)
              : ("VALIDATION" satisfies ErrorCode),
        message: error.message || "Request failed",
      },
    });
  });
}
