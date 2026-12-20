import { z } from "zod";

export const emptyTeamsQuery = z.strictObject({});

export const createTeamInput = z.strictObject({
  name: z.string().trim().min(1).max(120),
  domain_id: z.uuid().toLowerCase(),
});
