import { newPasswordSchema } from "@olimach/schemas";
import { describe, expect, it } from "vitest";
import { generatePassword } from "./password";

describe("generatePassword", () => {
  it("sempre atende a regra de senha", () => {
    for (let i = 0; i < 300; i++) expect(newPasswordSchema.safeParse(generatePassword()).success).toBe(true);
  });

  it("respeita o tamanho, com minimo de 8", () => {
    expect(generatePassword(20)).toHaveLength(20);
    expect(generatePassword(4)).toHaveLength(8);
  });
});
