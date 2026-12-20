import { expect, mock, test } from "bun:test";
import { createCatalogueRoutes } from "./routes";

test("public catalogue validates, normalizes, and defaults list parameters", async () => {
  const page = { items: [], hasMore: false, page: 1, limit: 20 };
  const listDomains = mock(async () => page);
  const listProblems = mock(async () => ({ ...page, limit: 5 }));
  const app = createCatalogueRoutes({ listDomains, listProblems }, async () => [
    1, 0,
  ]);

  expect(await (await app.request("/domains")).json()).toEqual(page);
  expect(listDomains).toHaveBeenCalledWith({ page: 1, limit: 20 });
  expect((await app.request("/domains?limit=0")).status).toBe(400);
  expect((await app.request("/domains?isPublished=false")).status).toBe(400);
  expect(listDomains).toHaveBeenCalledTimes(1);
  const domainId = "d720a9e0-eed6-41e8-b794-9edc04236950";
  const filtered = await app.request(
    `/problems?domainId=${domainId.toUpperCase()}&limit=5`,
  );
  expect(filtered.status).toBe(200);
  expect(listProblems).toHaveBeenCalledWith({ domainId, page: 1, limit: 5 });
  expect((await app.request("/problems?domainId=invalid")).status).toBe(400);
  expect(listProblems).toHaveBeenCalledTimes(1);
});

test("both catalogue routes share a quota and reject requests before loading a list", async () => {
  const list = mock(async () => ({
    items: [],
    hasMore: false,
    page: 1,
    limit: 20,
  }));
  const store = mock(async () => [0, 2501]);
  const app = createCatalogueRoutes(
    { listDomains: list, listProblems: list },
    store,
  );

  for (const path of ["/domains", "/problems"]) {
    const response = await app.request(path);
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("3");
  }
  expect(store).toHaveBeenCalledWith(
    expect.stringMatching(/^rate-limit:v1:catalogue-client:/),
    60_000,
    120,
  );
  expect(store.mock.calls[0]).toEqual(store.mock.calls[1]);
  expect(list).not.toHaveBeenCalled();
});

test("Redis outages allow a bounded shared fallback budget", async () => {
  const list = mock(async () => ({
    items: [],
    hasMore: false,
    page: 1,
    limit: 20,
  }));
  const app = createCatalogueRoutes(
    { listDomains: list, listProblems: list },
    async () => {
      throw new Error("Redis unavailable");
    },
  );

  for (let request = 0; request < 120; request++) {
    expect(
      (await app.request(request % 2 === 0 ? "/domains" : "/problems")).status,
    ).toBe(200);
  }
  expect((await app.request("/problems")).status).toBe(429);
  expect(list).toHaveBeenCalledTimes(120);
});

test("malformed rate-limit decisions fail closed before loading a list", async () => {
  const list = mock(async () => ({
    items: [],
    hasMore: false,
    page: 1,
    limit: 20,
  }));
  const app = createCatalogueRoutes(
    { listDomains: list, listProblems: list },
    async () => [5, -10],
  );

  const response = await app.request("/problems");
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({
    error: { code: "RATE_LIMIT_UNAVAILABLE" },
  });
  expect(list).not.toHaveBeenCalled();
});
