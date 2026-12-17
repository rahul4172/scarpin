import { expect, spyOn, test } from "bun:test";
import { Hono } from "hono";
import { z } from "zod";
import { validate } from "./validate";

const app = new Hono().post(
  "/items/:id",
  validate("param", z.strictObject({ id: z.uuid() })),
  validate(
    "query",
    z.strictObject({ limit: z.string().regex(/^\d+$/).transform(Number) }),
  ),
  validate("json", z.strictObject({ name: z.string().min(1) })),
  (context) =>
    context.json({
      id: context.req.valid("param").id,
      limit: context.req.valid("query").limit,
      name: context.req.valid("json").name,
    }),
);

const id = "503bd4d1-3d89-4656-a3f1-d63d90654ef1";

function send(path: string, body: string, contentType = "application/json") {
  return app.request(path, {
    method: "POST",
    headers: { "Content-Type": contentType },
    body,
  });
}

test("validates and transforms typed request data", async () => {
  const response = await send(`/items/${id}?limit=2`, '{"name":"example"}');
  expect(await response.json()).toEqual({ id, limit: 2, name: "example" });
});

test("parses vendor JSON once and exposes the transformed value", async () => {
  let parseCount = 0;
  const route = new Hono().post(
    "/",
    async (context, next) => {
      const parse = spyOn(context.req, "json");
      try {
        await next();
      } finally {
        parseCount = parse.mock.calls.length;
        parse.mockRestore();
      }
    },
    validate("json", z.string().transform(Number)),
    (context) => context.json({ value: context.req.valid("json") }),
  );

  const response = await route.request("/", {
    method: "POST",
    headers: {
      "Content-Type": "application/vnd.innofusion+json; charset=utf-8",
    },
    body: '"42"',
  });

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ value: 42 });
  expect(parseCount).toBe(1);
});

test.each([
  ["/items/bad?limit=2", '{"name":"example"}', "param", "id"],
  [`/items/${id}?limit=2&limit=3`, '{"name":"example"}', "query", "limit"],
  [`/items/${id}?limit=2`, '{"name":7}', "json", "name"],
])(
  "returns HTTP 400 with the invalid field for %s",
  async (path, body, target, field) => {
    const response = await send(path, body);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: {
        code: "VALIDATION_ERROR",
        details: { target, issues: [{ path: [field] }] },
      },
    });
  },
);

test.each([
  ["{", "application/json", "invalid_json"],
  ['{"name":"example"}', "text/plain", "invalid_content_type"],
  [
    '{"name":"example","unexpected":true}',
    "application/json",
    "unrecognized_keys",
  ],
])("rejects invalid JSON input %s", async (body, contentType, code) => {
  const response = await send(`/items/${id}?limit=2`, body, contentType);
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    error: { details: { target: "json", issues: [{ code }] } },
  });
});
