// Shared portal types. Data itself now comes from the real API (see api.ts
// and PortalDataProvider.tsx) - nothing here is seed/mock data anymore.

export type Education = {
  id: string;
  school: string;
  degree?: string;
  fieldOfStudy?: string;
  startYear?: number;
  endYear?: number;
  currentlyStudying: boolean;
};

export type WorkExperience = {
  id: string;
  jobTitle: string;
  company: string;
  employmentType?: string;
  startDate?: string;
  endDate?: string;
  currentlyWorking: boolean;
  description?: string;
};

export type Certification = {
  id: string;
  name: string;
  issuingOrganization?: string;
  issueDate?: string;
  expirationDate?: string;
  credentialUrl?: string;
};

export type Member = {
  id: string;
  name: string;
  avatarUrl?: string;
  hasAvatar: boolean;
  headline: string;
  university: string;
  major?: string;
  company?: string;
  role?: string;
  industry?: string;
  location?: string;
  bio: string;
  skills: string[];
  // A listed professional is discoverable by default; this is the one
  // remaining opt-in, for whether "referral" is offered as a request reason.
  referralsAvailable: boolean;
  // Open to being asked for mentorship. Any member can turn it on.
  mentoringAvailable: boolean;
  // Connections I share with this member. Always 0 on my own profile.
  mutualCount: number;
  isProfessional: boolean;
  // With isProfessional this gives the status: student, working, or both.
  currentlyStudying: boolean;
  visible: boolean;
  // Suspended by an admin - unlike self-deactivation, the member can't undo it.
  suspended: boolean;
  emailNotifications: boolean;
  onboardingComplete: boolean;
  termsAccepted: boolean;
  education: Education[];
  experience: WorkExperience[];
  certifications: Certification[];
};

// 'expired': pending for 30 days with no answer (set by the backend).
export type RequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';

export type RequestType = 'connect' | 'referral' | 'mentorship';

export const REQUEST_TYPE_LABELS: Record<RequestType, string> = {
  connect: 'Connect',
  referral: 'Referral',
  mentorship: 'Mentorship',
};

export type ConnectionRequest = {
  id: string;
  fromId: string;
  toId: string;
  requestType: RequestType;
  message: string;
  status: RequestStatus;
  createdAt: string;
  createdAtIso: string;
  // When the status last changed; for a finished request, when it ended.
  updatedAtIso: string;
};

export type ConnectionStatus = 'active' | 'cancelled';

export type Connection = {
  id: string;
  requestId: string;
  memberIds: [string, string];
  status: ConnectionStatus;
  since: string;
  // The newest message, so a conversation list needs no per-thread download.
  // createdAtIso is kept alongside the humanized `time` purely to compare
  // against lastReadAt for unread tracking.
  lastMessage: { text: string; senderId: string; time: string; createdAtIso: string } | null;
  // When I last had this conversation open, from the server - so unread
  // survives a reload and is the same on every tab and device.
  lastReadAtIso: string | null;
};

export type ChatMessage = {
  id: string;
  connectionId: string;
  senderId: string;
  text: string;
  time: string;
  createdAtIso: string;
  // Set when this message is a resume sent straight from someone's computer
  // instead of plain text - renders as a resume card bubble. resumeId is
  // null if that particular upload is no longer available.
  attachment: 'resume' | '';
  resumeId: string | null;
  resumeFileName: string | null;
  resumeSizeLabel: string | null;
};

// Someone I've blocked. Only what Settings needs to list them - their full
// profile is hidden from me while the block is in place.
export type BlockedMember = {
  id: string;
  name: string;
  avatarUrl?: string;
  blockedAt: string;
};

// Why someone is suggested on Home. Only shared connections count.
export type SuggestionReason = 'mutual';

export type HomeData = {
  mentoringCount: number;
  referralsCount: number;
  suggestions: { member: Member; reason: SuggestionReason }[];
};
