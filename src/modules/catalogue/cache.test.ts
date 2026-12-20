import { expect, mock, test } from "bun:test";
import { cachedList } from "./cache";
import { domainPage } from "./schema";

const generation = "d720a9e0-eed6-41e8-b794-9edc04236950";
const filters = ["domains", 1, 20];
const recover = async () => false;
const page = { items: [], page: 1, limit: 20, hasMore: false };

test("a valid Redis hit answers directly without loading PostgreSQL", async () => {
  const load = mock(async () => page);
  const write = mock(async () => {});
  const read = async (): Promise<[1, string, string]> => [
    1,
    generation,
    JSON.stringify(page),
  ];
  expect(
    await cachedList(filters, domainPage, load, {
      store: { read, write, recover },
      ttl: 45,
    }),
  ).toEqual(page);
  expect(load).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

test.each([
  null,
  "{",
  JSON.stringify({ ...page, items: [{ isPublished: false }] }),
])(
  "loads PostgreSQL and stores validated lists with a TTL when cached data is %s",
  async (payload) => {
    const load = mock(async () => page);
    const write = mock(async () => {});
    const read = async (): Promise<[1, string, string | null]> => [
      1,
      generation,
      payload,
    ];
    expect(
      await cachedList(filters, domainPage, load, {
        store: { read, write, recover },
        ttl: 45,
      }),
    ).toEqual(page);
    expect(load).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith(
      expect.stringMatching(/^[a-f0-9]{64}$/),
      generation,
      JSON.stringify(page),
      45,
    );
  },
);

test("a Redis outage bypasses the cache and returns PostgreSQL's result", async () => {
  const load = mock(async () => page);
  const write = mock(async () => {});
  const read = async () => {
    throw new Error("redis down");
  };
  expect(
    await cachedList(filters, domainPage, load, {
      store: { read, write, recover },
      ttl: 45,
    }),
  ).toEqual(page);
  expect(load).toHaveBeenCalledTimes(1);
  expect(write).not.toHaveBeenCalled();
});

test("a missing generation is recovered before populating the cache", async () => {
  const read = mock(async (): Promise<[2] | [1, string, null]> => [2]);
  read.mockResolvedValueOnce([2]).mockResolvedValueOnce([1, generation, null]);
  const write = mock(async () => {});
  const recover = mock(async () => true);

  expect(
    await cachedList(filters, domainPage, async () => page, {
      store: { read, write, recover },
      ttl: 45,
    }),
  ).toEqual(page);
  expect(recover).toHaveBeenCalledWith(undefined);
  expect(write).toHaveBeenCalledTimes(1);
});

test("a fence held by an active writer bypasses Redis without filling it", async () => {
  const fence = `write:${generation}` as const;
  const read = async (): Promise<[0, typeof fence]> => [0, fence];
  const write = mock(async () => {});
  const recover = mock(async () => false);

  expect(
    await cachedList(filters, domainPage, async () => page, {
      store: { read, write, recover },
      ttl: 45,
    }),
  ).toEqual(page);
  expect(recover).toHaveBeenCalledWith(fence);
  expect(write).not.toHaveBeenCalled();
});

test("an empty page outside the cache admission policy is returned without a Redis write", async () => {
  const read = async (): Promise<[1, string, null]> => [1, generation, null];
  const write = mock(async () => {});
  const shouldStore = mock(async () => false);

  expect(
    await cachedList(filters, domainPage, async () => page, {
      store: { read, write, recover },
      ttl: 45,
      shouldStore,
    }),
  ).toEqual(page);
  expect(shouldStore).toHaveBeenCalledWith(page);
  expect(write).not.toHaveBeenCalled();
});
