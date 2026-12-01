# Frontend integration status

Reviewed against the current backend API inventory.

## Connected

- Authentication, session refresh, logout, and current-user profile.
- Salon registration, salon details, branch listing and branch creation.
- Service categories and services, including activation/deactivation.
- Branch service offerings and pricing in the salon's default currency.
- Salon member listing, invitations, invitation cancellation, membership revocation, and invitation acceptance.
- Platform salon review queue and approve, request-changes, reject, suspend, and reinstate actions.

Invitation email is not delivered by the backend. The salon admin must copy and share the one-time invitation link manually.

## Still blocked on backend APIs

- Public salon search and profiles.
- Staff schedules and availability.
- Bookings, appointment management, and payments.
- Email verification and password reset.
- Platform customer administration and reporting.

The public marketplace, salon detail, booking, and appointment features still use mock data. Calendar, scheduling, booking management, customer administration, and reporting remain placeholders.

## Partial frontend capabilities

- Salon settings display the current salon details but cannot edit them because no salon update endpoint is listed.
- Branch management lists and creates branches; update, delete, and publishing actions have no listed API.
- Team invitations can be accepted only by a signed-in user whose email matches the invitation.
- Platform review requires the startup-provisioned `PLATFORM_ADMIN`; there is no API for creating the first platform admin.
