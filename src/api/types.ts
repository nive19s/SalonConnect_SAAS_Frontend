// Mirrors the Spring Boot DTOs (identity/web/AuthDtos, salon/web/SalonDtos).
// Run `npm run gen:api` against a running backend to produce src/api/schema.d.ts
// and migrate these hand-written types to the generated ones.

/** What someone on Glamora's own team may do. An admin may do everything. */
export type TeamRole = 'PLATFORM_ADMIN' | 'PLATFORM_SUPPORT' | 'PLATFORM_FINANCE';
export type PlatformRole = 'CUSTOMER' | TeamRole;
export type SalonRole = 'OWNER' | 'MANAGER' | 'RECEPTIONIST' | 'STAFF';
export type SalonBusinessStatus =
  | 'PENDING_APPROVAL'
  | 'CHANGES_REQUESTED'
  | 'ACTIVE'
  | 'REJECTED'
  | 'SUSPENDED'
  | 'DEACTIVATED';

export interface UserSummary {
  id: string;
  fullName: string;
  email: string;
  roles: PlatformRole[];
}

export interface TokenResponse {
  accessToken: string;
  tokenType: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  user: UserSummary;
}

export interface MembershipView {
  salonBusinessId: string;
  role: SalonRole;
  staffTitle: string | null;
  branchIds: string[];
}

export interface MeResponse {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  preferredLanguage: string;
  emailVerified: boolean;
  avatarUrl: string | null;
  roles: PlatformRole[];
  memberships: MembershipView[];
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterSalonBusinessRequest {
  legalName: string;
  displayName: string;
  description?: string;
  contactEmail: string;
  contactPhone: string;
  countryCode: string;
  defaultCurrency: string;
}

export interface SalonBusiness {
  id: string;
  legalName: string;
  displayName: string;
  slug: string;
  description: string | null;
  contactEmail: string;
  contactPhone: string;
  countryCode: string;
  defaultCurrency: string;
  status: SalonBusinessStatus;
  /** Why the salon has this status, written by a platform admin. */
  statusReason: string | null;
  statusChangedAt: string;
  displayImageUrl: string | null;
  coverImageUrl: string | null;
  version: number;
}

export interface UpdateSalonBusinessRequest {
  legalName: string;
  displayName: string;
  description?: string;
  contactEmail: string;
  contactPhone: string;
  version: number;
}

export interface CreateBranchRequest {
  name: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  postalCode?: string;
  countryCode: string;
  latitude?: number;
  longitude?: number;
  timezone: string;
  contactPhone?: string;
  contactEmail?: string;
}

export interface UpdateBranchRequest extends CreateBranchRequest {
  version: number;
}

export interface Branch {
  id: string;
  salonBusinessId: string;
  name: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  postalCode: string | null;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
  timezone: string;
  contactPhone: string | null;
  contactEmail: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  published: boolean;
  version: number;
}

export interface PublicSalonSearchResult {
  id: string;
  slug: string;
  displayName: string;
  description: string | null;
  countryCode: string;
  defaultCurrency: string;
  displayImageUrl?: string | null;
  branches: PublicBranchSummary[];
  serviceCategories: string[];
  serviceNames?: string[];
  rating?: number;
  ratingCount?: number;
}

export interface PublicBranchSummary {
  id: string;
  name: string;
  city: string;
  addressLine1: string;
}

export interface PublicSalonProfile extends Omit<PublicSalonSearchResult, 'branches' | 'serviceCategories' | 'serviceNames'> {
  displayImageUrl?: string | null;
  coverImageUrl?: string | null;
  reviews?: PublicSalonReview[];
  branches: PublicBranch[];
}

export interface PublicBranch extends Omit<PublicBranchSummary, 'city' | 'addressLine1'> {
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  postalCode: string | null;
  countryCode: string;
  timezone: string;
  contactPhone: string | null;
  /** Missing when the API is older than this app: then say nothing about them. */
  bookingRules?: PublicBookingRules;
  services: PublicService[];
}

export interface PublicBookingRules {
  /** The salon answers each request; otherwise bookings are confirmed at once. */
  confirmedByHand: boolean;
  answerWithinMinutes: number;
  /** How long before the start customers can still cancel or move online. */
  changeCutoffMinutes: number;
}

export interface BookingPolicy {
  branchId: string;
  confirmationMode: 'AUTOMATIC' | 'MANUAL';
  answerWithinMinutes: number;
  changeCutoffMinutes: number;
  /** Null while the branch uses the defaults. */
  version: number | null;
}

export interface PublicService {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  imageUrl?: string | null;
  durationMinutes: number;
  price: number;
  currencyCode: string;
}

export interface PublicBookableStaff {
  id: string;
  displayName: string;
  title: string | null;
}

export interface PublicAvailability {
  date: string;
  timezone: string;
  slots: PublicAvailabilitySlot[];
}

export interface PublicAvailabilitySlot {
  startsAt: string;
  localTime: string;
}

export interface PublicSalonReview {
  id: string;
  customerName: string;
  customerAvatarUrl?: string | null;
  rating: number;
  staffRating?: number | null;
  branchName?: string | null;
  serviceName?: string | null;
  staffName?: string | null;
  comment: string;
  createdAt: string;
}

export type ReviewStatus = 'PUBLISHED' | 'HIDDEN';
export type ReviewReportStatus = 'OPEN' | 'RESOLVED' | 'DISMISSED';

export interface CreateReviewRequest {
  salonRating: number;
  staffRating?: number;
  comment: string;
}

export interface ReviewRecord {
  id: string;
  bookingId: string;
  salonBusinessId: string;
  branchId: string;
  customerName: string;
  customerAvatarUrl: string | null;
  branchName: string;
  serviceName: string;
  staffName: string;
  salonRating: number;
  staffRating: number | null;
  comment: string;
  status: ReviewStatus;
  createdAt: string;
}

export interface BookingReviewState {
  eligible: boolean;
  ineligibleReason: string | null;
  review: ReviewRecord | null;
}

export interface ReviewReportResponse {
  id: string;
  reviewId: string;
  status: ReviewReportStatus;
  createdAt: string;
}

export interface ModerationReportItem {
  id: string;
  reporterUserId: string;
  reason: string;
  status: ReviewReportStatus;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ModerationReviewItem {
  id: string;
  bookingId: string;
  salonBusinessId: string;
  /** Only in the platform's list. */
  salonName?: string | null;
  branchId: string;
  branchName: string;
  serviceName: string;
  staffName: string;
  customerName: string;
  customerAvatarUrl: string | null;
  rating: number;
  staffRating: number | null;
  comment: string;
  status: ReviewStatus;
  moderationReason: string | null;
  moderatedAt: string | null;
  createdAt: string;
  openReportCount: number;
  reports: ModerationReportItem[];
}

export interface PageResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export interface ServiceCategory {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  version: number;
}

export interface ServiceCategoryRequest {
  name: string;
  description?: string;
}

export interface UpdateServiceCategoryRequest extends ServiceCategoryRequest {
  active: boolean;
}

export interface SalonService {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  durationMinutes: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
  price: number;
  currency: string;
  status: 'ACTIVE' | 'INACTIVE';
  imageUrl: string | null;
  version: number;
}

export interface CreateSalonServiceRequest {
  name: string;
  description?: string;
  category?: string;
  durationMinutes: number;
  bufferBeforeMinutes?: number;
  bufferAfterMinutes?: number;
  price: number;
}

export interface UpdateSalonServiceRequest extends CreateSalonServiceRequest {
  version: number;
}

export interface BranchOffering {
  serviceId: string;
  name: string;
  category: string | null;
  serviceStatus: 'ACTIVE' | 'INACTIVE';
  offered: boolean;
  price: number;
  currency: string;
  durationMinutes: number;
  priceOverride: number | null;
  durationMinutesOverride: number | null;
}

export interface BranchOfferingRequest {
  offered: boolean;
  price?: number;
  durationMinutes?: number;
  bookingDecisions?: BookingDecisions;
}

export interface SalonMember {
  membershipId: string;
  userId: string;
  fullName: string | null;
  email: string | null;
  role: SalonRole;
  status: string;
  staffTitle: string | null;
  /** Empty means every branch. A manager of some branches only gets the ones they share. */
  branchIds: string[];
  since: string;
  /** Whether the signed-in user may change or remove this member. */
  manageable: boolean;
}

export interface MembershipInvitationSummary {
  id: string;
  email: string;
  role: SalonRole;
  staffTitle: string | null;
  branchIds: string[];
  status: string;
  expiresAt: string;
  createdAt: string;
  /** Whether the signed-in user may cancel this invitation. */
  manageable: boolean;
}

export interface CreatedMembershipInvitation extends Omit<MembershipInvitationSummary, 'manageable'> {
  token?: string;
}

export interface InviteSalonMemberRequest {
  email: string;
  role: SalonRole;
  staffTitle?: string;
  branchIds: string[];
}

export interface ChangeMemberAccessRequest {
  role: SalonRole;
  /** Left out: stays as it is, unless the role changes. Required for someone who becomes STAFF. */
  staffTitle?: string;
  /** Empty means every branch. */
  branchIds: string[];
  bookingDecisions?: BookingDecisions;
}

export interface StaffServiceEligibility {
  id: string;
  branchId: string;
  staffUserId: string;
  serviceId: string;
  effectiveFrom: string;
  effectiveUntil: string | null;
  active: boolean;
  version: number;
}

export interface StaffServiceEligibilityRequest {
  effectiveFrom: string;
  effectiveUntil?: string;
  bookingDecisions?: BookingDecisions;
}

export type WeekDay =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY'
  | 'SUNDAY';

export interface WorkingTimeRange {
  dayOfWeek: WeekDay;
  start: string;
  end: string;
}

export interface TeamStaffWorkingHours {
  staffUserId: string;
  fullName: string | null;
  staffTitle: string | null;
  ranges: WorkingTimeRange[];
  editable: boolean;
}

export interface TeamStaffWorkingHoursRequest {
  ranges: WorkingTimeRange[];
  bookingDecisions?: BookingDecisions;
}

/** Someone's bookable profile. `id` is the profile, `userId` the account. */
export interface StaffProfile {
  id: string;
  displayName: string;
  title: string | null;
  userId: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  branchIds: string[];
}

export interface StaffTimeOff {
  id: string;
  staffId: string;
  startsAt: string;
  endsAt: string;
  /** Null when none was given, and when the caller may not see it. */
  reason: string | null;
}

export interface StaffTimeOffRequest {
  /** With offset, e.g. 2026-12-24T00:00:00+05:30. */
  startsAt: string;
  endsAt: string;
  reason?: string;
  bookingDecisions?: BookingDecisions;
}

export interface BranchSchedule {
  branchId: string;
  timezone: string;
  slotIntervalMinutes: number;
  openingHours: WorkingTimeRange[];
  version: number | null;
}

export interface BranchScheduleRequest {
  slotIntervalMinutes: number;
  openingHours: WorkingTimeRange[];
  version: number | null;
  bookingDecisions?: BookingDecisions;
}

export interface DayTimeRange {
  start: string;
  end: string;
}

export interface BranchSpecialDay {
  date: string;
  closed: boolean;
  hours: DayTimeRange[];
  note: string | null;
}

export interface BranchSpecialDayRequest {
  closed: boolean;
  hours: DayTimeRange[];
  note?: string;
  bookingDecisions?: BookingDecisions;
}

export type BookingStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'CHECKED_IN'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'NO_SHOW';

export type BookingPaymentMethod = 'PAY_AT_SALON';

export type BookingPaymentStatus = 'NOT_REQUIRED' | 'PENDING' | 'PAID' | 'REFUNDED';

export interface CreateBookingRequest {
  salonSlug: string;
  branchId: string;
  serviceId: string;
  staffUserId?: string;
  startsAt: string;
  paymentMethod: BookingPaymentMethod;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  notes?: string;
}

export interface BookingStatusHistoryEntry {
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  reason: string | null;
  changedAt: string;
}

export interface BookingRecord {
  id: string;
  reference: string;
  salonBusinessId: string;
  salonSlug: string;
  salonName: string;
  branchId: string;
  branchName: string;
  branchTimezone: string;
  serviceId: string;
  serviceName: string;
  staffUserId: string;
  staffName: string;
  durationMinutes: number;
  price: number;
  currencyCode: string;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  paymentMethod: BookingPaymentMethod;
  paymentStatus: BookingPaymentStatus;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  notes: string | null;
  createdAt: string;
  /** When a request ends if the salon doesn't answer; null unless PENDING. */
  expiresAt: string | null;
  /** The last moment the customer can cancel or move it online once it is confirmed. Missing from an older API. */
  changeableUntil?: string;
  history: BookingStatusHistoryEntry[];
}

/** A stretch of real time, as instants. */
export interface CalendarTime {
  startsAt: string;
  endsAt: string;
}

export interface CalendarDay {
  date: string;
  /** Empty when the branch is closed. */
  open: CalendarTime[];
  /** Other hours than usual, or closed, on this date only. */
  special: boolean;
  note: string | null;
}

export interface CalendarPerson {
  staffUserId: string;
  name: string;
  title: string | null;
  /** False for someone who has bookings here but no longer works at this branch. */
  onTeam: boolean;
  /** Without weekly hours nobody can book them. */
  hoursSet: boolean;
  /** Ids of the services they may do here. */
  services: string[];
  working: CalendarTime[];
  timeOff: CalendarTime[];
  /** Taken by bookings at another branch. */
  elsewhere: CalendarTime[];
}

export interface CalendarBooking {
  booking: BookingRecord;
  /** The visit plus the gaps before and after it; null once the visit is over and the time is free again. */
  held: CalendarTime | null;
  reachableByEmail: boolean;
}

/** One branch for up to a week, read at one moment. */
export interface SalonCalendar {
  branchId: string;
  timezone: string;
  slotIntervalMinutes: number;
  days: CalendarDay[];
  people: CalendarPerson[];
  bookings: CalendarBooking[];
}

/** Why a booking no longer fits after a schedule change. */
export type BookingProblem =
  | 'SERVICE_NOT_OFFERED'
  | 'STAFF_NOT_ELIGIBLE'
  | 'OUTSIDE_WORKING_HOURS'
  | 'STAFF_TIME_OFF'
  | 'BRANCH_CLOSED';

export interface AffectedBooking {
  booking: BookingRecord;
  problems: BookingProblem[];
  decision: 'KEEP' | 'CANCEL' | null;
  /** False for a guest who left no email: someone has to call them. */
  reachableByEmail: boolean;
}

/** Sent with a change after the API answered BOOKINGS_AFFECTED. Move a booking first, then send the change. */
export interface BookingDecisions {
  keep: string[];
  cancel: string[];
  /** Required when `cancel` has bookings. The customers see it. */
  cancelReason?: string;
}

/** What suspending a salon affects. Numbers only: admins don't see who booked. */
export interface UpcomingBookings {
  bookings: number;
  /** Those still waiting for the salon's answer; included in `bookings`. */
  requests: number;
  firstAt: string | null;
  lastAt: string | null;
}

// ---------------------------------------------------------------- platform admin (platform/web/PlatformDtos)

export interface PlatformSalonSummary {
  id: string;
  displayName: string;
  legalName: string;
  countryCode: string;
  status: SalonBusinessStatus;
  statusChangedAt: string;
  createdAt: string;
}

export interface PlatformSalonDetails {
  id: string;
  legalName: string;
  displayName: string;
  slug: string;
  description: string | null;
  contactEmail: string;
  contactPhone: string;
  countryCode: string;
  defaultCurrency: string;
  status: SalonBusinessStatus;
  /** Given with the latest decision. The owner sees it too. */
  statusReason: string | null;
  statusChangedAt: string;
  createdAt: string;
  version: number;
  displayImageUrl: string | null;
  coverImageUrl: string | null;
  owner: { userId: string; fullName: string | null; email: string | null };
  branches: Pick<Branch, 'id' | 'name' | 'addressLine1' | 'addressLine2' | 'city' | 'postalCode' | 'countryCode'
    | 'timezone' | 'status' | 'published'>[];
  /** Newest first. */
  history: {
    fromStatus: SalonBusinessStatus | null;
    toStatus: SalonBusinessStatus;
    reason: string | null;
    changedByUserId: string;
    changedByName: string | null;
    changedAt: string;
  }[];
}

/** Statuses without bookings are left out. */
export type BookingCounts = Partial<Record<BookingStatus, number>>;

export interface PlatformOverview {
  salons: Record<SalonBusinessStatus, number>;
  publicBranches: number;
  /** People who take bookings. */
  salonStaff: number;
  customers: { all: number; joinedRecently: number; blocked: number };
  bookings: { today: number; upcoming: number; createdRecently: number };
  reviewsToCheck: number;
  /** The salon answered, or did not answer in time. */
  complaintsToHandle: number;
  /** How many days "recently" covers. */
  recentDays: number;
}

export interface CustomerSummary {
  id: string;
  fullName: string;
  maskedEmail: string;
  maskedPhone: string | null;
  emailVerified: boolean;
  blocked: boolean;
  joinedAt: string;
  /** How many salons they work for. */
  salonTeams: number;
}

export interface CustomerDetails extends Omit<CustomerSummary, 'salonTeams'> {
  teams: { salonBusinessId: string; salonName: string | null; role: SalonRole }[];
  bookings: BookingCounts;
  upcomingBookings: number;
  /** Newest first. */
  history: { blocked: boolean; reason: string | null; changedByName: string | null; changedAt: string }[];
}

export interface ContactDetails {
  email: string | null;
  phone: string | null;
}

/** One booking, looked up by its reference. */
export interface PlatformBooking {
  id: string;
  reference: string;
  status: BookingStatus;
  salonBusinessId: string;
  salonName: string | null;
  branchName: string;
  branchTimezone: string;
  serviceName: string;
  staffName: string;
  startsAt: string;
  endsAt: string;
  price: number;
  currencyCode: string;
  createdAt: string;
  /** When a request ends if the salon does not answer. */
  expiresAt: string | null;
  bookedBySalon: boolean;
  /** Null when the salon made the booking, and for Glamora's own staff. */
  customerUserId: string | null;
  customerName: string;
  maskedEmail: string | null;
  maskedPhone: string | null;
  /** Null when no problem was reported. */
  complaintId: string | null;
  /** Oldest first. */
  history: {
    toStatus: BookingStatus;
    reason: string | null;
    automatic: boolean;
    changedByName: string | null;
    changedAt: string;
  }[];
}

export interface TeamMember {
  userId: string;
  fullName: string;
  email: string;
  role: TeamRole;
  /** An admin named in the server settings, who can't be changed here. */
  configured: boolean;
}

/** The counts after `bookings` add up to it. */
export interface SalonReportRow {
  salonBusinessId: string;
  salonName: string | null;
  currencyCode: string;
  bookings: number;
  open: number;
  completed: number;
  cancelled: number;
  noShow: number;
  notAccepted: number;
  completedValue: number;
}

export interface BookingReport {
  from: string;
  to: string;
  bookings: number;
  byStatus: BookingCounts;
  /** Prices of completed visits, not what was paid. */
  completedValue: { currencyCode: string; amount: number }[];
  growth: { salonsRegistered: number; salonsApproved: number; customersJoined: number };
  salons: PageResponse<SalonReportRow>;
}

export interface Activity {
  id: string;
  occurredAt: string;
  actorUserId: string | null;
  /** Null when the system did it, or the account no longer exists. */
  actorName: string | null;
  action: string;
  /** They tried, but may not do this. */
  denied: boolean;
  targetType: string | null;
  targetId: string | null;
  targetName: string | null;
  salonBusinessId: string | null;
  salonName: string | null;
  details: string | null;
}

// ---------------------------------------------------------------- complaints

export type ComplaintStatus = 'WAITING_FOR_SALON' | 'WITH_SUPPORT' | 'CLOSED';
export type ComplaintReason = 'RESULT' | 'HYGIENE' | 'BEHAVIOUR' | 'PRICE' | 'TIME' | 'OTHER';
export type ComplaintOutcome = 'SOLVED_WITH_SALON' | 'FOR_CUSTOMER' | 'FOR_SALON' | 'NOT_CLEAR' | 'WITHDRAWN';
export type ComplaintSide = 'CUSTOMER' | 'SALON' | 'GLAMORA';
/** Who can read a message, besides Glamora. */
export type ComplaintReaders = 'BOTH' | 'CUSTOMER' | 'SALON' | 'NOBODY';

export interface ComplaintEntry {
  id: string;
  kind: 'MESSAGE' | 'NO_ANSWER' | 'HANDLER' | 'CLOSED';
  /** Null when it happened by itself. */
  from: ComplaintSide | null;
  /** Glamora sees every name, a salon only those of its own team, a customer none. */
  authorName: string | null;
  readers: ComplaintReaders;
  text: string | null;
  at: string;
}

interface ComplaintBase {
  id: string;
  bookingReference: string;
  status: ComplaintStatus;
  reason: ComplaintReason;
  customerName: string;
  branchName: string;
  branchTimezone: string;
  serviceName: string;
  visitAt: string;
  createdAt: string;
  /** Until when the salon can answer before Glamora steps in. */
  answerBy: string;
  salonAnsweredAt: string | null;
  outcome: ComplaintOutcome | null;
  closedAt: string | null;
}

interface ComplaintContent<Entry extends ComplaintEntry> {
  staffName: string;
  description: string;
  /** The customer and the salon can read it too. */
  closingReason: string | null;
  photos: { id: string; addedAt: string }[];
  /** Oldest first, without what this reader may not see. */
  history: Entry[];
}

export interface SalonComplaintSummary extends ComplaintBase {
  staffName: string;
}

/** A case as the customer or the salon sees it. */
export interface Complaint extends ComplaintBase, ComplaintContent<ComplaintEntry> {
  bookingId: string;
  salonName: string;
}

export interface BookingComplaint {
  canReport: boolean;
  /** Null when they can, or already did. */
  notPossibleBecause: string | null;
  reportUntil: string;
  /** How long the salon gets to answer. */
  answerHours: number;
  maxPhotos: number;
  complaint: Complaint | null;
}

export interface PlatformComplaintSummary extends ComplaintBase {
  statusChangedAt: string;
  salonBusinessId: string;
  salonName: string;
  /** Who takes care of it at Glamora; null when nobody does yet. */
  handlerUserId: string | null;
  handlerName: string | null;
}

export interface PlatformComplaintEntry extends ComplaintEntry {
  /** With HANDLER: who took it over; null for nobody. */
  handlerName: string | null;
}

export interface PlatformComplaint extends PlatformComplaintSummary, ComplaintContent<PlatformComplaintEntry> {
  /** Null for Glamora's own staff. */
  customerUserId: string | null;
}

export interface CreateSalonBookingRequest {
  branchId: string;
  serviceId: string;
  staffUserId?: string | null;
  startsAt: string;
  paymentMethod: BookingPaymentMethod;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  notes?: string | null;
}
