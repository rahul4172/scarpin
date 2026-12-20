import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDatabase } from "../../db";
import { domains, teamMembers, teams, users } from "../../db/schema";
import { loadAuthEnv } from "../../lib/env";
import { createApp } from "../../server/app";
import { getAuth } from "../auth/config";

const app = createApp();
const createdTeam = z.strictObject({
  team_id: z.uuid(),
  invite_code: z.string().regex(/^[A-Za-z0-9_-]{32}$/),
});

test("the mounted team routes require a session", async () => {
  for (const [path, method] of [
    ["/api/teams", "POST"],
    ["/api/teams/me", "GET"],
    [`/api/teams/${randomUUID()}/members/accept`, "POST"],
  ]) {
    const response = await app.request(path, { method });
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  }
});

test.skipIf(process.env.SCARPIN_TEAMS_TEST_DB !== "1")(
  "teams preserve membership and capacity invariants through the real API",
  async () => {
    const { db, close } = getDatabase();
    const origin = new URL(loadAuthEnv().BETTER_AUTH_URL).origin;
    const userIds: string[] = [];
    const domainId = randomUUID();
    const draftId = randomUUID();
    const name = "Team integration fixture";

    async function participant(label: string) {
      // Provision a Better Auth cookie directly. The routes under test still
      // resolve and authorize that cookie through the production middleware.
      const response = await getAuth().handler(
        new Request(new URL("/api/auth/sign-up/email", origin), {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: origin },
          body: JSON.stringify({
            name: label,
            email: `teams-${randomUUID()}@example.com`,
            password: randomUUID(),
          }),
        }),
      );
      expect(response.ok).toBe(true);
      const { user } = z
        .object({ user: z.object({ id: z.uuid() }) })
        .parse(await response.json());
      userIds.push(user.id);
      const cookie = response.headers
        .getSetCookie()
        .find((entry) => entry.includes(".session_token="))
        ?.split(";")[0];
      if (!cookie)
        throw new Error("The participant session cookie is missing.");
      return { id: user.id, cookie };
    }

    function call(
      path: string,
      cookie: string,
      body?: object,
      requestOrigin = origin,
    ) {
      return app.request(new URL(`/api/teams${path}`, origin), {
        method: body ? "POST" : "GET",
        headers: {
          Cookie: cookie,
          ...(body && {
            "Content-Type": "application/json",
            Origin: requestOrigin,
          }),
        },
        body: body && JSON.stringify(body),
      });
    }

    const create = (cookie: string) =>
      call("", cookie, { name, domain_id: domainId });
    async function newTeam(cookie: string) {
      const response = await create(cookie);
      expect(response.status).toBe(201);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      return createdTeam.parse(await response.json());
    }
    function accept(
      cookie: string,
      team: z.infer<typeof createdTeam>,
      code = team.invite_code,
    ) {
      return call(`/${team.team_id}/members/accept`, cookie, {
        invite_code: code,
      });
    }
    async function expectError(
      response: Response,
      status: number,
      code: string,
    ) {
      expect(response.status).toBe(status);
      expect(await response.json()).toMatchObject({ error: { code } });
    }

    try {
      await db.insert(domains).values([
        {
          id: domainId,
          slug: domainId,
          name,
          description: name,
          isPublished: true,
        },
        {
          id: draftId,
          slug: draftId,
          name,
          description: name,
          isPublished: false,
        },
      ]);
      const leader = await participant("Team leader");
      const first = await participant("First teammate");
      const second = await participant("Second teammate");
      const left = await participant("Left contender");
      const right = await participant("Right contender");
      const otherLeader = await participant("Other team leader");

      expect(await (await call("/me", leader.cookie)).json()).toEqual({
        team: null,
      });
      await expectError(
        await call(
          "",
          leader.cookie,
          { name, domain_id: domainId },
          "https://other.example",
        ),
        403,
        "INVALID_ORIGIN",
      );
      await expectError(
        await call("", leader.cookie, {
          name,
          domain_id: domainId,
          leader_user_id: first.id,
        }),
        400,
        "VALIDATION_ERROR",
      );
      await expectError(
        await call("", leader.cookie, { name, domain_id: draftId }),
        404,
        "DOMAIN_NOT_FOUND",
      );
      await db
        .update(users)
        .set({ globalRole: "EVALUATOR" })
        .where(eq(users.id, first.id));
      await expectError(await create(first.cookie), 403, "FORBIDDEN");
      await db
        .update(users)
        .set({ globalRole: "PARTICIPANT" })
        .where(eq(users.id, first.id));

      // On the disposable database, reject the second insert and inspect rollback.
      await db.execute(sql`alter table team_members add constraint teams_test_reject_leader
        check (team_role <> 'LEADER') not valid`);
      try {
        await expectError(await create(leader.cookie), 500, "INTERNAL_ERROR");
        expect(
          await db
            .select()
            .from(teams)
            .where(eq(teams.leaderUserId, leader.id)),
        ).toEqual([]);
        expect(
          await db
            .select()
            .from(teamMembers)
            .where(eq(teamMembers.userId, leader.id)),
        ).toEqual([]);
      } finally {
        await db.execute(
          sql`alter table team_members drop constraint teams_test_reject_leader`,
        );
      }

      const team = await newTeam(leader.cookie);
      const [persistedTeam] = await db
        .select()
        .from(teams)
        .where(eq(teams.id, team.team_id));
      expect(persistedTeam.leaderUserId).toBe(leader.id);
      const [leaderMembership] = await db
        .select()
        .from(teamMembers)
        .where(eq(teamMembers.teamId, team.team_id));
      expect(leaderMembership).toMatchObject({
        userId: leader.id,
        teamRole: "LEADER",
      });
      await expectError(await create(leader.cookie), 409, "ACTIVE_TEAM_EXISTS");
      await expectError(
        await accept(first.cookie, team, randomUUID().replaceAll("-", "")),
        404,
        "INVALID_INVITE",
      );
      await expectError(
        await accept(first.cookie, { ...team, team_id: randomUUID() }),
        404,
        "INVALID_INVITE",
      );
      expect((await accept(first.cookie, team)).status).toBe(201);
      expect((await accept(second.cookie, team)).status).toBe(201);

      const contenders = [left, right];
      const results = await Promise.all(
        contenders.map(({ cookie }) => accept(cookie, team)),
      );
      expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
      const winner =
        contenders[results.findIndex(({ status }) => status === 201)];
      const loser = contenders.find(({ id }) => id !== winner.id);
      if (!loser) throw new Error("The last-seat race must have a loser.");
      const rejected = results.find(({ status }) => status === 409);
      if (!rejected)
        throw new Error("The last-seat race must reject one request.");
      await expectError(rejected, 409, "TEAM_FULL");

      const replay = await accept(winner.cookie, team);
      expect(replay.status).toBe(200);
      expect(await replay.json()).toMatchObject({
        team_id: team.team_id,
        user_id: winner.id,
        team_role: "MEMBER",
      });
      expect(
        await db
          .select()
          .from(teamMembers)
          .where(eq(teamMembers.teamId, team.team_id)),
      ).toHaveLength(4);
      await expect(
        db
          .insert(teamMembers)
          .values({
            teamId: team.team_id,
            userId: winner.id,
            teamRole: "MEMBER",
          })
          .execute(),
      ).rejects.toMatchObject({
        cause: { code: "23505", constraint: "unique_team_user" },
      });

      expect(await (await call("/me", loser.cookie)).json()).toEqual({
        team: null,
      });
      const leaderRoster = await (await call("/me", leader.cookie)).json();
      const memberRoster = await (await call("/me", first.cookie)).json();
      expect(memberRoster.team).not.toHaveProperty("invite_code");
      for (const { team: roster } of [leaderRoster, memberRoster]) {
        expect(roster.members).toHaveLength(4);
        for (const member of roster.members) {
          expect(member).not.toHaveProperty("email");
        }
      }
      expect(leaderRoster).toMatchObject({
        team: {
          ...team,
          leader_user_id: leader.id,
          members: expect.arrayContaining([
            expect.objectContaining({
              user_id: leader.id,
              team_role: "LEADER",
            }),
          ]),
        },
      });

      const otherTeam = await newTeam(otherLeader.cookie);
      const crossTeamRace = await Promise.all([
        create(loser.cookie),
        accept(loser.cookie, otherTeam),
      ]);
      expect(crossTeamRace.map(({ status }) => status).sort()).toEqual([
        201, 409,
      ]);
      const conflict = crossTeamRace.find(({ status }) => status === 409);
      if (!conflict)
        throw new Error("The create-versus-join race must reject one request.");
      await expectError(conflict, 409, "ACTIVE_TEAM_EXISTS");
      expect(
        await db
          .select()
          .from(teamMembers)
          .where(eq(teamMembers.userId, loser.id)),
      ).toHaveLength(1);

      await db
        .update(teams)
        .set({ status: "INACTIVE" })
        .where(eq(teams.id, team.team_id));
      expect(await (await call("/me", leader.cookie)).json()).toEqual({
        team: null,
      });
      await expectError(
        await accept(first.cookie, team),
        404,
        "INVALID_INVITE",
      );
      await newTeam(leader.cookie);
    } finally {
      try {
        await db.delete(teamMembers).where(
          inArray(
            teamMembers.teamId,
            db
              .select({ id: teams.id })
              .from(teams)
              .where(inArray(teams.domainId, [domainId, draftId])),
          ),
        );
        await db
          .delete(teams)
          .where(inArray(teams.domainId, [domainId, draftId]));
        await db.delete(users).where(inArray(users.id, userIds));
        await db
          .delete(domains)
          .where(inArray(domains.id, [domainId, draftId]));
      } finally {
        await close();
      }
    }
  },
  30_000,
);
