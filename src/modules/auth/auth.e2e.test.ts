import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { verifyPassword } from "better-auth/crypto";
import { Pool } from "pg";

const origin = process.env.SCARPIN_AUTH_TEST_ORIGIN;

test.skipIf(!origin)(
  "auth and role guards through the Next.js HTTP server",
  async () => {
    const connectionString = process.env.DATABASE_URL;
    if (!origin || !connectionString) {
      throw new Error(
        "Set SCARPIN_AUTH_TEST_ORIGIN and the test server's DATABASE_URL.",
      );
    }

    const db = new Pool({ connectionString });
    const email = `auth-test-${randomUUID()}@example.com`;
    const password = randomUUID();
    const registration = {
      email,
      password,
      fullName: "Auth Test",
      phone: "+91 12345 67890",
    };
    const credentials = { email, password };

    const call = (
      path: string,
      options: {
        body?: object;
        cookie?: string;
        requestOrigin?: string;
      } = {},
    ) =>
      fetch(new URL(path, origin), {
        headers: {
          ...(options.body && {
            "Content-Type": "application/json",
            Origin: options.requestOrigin ?? origin,
          }),
          ...(options.cookie && { Cookie: options.cookie }),
        },
        method: options.body ? "POST" : "GET",
        body: options.body && JSON.stringify(options.body),
        redirect: "manual",
      });

    const readCookie = (response: Response) => {
      const cookie = response.headers
        .getSetCookie()
        .find((value) => value.includes(".session_token="));
      expect(cookie).toBeDefined();
      expect(cookie).toMatch(/; HttpOnly/i);
      expect(cookie).toMatch(/; SameSite=Lax/i);
      if (new URL(origin).protocol === "https:")
        expect(cookie).toMatch(/; Secure/i);
      return cookie?.split(";")[0] ?? "";
    };

    async function expectRoles(
      cookie: string,
      expected: [number, number, number],
    ) {
      const paths = ["/dashboard", "/workspace", "/console"];
      const statuses = await Promise.all(
        paths.map(async (path) => {
          const response = await call(path, { cookie });
          await response.arrayBuffer();
          return response.status;
        }),
      );
      expect(statuses).toEqual(expected);
    }

    const signIn = () => call("/api/auth/sign-in", { body: credentials });
    const inspect = (cookie: string) =>
      call("/api/auth/get-session", { cookie });

    try {
      expect((await call("/api/auth/get-session")).status).toBe(401);
      expect((await call("/dashboard")).status).toBe(401);
      expect(
        (
          await call("/api/auth/sign-up", {
            body: registration,
            requestOrigin: "https://other.example",
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await call("/api/auth/sign-up", {
            body: { ...registration, globalRole: "ADMIN", status: "ACTIVE" },
          })
        ).status,
      ).toBe(400);
      expect(
        (await call("/api/auth/sign-up/email", { body: registration })).status,
      ).toBe(404);

      const signedUp = await call("/api/auth/sign-up", { body: registration });
      expect(signedUp.status).toBe(201);
      expect(signedUp.headers.get("Cache-Control")).toBe("no-store");
      const firstCookie = readCookie(signedUp);
      const stored = await db.query<{
        id: string;
        password: string;
        email_verified_at: Date | null;
      }>(
        `SELECT u.id, a.password, u.email_verified_at FROM users u
       JOIN auth_accounts a ON a.user_id = u.id AND a.provider_id = 'credential'
       WHERE u.email = $1`,
        [email],
      );
      expect(stored.rowCount).toBe(1);
      const [account] = stored.rows;
      expect(account.password).not.toBe(password);
      expect(await verifyPassword({ hash: account.password, password })).toBe(
        true,
      );
      expect(account.email_verified_at).toBeNull();
      expect(await signedUp.json()).toEqual({
        user: {
          id: account.id,
          email,
          fullName: registration.fullName,
          phone: registration.phone,
          emailVerified: false,
          role: "PARTICIPANT",
          status: "ACTIVE",
        },
      });
      expect(await (await inspect(firstCookie)).json()).toEqual({
        principal: { userId: account.id, role: "PARTICIPANT" },
        expiresAt: expect.any(String),
      });
      await expectRoles(firstCookie, [200, 403, 403]);

      expect(
        (
          await call("/api/auth/sign-in", {
            body: { ...credentials, password: "incorrect password" },
          })
        ).status,
      ).toBe(401);
      expect(
        (await call("/api/auth/sign-up", { body: registration })).status,
      ).toBe(409);

      await db.query(
        "UPDATE users SET global_role = 'EVALUATOR' WHERE id = $1",
        [account.id],
      );
      await expectRoles(firstCookie, [403, 200, 403]);
      await db.query("UPDATE users SET global_role = 'ADMIN' WHERE id = $1", [
        account.id,
      ]);
      await expectRoles(firstCookie, [403, 403, 200]);

      await db.query("UPDATE users SET status = 'SUSPENDED' WHERE id = $1", [
        account.id,
      ]);
      const blocked = await signIn();
      expect(blocked.status).toBe(403);
      expect(blocked.headers.getSetCookie()).toEqual([]);
      expect((await inspect(firstCookie)).status).toBe(403);
      await expectRoles(firstCookie, [403, 403, 403]);

      const signedOut = await call("/api/auth/sign-out", {
        body: {},
        cookie: firstCookie,
      });
      expect(signedOut.status).toBe(200);
      expect(signedOut.headers.getSetCookie().join("\n")).toMatch(/Max-Age=0/i);
      expect((await inspect(firstCookie)).status).toBe(401);
      expect(
        (
          await db.query("SELECT 1 FROM auth_sessions WHERE user_id = $1", [
            account.id,
          ])
        ).rowCount,
      ).toBe(0);

      await db.query(
        "UPDATE users SET status = 'ACTIVE', email_verified_at = now() WHERE id = $1",
        [account.id],
      );
      const signedIn = await signIn();
      expect(signedIn.status).toBe(200);
      const expiredCookie = readCookie(signedIn);
      expect(await signedIn.json()).toMatchObject({
        user: { emailVerified: true },
      });

      await db.query(
        "UPDATE auth_sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1",
        [account.id],
      );
      expect((await inspect(expiredCookie)).status).toBe(401);

      const revokedCookie = readCookie(await signIn());
      await db.query("DELETE FROM auth_sessions WHERE user_id = $1", [
        account.id,
      ]);
      expect((await inspect(revokedCookie)).status).toBe(401);
    } finally {
      try {
        await db.query("DELETE FROM users WHERE email = $1", [email]);
      } finally {
        await db.end();
      }
    }
  },
  120_000,
);
