import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './firebase';
import { MOCK_LISTINGS } from './mockData';
import type { Listing, ListingType, Profile } from '@/types/database.types';

export interface NoteItem {
  id: string;
  user_id?: string;
  title: string;
  description: string;
  course_code: string;
  department: string;
  semester: string;
  file_url: string;
  file_type: string;
  upvotes: number;
  downloads: number;
  created_at: string;
  profiles?: { name: string };
}

export interface ChatMessage {
  sender_id: string;
  text: string;
  created_at: string;
}

export interface ChatItem {
  id: string;
  listing_id: string;
  listing_title?: string;
  buyer_id: string;
  seller_id: string;
  buyer_name?: string;
  seller_name?: string;
  participants?: string[];
  other_user?: { name: string; avatar_url: string };
  last_message?: string;
  messages?: ChatMessage[];
  updated_at: string;
}

const LISTINGS_STORAGE_KEY = 'unimart_listings_v1';
const NOTES_STORAGE_KEY = 'unimart_notes_v1';
const PROFILES_STORAGE_KEY = 'unimart_profiles_v1';
const CHATS_STORAGE_KEY = 'unimart_chats_v1';
const SAVED_PREFIX = 'unimart_saved_v1_';

let firestoreUnavailable = !isFirebaseConfigured;

async function withFirestoreTimeout<T>(promise: Promise<T>, timeoutMs = 2500): Promise<T> {
  let timer: number | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = window.setTimeout(() => {
          const err = new Error('Firestore request timed out');
          (err as any).code = 'unavailable';
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

function handleFirestoreError(err: unknown, context: string): void {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message)
      : String(err || '');

  if (
    code === 'permission-denied' ||
    code === 'unavailable' ||
    code === 'unimplemented' ||
    msg.includes('PERMISSION_DENIED')
  ) {
    firestoreUnavailable = true;
  }
  console.warn(`[Firebase Store] ${context}, falling back to local cache:`, code || msg);
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function readStorage<T>(key: string, fallback: () => T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      const seeded = fallback();
      window.localStorage.setItem(key, JSON.stringify(seeded));
      return seeded;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function seedListings(): Listing[] {
  return MOCK_LISTINGS.map((item, idx) => ({
    id: item.id,
    user_id: `seed-user-${idx + 1}`,
    title: item.title,
    description: item.description,
    type: item.type,
    category_id: item.category,
    price: item.price,
    condition: item.condition,
    department: item.department,
    semester: item.semester,
    course_code: item.courseCode,
    image_url: item.imageUrl,
    status: 'active',
    return_date: item.returnDate,
    created_at: new Date(Date.now() - idx * 3600_000).toISOString(),
    profiles: {
      name: item.sellerName,
      college_verified: item.isVerified,
    },
  }));
}

function seedNotes(): NoteItem[] {
  return [
    {
      id: 'seed-note-1',
      title: 'Database Management Systems Complete Unit Notes',
      description: 'Covers ER diagrams, normalization, SQL queries, indexing, and transaction recovery.',
      course_code: 'CS302',
      department: 'CSE',
      semester: 'S4',
      file_url: 'https://www.postgresql.org/docs/',
      file_type: 'pdf',
      upvotes: 24,
      downloads: 89,
      created_at: new Date(Date.now() - 86400_000).toISOString(),
      profiles: { name: 'Akshaya' },
    },
    {
      id: 'seed-note-2',
      title: 'Operating Systems Scheduling & Deadlocks Cheat Sheet',
      description: 'Concise exam prep summary for midterms and finals with solved numerical examples.',
      course_code: 'CS301',
      department: 'CSE',
      semester: 'S5',
      file_url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/',
      file_type: 'pdf',
      upvotes: 19,
      downloads: 64,
      created_at: new Date(Date.now() - 172800_000).toISOString(),
      profiles: { name: 'Rahul' },
    },
  ];
}

// ============================================================================
// Profiles (Firestore collection: profiles/{uid})
// ============================================================================

export async function upsertUserProfile(input: {
  id: string;
  name: string;
  email: string | null;
  college_verified: boolean;
  department?: string;
  semester?: string;
}): Promise<Profile> {
  const existingLocal = readStorage<Record<string, Profile>>(PROFILES_STORAGE_KEY, () => ({}));
  const prev = existingLocal[input.id];

  const profileData: Profile = {
    id: input.id,
    name: input.name || prev?.name || 'Campus Student',
    email: input.email || prev?.email || '',
    avatar_url: prev?.avatar_url || '',
    department: input.department || prev?.department || 'Amrita Campus',
    semester: input.semester || prev?.semester || 'Verified Student',
    college_verified: input.college_verified,
    role: prev?.role || 'student',
    points: prev?.points ?? 0,
    sustainability_score: prev?.sustainability_score ?? 0,
    trust_score: prev?.trust_score ?? 5.0,
  };

  existingLocal[input.id] = profileData;
  writeStorage(PROFILES_STORAGE_KEY, existingLocal);

  if (!firestoreUnavailable) {
    try {
      await withFirestoreTimeout(
        setDoc(
          doc(db, 'profiles', input.id),
          {
            ...profileData,
            updated_at: new Date().toISOString(),
            ...(prev ? {} : { created_at: new Date().toISOString() }),
          },
          { merge: true }
        )
      );
    } catch (err) {
      handleFirestoreError(err, 'upsertUserProfile');
    }
  }

  return profileData;
}

export async function getProfileById(userId: string): Promise<Profile | null> {
  if (!firestoreUnavailable) {
    try {
      const snap = await withFirestoreTimeout(getDoc(doc(db, 'profiles', userId)));
      if (snap.exists()) {
        return { id: snap.id, ...(snap.data() as Omit<Profile, 'id'>) };
      }
    } catch (err) {
      handleFirestoreError(err, 'getProfileById');
    }
  }

  const localProfiles = readStorage<Record<string, Profile>>(PROFILES_STORAGE_KEY, () => ({}));
  return localProfiles[userId] || null;
}

// ============================================================================
// Listings (Firestore collection: listings/{listingId})
// ============================================================================

export async function getActiveListings(filters?: {
  category?: string;
  search?: string;
  type?: string;
  userId?: string;
}): Promise<Listing[]> {
  let items: Listing[] | null = null;

  if (!firestoreUnavailable) {
    try {
      const q = query(collection(db, 'listings'), orderBy('created_at', 'desc'));
      const snap = await withFirestoreTimeout(getDocs(q));
      const remoteItems = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Listing, 'id'>),
      }));

      // If Firestore is connected cleanly, return remote items (or seed if empty? Return remote!)
      items = remoteItems;
    } catch (err) {
      handleFirestoreError(err, 'getActiveListings');
    }
  }

  if (items === null) {
    items = readStorage<Listing[]>(LISTINGS_STORAGE_KEY, seedListings);
  }

  let filtered = items.filter((item) => item.status === 'active');

  if (filters?.category && filters.category !== 'All') {
    filtered = filtered.filter((item) => item.category_id === filters.category);
  }
  if (filters?.type && ['sell', 'lend', 'free'].includes(filters.type)) {
    filtered = filtered.filter((item) => item.type === filters.type);
  }
  if (filters?.search) {
    const q = filters.search.toLowerCase();
    filtered = filtered.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.course_code || '').toLowerCase().includes(q)
    );
  }
  if (filters?.userId) {
    filtered = filtered.filter((item) => item.user_id === filters.userId);
  }

  return filtered.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function getListingById(id: string): Promise<Listing | null> {
  if (!firestoreUnavailable) {
    try {
      const snap = await withFirestoreTimeout(getDoc(doc(db, 'listings', id)));
      if (snap.exists()) {
        return { id: snap.id, ...(snap.data() as Omit<Listing, 'id'>) };
      }
    } catch (err) {
      handleFirestoreError(err, 'getListingById');
    }
  }

  const local = readStorage<Listing[]>(LISTINGS_STORAGE_KEY, seedListings);
  return local.find((item) => item.id === id) || null;
}

export async function createListingItem(input: {
  user_id: string;
  sellerName: string;
  title: string;
  description: string;
  type: ListingType;
  category_id: string;
  price: number;
  condition: string;
  course_code?: string;
  image_url?: string;
}): Promise<Listing> {
  const cleanImage =
    input.image_url?.trim() ||
    'https://images.unsplash.com/photo-1544816155-12df9643f363?w=500&q=80';

  const basePayload: Omit<Listing, 'id'> = {
    user_id: input.user_id,
    title: input.title.trim(),
    description: input.description.trim(),
    type: input.type,
    category_id: input.category_id,
    price: input.type === 'free' ? 0 : Number(input.price) || 0,
    condition: input.condition,
    department: 'Amrita Campus',
    semester: 'Current',
    course_code: input.course_code?.trim() || '',
    image_url: cleanImage,
    status: 'active',
    created_at: new Date().toISOString(),
    profiles: {
      name: input.sellerName || 'Campus Student',
      college_verified: true,
    },
  };

  if (!firestoreUnavailable) {
    try {
      const docRef = await withFirestoreTimeout(addDoc(collection(db, 'listings'), basePayload));
      return { id: docRef.id, ...basePayload };
    } catch (err) {
      handleFirestoreError(err, 'createListingItem');
    }
  }

  const newListing: Listing = {
    id: generateId('listing'),
    ...basePayload,
  };
  const existing = readStorage<Listing[]>(LISTINGS_STORAGE_KEY, seedListings);
  writeStorage(LISTINGS_STORAGE_KEY, [newListing, ...existing]);
  return newListing;
}

export async function deleteListingItem(listingId: string, userId: string): Promise<void> {
  if (!userId) {
    throw new Error('You must be signed in to delete a listing.');
  }

  if (!firestoreUnavailable) {
    try {
      const ref = doc(db, 'listings', listingId);
      const snap = await withFirestoreTimeout(getDoc(ref));
      if (snap.exists()) {
        if (snap.data()?.user_id !== userId) {
          throw new Error('Only the product lister can delete this listing.');
        }
        await withFirestoreTimeout(deleteDoc(ref));
      }
    } catch (err: any) {
      if (err?.message?.includes('Only the product lister')) throw err;
      handleFirestoreError(err, 'deleteListingItem');
    }
  }

  const existing = readStorage<Listing[]>(LISTINGS_STORAGE_KEY, seedListings);
  const target = existing.find((item) => item.id === listingId);
  if (target && target.user_id !== userId) {
    throw new Error('Only the product lister can delete this listing.');
  }
  if (target) {
    writeStorage(
      LISTINGS_STORAGE_KEY,
      existing.filter((item) => item.id !== listingId)
    );
  }
}

// ============================================================================
// Saved Wishlist (stored on profiles/{uid}.saved_listing_ids + local cache)
// ============================================================================

function getLocalSavedIds(userId: string): string[] {
  return readStorage<string[]>(`${SAVED_PREFIX}${userId}`, () => []);
}

export function isListingSavedLocally(userId: string, listingId: string): boolean {
  return getLocalSavedIds(userId).includes(listingId);
}

export async function toggleSavedListing(userId: string, listingId: string): Promise<boolean> {
  const current = getLocalSavedIds(userId);
  const exists = current.includes(listingId);
  const next = exists ? current.filter((id) => id !== listingId) : [listingId, ...current];
  writeStorage(`${SAVED_PREFIX}${userId}`, next);

  if (!firestoreUnavailable && userId !== 'guest') {
    try {
      await withFirestoreTimeout(
        setDoc(
          doc(db, 'profiles', userId),
          {
            saved_listing_ids: exists ? arrayRemove(listingId) : arrayUnion(listingId),
          },
          { merge: true }
        )
      );
    } catch (err) {
      handleFirestoreError(err, 'toggleSavedListing');
    }
  }

  return !exists;
}

export async function getSavedListings(userId: string): Promise<Listing[]> {
  let savedIds = getLocalSavedIds(userId);

  if (!firestoreUnavailable && userId !== 'guest') {
    try {
      const snap = await withFirestoreTimeout(getDoc(doc(db, 'profiles', userId)));
      if (snap.exists()) {
        const remoteIds = snap.data()?.saved_listing_ids;
        if (Array.isArray(remoteIds)) {
          savedIds = remoteIds;
          writeStorage(`${SAVED_PREFIX}${userId}`, savedIds);
        }
      }
    } catch (err) {
      handleFirestoreError(err, 'getSavedListings');
    }
  }

  if (savedIds.length === 0) return [];
  const allListings = await getActiveListings();
  return allListings.filter((item) => savedIds.includes(item.id));
}

// ============================================================================
// Academic Notes (Firestore collection: notes/{noteId})
// ============================================================================

export async function getNotesList(search?: string): Promise<NoteItem[]> {
  let items: NoteItem[] | null = null;

  if (!firestoreUnavailable) {
    try {
      const q = query(collection(db, 'notes'), orderBy('upvotes', 'desc'));
      const snap = await withFirestoreTimeout(getDocs(q));
      items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<NoteItem, 'id'>),
      }));
    } catch (err) {
      handleFirestoreError(err, 'getNotesList');
    }
  }

  if (items === null) {
    items = readStorage<NoteItem[]>(NOTES_STORAGE_KEY, seedNotes);
  }

  if (search) {
    const q = search.toLowerCase();
    items = items.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.course_code.toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q)
    );
  }

  return items.sort((a, b) => b.upvotes - a.upvotes);
}

export async function createNoteItem(input: {
  user_id: string;
  authorName: string;
  title: string;
  description: string;
  course_code: string;
  department: string;
  semester: string;
  file_url: string;
  file_type: string;
}): Promise<NoteItem> {
  const payload: Omit<NoteItem, 'id'> = {
    user_id: input.user_id,
    title: input.title,
    description: input.description,
    course_code: input.course_code,
    department: input.department,
    semester: input.semester,
    file_url: input.file_url,
    file_type: input.file_type,
    upvotes: 1,
    downloads: 0,
    created_at: new Date().toISOString(),
    profiles: { name: input.authorName || 'Campus Student' },
  };

  if (!firestoreUnavailable) {
    try {
      const docRef = await withFirestoreTimeout(addDoc(collection(db, 'notes'), payload));
      return { id: docRef.id, ...payload };
    } catch (err) {
      handleFirestoreError(err, 'createNoteItem');
    }
  }

  const newNote: NoteItem = { id: generateId('note'), ...payload };
  const existing = readStorage<NoteItem[]>(NOTES_STORAGE_KEY, seedNotes);
  writeStorage(NOTES_STORAGE_KEY, [newNote, ...existing]);
  return newNote;
}

export async function upvoteNoteItem(noteId: string, currentUpvotes: number): Promise<void> {
  if (!firestoreUnavailable) {
    try {
      await withFirestoreTimeout(updateDoc(doc(db, 'notes', noteId), { upvotes: increment(1) }));
      return;
    } catch (err) {
      handleFirestoreError(err, 'upvoteNoteItem');
    }
  }

  const notes = readStorage<NoteItem[]>(NOTES_STORAGE_KEY, seedNotes).map((n) =>
    n.id === noteId ? { ...n, upvotes: currentUpvotes + 1 } : n
  );
  writeStorage(NOTES_STORAGE_KEY, notes);
}

export async function incrementNoteDownloads(noteId: string, currentDownloads: number): Promise<void> {
  if (!firestoreUnavailable) {
    try {
      await withFirestoreTimeout(updateDoc(doc(db, 'notes', noteId), { downloads: increment(1) }));
      return;
    } catch (err) {
      handleFirestoreError(err, 'incrementNoteDownloads');
    }
  }

  const notes = readStorage<NoteItem[]>(NOTES_STORAGE_KEY, seedNotes).map((n) =>
    n.id === noteId ? { ...n, downloads: currentDownloads + 1 } : n
  );
  writeStorage(NOTES_STORAGE_KEY, notes);
}

// ============================================================================
// Chats (Firestore collection: chats/{chatId})
// ============================================================================

function formatChatForUser(chat: ChatItem, userId: string): ChatItem {
  const otherName =
    chat.buyer_id === userId
      ? chat.seller_name || chat.other_user?.name || 'Campus Seller'
      : chat.buyer_name || chat.other_user?.name || 'Campus Buyer';
  return {
    ...chat,
    other_user: { name: otherName, avatar_url: '' },
  };
}

export async function getUserChats(userId: string): Promise<ChatItem[]> {
  if (!firestoreUnavailable) {
    try {
      const q = query(collection(db, 'chats'), where('participants', 'array-contains', userId));
      const snap = await withFirestoreTimeout(getDocs(q));
      const remoteChats = snap.docs.map((d) =>
        formatChatForUser({ id: d.id, ...(d.data() as Omit<ChatItem, 'id'>) }, userId)
      );
      return remoteChats.sort(
        (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      );
    } catch (err) {
      handleFirestoreError(err, 'getUserChats');
    }
  }

  const localChats = readStorage<ChatItem[]>(CHATS_STORAGE_KEY, () => []);
  return localChats
    .filter((c) => c.buyer_id === userId || c.seller_id === userId || c.participants?.includes(userId))
    .map((c) => formatChatForUser(c, userId))
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
}

export async function startOrOpenChat(input: {
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  listingId: string;
  listingTitle: string;
}): Promise<ChatItem> {
  const existingChats = await getUserChats(input.buyerId);
  const existing = existingChats.find(
    (c) => c.listing_id === input.listingId && c.seller_id === input.sellerId
  );
  if (existing) return existing;

  const payload: Omit<ChatItem, 'id'> = {
    listing_id: input.listingId,
    listing_title: input.listingTitle,
    buyer_id: input.buyerId,
    seller_id: input.sellerId,
    buyer_name: input.buyerName,
    seller_name: input.sellerName,
    participants: [input.buyerId, input.sellerId],
    last_message: '',
    messages: [],
    updated_at: new Date().toISOString(),
  };

  if (!firestoreUnavailable) {
    try {
      const docRef = await withFirestoreTimeout(addDoc(collection(db, 'chats'), payload));
      return formatChatForUser({ id: docRef.id, ...payload }, input.buyerId);
    } catch (err) {
      handleFirestoreError(err, 'startOrOpenChat');
    }
  }

  const newChat: ChatItem = { id: generateId('chat'), ...payload };
  const allLocal = readStorage<ChatItem[]>(CHATS_STORAGE_KEY, () => []);
  writeStorage(CHATS_STORAGE_KEY, [newChat, ...allLocal]);
  return formatChatForUser(newChat, input.buyerId);
}

export async function sendChatMessage(
  chatId: string,
  senderId: string,
  text: string
): Promise<ChatMessage> {
  const message: ChatMessage = {
    sender_id: senderId,
    text: text.trim(),
    created_at: new Date().toISOString(),
  };

  if (!firestoreUnavailable) {
    try {
      await withFirestoreTimeout(
        updateDoc(doc(db, 'chats', chatId), {
          messages: arrayUnion(message),
          last_message: message.text,
          updated_at: message.created_at,
        })
      );
      return message;
    } catch (err) {
      handleFirestoreError(err, 'sendChatMessage');
    }
  }

  const allLocal = readStorage<ChatItem[]>(CHATS_STORAGE_KEY, () => []);
  const updated = allLocal.map((c) =>
    c.id === chatId
      ? {
          ...c,
          messages: [...(c.messages || []), message],
          last_message: message.text,
          updated_at: message.created_at,
        }
      : c
  );
  writeStorage(CHATS_STORAGE_KEY, updated);
  return message;
}
