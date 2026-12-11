---
name: innofusion-teams
description: Implement team creation and transactional four-member invite acceptance.
---

# Teams

`teams.leader_user_id` references `users`, and `teams.domain_id` references `domains`. `teams.invite_code` is unique. `team_members` links a team and a user with `team_role`, `joined_at`, and the named unique constraint `unique_team_user (team_id, user_id)`.

## Write paths

- `POST /teams` validates an authenticated participant and the selected domain, generates an unpredictable invite code, and writes the team and its leader membership in one transaction. Keep leader identity consistent across the two rows. Return the invite code only to authorized callers.
- `POST /teams/:id/members/accept` validates the team ID and invite input. Begin a transaction and lock the parent row with `SELECT ... FOR UPDATE`. Recheck team state and invite validity while holding the lock. Resolve an existing membership consistently before checking capacity so replayed acceptance can return that membership. Count all members including the leader, reject a new member at four, and insert the teammate before committing.
- Every membership-growing path follows the parent lock protocol. Surface invalid invitations and full teams through stable domain errors. Scope roster reads and invites to authorized callers. Keep invite codes out of telemetry.

Use the notifications contract for team invite emails. Test concurrent acceptances for the last seat, replay for an existing member, invalid codes, and atomic rollback when leader membership creation fails.
