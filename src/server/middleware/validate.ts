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
  const middleware = validator(target, async (value, context) => {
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
  });

  const validateRequest: typeof middleware = async (context, next) => {
    if (target === "json") {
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

      try {
        await context.req.json();
      } catch {
        return invalid(context, target, [
          {
            code: "invalid_json",
            path: [],
            message: "Malformed JSON request body.",
          },
        ]);
      }
    }
    return middleware(context, next);
  };

  return validateRequest;
}
