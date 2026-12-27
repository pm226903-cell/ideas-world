import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  increment,
  serverTimestamp,
  onSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, storage, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  VALIDATION,
  ALLOWED_MIME_TYPES,
  ALLOWED_UPLOAD_EXTENSIONS,
  type Attachment,
  type ChatMessage,
  type ContentReport,
  type Conversation,
  type DirectMessage,
  type Idea,
  type IdeaCategory,
  type IdeaComment,
  type Language,
  type AppNotification,
  type ReportReason,
  type SavedIdeaRef,
  type UserPrivate,
  type UserProfile,
} from '../lib/types';
import { SHOWCASE_PREVIEW_IDEAS } from '../lib/sampleIdeas';

function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, VALIDATION.USERNAME_MAX);
}

export function makeConversationId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__').replace(/[^a-zA-Z0-9_-]/g, '');
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

// ─── Account, Profile & Unique Usernames ───

export async function isUsernameAvailable(rawUsername: string): Promise<boolean> {
  const username = normalizeUsername(rawUsername);
  if (username.length < VALIDATION.USERNAME_MIN) return false;
  try {
    const snap = await getDoc(doc(db, 'usernames', username));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${username}`);
  }
}

export async function getProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'profiles', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `profiles/${uid}`);
  }
}

export async function getPrivateInfo(uid: string): Promise<UserPrivate | null> {
  try {
    const snap = await getDoc(doc(db, 'usersPrivate', uid));
    return snap.exists() ? (snap.data() as UserPrivate) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usersPrivate/${uid}`);
  }
}

export async function ensureUserProfile(params: {
  uid: string;
  email: string;
  fullName: string;
  preferredUsername?: string;
  photoUrl?: string;
  language?: Language;
}): Promise<UserProfile> {
  const existing = await getProfile(params.uid);
  if (existing) return existing;

  let base = normalizeUsername(params.preferredUsername || params.fullName || params.email.split('@')[0] || 'creator');
  if (base.length < VALIDATION.USERNAME_MIN) base = `creator_${params.uid.slice(0, 6).toLowerCase()}`;

  let chosen = base;
  for (let attempt = 0; attempt < 5; attempt++) {
    const available = await isUsernameAvailable(chosen);
    if (available) break;
    chosen = `${base.slice(0, 22)}_${Math.floor(100 + Math.random() * 899)}`;
  }

  const profileData = {
    uid: params.uid,
    username: chosen,
    fullName: (params.fullName || 'Creator').trim().slice(0, VALIDATION.FULL_NAME_MAX),
    bio: '',
    photoUrl: (params.photoUrl || '').slice(0, VALIDATION.URL_MAX),
    language: params.language || 'en',
    role: 'member' as const,
    ideasCount: 0,
    followersCount: 0,
    followingCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const privateData = {
    uid: params.uid,
    email: params.email.trim().slice(0, 160),
    blockedUserIds: [] as string[],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const usernameData = {
    uid: params.uid,
    username: chosen,
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'profiles', params.uid), profileData);
    batch.set(doc(db, 'usersPrivate', params.uid), privateData);
    batch.set(doc(db, 'usernames', chosen), usernameData);
    await batch.commit();
    return (await getProfile(params.uid)) as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `profiles/${params.uid}`);
  }
}

export async function updateUserProfile(params: {
  current: UserProfile;
  fullName: string;
  username: string;
  bio: string;
  photoUrl: string;
  language: Language;
}): Promise<UserProfile> {
  const newUsername = normalizeUsername(params.username);
  if (newUsername.length < VALIDATION.USERNAME_MIN) {
    throw new Error('Username must be at least 3 characters (letters, numbers, underscore).');
  }
  const oldUsername = normalizeUsername(params.current.username);
  const changingUsername = newUsername !== oldUsername;

  if (changingUsername) {
    const available = await isUsernameAvailable(newUsername);
    if (!available) {
      throw new Error(`Username "@${newUsername}" is already taken.`);
    }
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', params.current.uid), {
      fullName: params.fullName.trim().slice(0, VALIDATION.FULL_NAME_MAX) || params.current.fullName,
      username: newUsername,
      bio: params.bio.trim().slice(0, VALIDATION.BIO_MAX),
      photoUrl: params.photoUrl.trim().slice(0, VALIDATION.URL_MAX),
      language: params.language,
      updatedAt: serverTimestamp(),
    });
    if (changingUsername) {
      batch.set(doc(db, 'usernames', newUsername), {
        uid: params.current.uid,
        username: newUsername,
        createdAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'usernames', oldUsername));
    }
    await batch.commit();
    return (await getProfile(params.current.uid)) as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${params.current.uid}`);
  }
}

export async function toggleBlockedUser(myUid: string, targetUid: string, shouldBlock: boolean): Promise<string[]> {
  try {
    const priv = await getPrivateInfo(myUid);
    const currentList = priv?.blockedUserIds || [];
    const nextList = shouldBlock
      ? Array.from(new Set([...currentList, targetUid])).slice(0, 50)
      : currentList.filter((id) => id !== targetUid);

    await updateDoc(doc(db, 'usersPrivate', myUid), {
      blockedUserIds: nextList,
      updatedAt: serverTimestamp(),
    });
    return nextList;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `usersPrivate/${myUid}`);
  }
}

export async function fetchAllProfiles(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'profiles'), where('role', '==', 'member'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'profiles');
  }
}

// ─── File Upload & Download Validation ───

export function validateUploadFile(file: File, maxBytes = VALIDATION.MAX_FILE_BYTES): string | null {
  if (file.size > maxBytes) {
    return `"${file.name}" exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB size limit.`;
  }
  const ext = getFileExtension(file.name);
  const okMime = ALLOWED_MIME_TYPES.has(file.type) || file.type.startsWith('image/');
  const okExt = ALLOWED_UPLOAD_EXTENSIONS.includes(ext);
  if (!okMime && !okExt) {
    return `"${file.name}" is not a supported file type (use images, PDF, TXT, MD, DOC, DOCX, PPT, or XLS).`;
  }
  return null;
}

export async function uploadIdeaAttachment(uid: string, file: File): Promise<Attachment> {
  const validationError = validateUploadFile(file);
  if (validationError) throw new Error(validationError);

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const storagePath = `ideas/${uid}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  await uploadBytes(storageRef, file, {
    contentType: file.type || 'application/octet-stream',
  });
  const url = await getDownloadURL(storageRef);

  return {
    name: file.name.slice(0, 120),
    url,
    storagePath,
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
  };
}

export async function uploadAvatarImage(uid: string, file: File): Promise<string> {
  const validationError = validateUploadFile(file, VALIDATION.MAX_AVATAR_BYTES);
  if (validationError) throw new Error(validationError);
  if (!file.type.startsWith('image/')) throw new Error('Profile photo must be an image file.');

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const storagePath = `avatars/${uid}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(storageRef);
}

export async function deleteAttachmentFile(storagePath: string): Promise<void> {
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch {
    // Ignore missing object cleanup errors
  }
}

export async function recordAndDownloadAttachment(ideaId: string, attachment: Attachment, canIncrement: boolean): Promise<void> {
  if (canIncrement && !ideaId.startsWith('preview-')) {
    try {
      await updateDoc(doc(db, 'ideas', ideaId), {
        downloadsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Do not block downloads for anonymous visitors or unverified users
    }
  }
  const link = document.createElement('a');
  link.href = attachment.url;
  link.download = attachment.name;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// ─── Ideas CRUD & Discovery ───

export async function fetchPublicIdeas(): Promise<Idea[]> {
  try {
    const q = query(
      collection(db, 'ideas'),
      where('status', '==', 'active'),
      where('visibility', '==', 'public'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Idea);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'ideas');
  }
}

export async function fetchIdeasByAuthor(authorId: string): Promise<Idea[]> {
  try {
    const q = query(collection(db, 'ideas'), where('authorId', '==', authorId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Idea);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `ideas(authorId=${authorId})`);
  }
}

export async function fetchIdeaById(ideaId: string): Promise<Idea | null> {
  try {
    const snap = await getDoc(doc(db, 'ideas', ideaId));
    return snap.exists() ? (snap.data() as Idea) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `ideas/${ideaId}`);
  }
}

export async function createIdea(params: {
  author: UserProfile;
  title: string;
  description: string;
  category: IdeaCategory;
  tags: string[];
  coverImageUrl?: string;
  attachments: Attachment[];
}): Promise<Idea> {
  const id = makeId('idea');
  const cleanTags = params.tags
    .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, VALIDATION.TAG_MAX_LEN))
    .filter(Boolean)
    .slice(0, VALIDATION.MAX_TAGS);

  const data = {
    id,
    authorId: params.author.uid,
    authorName: params.author.fullName.slice(0, VALIDATION.FULL_NAME_MAX),
    authorUsername: params.author.username.slice(0, VALIDATION.USERNAME_MAX),
    authorPhotoUrl: (params.author.photoUrl || '').slice(0, VALIDATION.URL_MAX),
    title: params.title.trim().slice(0, VALIDATION.TITLE_MAX),
    description: params.description.trim().slice(0, VALIDATION.DESC_MAX),
    category: params.category,
    tags: cleanTags,
    coverImageUrl: (params.coverImageUrl || '').slice(0, VALIDATION.URL_MAX),
    attachments: params.attachments.slice(0, VALIDATION.MAX_ATTACHMENTS),
    visibility: 'public' as const,
    likesCount: 0,
    commentsCount: 0,
    savesCount: 0,
    downloadsCount: 0,
    status: 'active' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'ideas', id), data);
    batch.update(doc(db, 'profiles', params.author.uid), {
      ideasCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return (await fetchIdeaById(id)) as Idea;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `ideas/${id}`);
  }
}

export async function updateIdea(params: {
  ideaId: string;
  title: string;
  description: string;
  category: IdeaCategory;
  tags: string[];
  coverImageUrl?: string;
  attachments: Attachment[];
}): Promise<void> {
  const cleanTags = params.tags
    .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, VALIDATION.TAG_MAX_LEN))
    .filter(Boolean)
    .slice(0, VALIDATION.MAX_TAGS);

  try {
    await updateDoc(doc(db, 'ideas', params.ideaId), {
      title: params.title.trim().slice(0, VALIDATION.TITLE_MAX),
      description: params.description.trim().slice(0, VALIDATION.DESC_MAX),
      category: params.category,
      tags: cleanTags,
      coverImageUrl: (params.coverImageUrl || '').slice(0, VALIDATION.URL_MAX),
      attachments: params.attachments.slice(0, VALIDATION.MAX_ATTACHMENTS),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `ideas/${params.ideaId}`);
  }
}

export async function deleteIdea(idea: Idea, isAuthor: boolean): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'ideas', idea.id));
    if (isAuthor) {
      batch.update(doc(db, 'profiles', idea.authorId), {
        ideasCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    for (const att of idea.attachments || []) {
      await deleteAttachmentFile(att.storagePath);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `ideas/${idea.id}`);
  }
}

export async function seedSampleIdeasToFirestore(author: UserProfile): Promise<void> {
  for (const sample of SHOWCASE_PREVIEW_IDEAS) {
    await createIdea({
      author,
      title: sample.title,
      description: sample.description,
      category: sample.category,
      tags: sample.tags,
      coverImageUrl: sample.coverImageUrl,
      attachments: [],
    });
  }
}

// ─── Social Features: Likes, Saves, Comments, Replies, Follows ───

export async function checkUserLike(ideaId: string, uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'ideas', ideaId, 'likes', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleLikeIdea(idea: Idea, actor: UserProfile, currentlyLiked: boolean): Promise<boolean> {
  const likeRef = doc(db, 'ideas', idea.id, 'likes', actor.uid);
  const ideaRef = doc(db, 'ideas', idea.id);
  try {
    const batch = writeBatch(db);
    if (currentlyLiked) {
      batch.delete(likeRef);
      batch.update(ideaRef, { likesCount: increment(-1), updatedAt: serverTimestamp() });
    } else {
      batch.set(likeRef, { uid: actor.uid, ideaId: idea.id, createdAt: serverTimestamp() });
      batch.update(ideaRef, { likesCount: increment(1), updatedAt: serverTimestamp() });
    }
    await batch.commit();

    if (!currentlyLiked && idea.authorId !== actor.uid) {
      await createNotification({
        recipientId: idea.authorId,
        actor,
        type: 'like',
        message: `${actor.fullName} liked "${idea.title.slice(0, 60)}"`,
        targetId: idea.id,
      });
    }
    return !currentlyLiked;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `ideas/${idea.id}/likes/${actor.uid}`);
  }
}

export async function fetchSavedIdeaRefs(uid: string): Promise<SavedIdeaRef[]> {
  try {
    const q = query(collection(db, 'profiles', uid, 'saved'), where('uid', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SavedIdeaRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `profiles/${uid}/saved`);
  }
}

export async function toggleSaveIdea(idea: Idea, actor: UserProfile, currentlySaved: boolean): Promise<boolean> {
  const saveRef = doc(db, 'profiles', actor.uid, 'saved', idea.id);
  const ideaRef = doc(db, 'ideas', idea.id);
  try {
    const batch = writeBatch(db);
    if (currentlySaved) {
      batch.delete(saveRef);
      batch.update(ideaRef, { savesCount: increment(-1), updatedAt: serverTimestamp() });
    } else {
      batch.set(saveRef, {
        uid: actor.uid,
        ideaId: idea.id,
        title: idea.title.slice(0, VALIDATION.TITLE_MAX),
        category: idea.category,
        createdAt: serverTimestamp(),
      });
      batch.update(ideaRef, { savesCount: increment(1), updatedAt: serverTimestamp() });
    }
    await batch.commit();
    return !currentlySaved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `profiles/${actor.uid}/saved/${idea.id}`);
  }
}

export async function fetchComments(ideaId: string): Promise<IdeaComment[]> {
  try {
    const q = query(collection(db, 'ideas', ideaId, 'comments'), where('ideaId', '==', ideaId), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as IdeaComment);
    items.sort((a, b) => {
      const ta = a.createdAt && typeof (a.createdAt as { toMillis?: () => number }).toMillis === 'function'
        ? (a.createdAt as { toMillis: () => number }).toMillis()
        : 0;
      const tb = b.createdAt && typeof (b.createdAt as { toMillis?: () => number }).toMillis === 'function'
        ? (b.createdAt as { toMillis: () => number }).toMillis()
        : 0;
      return ta - tb;
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `ideas/${ideaId}/comments`);
  }
}

export async function addComment(params: {
  idea: Idea;
  author: UserProfile;
  content: string;
  parentCommentId?: string;
  replyToAuthorId?: string;
}): Promise<IdeaComment> {
  const id = makeId('cmt');
  const data = {
    id,
    ideaId: params.idea.id,
    authorId: params.author.uid,
    authorName: params.author.fullName.slice(0, VALIDATION.FULL_NAME_MAX),
    authorUsername: params.author.username.slice(0, VALIDATION.USERNAME_MAX),
    authorPhotoUrl: (params.author.photoUrl || '').slice(0, VALIDATION.URL_MAX),
    content: params.content.trim().slice(0, VALIDATION.COMMENT_MAX),
    parentCommentId: (params.parentCommentId || '').slice(0, 128),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'ideas', params.idea.id, 'comments', id), data);
    batch.update(doc(db, 'ideas', params.idea.id), {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const notifyTarget = params.replyToAuthorId || params.idea.authorId;
    if (notifyTarget && notifyTarget !== params.author.uid) {
      await createNotification({
        recipientId: notifyTarget,
        actor: params.author,
        type: params.parentCommentId ? 'reply' : 'comment',
        message: params.parentCommentId
          ? `${params.author.fullName} replied to your comment`
          : `${params.author.fullName} commented on "${params.idea.title.slice(0, 50)}"`,
        targetId: params.idea.id,
      });
    }
    return { ...data, createdAt: new Date(), updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `ideas/${params.idea.id}/comments/${id}`);
  }
}

export async function deleteComment(ideaId: string, commentId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'ideas', ideaId, 'comments', commentId));
    batch.update(doc(db, 'ideas', ideaId), {
      commentsCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `ideas/${ideaId}/comments/${commentId}`);
  }
}

export async function checkIsFollowing(myUid: string, targetUid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'profiles', targetUid, 'followers', myUid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleFollowUser(actor: UserProfile, target: UserProfile, currentlyFollowing: boolean): Promise<boolean> {
  if (actor.uid === target.uid) return false;
  const followerEdgeRef = doc(db, 'profiles', target.uid, 'followers', actor.uid);
  const followingEdgeRef = doc(db, 'profiles', actor.uid, 'following', target.uid);
  const targetProfileRef = doc(db, 'profiles', target.uid);
  const actorProfileRef = doc(db, 'profiles', actor.uid);

  try {
    const batch = writeBatch(db);
    if (currentlyFollowing) {
      batch.delete(followerEdgeRef);
      batch.delete(followingEdgeRef);
      batch.update(targetProfileRef, { followersCount: increment(-1), updatedAt: serverTimestamp() });
      batch.update(actorProfileRef, { followingCount: increment(-1), updatedAt: serverTimestamp() });
    } else {
      batch.set(followerEdgeRef, {
        followerId: actor.uid,
        targetId: target.uid,
        displayName: actor.fullName.slice(0, VALIDATION.FULL_NAME_MAX),
        username: actor.username.slice(0, VALIDATION.USERNAME_MAX),
        createdAt: serverTimestamp(),
      });
      batch.set(followingEdgeRef, {
        followerId: actor.uid,
        targetId: target.uid,
        displayName: target.fullName.slice(0, VALIDATION.FULL_NAME_MAX),
        username: target.username.slice(0, VALIDATION.USERNAME_MAX),
        createdAt: serverTimestamp(),
      });
      batch.update(targetProfileRef, { followersCount: increment(1), updatedAt: serverTimestamp() });
      batch.update(actorProfileRef, { followingCount: increment(1), updatedAt: serverTimestamp() });
    }
    await batch.commit();

    if (!currentlyFollowing) {
      await createNotification({
        recipientId: target.uid,
        actor,
        type: 'follow',
        message: `${actor.fullName} started following you`,
        targetId: actor.uid,
      });
    }
    return !currentlyFollowing;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `profiles/${target.uid}/followers/${actor.uid}`);
  }
}

// ─── Notifications ───

export async function createNotification(params: {
  recipientId: string;
  actor: UserProfile;
  type: AppNotification['type'];
  message: string;
  targetId: string;
}): Promise<void> {
  if (!params.recipientId || params.recipientId === params.actor.uid) return;
  const id = makeId('ntf');
  try {
    await setDoc(doc(db, 'profiles', params.recipientId, 'notifications', id), {
      id,
      recipientId: params.recipientId,
      actorId: params.actor.uid,
      actorName: params.actor.fullName.slice(0, VALIDATION.FULL_NAME_MAX),
      actorUsername: params.actor.username.slice(0, VALIDATION.USERNAME_MAX),
      type: params.type,
      message: params.message.slice(0, 240),
      targetId: params.targetId.slice(0, 128),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-critical side notification
  }
}

export async function fetchNotifications(uid: string): Promise<AppNotification[]> {
  try {
    const q = query(collection(db, 'profiles', uid, 'notifications'), where('recipientId', '==', uid), limit(40));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as AppNotification);
    items.sort((a, b) => {
      const ta = a.createdAt && typeof (a.createdAt as { toMillis?: () => number }).toMillis === 'function'
        ? (a.createdAt as { toMillis: () => number }).toMillis()
        : 0;
      const tb = b.createdAt && typeof (b.createdAt as { toMillis?: () => number }).toMillis === 'function'
        ? (b.createdAt as { toMillis: () => number }).toMillis()
        : 0;
      return tb - ta;
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `profiles/${uid}/notifications`);
  }
}

export async function markNotificationRead(uid: string, notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'profiles', uid, 'notifications', notifId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${uid}/notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(uid: string, items: AppNotification[]): Promise<void> {
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const n of unread) {
      batch.update(doc(db, 'profiles', uid, 'notifications', n.id), { read: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${uid}/notifications`);
  }
}

// ─── Global Community Chat ───

export function subscribeCommunityChat(
  onData: (messages: ChatMessage[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'communityChat'), orderBy('createdAt', 'desc'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as ChatMessage).reverse();
      onData(items);
    },
    (error) => {
      console.error('Community chat listener error:', error);
      onError(error);
    }
  );
}

export async function sendCommunityMessage(author: UserProfile, content: string): Promise<void> {
  const id = makeId('msg');
  try {
    await setDoc(doc(db, 'communityChat', id), {
      id,
      authorId: author.uid,
      authorName: author.fullName.slice(0, VALIDATION.FULL_NAME_MAX),
      authorUsername: author.username.slice(0, VALIDATION.USERNAME_MAX),
      authorPhotoUrl: (author.photoUrl || '').slice(0, VALIDATION.URL_MAX),
      content: content.trim().slice(0, VALIDATION.CHAT_MAX),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `communityChat/${id}`);
  }
}

export async function deleteCommunityMessage(messageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'communityChat', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `communityChat/${messageId}`);
  }
}

// ─── Private Direct Messaging ───

export async function fetchMyConversations(uid: string): Promise<Conversation[]> {
  try {
    const q = query(
      collection(db, 'conversations'),
      where('participantIds', 'array-contains', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Conversation);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'conversations');
  }
}

export async function getOrCreateConversation(me: UserProfile, peer: UserProfile): Promise<Conversation> {
  const id = makeConversationId(me.uid, peer.uid);
  const convoRef = doc(db, 'conversations', id);
  try {
    const snap = await getDoc(convoRef);
    if (snap.exists()) return snap.data() as Conversation;

    const sortedIds = [me.uid, peer.uid].sort();
    const data = {
      id,
      participantIds: sortedIds,
      participantNames: { [me.uid]: me.fullName, [peer.uid]: peer.fullName },
      participantUsernames: { [me.uid]: me.username, [peer.uid]: peer.username },
      lastMessage: 'Conversation started',
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(convoRef, data);
    const created = await getDoc(convoRef);
    return created.data() as Conversation;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${id}`);
  }
}

export function subscribeDirectMessages(
  convoId: string,
  onData: (messages: DirectMessage[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations', convoId, 'messages'),
    where('convoId', '==', convoId),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as DirectMessage);
      items.sort((a, b) => {
        const ta = a.createdAt && typeof (a.createdAt as { toMillis?: () => number }).toMillis === 'function'
          ? (a.createdAt as { toMillis: () => number }).toMillis()
          : 0;
        const tb = b.createdAt && typeof (b.createdAt as { toMillis?: () => number }).toMillis === 'function'
          ? (b.createdAt as { toMillis: () => number }).toMillis()
          : 0;
        return ta - tb;
      });
      onData(items);
    },
    (error) => {
      onError(error);
    }
  );
}

export async function sendDirectMessage(convoId: string, sender: UserProfile, content: string): Promise<void> {
  const msgId = makeId('dm');
  const trimmed = content.trim().slice(0, VALIDATION.DM_MAX);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', convoId, 'messages', msgId), {
      id: msgId,
      convoId,
      senderId: sender.uid,
      senderName: sender.fullName.slice(0, VALIDATION.FULL_NAME_MAX),
      content: trimmed,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'conversations', convoId), {
      lastMessage: trimmed.slice(0, 200),
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `conversations/${convoId}/messages/${msgId}`);
  }
}

// ─── Reports & Admin Moderation ───

export async function submitReport(params: {
  reporter: UserProfile;
  targetType: ContentReport['targetType'];
  targetId: string;
  targetTitle: string;
  reason: ReportReason;
  details: string;
}): Promise<void> {
  const id = makeId('rpt');
  try {
    await setDoc(doc(db, 'reports', id), {
      id,
      reporterId: params.reporter.uid,
      reporterUsername: params.reporter.username.slice(0, VALIDATION.USERNAME_MAX),
      targetType: params.targetType,
      targetId: params.targetId.slice(0, 128),
      targetTitle: params.targetTitle.slice(0, 140),
      reason: params.reason,
      details: params.details.trim().slice(0, VALIDATION.REPORT_DETAILS_MAX),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${id}`);
  }
}

export async function fetchAllReports(): Promise<ContentReport[]> {
  try {
    const q = query(collection(db, 'reports'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ContentReport);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reports');
  }
}

export async function updateReportStatus(reportId: string, status: ContentReport['status']): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function adminSetIdeaStatus(ideaId: string, status: Idea['status']): Promise<void> {
  try {
    await updateDoc(doc(db, 'ideas', ideaId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `ideas/${ideaId}`);
  }
}
