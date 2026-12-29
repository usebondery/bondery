import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dehydrate, QueryClient } from "@tanstack/react-query";
import { hydratePendingQueries } from "./hydratePendingQueries.js";

const KEY = ["settings"];

function serverState(value: string) {
  const server = new QueryClient();
  server.setQueryData(KEY, value);
  return dehydrate(server);
}

describe("hydratePendingQueries", () => {
  it("fills a query that the browser started and that has no data yet", () => {
    const client = new QueryClient();
    client.getQueryCache().build(client, { queryKey: KEY });

    hydratePendingQueries(client, serverState("server"));

    assert.equal(client.getQueryData(KEY), "server");
  });

  it("keeps the data of a query that has some", () => {
    const client = new QueryClient();
    client.setQueryData(KEY, "browser", { updatedAt: 1 });

    hydratePendingQueries(client, serverState("server"));

    assert.equal(client.getQueryData(KEY), "browser");
  });

  it("leaves a new query to HydrationBoundary", () => {
    const client = new QueryClient();

    hydratePendingQueries(client, serverState("server"));

    assert.equal(client.getQueryCache().getAll().length, 0);
  });
});
