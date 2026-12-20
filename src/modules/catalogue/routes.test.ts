import { expect, mock, test } from "bun:test";
import { createCatalogueRoutes } from "./routes";

test("public catalogue validates, normalizes, and defaults list parameters", async () => {
  const page = { items: [], hasMore: false, page: 1, limit: 20 };
  const listDomains = mock(async () => page);
  const listProblems = mock(async () => ({ ...page, limit: 5 }));
  const app = createCatalogueRoutes({ listDomains, listProblems });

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
