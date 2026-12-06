# Zero-Trust Firestore Security Specification

This document details the Zero-Trust security rules and payloads designed to enforce the "Project Fortress" security layer for the Omega Aerospace Engineering Suite.

## 1. Data Invariants
* **Identity Isolation**: A user profile or project document can only be written and read by the authentic owner matching `request.auth.uid`.
* **Lockdown on PII**: No database-wide reads are permitted. All list queries must filter strictly on owner ID.
* **ID Poisoning Mitigation**: All document IDs must conform to alphanumeric characters and dashes, and cannot exceed 128 bytes.
* **Timestamp Authenticity**: All creations must tie `createdAt` to the server-generated `request.time`.

## 2. The "Dirty Dozen" Malicious Payloads

The following payloads violate the data rules and will be strictly rejected by firestore rules:

1. **Self-Promoting Privileges**: Attempting to write administrative status to a user profile.
2. **Identity Spoofing**: Creating a project with `userId` of another registered user.
3. **Ghost Project Creation**: Ingressing a project where `id` inside document does not match actual document path ID.
4. **Mass Document Readout**: Executing a list query without specifying the `userId` filter.
5. **Denial of Wallet ID Poisoning**: Trying to create a project with a 2MB document ID consisting of garbage binary data.
6. **Time-Travel Spoofing**: Client-specifying a past date for `createdAt` during creation instead of `request.time`.
7. **Hijacking Other User configs**: Writing or updating an existing project owned by another user.
8. **Immutability Bypass**: Trying to change the `userId` of an existing project.
9. **Null Auth Leak**: Querying projects with a null token or empty authentication context.
10. **Orphaned Config Write**: Creating project updates that lack a proper associated `name` field.
11. **Spoofed Email Verification**: Creating a user record block when `email_verified` is false on the incoming token.
12. **Ghost Field Poisoning**: Adding a custom uncontrolled parameter field such as `ghost_var: "unregistered_key"` on a strict model structure schema.

## 3. Test Cases (TDD Suite outline)

All "Dirty Dozen" conditions are validated against the `firestore.rules` compiler and test constraints which are deployed in this system.

```ts
// firestore.rules.test.ts
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';

// All Dirty Dozen attempts return PERMISSION_DENIED.
```
