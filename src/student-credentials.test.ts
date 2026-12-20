import { describe, expect, it } from "vitest";
import {
  COUNCIL_ACCOUNT_IDS,
  getDefaultStudentCredentials,
} from "./student-credentials";

describe("default student credentials", () => {
  it("lists every council account without any password data in the code", () => {
    const credentials = getDefaultStudentCredentials();

    expect(credentials.map(({ id }) => id)).toEqual(COUNCIL_ACCOUNT_IDS);
    credentials.forEach((credential) => {
      expect(credential.salt).toBe("");
      expect(credential.passwordHash).toBe("");
      expect(credential).not.toHaveProperty("password");
    });
  });

  it("returns a new array so admin changes cannot mutate the defaults", () => {
    const first = getDefaultStudentCredentials();
    const second = getDefaultStudentCredentials();

    first.splice(0, 1);
    expect(second).toHaveLength(COUNCIL_ACCOUNT_IDS.length);
  });
});
