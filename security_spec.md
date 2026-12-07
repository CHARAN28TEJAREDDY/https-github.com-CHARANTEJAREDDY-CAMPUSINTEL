# CampusIntel Firestore Security Specification

## Data Invariants
1. Every document in `communicationLogs`, `crmPipeline`, `followups`, and `proposals` is strictly owned by `ownerUid == request.auth.uid`.
2. Users can only register `/users/{userId}` where `userId == request.auth.uid`, `uid == request.auth.uid`, and `role == 'member'` (no self-assigned admin escalation).
3. All document IDs (`logId`, `entryId`, `taskId`, `proposalId`, `userId`) match `^[a-zA-Z0-9_-]+$` and length `<= 128`.
4. All strings enforce explicit `.size()` boundaries; bounded arrays (`sourceLabels`) enforce `.size() <= 10`.
5. `allow list` queries strictly verify `resource.data.ownerUid == request.auth.uid` on the rule side rather than delegating to client filters.
6. Write operations require `request.auth.token.email_verified == true`.
7. Server-authoritative timestamp checks validate temporal consistency on immutable `createdAt` and `ownerUid`.
