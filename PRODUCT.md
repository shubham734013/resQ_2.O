# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Dispatchers are the primary users of the Admin command centre. They coordinate active emergencies, ambulance assignments, and hospital receiving operations. Other users include platform administrators, ambulance drivers and providers, hospital staff, and people requesting emergency or scheduled care.

## Product Purpose

ResQ connects emergency requests with dispatch, ambulance, and hospital workflows. Success means operators can see the current operational state, take authorized action promptly, and keep users, crews, and receiving hospitals coordinated.

## Positioning

ResQ brings emergency intake, dispatch, fleet visibility, and hospital coordination into one server-authoritative operational workflow rather than treating them as disconnected records.

## Operating Context

Dispatchers work from an operational console where emergency status, assignments, driver availability, location freshness, and hospital receiving state can change quickly. Patient information and clinical decisions must remain limited to appropriately authorized people. The current application includes India emergency-number references and a Jaipur map fallback; production regions and procedures must be configured and verified for each deployment.

## Capabilities and Constraints

- The existing application uses React, TypeScript, Vite, Express, MongoDB/Mongoose, JWT authentication, and Socket.IO.
- Existing roles include USER, AMBULANCE_DRIVER, HOSPITAL, and ADMIN. The Admin upgrade must preserve existing routes, APIs, architecture, and database records while introducing least-privilege administrative profiles.
- Operational data must come from the platform; do not present invented data or unverified integrations as real.
- Dispatch and administrative interventions must follow validated server-side rules and produce an audit trail where required.
- Clinical triage and treatment decisions remain with qualified personnel. AI must not make or override clinical decisions.
- Production administrative sessions require MFA. Development-only authentication behavior must not be usable in production.
- Do not perform destructive production data changes or send real notification broadcasts without explicit authorization.

## Brand Commitments

- Preserve the ResQ name and existing design system while extending the Admin experience.
- The Admin surface should remain recognizable as part of the existing ResQ application.

## Evidence on Hand

- Existing user, driver, hospital, dispatch, and Admin workflows are present in the repository.
- Operational counts, reports, audit history, and integration status must be sourced from actual backend data.
- No customer testimonials, performance benchmarks, or external accreditation claims are supplied; do not invent them.

## Product Principles

1. Make active emergency work and its next safe action easy to identify.
2. Keep operational state server-authoritative and explain stale or unavailable information.
3. Use least privilege and preserve a verifiable history of sensitive actions.
4. Keep clinical and high-consequence decisions under qualified human control.
5. Preserve continuity across patients, dispatchers, crews, providers, and hospitals.

## Accessibility & Inclusion

Meet WCAG 2.2 AA, including keyboard operation, visible focus, screen-reader status announcements, reduced-motion support, readable contrast, and mobile-friendly controls. The existing user profile supports English and Hindi preferences.
