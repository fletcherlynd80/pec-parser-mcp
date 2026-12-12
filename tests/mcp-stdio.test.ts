import { describe, expect, it, vi } from "vitest";

const transport = vi.hoisted(() => ({
  start: vi.fn(() => Promise.resolve()),
  close: vi.fn(() => Promise.resolve()),
  send: vi.fn(() => Promise.resolve()),
}));

vi.mock("@modelcontextprotocol/sdk/server/stdio.js", () => ({
  StdioServerTransport: class {
    start = transport.start;
    close = transport.close;
    send = transport.send;
  },
}));

const { startStdioServer } = await import("../src/mcp.js");

describe("startStdioServer", () => {
  it("connects the server to a stdio transport", async () => {
    await startStdioServer();
    expect(transport.start).toHaveBeenCalledTimes(1);
  });
});
