import type {
  CompanySummary,
  EducationLevel,
  GenderRequirement,
  JobSeniority,
  MilitaryServiceRequirement,
  Responsiveness,
} from './jobs';

/**
 * The job board and the freelance board.
 *
 * Money crosses the wire as a decimal string, not a number. The unit is Toman
 * (IRT), as everywhere else in this codebase, and a large figure passes 2^53
 * sooner than you would think — parsing one would round somebody's pay.
 */

export type AccountKind = 'INDIVIDUAL' | 'COMPANY';

export type VerificationStatus = 'UNVERIFIED' | 'PENDING' | 'APPROVED' | 'REJECTED';

export type ModerationStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'APPROVED'
  | 'REJECTED';

export type ListingState = 'OPEN' | 'CLOSED' | 'AWARDED';

export type JobEmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERNSHIP' | 'FREELANCE';

export type JobWorkArrangement = 'ONSITE' | 'HYBRID' | 'REMOTE';

export type OfferOutcome = 'PENDING' | 'SHORTLISTED' | 'INTERVIEW' | 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN';

export type VerificationDocumentKind =
  | 'NATIONAL_ID_CARD'
  | 'PASSPORT'
  | 'DRIVING_LICENCE'
  | 'BIRTH_CERTIFICATE'
  | 'NATIONAL_ID_RECEIPT'
  | 'RESIDENCE_PERMIT'
  | 'COMPANY_REGISTRATION'
  | 'AUTHORITY_LETTER'
  | 'OTHER';

/** Where the person lives: decides which identity number and phone fit. */
export type VerificationResidency = 'IR_CITIZEN' | 'IR_RESIDENT' | 'ABROAD';

export type ReviewDecision = 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED';

// Every list in the API shares one shape; it lives in types/api.ts because the
// marketplace is not the only thing that paginates. Re-exported so the many
// marketplace types importing it from here keep working.
export type { Paged } from './api';

// --- Board showcase ----------------------------------------------------------

/**
 * The public face of an author, when they have chosen a username. Real names
 * and contact details are never part of this shape — see the server's
 * profile.service for the privacy rules. Null on listings whose author has
 * not opted into a public profile; the board stays anonymous for them.
 */
export interface AuthorProfile {
  username: string;
  headline: string | null;
  verified: boolean;
  ratingAvg: number;
  ratingCount: number;
}

export interface BoardStats {
  openJobs: number;
  openProjects: number;
  awardsGiven: number;
  verifiedUsers: number;
}

/** The home page's featured jobs: the board's own cards. publishedAt may be absent from older servers. */
export type FeaturedJob = Omit<PublicJobSummary, 'publishedAt'> & { publishedAt?: string | null };

export type FeaturedProject = Omit<PublicProjectSummary, 'publishedAt'>;

export interface FeaturedResponse {
  jobs: FeaturedJob[];
  projects: FeaturedProject[];
}

// --- The account's own dashboard numbers ------------------------------------

export interface OwnMarketplaceStats {
  listings: { total: number; views: number };
  applications: { total: number; byOutcome: Record<string, number> };
  bids: { total: number; byOutcome: Record<string, number> };
  awards: { won: number };
  unread: { notifications: number; messages: number };
}

// --- Staff: analytics, audit, operations -------------------------------------

export interface MarketplaceAnalytics {
  queues: Record<string, Record<string, number>>;
  awards: {
    total: number;
    byStatus: Record<string, number>;
    completed: number;
    openDisputes: number;
    completionRate: number | null;
  };
  featured: { jobs: number; projects: number };
  reviewSpeedHours: Record<string, number | null>;
  weeklyTrend: Array<{ week: string; jobs: number; projects: number }>;
  topCategories: Array<{ value: string; total: number }>;
  topSkills: Array<{ value: string; total: number }>;
}

export interface AuditEntry {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  meta: unknown;
  createdAt: string;
  actor: { id: string; firstName: string; lastName: string; email: string } | null;
}

// --- Messaging and notifications ---------------------------------------------

export interface ConversationSummary {
  threadId: string;
  kind: 'application' | 'bid' | 'book';
  listingTitle: string;
  listingCode: string;
  path: string;
  counterpart: AuthorProfile | null;
  counterpartName: string | null;
  lastMessage: { body: string; createdAt: string; mine: boolean } | null;
  unreadCount: number;
}

export interface ThreadView {
  anchor: { kind: 'application' | 'bid' | 'book'; listingTitle: string; listingCode: string; path: string };
  messages: Array<{
    id: string;
    body: string;
    senderId: string;
    readAt: string | null;
    createdAt: string;
    mine: boolean;
  }>;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

// --- Engagement: awards, milestones, reviews, disputes ----------------------

export type AwardStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
export type DisputeStatus = 'NONE' | 'OPEN' | 'RESOLVED';
export type MilestoneStatus = 'PENDING' | 'IN_REVIEW' | 'APPROVED';

export interface AwardMilestone {
  id: string;
  order: number;
  title: string;
  description: string | null;
  dueDate: string | null;
  status: MilestoneStatus;
  deliveryNote: string | null;
  deliveredAt: string | null;
  deliveryOriginalName: string | null;
  approvedAt: string | null;
}

/** One collaboration the user is a party to, from /market/me/awards. */
export interface AwardView {
  award: {
    id: string;
    status: AwardStatus;
    agreedAmount: string | null;
    currency: string;
    completedAt: string | null;
    disputeStatus: DisputeStatus;
    disputeReason: string | null;
    disputeOpenedAt: string | null;
    jobApplicationId: string | null;
    projectBidId: string | null;
    /** Second generation: a service order's contract, and hourly terms. */
    serviceOrderId?: string | null;
    pricingType?: 'FIXED' | 'HOURLY';
    hourlyRate?: string | null;
    weeklyHourLimit?: number | null;
  };
  kind: 'job' | 'project' | 'service' | 'book';
  listing: { code: string; title: string };
  authorId: string;
  counterpartyId: string | null;
  myRole: 'author' | 'counterparty';
  counterpartyProfile: AuthorProfile | null;
  milestones: AwardMilestone[];
  myReview: { rating: number; text: string | null } | null;
  theirReview: { rating: number; text: string | null } | null;
  /** Hourly contracts only, newest week first. */
  timesheets?: import('./work').Timesheet[];
}

// --- Public profiles --------------------------------------------------------

/** What an account that chose a username shows the world. */
export interface PublicProfile {
  username: string;
  headline: string | null;
  bio: string | null;
  /** Skill tags. Absent from servers older than the skills field. */
  skills?: string[];
  website: string | null;
  githubUrl?: string | null;
  linkedinUrl?: string | null;
  /** Their consultant page in the experts club, when published. */
  expertSlug?: string | null;
  companyName: string | null;
  verified: boolean;
  ratingAvg: number;
  ratingCount: number;
  joinedAt: string;
  jobs: Array<{
    code: string;
    title: string;
    employmentType: JobEmploymentType;
    state: ListingState;
    publishedAt: string | null;
  }>;
  projects: Array<{
    code: string;
    title: string;
    category: string | null;
    state: ListingState;
    publishedAt: string | null;
  }>;
  reviews: Array<{
    rating: number;
    text: string | null;
    createdAt: string;
    role: 'employer' | 'applicant' | 'client' | 'freelancer' | 'buyer' | 'seller';
    listingCode: string;
    listingTitle: string;
    /** Where the listing is read; null when it has no page. Absent from older servers. */
    listingPath?: string | null;
  }>;
}

export interface ProfilePayload {
  headline?: string;
  bio?: string;
  website?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  skills?: string[];
}

// --- Verification ----------------------------------------------------------

/** Field for field what the server's verificationSchema accepts. */
export interface VerificationPayload {
  kind: AccountKind;
  residency?: VerificationResidency;
  legalFirstName: string;
  legalLastName: string;
  nationalId: string;
  phone: string;
  birthDate?: string;
  province?: string;
  city?: string;
  addressLine?: string;
  companyName?: string;
  companyRegistrationNo?: string;
  companyEconomicCode?: string;
  companyRole?: string;
  companyWebsite?: string;
}

export interface OwnVerification {
  status: VerificationStatus;
  kind?: AccountKind;
  residency?: VerificationResidency;
  legalFirstName?: string;
  legalLastName?: string;
  companyName?: string | null;
  submittedAt?: string;
  reviewedAt?: string | null;
  /** Written to the applicant. The internal note is never sent here. */
  reviewNote?: string | null;
  documents?: Array<{ id: string; kind: VerificationDocumentKind; originalName: string }>;
}

// --- Jobs ------------------------------------------------------------------

export interface PublicJobSummary {
  id: string;
  code: string;
  title: string;
  companyName: string | null;
  category: string | null;
  featured: boolean;
  employmentType: JobEmploymentType;
  workArrangement: JobWorkArrangement;
  province: string | null;
  city: string | null;
  salaryMin: string | null;
  salaryMax: string | null;
  salaryUndisclosed: boolean;
  currency: string;
  publishedAt: string | null;
  authorProfile: AuthorProfile | null;
  // The second generation. Present on every row; empty on postings written
  // before it, and only shown while the new board is on.
  jobCategoryId?: string | null;
  jobCategory?: { id: string; slug: string; name: string; nameEn: string } | null;
  seniority?: JobSeniority | null;
  minExperienceYears?: number | null;
  urgent?: boolean;
  benefits?: string[];
  amriehEligible?: boolean;
  disabilityFriendly?: boolean;
  openings?: number;
  company?: CompanySummary | null;
  closesAt?: string | null;
  skills?: string[];
  state?: ListingState;
  /** ISO 3166-1 alpha-2; Iran when absent. */
  country?: string;
  remoteWorldwide?: boolean;
  salaryPeriod?: 'HOUR' | 'MONTH' | 'YEAR';
  /** Counted per list on the new board; absent elsewhere. */
  applicantCount?: number;
  /** The employer opened applications this week. */
  reviewingNow?: boolean;
  /** The employer answers most applications that reach them. */
  responsiveEmployer?: boolean;
}

export interface PublicJobDetail extends PublicJobSummary {
  description: string;
  skills: string[];
  closesAt: string | null;
  viewCount: number;
  _count: { applications: number };
  /** Full cards on servers with the shared card fields; the four basics on older ones. */
  similar: Array<PublicJobSummary | { code: string; title: string; category: string | null; employmentType: JobEmploymentType }>;
  educationLevel?: EducationLevel | null;
  fieldOfStudy?: string | null;
  workingHours?: string | null;
  genderRequirement?: GenderRequirement;
  ageMin?: number | null;
  ageMax?: number | null;
  militaryService?: MilitaryServiceRequirement;
  responsiveness?: Responsiveness | null;
}

export interface JobPayload {
  title: string;
  description: string;
  category?: string;
  employmentType: JobEmploymentType;
  workArrangement: JobWorkArrangement;
  province?: string;
  city?: string;
  salaryMin?: string;
  salaryMax?: string;
  salaryUndisclosed?: boolean;
  skills?: string[];
  closesAt?: string;
  openings?: number;
  jobCategoryId?: string;
  seniority?: JobSeniority;
  minExperienceYears?: number;
  educationLevel?: EducationLevel;
  fieldOfStudy?: string;
  benefits?: string[];
  workingHours?: string;
  urgent?: boolean;
  genderRequirement?: GenderRequirement;
  ageMin?: number;
  ageMax?: number;
  militaryService?: MilitaryServiceRequirement;
  amriehEligible?: boolean;
  disabilityFriendly?: boolean;
  country?: string;
  currency?: string;
  salaryPeriod?: 'HOUR' | 'MONTH' | 'YEAR';
  remoteWorldwide?: boolean;
}

/** An edit: an absent key leaves the field alone, null clears it. */
export type JobUpdatePayload = {
  [K in keyof JobPayload]?: JobPayload[K] | null;
};

/**
 * The author's own posting, carrying everything they may still change.
 *
 * Wider than the public row on purpose: the screen that lists these is the
 * screen that edits them, and a list of titles alone left the edit form with
 * nothing to open with.
 */
export interface OwnJob {
  id: string;
  code: string;
  title: string;
  description: string;
  employmentType: JobEmploymentType;
  workArrangement: JobWorkArrangement;
  province: string | null;
  city: string | null;
  salaryMin: string | null;
  salaryMax: string | null;
  salaryUndisclosed: boolean;
  skills: string[];
  category: string | null;
  closesAt: string | null;
  openings: number;
  jobCategoryId?: string | null;
  seniority?: JobSeniority | null;
  minExperienceYears?: number | null;
  educationLevel?: EducationLevel | null;
  fieldOfStudy?: string | null;
  benefits?: string[];
  workingHours?: string | null;
  urgent?: boolean;
  genderRequirement?: GenderRequirement;
  ageMin?: number | null;
  ageMax?: number | null;
  militaryService?: MilitaryServiceRequirement;
  amriehEligible?: boolean;
  disabilityFriendly?: boolean;
  viewCount?: number;
  country?: string;
  currency?: string;
  salaryPeriod?: 'HOUR' | 'MONTH' | 'YEAR';
  remoteWorldwide?: boolean;
  moderationStatus: ModerationStatus;
  state: ListingState;
  reviewNote: string | null;
  publishedAt: string | null;
  createdAt: string;
  _count: { applications: number };
}

export interface ApplicationPayload {
  coverLetter?: string;
  expectedSalary?: string;
}

/** What the applicant sees of their own application. */
export interface OwnApplication {
  id: string;
  coverLetter: string | null;
  expectedSalary: string | null;
  cvOriginalName: string | null;
  moderationStatus: ModerationStatus;
  reviewNote: string | null;
  outcome: OfferOutcome;
  createdAt: string;
  employerSeenAt?: string | null;
  outcomeChangedAt?: string | null;
  job: { code: string; title: string; companyName: string | null; state: ListingState };
}

/** What the employer sees — approved applications only. */
export interface EmployerApplication {
  id: string;
  coverLetter: string | null;
  expectedSalary: string | null;
  cvOriginalName: string | null;
  outcome: OfferOutcome;
  createdAt: string;
  employerSeenAt?: string | null;
  outcomeChangedAt?: string | null;
  employerNote?: string | null;
  skillMatch?: { matched: number; total: number };
  applicant: { id: string; firstName: string; lastName: string; email: string; skills?: string[] };
  applicantProfile: AuthorProfile | null;
}

// --- Freelance projects ----------------------------------------------------

export interface PublicProjectSummary {
  id: string;
  code: string;
  title: string;
  companyName: string | null;
  category: string | null;
  featured: boolean;
  budgetMin: string | null;
  budgetMax: string | null;
  budgetUnknown: boolean;
  currency: string;
  publishedAt: string | null;
  /** How many have bid. Never who, never how much — the bids are sealed. */
  _count: { bids: number };
  authorProfile: AuthorProfile | null;
}

export interface PublicProjectDetail extends PublicProjectSummary {
  description: string;
  skills: string[];
  deliverBy: string | null;
  openToCompanyOffer: boolean;
  closesAt: string | null;
  viewCount: number;
  attachments: Array<{ id: string; originalName: string; sizeBytes: number }>;
  similar: Array<{ code: string; title: string; category: string | null }>;
}

export interface ProjectPayload {
  title: string;
  description: string;
  category?: string;
  budgetMin?: string;
  budgetMax?: string;
  budgetUnknown?: boolean;
  skills?: string[];
  deliverBy?: string;
  openToCompanyOffer?: boolean;
}

/** The author's own project, with everything they may still change. See OwnJob. */
export interface OwnProject {
  id: string;
  code: string;
  title: string;
  description: string;
  category: string | null;
  skills: string[];
  budgetMin: string | null;
  budgetMax: string | null;
  budgetUnknown: boolean;
  deliverBy: string | null;
  openToCompanyOffer: boolean;
  moderationStatus: ModerationStatus;
  state: ListingState;
  reviewNote: string | null;
  publishedAt: string | null;
  createdAt: string;
  _count: { bids: number };
}

export interface BidPayload {
  amount: string;
  deliveryDays?: number;
  message: string;
}

/** What a bidder sees of their own bid, including the fairness note. */
export interface OwnBid {
  id: string;
  amount: string;
  currency: string;
  deliveryDays: number | null;
  moderationStatus: ModerationStatus;
  reviewNote: string | null;
  /** What a reviewer thinks the work is worth. Advice, never applied for you. */
  suggestedAmount: string | null;
  outcome: OfferOutcome;
  createdAt: string;
  project: { code: string; title: string; state: ListingState };
}

/** What the project author sees — approved bids only. */
export interface AuthorBid {
  id: string;
  amount: string;
  currency: string;
  deliveryDays: number | null;
  message: string;
  isCompanyOffer: boolean;
  outcome: OfferOutcome;
  createdAt: string;
  bidder: { id: string; firstName: string; lastName: string } | null;
  bidderProfile: AuthorProfile | null;
}

// --- The queues ------------------------------------------------------------

export interface VerificationQueueRow {
  id: string;
  kind: AccountKind;
  status: VerificationStatus;
  legalFirstName: string;
  legalLastName: string;
  companyName: string | null;
  submittedAt: string;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    marketplacePaused?: boolean;
  };
}

export interface VerificationDetail extends VerificationQueueRow {
  nationalId: string;
  phone: string;
  birthDate: string | null;
  province: string | null;
  city: string | null;
  addressLine: string | null;
  companyRegistrationNo: string | null;
  companyEconomicCode: string | null;
  companyRole: string | null;
  companyWebsite: string | null;
  reviewNote: string | null;
  internalNote: string | null;
  reviewedAt: string | null;
  documents: Array<{
    id: string;
    kind: VerificationDocumentKind;
    originalName: string;
    sizeBytes: number;
  }>;
}

export interface JobQueueRow {
  id: string;
  code: string;
  title: string;
  companyName: string | null;
  featured: boolean;
  moderationStatus: ModerationStatus;
  submittedAt: string | null;
  author: { id: string; email: string; firstName: string; lastName: string };
}

/** One posting opened for review: everything the row has, plus the text. */
export interface JobReviewDetail extends JobQueueRow {
  description: string;
  employmentType: JobEmploymentType;
  workArrangement: JobWorkArrangement;
  province: string | null;
  city: string | null;
  salaryMin: string | null;
  salaryMax: string | null;
  salaryUndisclosed: boolean;
  currency: string;
  skills: string[];
  closesAt: string | null;
  state: ListingState;
  reviewNote: string | null;
  internalNote: string | null;
  publishedAt: string | null;
  createdAt: string;
  featured: boolean;
  reviewedBy: { id: string; firstName: string; lastName: string } | null;
  _count: { applications: number };
}

export interface ApplicationQueueRow {
  id: string;
  coverLetter: string | null;
  expectedSalary: string | null;
  cvOriginalName: string | null;
  moderationStatus: ModerationStatus;
  createdAt: string;
  applicant: { id: string; firstName: string; lastName: string; email: string };
  job: { id: string; code: string; title: string; companyName: string | null; description: string };
}

/** What a reviewer reads before judging a project. */
export interface ProjectReviewDetail extends ProjectQueueRow {
  description: string;
  skills: string[];
  budgetMin: string | null;
  budgetMax: string | null;
  budgetUnknown: boolean;
  currency: string;
  attachments: Array<{ id: string; originalName: string; sizeBytes: number }>;
}

export interface ProjectQueueRow {
  id: string;
  code: string;
  title: string;
  companyName: string | null;
  featured: boolean;
  moderationStatus: ModerationStatus;
  submittedAt: string | null;
  author: { id: string; email: string; firstName: string; lastName: string };
}

/**
 * A bid awaiting review, with the project beside it.
 *
 * The scope has to be there: whether a number is fair is unanswerable without
 * knowing what the work is and what the client budgeted for it.
 */
export interface BidQueueRow {
  id: string;
  amount: string;
  currency: string;
  deliveryDays: number | null;
  message: string;
  isCompanyOffer: boolean;
  createdAt: string;
  bidder: { id: string; firstName: string; lastName: string; email: string } | null;
  project: {
    code: string;
    title: string;
    description: string;
    budgetMin: string | null;
    budgetMax: string | null;
    budgetUnknown: boolean;
    currency: string;
  };
}

// ---------------------------------------------------------------------------
// The book market
// ---------------------------------------------------------------------------

export type BookCondition = 'NEW' | 'USED';

export interface PublicBookSummary {
  id: string;
  code: string;
  title: string;
  bookAuthor: string;
  publisher: string | null;
  condition: BookCondition;
  /** Money crosses as a decimal string; see the note at the top of this file. */
  price: string;
  currency: string;
  negotiable: boolean;
  category: string | null;
  province: string | null;
  city: string | null;
  /** True when a member of staff posted it — the listing is the company's. */
  postedByCompany: boolean;
  featured: boolean;
  publishedAt: string | null;
  viewCount: number;
  coverUrl: string | null;
  /** Null for a company listing: the badge is the attribution. */
  sellerProfile: AuthorProfile | null;
}

export interface PublicBookDetail extends PublicBookSummary {
  description: string;
  isbn: string | null;
  publishYear: number | null;
  language: string | null;
  pageCount: number | null;
}

export interface BookPayload {
  title: string;
  bookAuthor: string;
  description: string;
  condition: BookCondition;
  price: string;
  publisher?: string;
  isbn?: string;
  publishYear?: number;
  language?: string;
  pageCount?: number;
  category?: string;
  negotiable?: boolean;
  province?: string;
  city?: string;
}

/** A listing as its seller sees it, in any state. */
export interface OwnBook {
  id: string;
  code: string;
  title: string;
  bookAuthor: string;
  condition: BookCondition;
  price: string;
  currency: string;
  moderationStatus: ModerationStatus;
  reviewNote: string | null;
  state: ListingState;
  publishedAt: string | null;
  viewCount: number;
  postedByCompany: boolean;
  coverUrl: string | null;
  updatedAt: string;
}

/** A listing in the review queue, with everything a reviewer has to judge. */
export interface BookQueueRow {
  id: string;
  code: string;
  title: string;
  bookAuthor: string;
  description: string;
  condition: BookCondition;
  price: string;
  currency: string;
  publisher: string | null;
  isbn: string | null;
  publishYear: number | null;
  province: string | null;
  city: string | null;
  postedByCompany: boolean;
  moderationStatus: ModerationStatus;
  submittedAt: string | null;
  coverUrl: string | null;
  seller: { id: string; email: string; firstName: string; lastName: string };
}
