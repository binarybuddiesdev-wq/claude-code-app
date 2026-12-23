import { describe, expect, it } from "vitest";
import { parseAccount } from "../../../../src/main/claude/protocol";

describe("claude auth status (F28)", () => {
  it("picks the shown fields and drops the rest", () => {
    const account = parseAccount(
      JSON.stringify({
        loggedIn: true,
        email: "tester@example.test",
        orgName: "Sample org",
        orgId: "org-1",
        subscriptionType: "pro",
        configDirectory: "somewhere",
      }),
    );

    expect(account).toEqual({
      isSignedIn: true,
      email: "tester@example.test",
      organization: "Sample org",
      organizationId: "org-1",
      plan: "pro",
    });
  });

  it("reads a sign-in with none of the details", () => {
    expect(parseAccount('{"loggedIn":false}')).toEqual({
      isSignedIn: false,
      email: null,
      organization: null,
      organizationId: null,
      plan: null,
    });
  });

  it.each(["", "not json", '{"email":"a@example.test"}', "[]"])(
    "takes %j for no answer",
    (output) => {
      expect(parseAccount(output)).toBeUndefined();
    },
  );
});
