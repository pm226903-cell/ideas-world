import type { Timestamp } from 'firebase/firestore';

export const IDEA_CATEGORIES = [
  'Technology',
  'Sustainability',
  'Education',
  'Health',
  'Design',
  'Community',
  'Science',
  'Business',
] as const;

export type IdeaCategory = (typeof IDEA_CATEGORIES)[number];

export type Language = 'en' | 'te';

export const VALIDATION = {
  USERNAME_MIN: 3,
  USERNAME_MAX: 30,
  USERNAME_REGEX: /^[a-zA-Z0-9_]+$/,
  USERNAME_LOWER_REGEX: /^[a-z0-9_]+$/,
  FULL_NAME_MAX: 80,
  BIO_MAX: 300,
  TITLE_MIN: 3,
  TITLE_MAX: 140,
  DESC_MIN: 10,
  DESC_MAX: 5000,
  MAX_TAGS: 6,
  TAG_MAX_LEN: 24,
  MAX_ATTACHMENTS: 5,
  MAX_FILE_BYTES: 10 * 1024 * 1024,
  MAX_AVATAR_BYTES: 3 * 1024 * 1024,
  COMMENT_MAX: 1500,
  CHAT_MAX: 1000,
  DM_MAX: 1500,
  REPORT_DETAILS_MAX: 600,
  URL_MAX: 600,
} as const;

export const ALLOWED_UPLOAD_EXTENSIONS = [
  '.jpg', '.jpeg', '.png', '.webp', '.gif',
  '.pdf', '.txt', '.md', '.doc', '.docx',
  '.ppt', '.pptx', '.xls', '.xlsx',
];

export const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export interface Attachment {
  name: string;
  url: string;
  storagePath: string;
  mimeType: string;
  size: number;
}

export interface UserProfile {
  uid: string;
  username: string;
  fullName: string;
  bio?: string;
  photoUrl?: string;
  language?: Language;
  role: 'member';
  ideasCount: number;
  followersCount: number;
  followingCount: number;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface UserPrivate {
  uid: string;
  email: string;
  blockedUserIds?: string[];
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface Idea {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhotoUrl?: string;
  title: string;
  description: string;
  category: IdeaCategory;
  tags: string[];
  coverImageUrl?: string;
  attachments: Attachment[];
  visibility: 'public';
  likesCount: number;
  commentsCount: number;
  savesCount: number;
  downloadsCount: number;
  status: 'active' | 'flagged' | 'removed';
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
  isPreview?: boolean;
}

export interface IdeaComment {
  id: string;
  ideaId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhotoUrl?: string;
  content: string;
  parentCommentId?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface SavedIdeaRef {
  uid: string;
  ideaId: string;
  title: string;
  category: string;
  createdAt?: Timestamp | Date | null;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  actorId: string;
  actorName: string;
  actorUsername: string;
  type: 'like' | 'comment' | 'reply' | 'follow';
  message: string;
  targetId: string;
  read: boolean;
  createdAt?: Timestamp | Date | null;
}

export interface ChatMessage {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhotoUrl?: string;
  content: string;
  createdAt?: Timestamp | Date | null;
}

export interface Conversation {
  id: string;
  participantIds: string[];
  participantNames: Record<string, string>;
  participantUsernames: Record<string, string>;
  lastMessage: string;
  lastMessageAt?: Timestamp | Date | null;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface DirectMessage {
  id: string;
  convoId: string;
  senderId: string;
  senderName: string;
  content: string;
  createdAt?: Timestamp | Date | null;
}

export type ReportReason = 'spam' | 'harassment' | 'misinformation' | 'copyright' | 'inappropriate' | 'other';

export interface ContentReport {
  id: string;
  reporterId: string;
  reporterUsername: string;
  targetType: 'idea' | 'comment' | 'chat' | 'user';
  targetId: string;
  targetTitle: string;
  reason: ReportReason;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface EarnedBadge {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
}

export function computeUserBadges(
  profile: UserProfile | null,
  totalLikesReceived: number,
  savedCount: number
): EarnedBadge[] {
  const ideas = profile?.ideasCount ?? 0;
  const followers = profile?.followersCount ?? 0;
  return [
    {
      id: 'first-idea',
      title: 'First Spark',
      description: 'Published your first public idea',
      unlocked: ideas >= 1,
    },
    {
      id: 'prolific',
      title: 'Maker',
      description: 'Shared 3 or more ideas with the world',
      unlocked: ideas >= 3,
    },
    {
      id: 'resonant',
      title: 'Rising Creator',
      description: 'Received 5 or more community likes',
      unlocked: totalLikesReceived >= 5,
    },
    {
      id: 'curator',
      title: 'Curator',
      description: 'Bookmarked 3 or more inspiring ideas',
      unlocked: savedCount >= 3,
    },
    {
      id: 'builder',
      title: 'Community Builder',
      description: 'Connected with 3 or more followers',
      unlocked: followers >= 3,
    },
    {
      id: 'bilingual',
      title: 'Global Voice',
      description: 'Explored multilingual community settings',
      unlocked: profile?.language === 'te',
    },
  ];
}

export function formatRelativeDate(value: Timestamp | Date | null | undefined): string {
  if (!value) return 'Just now';
  const date = value instanceof Date ? value : typeof value.toDate === 'function' ? value.toDate() : new Date();
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sanitizeIdSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}
