export type OperatingMode = 'employer' | 'worker' | 'admin';

export type JobStatus =
  | 'Open'
  | 'Receiving Quotations'
  | 'Partially Staffed'
  | 'Fully Staffed'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled'
  | 'Closed';

export type QuotationStatus =
  | 'Submitted'
  | 'Revision Requested'
  | 'Counter-offer Received'
  | 'Accepted'
  | 'Rejected'
  | 'Withdrawn'
  | 'Expired/Closed';

export type AssignmentStatus =
  | 'Hired/Accepted'
  | 'In Progress'
  | 'Completion Requested'
  | 'Completed'
  | 'Cancelled'
  | 'Disputed/Under Review';

export type MessageType = 'text' | 'image' | 'voice' | 'quotation_card';

export type NotificationType =
  | 'quotation_received'
  | 'quotation_accepted'
  | 'quotation_rejected'
  | 'revision_requested'
  | 'counter_offer_received'
  | 'worker_hired'
  | 'chat_message'
  | 'completion_requested'
  | 'completion_confirmed'
  | 'job_cancelled'
  | 'report_dispute_update';

export type CancellationType = 'Regular' | 'No-Show' | 'Emergency';
export type ReportStatus = 'Open' | 'Under Investigation' | 'Resolved' | 'Dismissed';
export type RestrictionStatus = 'Active' | 'Warned' | 'Restricted' | 'Suspended';
export type ReliabilityStatus = 'Good Standing' | 'Warning Issued' | 'Under Review';

export interface UserPublicProfile {
  uid: string;
  fullName: string;
  photoUrl?: string;
  locationArea: string;
  lat: number;
  lng: number;
  skills: string[];
  isAvailable: boolean;
  ratingAvg: number;
  ratingCount: number;
  completedJobsCount: number;
  warningCount: number;
  noShowCount: number;
  cancellationCount: number;
  emergencyCancellationCount: number;
  reliabilityStatus: ReliabilityStatus;
  restrictionStatus: RestrictionStatus;
  restrictionReason?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface UserPrivateContact {
  uid: string;
  email?: string;
  phone?: string;
  address?: string;
  updatedAt: unknown;
}

export interface ServiceCategory {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface JobPosting {
  id: string;
  employerId: string;
  employerName: string;
  employerPhoto?: string;
  title: string;
  categoryId: string;
  categoryName: string;
  description: string;
  photos: string[];
  duration: string;
  timing: string;
  area: string;
  address: string;
  lat: number;
  lng: number;
  workersNeeded: number;
  hiredCount: number;
  quotationCount: number;
  status: JobStatus;
  cancellationReason?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Quotation {
  id: string;
  jobId: string;
  jobTitle: string;
  employerId: string;
  workerId: string;
  workerName: string;
  workerPhoto?: string;
  workerRating?: number;
  workerLocation?: string;
  amount: number;
  counterOfferAmount?: number;
  message: string;
  employerNote?: string;
  status: QuotationStatus;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface WorkerAssignment {
  id: string;
  jobId: string;
  jobTitle: string;
  categoryName?: string;
  quotationId: string;
  employerId: string;
  employerName: string;
  workerId: string;
  workerName: string;
  workerPhoto?: string;
  agreedAmount: number;
  area?: string;
  timing?: string;
  status: AssignmentStatus;
  rated: boolean;
  disputeReason?: string;
  disputeResolution?: string;
  cancellationReason?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface ChatThread {
  id: string;
  jobId: string;
  jobTitle: string;
  assignmentId: string;
  quotationId?: string;
  employerId: string;
  employerName: string;
  workerId: string;
  workerName: string;
  agreedAmount: number;
  lastMessage?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  type: MessageType;
  text?: string;
  mediaUrl?: string;
  quotationCard?: {
    jobTitle: string;
    agreedAmount: number;
    originalAmount?: number;
    counterOfferAmount?: number;
    status: string;
    paymentNote: string;
  };
  createdAt: unknown;
}

export interface WorkerRating {
  id: string;
  assignmentId: string;
  jobId: string;
  jobTitle?: string;
  employerId: string;
  employerName: string;
  workerId: string;
  workerName?: string;
  score: number;
  comment?: string;
  moderationStatus: 'Visible' | 'Hidden' | 'Removed';
  moderationNote?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface CancellationRecord {
  id: string;
  targetType: 'job' | 'assignment';
  targetId: string;
  jobId: string;
  cancelledByUid: string;
  cancelledByRole: 'employer' | 'worker';
  affectedUserId?: string;
  cancellationType: CancellationType;
  isEmergency: boolean;
  reason: string;
  createdAt: unknown;
}

export interface UserReport {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: 'user' | 'job' | 'assignment' | 'rating';
  targetId: string;
  reportedUserId?: string;
  category: string;
  description: string;
  status: ReportStatus;
  adminNotes?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  senderId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkTab?: string;
  targetMode?: OperatingMode;
  referenceId?: string;
  isRead: boolean;
  createdAt: unknown;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: 'All' | 'Employers' | 'Workers';
  isActive: boolean;
  createdBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface MarketplaceSettings {
  defaultCity: string;
  maxPhotosPerJob: number;
  maxWorkersPerJob: number;
  noShowWarningThreshold: number;
  directPaymentNotice: string;
  updatedAt: unknown;
}

export interface AuditLogEntry {
  id: string;
  adminId: string;
  adminEmail?: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: unknown;
}

export interface LahoreAreaPreset {
  name: string;
  lat: number;
  lng: number;
}

export const LAHORE_CENTER = { lat: 31.5204, lng: 74.3587 };

export const LAHORE_AREAS: LahoreAreaPreset[] = [
  { name: 'Gulberg III', lat: 31.5105, lng: 74.3487 },
  { name: 'DHA Phase 5', lat: 31.4667, lng: 74.4071 },
  { name: 'DHA Phase 6', lat: 31.4673, lng: 74.4422 },
  { name: 'Model Town', lat: 31.4839, lng: 74.3257 },
  { name: 'Johar Town', lat: 31.4697, lng: 74.2728 },
  { name: 'Bahria Town Lahore', lat: 31.3688, lng: 74.1815 },
  { name: 'Wapda Town', lat: 31.4342, lng: 74.2654 },
  { name: 'Allama Iqbal Town', lat: 31.5122, lng: 74.2869 },
  { name: 'Lahore Cantt', lat: 31.5313, lng: 74.3797 },
  { name: 'Garden Town', lat: 31.5008, lng: 74.3237 },
  { name: 'Shadman', lat: 31.5396, lng: 74.3315 },
  { name: 'Township', lat: 31.4487, lng: 74.3075 },
  { name: 'Cavalry Ground', lat: 31.4995, lng: 74.3672 },
  { name: 'Faisal Town', lat: 31.4774, lng: 74.3059 },
  { name: 'Valencia Town', lat: 31.4041, lng: 74.2544 },
  { name: 'Walled City / Old Lahore', lat: 31.5820, lng: 74.3201 },
];

export const INITIAL_CATEGORIES: Array<{
  id: string;
  name: string;
  description: string;
  icon: string;
  sortOrder: number;
}> = [
  { id: 'plumbing', name: 'Plumbing', description: 'Pipe leaks, taps, water motors, and drainage repair', icon: 'Wrench', sortOrder: 1 },
  { id: 'electrician', name: 'Electrician', description: 'Wiring, breakers, UPS, inverter, and fixture setup', icon: 'Zap', sortOrder: 2 },
  { id: 'car-wash', name: 'Car Wash', description: 'Doorstep car detailing, interior & exterior wash', icon: 'Car', sortOrder: 3 },
  { id: 'house-shifting', name: 'House Shifting', description: 'Packing, furniture dismantling, and home relocation', icon: 'Truck', sortOrder: 4 },
  { id: 'painting', name: 'Painting', description: 'Interior, exterior wall painting, and polish work', icon: 'Paintbrush', sortOrder: 5 },
  { id: 'carpentry', name: 'Carpentry', description: 'Furniture repair, doors, locks, and woodwork', icon: 'Hammer', sortOrder: 6 },
  { id: 'cleaning', name: 'Cleaning', description: 'Home, office, sofa, and water tank deep cleaning', icon: 'Sparkles', sortOrder: 7 },
  { id: 'construction-labour', name: 'Construction & Labour', description: 'Masonry, tile fixing, civil helper, and day labour', icon: 'HardHat', sortOrder: 8 },
  { id: 'gardening', name: 'Gardening', description: 'Lawn mowing, plant care, and landscape maintenance', icon: 'Sprout', sortOrder: 9 },
  { id: 'loading-unloading', name: 'Loading & Unloading', description: 'Goods shifting, warehouse loading, and heavy lifting', icon: 'Package', sortOrder: 10 },
  { id: 'ac-repair', name: 'AC Repair', description: 'AC servicing, gas refill, installation, and maintenance', icon: 'Wind', sortOrder: 11 },
  { id: 'drivers', name: 'Drivers', description: 'Personal, family, and commercial vehicle drivers', icon: 'Navigation', sortOrder: 12 },
  { id: 'delivery-riders', name: 'Delivery Riders', description: 'Same-day local parcel and errands delivery across Lahore', icon: 'Bike', sortOrder: 13 },
  { id: 'security-guards', name: 'Security Guards', description: 'Residential, event, and commercial security personnel', icon: 'Shield', sortOrder: 14 },
  { id: 'domestic-helpers', name: 'Domestic Helpers', description: 'Cooking, housekeeping, and household assistance', icon: 'Home', sortOrder: 15 },
  { id: 'other-services', name: 'Other Services', description: 'Appliance repair, welding, tailoring, and custom tasks', icon: 'Briefcase', sortOrder: 16 },
];

export const GENERATED_ASSETS = {
  heroLahore: '/src/assets/images/hero_lahore_marketplace_1796104310623.jpg',
  plumbingTools: '/src/assets/images/service_plumbing_tools_1796104310390.jpg',
  homeShifting: '/src/assets/images/service_home_shifting_1796104311172.jpg',
  acRepair: '/src/assets/images/service_ac_repair_1796104312340.jpg',
  avatarCraftsman: '/src/assets/images/avatar_craftsman_portrait_1796104312667.jpg',
};
