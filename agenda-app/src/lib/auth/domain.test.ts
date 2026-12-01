import { describe, expect, it } from "vitest";
import { isAllowedGoogleUser, isGoogleUser } from "./domain";

function googleUser(over: { email?: string; provider?: unknown; verified?: unknown } = {}) {
  return {
    email: "email" in over ? over.email : "mario.rossi@gmail.com",
    app_metadata: { provider: "provider" in over ? over.provider : "google" },
    identities: [
      {
        provider: "google",
        identity_data: { email_verified: "verified" in over ? over.verified : true },
      },
    ],
  };
}

const ROW = { active: true, can_login: true };

describe("isGoogleUser", () => {
  it("accetta un account Google personale (nessun claim hd richiesto)", () => {
    expect(isGoogleUser(googleUser())).toBe(true);
    expect(isGoogleUser(googleUser({ email: "Anna@Example.COM" }))).toBe(true);
  });

  it("rifiuta provider diverso da google o assente", () => {
    expect(isGoogleUser(googleUser({ provider: "email" }))).toBe(false);
    expect(isGoogleUser(googleUser({ provider: undefined }))).toBe(false);
    expect(isGoogleUser({ ...googleUser(), app_metadata: undefined })).toBe(false);
  });

  it("richiede email_verified === true nell'identità Google", () => {
    expect(isGoogleUser(googleUser({ verified: false }))).toBe(false);
    expect(isGoogleUser(googleUser({ verified: undefined }))).toBe(false);
    expect(isGoogleUser(googleUser({ verified: "true" }))).toBe(false);
    expect(isGoogleUser({ ...googleUser(), identities: [] })).toBe(false);
    expect(isGoogleUser({ ...googleUser(), identities: undefined })).toBe(false);
    expect(isGoogleUser({ ...googleUser(), identities: [{ provider: "google" }] })).toBe(false);
  });

  it("ignora email_verified in user_metadata (modificabile dall'utente)", () => {
    const forged = { ...googleUser({ verified: false }), user_metadata: { email_verified: true } };
    expect(isGoogleUser(forged)).toBe(false);
  });

  it("legge email_verified solo dall'identità con provider google", () => {
    const user = {
      ...googleUser(),
      identities: [
        { provider: "email", identity_data: { email_verified: true } },
        { provider: "google", identity_data: { email_verified: false } },
      ],
    };
    expect(isGoogleUser(user)).toBe(false);
  });

  it("rifiuta email assente o malformata", () => {
    expect(isGoogleUser(googleUser({ email: undefined }))).toBe(false);
    expect(isGoogleUser(googleUser({ email: "" }))).toBe(false);
    expect(isGoogleUser(googleUser({ email: "x@y@gmail.com" }))).toBe(false);
    expect(isGoogleUser(googleUser({ email: "@gmail.com" }))).toBe(false);
    expect(isGoogleUser(googleUser({ email: "mario@" }))).toBe(false);
    expect(isGoogleUser(googleUser({ email: "ma rio@gmail.com" }))).toBe(false);
  });
});

describe("isAllowedGoogleUser", () => {
  it("accetta un utente Google in elenco, attivo e con accesso, senza hd", () => {
    expect(isAllowedGoogleUser(googleUser(), ROW)).toBe(true);
  });

  it("rifiuta provider diverso da google anche se in elenco", () => {
    expect(isAllowedGoogleUser(googleUser({ provider: "email" }), ROW)).toBe(false);
  });

  it("rifiuta utente senza email", () => {
    expect(isAllowedGoogleUser(googleUser({ email: undefined }), ROW)).toBe(false);
  });

  it("rifiuta email Google non verificata anche se in elenco", () => {
    expect(isAllowedGoogleUser(googleUser({ verified: false }), ROW)).toBe(false);
  });

  it("rifiuta can_login = false (collega demo)", () => {
    expect(isAllowedGoogleUser(googleUser(), { active: true, can_login: false })).toBe(false);
  });

  it("rifiuta riga disattivata o assente", () => {
    expect(isAllowedGoogleUser(googleUser(), { active: false, can_login: true })).toBe(false);
    expect(isAllowedGoogleUser(googleUser(), null)).toBe(false);
    expect(isAllowedGoogleUser(googleUser(), undefined)).toBe(false);
  });

  it("richiede booleani veri, non valori 'truthy'", () => {
    expect(isAllowedGoogleUser(googleUser(), { active: "true", can_login: true })).toBe(false);
    expect(isAllowedGoogleUser(googleUser(), { active: true, can_login: 1 })).toBe(false);
    expect(isAllowedGoogleUser(googleUser(), { active: true })).toBe(false);
  });
});
