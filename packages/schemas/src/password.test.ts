import { describe, expect, it } from "vitest";
import { emailSchema, newPasswordSchema } from "./index";

describe("newPasswordSchema", () => {
  it("aceita 8+ caracteres com maiuscula, minuscula, numero e especial", () => {
    expect(newPasswordSchema.safeParse("Senha@12").success).toBe(true);
    expect(newPasswordSchema.safeParse("Olimach#2026 forte").success).toBe(true);
  });

  it("rejeita curta, sem maiuscula, sem minuscula, sem numero, sem especial e acima de 72", () => {
    expect(newPasswordSchema.safeParse("Se@1abc").success).toBe(false);
    expect(newPasswordSchema.safeParse("senha@123").success).toBe(false);
    expect(newPasswordSchema.safeParse("SENHA@123").success).toBe(false);
    expect(newPasswordSchema.safeParse("Senha@abc").success).toBe(false);
    expect(newPasswordSchema.safeParse("Senha1234").success).toBe(false);
    expect(newPasswordSchema.safeParse(`Aa1!${"x".repeat(69)}`).success).toBe(false);
  });
});

describe("emailSchema", () => {
  it("valida e apara o e-mail", () => {
    expect(emailSchema.parse("  a@b.com ")).toBe("a@b.com");
    expect(emailSchema.safeParse("nao-e-email").success).toBe(false);
  });
});
