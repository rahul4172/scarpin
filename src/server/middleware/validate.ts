import type { Context } from "hono";
import { validator } from "hono/validator";
import type { z } from "zod";
import { apiError } from "../errors";

type Target = "param" | "query" | "json";

function invalid(
  context: Context,
  target: Target,
  issues: { code: string; path: string[]; message: string }[],
) {
  return apiError(
    context,
    400,
    "VALIDATION_ERROR",
    "Request validation failed.",
    {
      target,
      issues,
    },
  );
}

export function validate<T extends Target, Schema extends z.ZodType>(
  target: T,
  schema: Schema,
) {
  const validateValue = async (value: unknown, context: Context) => {
    const result = await schema.safeParseAsync(value);
    if (!result.success) {
      return invalid(
        context,
        target,
        result.error.issues.map((issue) => ({
          code: issue.code,
          path: issue.path.map(String),
          message: issue.message,
        })),
      );
    }
    return result.data;
  };

  const middleware = validator(target, validateValue);
  if (target !== "json") return middleware;

  const validateRequest: typeof middleware = async (context, next) => {
    const mediaType =
      context.req.header("content-type")?.split(";")[0]?.trim() ?? "";
    if (!/^application\/([\w.-]+\+)?json$/i.test(mediaType)) {
      return invalid(context, target, [
        {
          code: "invalid_content_type",
          path: [],
          message: "Expected a JSON request body.",
        },
      ]);
    }

    let value: unknown;
    try {
      value = await context.req.json();
    } catch {
      return invalid(context, target, [
        {
          code: "invalid_json",
          path: [],
          message: "Malformed JSON request body.",
        },
      ]);
    }

    const validated = await validateValue(value, context);
    if (validated instanceof Response) return validated;

    // Hono stores scalar and null results even though this method's type excludes null.
    context.req.addValidatedData(
      target,
      validated as Parameters<typeof context.req.addValidatedData>[1],
    );
    await next();
  };

  return validateRequest;
}
