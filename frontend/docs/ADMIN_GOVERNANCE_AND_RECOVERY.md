# resQ Admin Governance, Operations & Recovery Guide

## 1. Administrative Roles & Permissions Matrix
Defined in `server/src/constants/adminRbac.ts` and enforced server-side via `authorizeAdminPermission` (`server/src/middlewares/authorizeAdminPermission.ts`) on every `/api/v1/admin/*` route:

| Role | Scope |
|---|---|
| `SUPER_ADMIN` | Full platform governance, admin account creation/suspension (`admins:write`), settings, feature flags, security |
| `OPERATIONS_ADMIN` | Overview, dispatch, emergency interventions, incidents, fleet, service zones, analytics |
| `DISPATCHER` | Dispatch queue, candidate ranking, manual assignment, escalation, emergency interventions (cannot close emergencies) |
| `FLEET_MANAGER` | Ambulance providers, ambulances, drivers, fleet overview, incident acknowledgment/resolution |
| `VERIFICATION_OFFICER` | Unified Verification Centre for hospitals, providers, ambulances, drivers |
| `SUPPORT_EXECUTIVE` | Support tickets & DPDP privacy grievances (`support:read`, `support:write`) |
| `SECURITY_ADMIN` | Security Centre, active sessions, session revocation, audit logs |
| `ANALYST` | Operational analytics, forecasting, and report exports (`analytics:read`, `reports:export`) |
| `AUDITOR` | Read-only access to overview, audit logs, security overview, and system health |

> `LAST_SUPER_ADMIN_PROTECTED`: `updateAdminAccount` prevents suspending or demoting the last active `SUPER_ADMIN`.

---

## 2. Admin Governance API Endpoints (`/api/v1/admin`)
- **Dispatch & Interventions:** `GET /dispatch-jobs`, `GET /dispatch-jobs/:id/candidates`, `POST /dispatch-jobs/:id/retry|manual-assign|escalate`, `POST /emergencies/:id/intervene`
- **Incidents & Fleet:** `GET /incidents`, `POST /incidents/:id/acknowledge|resolve`, `GET /fleet/overview`
- **Verification & Network:** `GET /verification/queue`, `GET|POST|PATCH /service-zones`, `GET|PATCH /hospitals|ambulance-providers|ambulances|ambulance-drivers|users`
- **RBAC & Security:** `GET /rbac/metadata`, `GET|POST|PATCH /admins`, `GET /security/overview`, `POST /security/sessions/:id/revoke`, `GET /audit-logs`
- **Platform & Intelligence:** `GET|PATCH /settings`, `GET|PUT /feature-flags`, `GET|PATCH /support-tickets`, `GET /system-health`, `GET /notifications`, `POST /notifications/broadcast`, `GET /forecasting`, `GET /appointments`

---

## 3. Socket.IO Rooms & Events
- **Admin Fleet Room:** `admin:fleet` (accessible only to authenticated `ADMIN` sockets via `trackingSocketService.ts`).
- **Key Events:** `tracking:status`, `dispatch:accepted`, `dispatch:declined`, `hospital:incoming-patient`, `trip:otp-override`, `admin:broadcast`.

---

## 4. Database Backup, Recovery & Rollback Procedures
1. **Automated Backups:** Run daily encrypted `mongodump --archive --gzip` snapshots (or MongoDB Atlas Continuous Backup) with `backupRetentionDays` configured in `PlatformSettings` (default `30` days).
2. **Restore Verification:** Test restores exclusively against an isolated staging/test MongoDB replica set (`TEST_MONGODB_URI`) — never overwrite production databases without explicit authorization.
3. **Migration Rollback:** Schema additions (`AdminProfile`, `PlatformSettings`, `FeatureFlag`, `ServiceZone`, `HospitalBed`) use additive fields and backward-compatible defaults so application rollbacks do not break existing documents.

---

## 5. Production Readiness Checklist
- Set `NODE_ENV=production`, `TRUST_PROXY=true` (behind single trusted proxy), `CORS_ORIGINS`, HTTPS `APP_BASE_URL`, `JWT_SECRET` (32+ chars), `JWT_REFRESH_SECRET` (32+ chars), `OTP_HASH_SECRET`, and `RESQ_ADMIN_EMAIL`.
- Ensure MongoDB 7.0+ replica set is active for multi-document ACID transactions.
- Ensure every `SUPER_ADMIN` / `SECURITY_ADMIN` account has TOTP MFA enrolled.
- Verify Brevo (`BREVO_API_KEY`, `MAIL_FROM`) and TomTom (`TOMTOM_API_KEY`) keys are restricted and active.
