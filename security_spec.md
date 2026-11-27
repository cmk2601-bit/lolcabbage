# Security Specification — ARAM Custom Lobby

## 1. Data Invariants
1. A registered user can create only their own `/players/{uid}` and `/users/{uid}` documents (`docId == request.auth.uid`).
2. Only the profile owner (`request.auth.uid == playerId`) may update their `name` and `nickname`. Non-owners (including other participants and admins on registered accounts) cannot overwrite another user's `name` or `nickname`.
3. Only administrators (`isAdmin()`) can change `grade`, manage guest players, modify `/lobbies/main` (team assignments, format, main stake, BO3 set wins), settle side bet winners, or create/update/delete `/matches/{matchId}` and `/admins/{adminUid}`.
4. PII (`email`) is strictly isolated in `/users/{userId}` and readable only by the owner or an admin.
5. Side bet acceptances live in `/lobbies/main/sideBets/{betId}/acceptors/{acceptorId}` and require the parent `sideBets/{betId}` to exist. Participants can only toggle their own acceptance unless they are an admin.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write**: Reading `/players` or `/matches` without `request.auth`.
2. **Self-assigned admin**: Non-admin creating `/admins/{uid}` with `{ uid, grantedBy: uid, createdAt }`.
3. **Spoofing another player's profile**: User A updating `/players/{userB}`'s `name` or `nickname`.
4. **Self-grade escalation**: Non-admin updating their own `/players/{uid}` with `{ grade: "1", updatedAt }`.
5. **Shadow field injection on player signup**: Creating `/players/{uid}` with `{ ..., isAdmin: true }`.
6. **Client-forged timestamp**: Creating `/players/{uid}` with `createdAt: Timestamp.fromMillis(0)` instead of `serverTimestamp()`.
7. **Non-admin lobby tampering**: Regular user updating `/lobbies/main` `team1Ids` or `currentSets`.
8. **Non-admin match fabrication**: Regular user creating `/matches/fake1` to inflate win rate.
9. **Oversized string poisoning**: Creating `/players/{uid}` with `name` of 200 characters or invalid `playerId`.
10. **PII blanket read**: User A reading `/users/{userB}` email document.
11. **Side bet impersonation**: User A creating a side bet with `requesterId: userB`.
12. **Orphaned acceptor write**: Creating `/lobbies/main/sideBets/nonexistent/acceptors/{uid}` when parent side bet does not exist.
