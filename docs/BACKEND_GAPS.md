# Frontend integration status

Reviewed against the current backend API inventory.

## Connected

- Authentication, session refresh, logout, and current-user profile.
- Salon registration, salon details, branch listing and branch creation.
- Service categories and services, including activation/deactivation.
- Branch service offerings and pricing in the salon's default currency.
- Public search by salon/area, city, or service; published salon profiles and branch service menus.
- Public availability endpoint and customer booking creation (Pay at salon) with idempotency/conflict handling.
- Customer booking history/detail/cancel (`/api/v1/me/bookings`).
- Salon booking management APIs/UI (list/detail by salon, status actions, reschedule) and staff assigned-bookings view.
- Branch publication controls for salon managers; only approved salons and active published branches are public.
- Salon member listing, invitations, invitation cancellation, membership revocation, and invitation acceptance.
- Platform salon review queue and approve, request-changes, reject, suspend, and reinstate actions.

Invitation email is not delivered by the backend. The salon admin must copy and share the one-time invitation link manually.

## Remaining work, in priority order

1. **Booking operations polish:** affected-booking warnings before schedule/time-off/suspension changes, richer calendar UX (drag/drop), staff-side status actions, and admin walk-in booking creation.
2. **Manager stylist assignment:** expose existing branch-specific staff/service eligibility APIs in the salon management UI where still missing.
3. **Payments:** payment intents, provider integration, webhooks, refunds and reconciliation.
4. **Trust and support:** booking-eligible reviews, moderation, complaints and dispute workflows.
5. **Platform operations:** customer administration, dashboards, reports and policy controls.
6. **Communications and auth hardening:** delivery tracking and real notification adapters, plus rate limiting and account recovery.

Real email/phone verification and provider-backed communication are intentionally deferred; invitation links continue to be shared manually.

## Partial frontend capabilities

- Salon settings display the current salon details but cannot edit them because no salon update endpoint is listed.
- Branch management lists, creates, and publishes/unpublishes branches; update and delete actions have no listed API.
- Team invitations can be accepted only by a signed-in user whose email matches the invitation.
- Platform review requires the startup-provisioned `PLATFORM_ADMIN`; there is no API for creating the first platform admin.
- Reschedule UI supports same-branch/same-service time changes (MVP); cross-service/branch reschedule needs a dedicated flow.
