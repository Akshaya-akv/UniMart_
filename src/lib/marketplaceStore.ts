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
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './firebase';
import {
  deriveChatAesKey,
  encryptMessage,
  ensureUserE2EEKeys,
  sha256Hex,
} from './e2ee';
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

export interface EncryptedChatMessage {
  id: string;
  sender_id: string;
  ciphertext: string;
  iv: string;
  sha256: string;
  e2ee_v: 1;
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
  participants: string[];
  participant_keys?: Record<string, { publicJwk: JsonWebKey; fingerprint: string }>;
  other_user?: { id: string; name: string; avatar_url: string };
  last_message_ct?: string;
  last_message_iv?: string;
  last_message_sha256?: string;
  last_message_sender?: string;
  updated_at: string;
}

const PROFILE_CACHE_TTL_MS = 5 * 60 * 1000;
const LISTINGS_CACHE_TTL_MS = 30 * 1000;
const PROFILE_SYNC_HASH_PREFIX = 'unimart_profile_sync_hash_v1_';

const profileCache = new Map<string, { data: Profile | null; fetchedAt: number }>();
let listingsCache: { data: Listing[]; fetchedAt: number } | null = null;

function formatFirebaseStoreError(err: unknown): Error {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message)
      : String(err || 'Database error');

  if (code === 'permission-denied' || msg.includes('PERMISSION_DENIED')) {
    return new Error(
      'Firebase Cloud Firestore is not enabled or rules deny access. Enable Cloud Firestore on project "unimart-503ac" and publish firestore.rules.'
    );
  }
  return new Error(msg);
}

function assertFirebaseReady(): void {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase configuration is missing in environment variables.');
  }
}

export function invalidateListingsCache(): void {
  listingsCache = null;
}

// ============================================================================
// Profiles (Firestore collection: profiles/{uid})
// Optimized: skips redundant writes via local sync hash + caches reads for 5m
// ============================================================================

export async function upsertUserProfile(input: {
  id: string;
  name: string;
  email: string | null;
  college_verified: boolean;
  department?: string;
  semester?: string;
  e2ee_public_key?: JsonWebKey;
  e2ee_key_fingerprint?: string;
}): Promise<void> {
  assertFirebaseReady();

  const syncPayload = {
    id: input.id,
    name: input.name || 'Campus Student',
    email: input.email || '',
    college_verified: input.college_verified,
    department: input.department || 'Amrita Campus',
    semester: input.semester || 'Verified Student',
    ...(input.e2ee_public_key ? { e2ee_public_key: input.e2ee_public_key } : {}),
    ...(input.e2ee_key_fingerprint ? { e2ee_key_fingerprint: input.e2ee_key_fingerprint } : {}),
  };

  // Avoid a Firestore write on every page refresh if nothing changed
  const syncHash = await sha256Hex(JSON.stringify(syncPayload));
  const hashKey = `${PROFILE_SYNC_HASH_PREFIX}${input.id}`;
  try {
    if (window.localStorage.getItem(hashKey) === syncHash) {
      return;
    }
  } catch {
    // Proceed to sync if storage is unavailable
  }

  await setDoc(
    doc(db, 'profiles', input.id),
    {
      ...syncPayload,
      role: 'student',
      trust_score: 5.0,
      updated_at: new Date().toISOString(),
    },
    { merge: true }
  );

  profileCache.delete(input.id);
  try {
    window.localStorage.setItem(hashKey, syncHash);
  } catch {
    // Ignore storage quota errors
  }
}

export async function getProfileById(userId: string, forceRefresh = false): Promise<Profile | null> {
  assertFirebaseReady();

  const cached = profileCache.get(userId);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < PROFILE_CACHE_TTL_MS) {
    return cached.data;
  }

  const snap = await getDoc(doc(db, 'profiles', userId));
  const data = snap.exists() ? ({ id: snap.id, ...snap.data() } as Profile) : null;
  profileCache.set(userId, { data, fetchedAt: Date.now() });
  return data;
}

// ============================================================================
// Listings (Firestore collection: listings/{listingId})
// Strictly real user-posted products — zero mocked/mimicked listings.
// ============================================================================

export async function getActiveListings(filters?: {
  category?: string;
  search?: string;
  type?: string;
  userId?: string;
  pageSize?: number;
}): Promise<Listing[]> {
  assertFirebaseReady();
  const pageSize = filters?.pageSize ?? 24;

  let items: Listing[];
  if (
    listingsCache &&
    Date.now() - listingsCache.fetchedAt < LISTINGS_CACHE_TTL_MS &&
    pageSize <= 24
  ) {
    items = listingsCache.data;
  } else {
    try {
      const q = query(
        collection(db, 'listings'),
        orderBy('created_at', 'desc'),
        limit(pageSize)
      );
      const snap = await getDocs(q);
      items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Listing, 'id'>),
      }));
      if (pageSize <= 24) {
        listingsCache = { data: items, fetchedAt: Date.now() };
      }
    } catch (err) {
      throw formatFirebaseStoreError(err);
    }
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

  return filtered;
}

export async function getListingById(id: string): Promise<Listing | null> {
  assertFirebaseReady();

  const cachedHit = listingsCache?.data.find((item) => item.id === id);
  if (cachedHit) return cachedHit;

  try {
    const snap = await getDoc(doc(db, 'listings', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Listing, 'id'>) };
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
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
  assertFirebaseReady();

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

  try {
    const docRef = await addDoc(collection(db, 'listings'), basePayload);
    const created: Listing = { id: docRef.id, ...basePayload };
    invalidateListingsCache();
    return created;
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}

export async function deleteListingItem(listingId: string, userId: string): Promise<void> {
  assertFirebaseReady();
  if (!userId) {
    throw new Error('You must be signed in to delete a listing.');
  }

  try {
    const ref = doc(db, 'listings', listingId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    if (snap.data()?.user_id !== userId) {
      throw new Error('Only the product lister can delete this listing.');
    }
    await deleteDoc(ref);
    invalidateListingsCache();
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}

// ============================================================================
// Saved Wishlist (stored on profiles/{uid}.saved_listing_ids)
// ============================================================================

export function isListingSavedLocally(userId: string, listingId: string): boolean {
  const cached = profileCache.get(userId)?.data;
  return Boolean(cached?.saved_listing_ids?.includes(listingId));
}

export async function toggleSavedListing(userId: string, listingId: string): Promise<boolean> {
  assertFirebaseReady();
  const profile = await getProfileById(userId);
  const currentlySaved = Boolean(profile?.saved_listing_ids?.includes(listingId));

  try {
    await setDoc(
      doc(db, 'profiles', userId),
      {
        saved_listing_ids: currentlySaved ? arrayRemove(listingId) : arrayUnion(listingId),
      },
      { merge: true }
    );
    profileCache.delete(userId);
    return !currentlySaved;
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}

export async function getSavedListings(userId: string): Promise<Listing[]> {
  assertFirebaseReady();
  const profile = await getProfileById(userId, true);
  const savedIds = profile?.saved_listing_ids || [];
  if (savedIds.length === 0) return [];

  const allListings = await getActiveListings();
  return allListings.filter((item) => savedIds.includes(item.id));
}

// ============================================================================
// Academic Notes (Firestore collection: notes/{noteId})
// ============================================================================

export async function getNotesList(search?: string): Promise<NoteItem[]> {
  assertFirebaseReady();
  try {
    const q = query(collection(db, 'notes'), orderBy('upvotes', 'desc'), limit(30));
    const snap = await getDocs(q);
    let items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<NoteItem, 'id'>),
    }));

    if (search) {
      const term = search.toLowerCase();
      items = items.filter(
        (n) =>
          n.title.toLowerCase().includes(term) ||
          n.course_code.toLowerCase().includes(term) ||
          n.description.toLowerCase().includes(term)
      );
    }

    return items;
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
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
  assertFirebaseReady();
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

  try {
    const docRef = await addDoc(collection(db, 'notes'), payload);
    return { id: docRef.id, ...payload };
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}

export async function upvoteNoteItem(noteId: string, _currentUpvotes: number): Promise<void> {
  assertFirebaseReady();
  await updateDoc(doc(db, 'notes', noteId), { upvotes: increment(1) });
}

export async function incrementNoteDownloads(noteId: string, _currentDownloads: number): Promise<void> {
  assertFirebaseReady();
  await updateDoc(doc(db, 'notes', noteId), { downloads: increment(1) });
}

// ============================================================================
// Real-Time E2E Encrypted Chats (Firestore: chats/{chatId}/messages/{msgId})
// Optimizations:
// 1. Deterministic chatId = sorted(buyerId, sellerId) + listingId (O(1) lookup)
// 2. Subcollection messages with limit(40) + delta onSnapshot listeners
// 3. writeBatch atomic writes (message doc + parent chat summary in 1 batch)
// 4. ECDH P-256 + SHA-256 derived AES-256-GCM encryption
// ============================================================================

export function buildDeterministicChatId(
  userA: string,
  userB: string,
  listingId: string
): string {
  const [first, second] = [userA, userB].sort();
  return `${first}_${second}__${listingId}`;
}

function formatChatForUser(chat: ChatItem, userId: string): ChatItem {
  const isBuyer = chat.buyer_id === userId;
  const otherId = isBuyer ? chat.seller_id : chat.buyer_id;
  const otherName = isBuyer
    ? chat.seller_name || 'Campus Seller'
    : chat.buyer_name || 'Campus Buyer';

  return {
    ...chat,
    other_user: { id: otherId, name: otherName, avatar_url: '' },
  };
}

export async function startOrOpenChat(input: {
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  listingId: string;
  listingTitle: string;
}): Promise<ChatItem> {
  assertFirebaseReady();

  if (input.buyerId === input.sellerId) {
    throw new Error('You cannot message yourself on your own listing.');
  }

  const chatId = buildDeterministicChatId(input.buyerId, input.sellerId, input.listingId);
  const chatRef = doc(db, 'chats', chatId);

  try {
    const existingSnap = await getDoc(chatRef);
    if (existingSnap.exists()) {
      return formatChatForUser(
        { id: existingSnap.id, ...(existingSnap.data() as Omit<ChatItem, 'id'>) },
        input.buyerId
      );
    }

    const [myIdentity, sellerProfile] = await Promise.all([
      ensureUserE2EEKeys(input.buyerId),
      getProfileById(input.sellerId),
    ]);

    const participantKeys: Record<string, { publicJwk: JsonWebKey; fingerprint: string }> = {
      [input.buyerId]: {
        publicJwk: myIdentity.publicJwk,
        fingerprint: myIdentity.fingerprint,
      },
    };

    if (sellerProfile?.e2ee_public_key && sellerProfile?.e2ee_key_fingerprint) {
      participantKeys[input.sellerId] = {
        publicJwk: sellerProfile.e2ee_public_key,
        fingerprint: sellerProfile.e2ee_key_fingerprint,
      };
    }

    const payload: Omit<ChatItem, 'id'> = {
      listing_id: input.listingId,
      listing_title: input.listingTitle,
      buyer_id: input.buyerId,
      seller_id: input.sellerId,
      buyer_name: input.buyerName,
      seller_name: input.sellerName,
      participants: [input.buyerId, input.sellerId],
      participant_keys: participantKeys,
      updated_at: new Date().toISOString(),
    };

    await setDoc(chatRef, payload);
    return formatChatForUser({ id: chatId, ...payload }, input.buyerId);
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}

export function subscribeToUserChats(
  userId: string,
  onChats: (chats: ChatItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'chats'),
    where('participants', 'array-contains', userId),
    limit(30)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => formatChatForUser({ id: d.id, ...(d.data() as Omit<ChatItem, 'id'>) }, userId))
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
      onChats(list);
    },
    (err) => {
      onError(formatFirebaseStoreError(err));
    }
  );
}

export function subscribeToChatMessages(
  chatId: string,
  pageLimit: number,
  onMessages: (messages: EncryptedChatMessage[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'chats', chatId, 'messages'),
    orderBy('created_at', 'desc'),
    limit(pageLimit)
  );

  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<EncryptedChatMessage, 'id'>),
        }))
        .reverse();
      onMessages(msgs);
    },
    (err) => {
      onError(formatFirebaseStoreError(err));
    }
  );
}

export async function resolvePeerPublicKey(
  chat: ChatItem,
  myUid: string
): Promise<{ publicJwk: JsonWebKey; fingerprint: string } | null> {
  const peerId = chat.buyer_id === myUid ? chat.seller_id : chat.buyer_id;

  const embedded = chat.participant_keys?.[peerId];
  if (embedded?.publicJwk) {
    return embedded;
  }

  const peerProfile = await getProfileById(peerId, true);
  if (peerProfile?.e2ee_public_key && peerProfile?.e2ee_key_fingerprint) {
    // Cache peer's public key onto the chat doc so future opens avoid extra profile reads
    const keyInfo = {
      publicJwk: peerProfile.e2ee_public_key,
      fingerprint: peerProfile.e2ee_key_fingerprint,
    };
    void updateDoc(doc(db, 'chats', chat.id), {
      [`participant_keys.${peerId}`]: keyInfo,
    }).catch(() => { });
    return keyInfo;
  }

  return null;
}

export async function sendEncryptedChatMessage(
  chat: ChatItem,
  senderId: string,
  plaintext: string
): Promise<void> {
  assertFirebaseReady();

  const cleanText = plaintext.trim();
  if (!cleanText) return;

  const peerKey = await resolvePeerPublicKey(chat, senderId);
  if (!peerKey) {
    throw new Error(
      'Recipient has not initialized their E2EE key yet. They will activate automatically when they sign in.'
    );
  }

  const myIdentity = await ensureUserE2EEKeys(senderId);
  const aesKey = await deriveChatAesKey(senderId, peerKey.publicJwk, chat.id);
  const createdAt = new Date().toISOString();
  const encrypted = await encryptMessage(aesKey, cleanText, senderId, createdAt);

  // Atomic batched write: message doc + parent chat preview in 1 write round-trip
  const batch = writeBatch(db);
  const messageRef = doc(collection(db, 'chats', chat.id, 'messages'));
  const chatRef = doc(db, 'chats', chat.id);

  batch.set(messageRef, {
    sender_id: senderId,
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    sha256: encrypted.sha256,
    e2ee_v: encrypted.e2ee_v,
    created_at: createdAt,
  });

  batch.set(
    chatRef,
    {
      last_message_ct: encrypted.ciphertext,
      last_message_iv: encrypted.iv,
      last_message_sha256: encrypted.sha256,
      last_message_sender: senderId,
      [`participant_keys.${senderId}`]: {
        publicJwk: myIdentity.publicJwk,
        fingerprint: myIdentity.fingerprint,
      },
      updated_at: createdAt,
    },
    { merge: true }
  );

  try {
    await batch.commit();
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}
