import { expect, test, type APIRequestContext } from "@playwright/test";

/**
 * The MCP connector as ChatGPT or Claude use it: it says what it is (instructions, logo), and a session or
 * reminder for a hobby with no goal yet ("фехтование на 21 декабря") lands in the Hobby Lifestyle calendar.
 */
async function rpc(request: APIRequestContext, token: string, method: string, params: unknown, id = 1) {
  const res = await request.post("/api/mcp", {
    headers: { authorization: `Bearer ${token}`, accept: "application/json, text/event-stream", "content-type": "application/json" },
    data: { jsonrpc: "2.0", id, method, params },
  });
  expect(res.status(), await res.text()).toBe(200);
  const body = await res.text();
  // Streamable HTTP may answer as an event stream: take the JSON from its data line.
  const json = body.trim().startsWith("{") ? body : body.split("\n").find((l) => l.startsWith("data:"))!.slice(5);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- JSON-RPC results differ per method
  return JSON.parse(json) as { result: any; error?: unknown };
}

test("connector: instructions and logo; a reminder for a new hobby goes into the calendar", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the live demo/ }).first().click();
  await page.waitForURL("**/today");
  await page.goto("/connections");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByText(/hl_[A-Za-z0-9_-]{16,}/).first()).toBeVisible();
  const token = (await page.content()).match(/hl_[A-Za-z0-9_-]{16,}/)![0];

  const init = await rpc(request, token, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "e2e", version: "1" } });
  expect(init.result.serverInfo.title).toBe("Hobby Lifestyle");
  expect(init.result.serverInfo.icons[0].src).toMatch(/\/icon-512\.png$/);
  expect(init.result.instructions).toMatch(/Do not suggest another calendar app/);

  const list = await rpc(request, token, "tools/list", {}, 2);
  const add = list.result.tools.find((t: { name: string }) => t.name === "add_session");
  expect(add.inputSchema.required ?? []).not.toContain("goal_id");
  expect(add.annotations.destructiveHint).toBe(false);

  const day = new Date(Date.now() + 9 * 86_400_000).toISOString().slice(0, 10);
  const call = await rpc(request, token, "tools/call", { name: "add_session", arguments: { hobby: "Фехтование", date: day } }, 3);
  const said = call.result.content[0].text as string;
  expect(call.result.isError ?? false, said).toBe(false);
  expect(said).toContain(`Added "Фехтование" to their Hobby Lifestyle calendar on ${day}`);
  expect(said).toMatch(/A new goal "Фехтование" was created/);

  // A hobby they already have, named in Russian, finds its goal instead of making a second one.
  const again = await rpc(request, token, "tools/call", { name: "add_session", arguments: { hobby: "фехтование", date: day, start: "19:00", minutes: 90 } }, 4);
  expect(again.result.content[0].text).not.toMatch(/new goal/);

  await page.goto(`/calendar?view=agenda&date=${day}`);
  await expect(page.getByText("Фехтование").first()).toBeVisible();
});
