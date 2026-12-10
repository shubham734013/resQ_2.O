# Threat Model — resQ Emergency Coordination Platform

## 1. System Overview & Scope
resQ is a real-time emergency coordination, ambulance dispatch, and hospital capacity management platform connecting four primary user roles (**Citizen / Guest**, **Ambulance Driver**, **Hospital Owner / Staff**, and **Platform Admin**) over a React 19 SPA (`frontend/src`), an Express 5 REST + Socket.IO/SSE API (`frontend/server/src`), and a MongoDB 7+ replica set.

### Critical Assets
1. **Authentication & Session Credentials**: `JWT_SECRET`, `JWT_REFRESH_SECRET`, `OTP_HASH_SECRET`, HttpOnly `resq_access_token` / `resq_refresh_token` cookies, `AuthSession` / `HospitalStaffSession` hashes, and Admin/Staff TOTP MFA secrets (`mfaSecret`, `mfaSecretEncrypted`).
2. **Emergency & Patient Coordination Data**: `EmergencyRequest` records (`RSQ-...`), 6-digit `pickupOtp`, patient medical details, `FamilyMember` / `MedicalId` / `MedicalDocument` records, and live GPS coordinates (`latitude`, `longitude`).
3. **Hospital Operational & Capacity State**: `HospitalBed` allocations, `qrToken` / `qrStatus` identifiers, `HospitalTriageRecord`, `HospitalDiversion`, `InterHospitalTransfer`, and `HospitalStaffMember` RBAC permissions.
4. **Ambulance Dispatch & Telemetry**: `Trip` lifecycle state, `DispatchJob` offers, and driver location streams (`driver:locationUpdate`).
5. **External API Credentials**: `BREVO_API_KEY`, `TOMTOM_API_KEY`, `GOOGLE_CLIENT_ID`, `MICROSOFT_CLIENT_ID`, and `MONGODB_URI`.

---

## 2. Principals & Trust Boundaries

| Principal | Authentication Mechanism | Privilege & Scope |
|---|---|---|
| **Guest (Unauthenticated)** | None / `guestToken` (256-bit SHA-256 hashed, 24h TTL) / share tokens | Submit Quick-SOS, poll own guest SOS, view minimized public tracking or consented Medical ID, search verified facilities |
| **Citizen (`USER`)** | HS256 JWT + `AuthSession` + Google/Microsoft OIDC | Own `userId`-scoped emergencies, tracking, family/medical records, appointments, care requests |
| **Ambulance Driver (`AMBULANCE_DRIVER`)** | HS256 JWT + `AuthSession` | Own `driverId`-scoped duty, GPS telemetry, dispatch offers, trip lifecycle, inspections, incidents, settings |
| **Hospital Owner (`HOSPITAL`)** | HS256 JWT + `AuthSession` | Own `hospitalId`-scoped beds/QR, triage, transfers, staff, departments, appointments, MCI |
| **Hospital Staff (`HOSPITAL` + `staffMemberId`)** | HS256 JWT + `HospitalStaffSession` + AES-256-GCM TOTP MFA | `hospitalId`-scoped, fail-closed `routePermissions` matrix across 9 staff roles |
| **Admin (`ADMIN`)** | HS256 JWT + `RESQ_ADMIN_EMAIL` allowlist + mandatory TOTP MFA | Platform-wide governance, manual dispatch, verification/suspension, audit logs, global tracking |

### Key Trust Boundaries
1. **Browser / Public Internet → Express API (`app.ts`)**: `cors`, `originGuard`, `mutationOriginGuard`, body size caps (`1mb` JSON / `100kb` URL-encoded), `rateLimit` (memory-backed), and `validateBody`/`validateQuery` (Zod).
2. **Socket.IO & SSE Handshake → Room Subscriptions (`trackingSocketService.ts`, `realtimeRoutes.ts`)**: Token verification via `authenticateAccessToken`, followed by per-room ownership checks (`userId`, `hospitalId`, `driverId`, `patient:read`, `HOSPITAL_ADMIN`, `ADMIN`).
3. **API Server → MongoDB Replica Set**: Multi-document ACID transactions, unique compound indexes (`{ hospitalId, bedCode }`, `{ qrToken }`, `{ idempotencyKey }`), and tenant-scoped queries.
4. **API Server → External Services**: Fixed-origin HTTPS calls to Brevo, TomTom, and Google/Microsoft OIDC JWKS.

---

## 3. STRIDE Threat Analysis

### Spoofing (S)
- **Threat**: Forged JWTs, stolen refresh tokens, or spoofed OAuth tokens.
- **Controls**: HS256 verification with >=32-char secrets (`env.ts`), DB re-hydration checking `accountStatus === 'ACTIVE'`, single-use refresh token rotation (`AuthSessionModel` / `HospitalStaffSessionModel`), RS256 OIDC ID token verification against Google/Microsoft JWKS (`socialIdentity.ts`), and mandatory TOTP MFA for `ADMIN` and `HOSPITAL` staff.
- **Residual Risk / Gap**: `RESQ_ADMIN_EMAIL` / `JWT_SECRET` strength and rotation depend on deployment environment configuration.

### Tampering (T)
- **Threat**: Unauthorized state transitions (e.g., `OCCUPIED` bed released directly to `AVAILABLE`, concurrent double-reservation of a bed or trip, or spoofed triage actor metadata).
- **Controls**: Server-validated state machines (`VALID_BED_TRANSITIONS` in `hospitalBedService.ts`, `driverDutyService.ts`), atomic MongoDB `findOneAndUpdate` conditional locks, and Zod strict schemas.
- **Identified Gap**: `submitClinicalTriage` (`hospitalCommandService.ts`) sets `assessedByStaffId` to `hid` and trusts `assessedByName`/`assessedByRole` from `req.body` instead of deriving them from `req.auth`.

### Repudiation (R)
- **Threat**: Disputed emergency overrides (e.g., pickup OTP override), bed status changes, QR revocations, or admin suspensions.
- **Controls**: Immutable `AuditLogModel` (`adminService.ts`), `HospitalBed.history` / `qrHistory` / `identificationHistory`, `HospitalStaffActivity`, and `trip:otp-override` real-time alerts.

### Information Disclosure (I)
- **Threat**: Cross-tenant leakage of patient/emergency/bed data, QR token guessing, or account enumeration.
- **Controls**: `hospitalId`/`userId`/`driverId` query scoping, `hospitalBedService.resolveHospitalBedByQr` cross-hospital `403` check, 144-bit+ opaque `qrToken`s, 256-bit hashed share tokens, and Medical Document MIME allowlist (`pdf`, `png`, `jpeg`, `txt`).
- **Identified Gaps**:
  - **High — Cross-Tenant / Unauthenticated IDOR via `idempotencyKey` (`userModulesService.ts`)**: `EmergencyRequestModel.findOne({ idempotencyKey })` is not scoped to `userId` or guest session/IP, allowing an unauthenticated caller on `POST /api/v1/public/sos` or another user on `/emergencies/quick-sos` with a colliding `idempotencyKey` to retrieve another emergency's `id`, `requestCode`, `status`, `hospitalId`, and `pickupOtp`.
  - **Low — Password Reset Enumeration Oracle (`authService.ts`)**: `initiatePasswordReset` returns `200` when an account is not found, but re-throws mail-provider failures when an account exists.

### Denial of Service (D)
- **Threat**: Flooding unauthenticated public SOS/tracking endpoints or exhausting memory via unbounded rate-limit maps.
- **Controls**: Express JSON (`1mb`) and Socket.IO (`16KB`) payload limits; `authLimiter` on auth routes.
- **Identified Gap**:
  - **Medium — Unthrottled Public Endpoints (`publicEmergencyRoutes.ts`)**: `POST /sos`, `GET /sos/:token`, `GET /track/:token`, and `GET /medical-id/:token` lack `express-rate-limit` middleware; `POST /sos` relies only on an unbounded process-local `Map` (`guestIpRequests`).

### Elevation of Privilege (E)
- **Threat**: Citizen/driver accessing hospital/admin APIs, or hospital staff exceeding assigned role permissions.
- **Controls**: `authorizeRole` + fail-closed `assertHospitalStaffRequest` (`hospitalStaffPermissions.ts`), `authenticateMfaSetup` token-type isolation (`mfa_setup_pending`), and `Admin` email + TOTP enforcement.
- **Residual Risk / Note**: `originGuard` / `mutationOriginGuard` permit requests with no `Origin` header (standard for native/API clients, safe as long as state-changing browser endpoints require authenticated tokens or same-site cookies).

---

## 4. Priority Mitigations
1. **Scope `idempotencyKey` lookups (`userModulesService.ts`)**: Include `userId` for authenticated requests and `isGuest: true` + `requestIp` (or per-client secret) for guest SOS, and omit `pickupOtp` from unauthenticated duplicate responses.
2. **Rate-limit `publicEmergencyRouter` (`publicEmergencyRoutes.ts`)**: Apply `express-rate-limit` (or bounded store) to all `/api/v1/public/*` routes and cap/evict `guestIpRequests`.
3. **Derive triage actor from `req.auth` (`hospitalCommandController.ts` / `hospitalCommandService.ts`)**: Populate `assessedByStaffId`, `assessedByName`, and `assessedByRole` server-side from the authenticated session.
4. **Suppress mail-provider error discrepancy (`authService.ts`)**: Log Brevo delivery failures server-side without leaking account existence in `initiatePasswordReset` responses.
5. **Verify deployment edge controls**: Confirm `TRUST_PROXY`, TLS termination, `CORS_ORIGINS`, MongoDB authentication/TLS, and key restrictions on `TOMTOM_API_KEY` / `VITE_TOMTOM_API_KEY` in production.
