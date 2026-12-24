import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: null } }) },
  }),
}));

const { backendPort } = await vi.importActual<
  typeof import("@/ports/backend/BackendPort")
>("@/ports/backend/BackendPort");
const { BackendApiError } = await import("@/ports/backend/BackendPortTypes");

function respond(status: number, body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      status,
      statusText: "",
      json: async () => body,
    })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("BackendPort envelope decoding", () => {
  it.each([1, true])("accepts a success envelope with ok %j", async (ok) => {
    respond(200, { ok, content: { translated_text: "Hello" } });
    const result = await backendPort.post<{ translated_text: string }>(
      "translation/translate",
    );
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toEqual({ translated_text: "Hello" });
  });

  it.each([0, false])(
    "returns the API error for an error envelope with ok %j",
    async (ok) => {
      respond(404, {
        ok,
        content: {
          error: { code: "pto_bank_not_found", message: "Missing", path: "/" },
        },
      });
      const result = await backendPort.get("pto/banks/2020");
      expect(result.isErr()).toBe(true);
      const error = result.unwrapErr();
      expect(error).toBeInstanceOf(BackendApiError);
      expect((error as InstanceType<typeof BackendApiError>).code).toBe(
        "pto_bank_not_found",
      );
    },
  );

  it.each([0, false])(
    "rejects a success status whose envelope says ok %j",
    async (ok) => {
      respond(200, { ok, content: { translated_text: "Hello" } });
      const result = await backendPort.get("translation/languages");
      expect(result.isErr()).toBe(true);
      expect(result.unwrapErr().message).toBe("Invalid API response");
    },
  );

  it.each([2, "1", "true", null, undefined])(
    "rejects an unrecognized ok flag %j",
    async (ok) => {
      respond(200, { ok, content: [] });
      const result = await backendPort.get("translation/languages");
      expect(result.isErr()).toBe(true);
      expect(result.unwrapErr().message).toBe("Invalid API response");
    },
  );

  it("accepts an empty 204 response", async () => {
    respond(204, null);
    const result = await backendPort.delete("attendance/workday-exceptions/1");
    expect(result.isOk()).toBe(true);
  });
});
