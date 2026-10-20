// The one interface every screen uses. Two implementations:
//  - demo.ts: in the browser only, fictional DEMO data, for reviews and tests;
//  - live.ts: Supabase (auth, Postgres with RLS, storage, Edge Functions).
import type {
  Scholarship,
  Consents,
  DocType,
  ExclusionReason,
  MatchSettings,
  OfferInfo,
  Profession,
  ScoredProgramme,
  ScreeningAnswers,
  Stage,
  UniversityRecord,
  Programme,
  AnalyticsRow,
} from "@tusome/pathways-core";
import type { ContentMap } from "../i18n/index.tsx";

export interface FeeConfig {
  amount: number;
  validityMonths: number | null;
}

export interface PublicConfig {
  settings: MatchSettings;
  fee: FeeConfig;
  content: ContentMap;
  contentVersions: Record<string, number>;
  professions: Profession[];
  maxUploadMb: number;
  whatsapp: string | null;
  /** Payments are simulated (sandbox or demo). */
  sandbox: boolean;
  freeConsultation: { enabled: boolean; minutes: number };
  /** "manual": pay TUSOME's mobile-money number, then give the reference; "provider": USSD push / card via the aggregator. */
  paymentsMode: "manual" | "provider";
}

export interface FreeSlot {
  id: string;
  startsAt: string;
  endsAt: string;
  mode: "online" | "in_person";
  location: string;
}

export interface IntroInput {
  slotId: string;
  name: string;
  /** E.164 */
  phone: string;
  topic: string;
  lang: "en" | "sw";
  consentVersion: number | null;
}

export interface IntroBooking extends Omit<IntroInput, "slotId"> {
  id: string;
  slot: FreeSlot & { counsellorId: string };
  status: "booked" | "done" | "no_show" | "cancelled";
  staffNote: string;
  createdAt: string;
}

export type StaffScholarship = Scholarship & { verified: boolean; active: boolean };

export type ChosenRank = "1" | "2" | "3" | "tz";

export interface Demographics {
  region?: string;
  sex?: string;
  supportNeeds?: string;
}

export interface StudentRequest {
  id: string;
  ref: string;
  fileNumber: string | null;
  stage: Stage;
  lang: "en" | "sw";
  leadSource: string;
  contactPhone: string | null;
  contactEmail: string | null;
  professionText: string;
  professionId: string | null;
  fields: string[];
  answers: Partial<ScreeningAnswers>;
  demographics: Demographics;
  chosenProgrammeIds: string[];
  chosenRank: ChosenRank | null;
  screeningCompletedAt: string | null;
  resultsViewedAt: string | null;
  optionChosenAt: string | null;
  infoCompletedAt: string | null;
  paidAt: string | null;
  fileValidUntil: string | null;
  minor: boolean;
  noMatch: boolean;
  budgetGap: boolean;
  counsellorOverride: boolean;
  assignedCounsellor: string | null;
  createdAt: string;
  isDemo?: boolean;
}

export type RequestPatch = Partial<
  Pick<
    StudentRequest,
    | "lang"
    | "leadSource"
    | "contactPhone"
    | "contactEmail"
    | "professionText"
    | "professionId"
    | "fields"
    | "answers"
    | "demographics"
    | "chosenProgrammeIds"
    | "chosenRank"
    | "screeningCompletedAt"
    | "resultsViewedAt"
    | "optionChosenAt"
    | "infoCompletedAt"
  >
>;

/** Display data for a programme card (from the listed_programmes view). */
export interface ListedProgramme {
  id: string;
  universityId: string;
  universityName: string;
  country: string;
  city: string;
  name: string;
  field: string;
  level: string;
  durationYears: number;
  language: string;
  intakeMonths: number[];
  entrySummary: string;
  tuitionPerYear: number;
  currency: string;
  feeYear: string;
  oneTimeFees: number | null;
  accommodationPerYear: number | null;
  livingPerYear: number | null;
  insurancePerYear: number | null;
  visaTravel: number | null;
  feeSourceUrl: string | null;
  feeLastChecked: string | null;
  recognitionStatus: string;
  recognitionCheckedOn: string | null;
  /** The university asks for a sponsor letter or bank statement at offer stage. */
  fundingDocsAtOffer: boolean;
  isDemo: boolean;
}

export interface MatchResponse {
  shown: ScoredProgramme[];
  tanzaniaOption: ScoredProgramme | null;
  fewerBecause: ExclusionReason[];
  noMatch: boolean;
  regulated: boolean;
  programmes: ListedProgramme[];
}

export interface DocRecord {
  id: string;
  requestId: string;
  docType: DocType;
  status: "uploaded" | "to_follow";
  mime: string | null;
  sizeBytes: number | null;
  createdAt: string;
}

export type PayMethod = "mpesa" | "mixx" | "airtel" | "halopesa" | "card";

export interface Payment {
  id: string;
  requestId: string;
  amount: number;
  method: PayMethod;
  msisdn: string | null;
  status: "pending" | "success" | "failed" | "refunded";
  providerRef: string | null;
  receiptNumber: string | null;
  failureReason: string | null;
  createdAt: string;
}

export interface Followup {
  id: string;
  kind: "note" | "application_submitted" | "offer_received" | "accepted" | "visa_update";
  eventDate: string;
  description: string;
  universityId: string | null;
  visibleToStudent: boolean;
}

export interface Message {
  id: string;
  fromStaff: boolean;
  body: string;
  createdAt: string;
}

export interface Slot {
  id: string;
  counsellorId: string;
  startsAt: string;
  endsAt: string;
  mode: "online" | "in_person";
  location: string;
  booked: boolean;
}

export interface Consultation {
  id: string;
  slotId: string;
  status: "booked" | "cancelled" | "done";
  startsAt: string;
  mode: "online" | "in_person";
  location: string;
}

export interface ChangeRequest {
  id: string;
  programmeIds: string[];
  status: "pending" | "approved" | "declined";
  createdAt: string;
}

export interface StageEvent {
  fromStage: Stage | null;
  toStage: Stage;
  createdAt: string;
}

export interface ConsentEvent {
  kind: "store" | "share_universities" | "guardian" | "fee_terms" | "no_guarantee";
  granted: boolean;
  contentVersion: number | null;
  givenByName: string | null;
  createdAt: string;
}

export interface CallbackInput {
  name: string;
  /** E.164 */
  phone: string;
  preferredTime: string;
  topic: string;
  lang: "en" | "sw";
  consentVersion: number | null;
}

export interface CallbackRequest extends CallbackInput {
  id: string;
  status: "new" | "contacted" | "closed";
  handledBy: string | null;
  staffNote: string;
  createdAt: string;
}

export interface StudentFileDetail {
  request: StudentRequest;
  personal: OfferInfo;
  consents: Consents;
  documents: DocRecord[];
  payments: Payment[];
  followups: Followup[];
  messages: Message[];
  consultations: Consultation[];
  slots: Slot[];
  changeRequests: ChangeRequest[];
  stageHistory: StageEvent[];
  programmes: ListedProgramme[];
  fundingDocsAtOffer: boolean;
}

// ---------------------------------------------------------------- staff
export type StaffRole = "admin" | "dri" | "counsellor" | "finance";

export interface StaffUser {
  id: string;
  role: StaffRole;
  name: string;
  /** May edit scholarships whatever the role (decision P-D19). */
  scholarshipEditor?: boolean;
  phone?: string | null;
  email?: string | null;
}

export interface StaffMember extends StaffUser {
  active: boolean;
  createdAt: string;
  lastSignInAt: string | null;
  mfaEnrolled: boolean;
  /** Open files assigned to this person (not arrived or closed). */
  openFiles: number;
}

export interface StaffInvite {
  email: string;
  fullName: string;
  role: StaffRole;
  phone?: string | null;
}

export interface InboxRow {
  id: string;
  ref: string;
  fileNumber: string | null;
  stage: Stage;
  createdAt: string;
  updatedAt: string;
  professionText: string;
  level: string;
  budgetBandId: string;
  destinations: string[];
  openToAdvice: boolean;
  topMatches: string[];
  completeness: number;
  contactPhone: string | null;
  contactEmail: string | null;
  assignedCounsellor: string | null;
  flags: { minor: boolean; regulated: boolean; noMatch: boolean; budgetGap: boolean; paymentPending: boolean };
  isDemo?: boolean;
}

export interface MatchRunSummary {
  id: string;
  createdAt: string;
  engineVersion: string;
  shown: { programmeId: string; score: number; factors: { key: string; points: number }[] }[];
  tanzaniaOption: string | null;
  noMatch: boolean;
  excludedCount: number;
  fewerBecause: string[];
}

export interface Note {
  id: string;
  author: string;
  body: string;
  createdAt: string;
}

export interface Alert {
  id: string;
  kind: string;
  requestId: string | null;
  message: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface StaffFile extends StudentFileDetail {
  notes: Note[];
  matchRuns: MatchRunSummary[];
  consentLog: ConsentEvent[];
  alerts: Alert[];
  universities: { id: string; name: string }[];
}

export interface FinancePayment {
  id: string;
  fileNumber: string | null;
  ref: string;
  amount: number;
  method: string;
  provider: string;
  providerRef: string | null;
  msisdn: string | null;
  status: string;
  failureReason: string | null;
  receiptNumber: string | null;
  createdAt: string;
}

export interface Backend {
  mode: "demo" | "live";
  getPublicConfig(): Promise<PublicConfig>;
  listedProgrammes(ids: string[]): Promise<ListedProgramme[]>;
  /** Every listed (approved, fee-verified) programme, for the public browse and destination pages. */
  browseProgrammes(): Promise<ListedProgramme[]>;
  /** Anyone, no account needed. */
  requestCallback(c: CallbackInput): Promise<void>;
  /** Verified scholarships with deadlines not passed. */
  publicScholarships(): Promise<Scholarship[]>;
  /** Free first consultation: open times, and booking (one per phone number). */
  freeSlots(): Promise<FreeSlot[]>;
  bookIntro(i: IntroInput): Promise<void>;

  // Student
  myRequest(): Promise<StudentRequest | null>;
  createRequest(init: RequestPatch): Promise<StudentRequest>;
  updateRequest(id: string, patch: RequestPatch): Promise<void>;
  addConsent(id: string, kind: ConsentEvent["kind"], opts?: { contentKey?: string; contentVersion?: number; lang?: string; givenByName?: string; givenByRelationship?: string }): Promise<void>;
  runMatch(id: string): Promise<MatchResponse>;
  requestCounsellor(id: string): Promise<void>;
  savePersonal(id: string, info: OfferInfo): Promise<void>;
  uploadDocument(id: string, docType: DocType, file: File | null, onProgress?: (pct: number) => void): Promise<DocRecord>;
  removeDocument(docId: string): Promise<void>;
  documentUrl(docId: string): Promise<string>;
  startPayment(id: string, method: PayMethod, msisdn: string | null, reference?: string): Promise<{ paymentId: string; status: string; redirectUrl?: string; blockers?: string[]; error?: string }>;
  getPayment(paymentId: string): Promise<Payment | null>;
  fileDetail(id: string): Promise<StudentFileDetail>;
  sendMessage(id: string, body: string, fromStaff?: boolean): Promise<void>;
  bookConsultation(id: string, slotId: string): Promise<void>;
  requestProgrammeChange(id: string, programmeIds: string[]): Promise<void>;
  exportMyData(): Promise<unknown>;
  requestDeletion(id: string): Promise<void>;
  /** Phone (E.164) or email. Sends a one-time code (or magic link for email). */
  sendCode(contact: string): Promise<void>;
  verifyCode(contact: string, code: string): Promise<boolean>;
  signOutStudent(): Promise<void>;
  /** True once the student has confirmed a phone or email, so they can sign in again from any phone. */
  contactLinked(): Promise<boolean>;

  // Staff
  staffMe(): Promise<StaffUser | null>;
  staffSignIn(email: string, password: string): Promise<{ needsMfa: boolean; enrolQr?: string; enrolSecret?: string }>;
  staffVerifyMfa(code: string): Promise<StaffUser>;
  staffSignOut(): Promise<void>;
  listStaff(): Promise<StaffUser[]>;
  /** Admin only: everyone with a staff role, including inactive people. */
  staffOverview(): Promise<StaffMember[]>;
  inviteStaff(i: StaffInvite): Promise<void>;
  updateStaff(id: string, patch: { role?: StaffRole; name?: string; phone?: string | null; active?: boolean; scholarshipEditor?: boolean }): Promise<void>;
  resendInvite(id: string): Promise<void>;
  /** After following an invitation or reset link: true when the link signed the person in. */
  staffAcceptInvite(): Promise<boolean>;
  staffSetPassword(password: string): Promise<void>;
  inbox(): Promise<InboxRow[]>;
  staffFile(id: string): Promise<StaffFile>;
  assignCounsellor(id: string, counsellorId: string | null): Promise<void>;
  setStage(id: string, stage: Stage): Promise<void>;
  addNote(id: string, body: string): Promise<void>;
  notifyMissingDocs(id: string): Promise<void>;
  addFollowup(id: string, f: Omit<Followup, "id">): Promise<void>;
  uploadOfferLetter(id: string, file: File): Promise<void>;
  decideChange(changeId: string, approve: boolean): Promise<void>;
  resolveAlert(alertId: string): Promise<void>;
  alerts(): Promise<Alert[]>;
  universities(): Promise<UniversityRecord[]>;
  saveUniversity(u: UniversityRecord): Promise<void>;
  programmes(): Promise<Programme[]>;
  saveProgramme(p: Programme): Promise<void>;
  saveProfession(p: Profession): Promise<void>;
  saveSettings(key: string, value: unknown): Promise<void>;
  getSettings(key: string): Promise<unknown>;
  saveContent(key: string, lang: "en" | "sw", body: string): Promise<void>;
  financePayments(): Promise<FinancePayment[]>;
  recordRefund(paymentId: string, note: string): Promise<void>;
  confirmManualPayment(paymentId: string): Promise<void>;
  rejectManualPayment(paymentId: string, reason: string): Promise<void>;
  analyticsRows(): Promise<AnalyticsRow[]>;
  callbacks(): Promise<CallbackRequest[]>;
  introBookings(): Promise<IntroBooking[]>;
  updateIntro(id: string, patch: { status?: IntroBooking["status"]; staffNote?: string }): Promise<void>;
  scholarships(): Promise<StaffScholarship[]>;
  saveScholarship(s: StaffScholarship): Promise<void>;
  updateCallback(id: string, patch: { status?: CallbackRequest["status"]; staffNote?: string }): Promise<void>;
  slots(): Promise<Slot[]>;
  addSlot(s: Omit<Slot, "id" | "booked">): Promise<void>;
  removeSlot(id: string): Promise<void>;
}
