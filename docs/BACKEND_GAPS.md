# Frontend integration status

Reviewed against the current backend API inventory.

## Connected

- Authentication, session refresh, logout, and current-user profile.
- Salon registration, salon details, branch listing and branch creation.
- Service categories and services, including activation/deactivation.
- Branch service offerings and pricing in the salon's default currency.
- Public search by salon/area, city, or service; published salon profiles and branch service menus.
- Branch publication controls for salon managers; only approved salons and active published branches are public.
- Salon member listing, invitations, invitation cancellation, membership revocation, and invitation acceptance.
- Platform salon review queue and approve, request-changes, reject, suspend, and reinstate actions.

Invitation email is not delivered by the backend. The salon admin must copy and share the one-time invitation link manually.

## Remaining work, in priority order

1. **Manager stylist assignment:** expose the existing branch-specific staff/service eligibility APIs in the salon management UI. The backend supports effective dates; a separate staff profile model remains future work.
2. **Availability:** branch hours/exceptions and staff shifts, breaks, leave and unavailable periods, followed by timezone-aware slot search that respects eligible stylists and service duration/buffers.
3. **Booking and appointments:** customer booking creation and history, stylist/manager appointment views, cancellation/rescheduling, lifecycle actions, idempotency and database-backed overlap protection.
4. **Payments:** payment intents, provider integration, webhooks, refunds and reconciliation.
5. **Trust and support:** booking-eligible reviews, moderation, complaints and dispute workflows.
6. **Platform operations:** customer administration, dashboards, reports and policy controls.
7. **Communications and auth hardening:** delivery tracking and real notification adapters, plus rate limiting and account recovery.

Real email/phone verification and provider-backed communication are intentionally deferred; invitation links continue to be shared manually. Do not treat verification as a blocker for the scheduling and booking milestones.

Public salon search, profiles, branch menus, and prices use the backend. Booking and appointment features still use mock data. Calendar, scheduling, booking management, customer administration, and reporting remain placeholders.

## Partial frontend capabilities

- Salon settings display the current salon details but cannot edit them because no salon update endpoint is listed.
- Branch management lists, creates, and publishes/unpublishes branches; update and delete actions have no listed API.
- Team invitations can be accepted only by a signed-in user whose email matches the invitation.
- Platform review requires the startup-provisioned `PLATFORM_ADMIN`; there is no API for creating the first platform admin.
- Staff-service eligibility APIs are available, but the frontend has no management UI/API client for them yet.
