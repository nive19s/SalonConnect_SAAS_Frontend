# Frontend integration status

Reviewed against the current backend API inventory.

## Connected

- Authentication, session refresh, logout, and current-user profile.
- Email verification (and sending a new link), forgotten password and password reset.
- Salon registration, editing salon details, and sending a salon back for review after changes were requested.
- Branch listing, creation and editing.
- Service categories and services, including activation/deactivation.
- Branch service offerings and pricing in the salon's default currency.
- Public search by salon/area, city, or service; published salon profiles and branch service menus.
- Public availability endpoint and customer booking creation (Pay at salon) with idempotency/conflict handling.
- Booking history/detail/cancel for everyone who books for themselves, also people in a salon team (`/api/v1/me/bookings`).
- Salon booking management APIs/UI (list/detail by salon, status actions, reschedule, walk-ins) and staff assigned-bookings view with status actions.
- Booking rules per branch: confirming bookings automatically or by hand, how long a request waits, and until when customers can cancel or move.
- Booking requests: the salon confirms or rejects them, and customers see the deadline and when a request ended.
- Staff time off for whole days or part of a day.
- Keeping, moving or cancelling the bookings that a change breaks: opening hours, special days, staff hours, time off, services, who does them, and blocking, removing or changing the access of a team member (`useBookingClash`).
- Branch publication controls for salon managers; only approved salons and active published branches are public.
- Salon member listing, invitations, invitation cancellation and acceptance; changing a member's role, job title and branches, blocking and unblocking, and removing them.
- Platform salon review queue and approve, request-changes, reject, reopen, suspend, and reinstate actions. Suspending first shows how many upcoming bookings the salon has.
- Complaints: customers report a problem with a visit and add photos, the salon answers, and Glamora's team handles, decides and closes the case. Each message says who can read it.

The backend emails account links, invitations, salon decisions and booking messages (its README, section 4.10). With its local profile the invitation link is also shown to the salon admin.

## Remaining work, in priority order

1. **Salon insight:** reports for one salon, and one page per customer with their visits at that salon.
2. **Manager stylist assignment:** expose existing branch-specific staff/service eligibility APIs in the salon management UI where still missing.
3. **Payments:** payment intents, provider integration, webhooks, refunds and reconciliation.
4. **Platform operations:** policy controls. People can't change their own name or phone number, and there is no screen to export, correct or delete someone's data.
5. **Communications:** in-app messages, notification preferences and phone verification.

## Partial frontend capabilities

- Salon details: the web address, country and currency cannot be changed, nor the registered name once the salon is approved.
- Branch management lists, creates, edits and publishes/unpublishes branches; there is no API to close or delete one. The API refuses a new time zone while the branch has upcoming bookings.
- Team invitations can be accepted only by a signed-in user whose email matches the invitation.
- The first `PLATFORM_ADMIN` comes from the API's startup settings; after that, admins give roles on `/platform/team`.
- Reschedule UI supports same-branch/same-service time changes (MVP); cross-service/branch reschedule needs a dedicated flow.
