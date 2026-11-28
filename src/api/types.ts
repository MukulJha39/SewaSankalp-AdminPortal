export type Localized = { hi: string; en: string };

export type Permission =
  | "dashboard.view"
  | "bookings.view"
  | "bookings.approve"
  | "providers.view"
  | "providers.manage"
  | "applications.view"
  | "applications.review"
  | "services.view"
  | "services.manage"
  | "members.view"
  | "members.manage"
  | "roles.view"
  | "roles.manage";

export type Me = {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleName: string;
  isSuperAdmin: boolean;
  permissions: Permission[];
};

export type PermissionGroup = {
  group: string;
  items: { key: Permission; label: string; description: string }[];
};

export type Role = {
  _id: string;
  name: string;
  description: string;
  permissions: Permission[];
  isSuperAdmin: boolean;
  isSystem: boolean;
  memberCount: number;
};

export type Member = {
  _id: string;
  name: string;
  email: string;
  isActive: boolean;
  lastLoginAt?: string;
  createdAt: string;
  role: { _id: string; name: string; isSuperAdmin: boolean } | null;
};

export type BookingStatus = "pending" | "approved" | "completed" | "rejected";
export type TimeSlot = "morning" | "afternoon" | "evening";

export type Booking = {
  _id: string;
  reference: string;
  service: { id: string; slug: string; name: Localized; price: number };
  customer: { name: string; phone: string; locality: string; location?: GeoPoint };
  /** Online booking fee. Absent on bookings made before fees existed (no payment needed). */
  payment?: BookingPayment;
  scheduledDate: string;
  timeSlot: TimeSlot;
  language: "hi" | "en";
  status: BookingStatus;
  adminNote?: string;
  rejectionReason?: string;
  assignment?: {
    providerId: string;
    name: string;
    phone: string;
    assignedAt: string;
    assignedByName: string;
  };
  history?: { status: BookingStatus; at: string; byName?: string; note?: string }[];
  createdAt: string;
};

export type Provider = {
  _id: string;
  name: string;
  phone: string;
  services: string[];
  localities: string[];
  experienceYears: number;
  rating: number;
  notes: string;
  isActive: boolean;
  /** Work location: centre of the 5 km radius for nearby customers. */
  location?: GeoPoint;
};

export type ProviderSuggestion = Provider & {
  busy: boolean;
  localityMatch: boolean;
  /** Straight-line km to the customer, when both have a location. */
  distanceKm: number | null;
  upcomingJobs: number;
  isCurrent: boolean;
};

export type Service = {
  _id: string;
  slug: string;
  icon: string;
  category: "home" | "building" | "daily";
  name: Localized;
  description: Localized;
  price: number;
  rating: number;
  badge?: Localized;
  isActive: boolean;
  sortOrder: number;
};

export type Stats = {
  bookings: { total: number; today: number; byStatus: Record<BookingStatus, number> };
  requestsByService30d: { slug: string; name: string; count: number }[];
  activeProviders: number;
  activeServices: number;
  recentPending: Booking[];
};

export type Page<T> = { data: T[]; page: { limit: number; hasMore: boolean; nextCursor: string | null } };

export type ApplicationStatus = "submitted" | "pending" | "approved" | "rejected";
export type DocumentKind = "aadhaarFront" | "aadhaarBack" | "selfie";

export type ProviderApplication = {
  _id: string;
  phone: string;
  name: string;
  address: string;
  /** Catalog service (slug + name) or free text in `other`. Missing on very early applications. */
  service?: { slug?: string; name?: Localized; other?: string };
  location?: GeoPoint;
  status: ApplicationStatus;
  remark?: string;
  language: "hi" | "en";
  submittedAt: string;
  submissionCount: number;
  reviewedAt?: string;
  reviewedByName?: string;
  providerId?: string;
  documents: Record<DocumentKind, { contentType: string; size: number; uploadedAt: string }>;
  history?: { status: ApplicationStatus; at: string; byName?: string; remark?: string }[];
  createdAt: string;
};

/** GeoJSON point as stored by the API: coordinates are [longitude, latitude]. */
export type GeoPoint = { type: "Point"; coordinates: [number, number]; label?: string; accuracyM?: number; capturedAt?: string };

export type BookingPayment = {
  status: "unpaid" | "paid";
  amount: number;
  platformFee: number;
  convenienceFee: number;
  currency: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  method?: string;
  paidAt?: string;
};
