import {
  get,
  increment,
  limitToLast,
  onValue,
  orderByChild,
  push,
  query,
  ref,
  remove,
  set,
  update,
  type Unsubscribe,
} from 'firebase/database';
import { rtdb, isFirebaseConfigured } from './firebase';
import {
  deriveChatAesKey,
  encryptMessage,
  ensureUserE2EEKeys,
  sha256Hex,
  type EncryptedKeyBackup,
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

export interface ChatReceipt {
  delivered_at?: string;
  read_at?: string;
}

export interface ChatMeta {
  receipts?: Record<string, ChatReceipt>;
  blocked_by?: Record<string, boolean>;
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
  unread_count?: number;
  updated_at: string;
}

const PROFILE_CACHE_TTL_MS = 5 * 60 * 1000;
const LISTINGS_CACHE_TTL_MS = 30 * 1000;
const PROFILE_SYNC_HASH_PREFIX = 'unimart_rtdb_profile_sync_v1_';

const profileCache = new Map<string, { data: Profile | null; fetchedAt: number }>();
const deliveredMarkerCache = new Map<string, string>();
const readMarkerCache = new Map<string, string>();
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

  if (
    code === 'PERMISSION_DENIED' ||
    msg.toLowerCase().includes('permission_denied') ||
    msg.toLowerCase().includes('permission denied')
  ) {
    return new Error(
      'Realtime Database rules denied access. Paste the rules from database.rules.json into Firebase Console → Realtime Database → Rules and click Publish.'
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
// Profiles (RTDB: /profiles/$uid)
// Optimized: skips redundant writes via local SHA-256 sync hash + 5m read cache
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
  e2ee_key_backup?: EncryptedKeyBackup;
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
    ...(input.e2ee_key_backup ? { e2ee_key_backup: input.e2ee_key_backup } : {}),
  };

  const syncHash = await sha256Hex(JSON.stringify(syncPayload));
  const hashKey = `${PROFILE_SYNC_HASH_PREFIX}${input.id}`;
  try {
    if (window.localStorage.getItem(hashKey) === syncHash) {
      return;
    }
  } catch {
    // Proceed if localStorage unavailable
  }

  await update(ref(rtdb, `profiles/${input.id}`), {
    ...syncPayload,
    role: 'student',
    trust_score: 5.0,
    updated_at: new Date().toISOString(),
  });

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

  try {
    const snap = await get(ref(rtdb, `profiles/${userId}`));
    if (!snap.exists()) {
      profileCache.set(userId, { data: null, fetchedAt: Date.now() });
      return null;
    }
    const raw = snap.val() as Profile & { saved_listings?: Record<string, boolean> };
    const profile: Profile = {
      ...raw,
      id: userId,
      saved_listing_ids: raw.saved_listings ? Object.keys(raw.saved_listings) : [],
    };
    profileCache.set(userId, { data: profile, fetchedAt: Date.now() });
    return profile;
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}

// ============================================================================
// Listings (RTDB: /listings/$listingId)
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
        ref(rtdb, 'listings'),
        orderByChild('created_at'),
        limitToLast(pageSize)
      );
      const snap = await get(q);
      const list: Listing[] = [];
      snap.forEach((child) => {
        if (child.key) {
          list.push({ id: child.key, ...(child.val() as Omit<Listing, 'id'>) });
        }
      });
      items = list.sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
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
    const term = filters.search.toLowerCase();
    filtered = filtered.filter(
      (item) =>
        item.title.toLowerCase().includes(term) ||
        item.description.toLowerCase().includes(term) ||
        (item.course_code || '').toLowerCase().includes(term)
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
    const snap = await get(ref(rtdb, `listings/${id}`));
    if (!snap.exists()) return null;
    return { id, ...(snap.val() as Omit<Listing, 'id'>) };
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
    const newRef = push(ref(rtdb, 'listings'));
    if (!newRef.key) throw new Error('Failed to generate listing key.');
    await set(newRef, basePayload);
    invalidateListingsCache();
    return { id: newRef.key, ...basePayload };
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
    const targetRef = ref(rtdb, `listings/${listingId}`);
    const snap = await get(targetRef);
    if (!snap.exists()) return;
    if (snap.val()?.user_id !== userId) {
      throw new Error('Only the product lister can delete this listing.');
    }
    await remove(targetRef);
    invalidateListingsCache();
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}

// ============================================================================
// Saved Wishlist (RTDB: /profiles/$uid/saved_listings/$listingId)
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
    await set(
      ref(rtdb, `profiles/${userId}/saved_listings/${listingId}`),
      currentlySaved ? null : true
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
// Academic Notes (RTDB: /notes/$noteId)
// ============================================================================

export async function getNotesList(search?: string): Promise<NoteItem[]> {
  assertFirebaseReady();
  try {
    const q = query(ref(rtdb, 'notes'), orderByChild('upvotes'), limitToLast(30));
    const snap = await get(q);
    let items: NoteItem[] = [];
    snap.forEach((child) => {
      if (child.key) {
        items.push({ id: child.key, ...(child.val() as Omit<NoteItem, 'id'>) });
      }
    });
    items.sort((a, b) => b.upvotes - a.upvotes);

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
    const newRef = push(ref(rtdb, 'notes'));
    if (!newRef.key) throw new Error('Failed to generate note key.');
    await set(newRef, payload);
    return { id: newRef.key, ...payload };
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}

export async function upvoteNoteItem(noteId: string, _currentUpvotes: number): Promise<void> {
  assertFirebaseReady();
  await update(ref(rtdb, `notes/${noteId}`), { upvotes: increment(1) });
}

export async function incrementNoteDownloads(noteId: string, _currentDownloads: number): Promise<void> {
  assertFirebaseReady();
  await update(ref(rtdb, `notes/${noteId}`), { downloads: increment(1) });
}

// ============================================================================
// Lost & Found (RTDB: /lost_and_found/$itemId)
// ============================================================================

export type LostFoundKind = 'lost' | 'found';

export interface LostFoundItem {
  id: string;
  user_id: string;
  reporter_name: string;
  kind: LostFoundKind;
  title: string;
  description: string;
  location: string;
  status: 'open' | 'resolved';
  created_at: string;
}

export async function getLostAndFoundItems(filters?: {
  kind?: 'all' | LostFoundKind;
  search?: string;
}): Promise<LostFoundItem[]> {
  assertFirebaseReady();
  try {
    const q = query(ref(rtdb, 'lost_and_found'), orderByChild('created_at'), limitToLast(40));
    const snap = await get(q);
    let items: LostFoundItem[] = [];
    snap.forEach((child) => {
      if (child.key) {
        items.push({ id: child.key, ...(child.val() as Omit<LostFoundItem, 'id'>) });
      }
    });
    items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    if (filters?.kind && filters.kind !== 'all') {
      items = items.filter((item) => item.kind === filters.kind);
    }
    if (filters?.search?.trim()) {
      const term = filters.search.trim().toLowerCase();
      items = items.filter(
        (item) =>
          item.title.toLowerCase().includes(term) ||
          item.description.toLowerCase().includes(term) ||
          item.location.toLowerCase().includes(term)
      );
    }
    return items;
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}

export async function createLostFoundItem(input: {
  user_id: string;
  reporter_name: string;
  kind: LostFoundKind;
  title: string;
  description: string;
  location: string;
}): Promise<LostFoundItem> {
  assertFirebaseReady();
  const payload: Omit<LostFoundItem, 'id'> = {
    user_id: input.user_id,
    reporter_name: input.reporter_name || 'Campus Student',
    kind: input.kind,
    title: input.title.trim(),
    description: input.description.trim(),
    location: input.location.trim(),
    status: 'open',
    created_at: new Date().toISOString(),
  };

  try {
    const newRef = push(ref(rtdb, 'lost_and_found'));
    if (!newRef.key) throw new Error('Failed to generate Lost & Found key.');
    await set(newRef, payload);
    return { id: newRef.key, ...payload };
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}

export async function toggleLostFoundResolved(
  itemId: string,
  userId: string,
  nextStatus: 'open' | 'resolved'
): Promise<void> {
  assertFirebaseReady();
  try {
    const targetRef = ref(rtdb, `lost_and_found/${itemId}`);
    const snap = await get(targetRef);
    if (!snap.exists()) return;
    if (snap.val()?.user_id !== userId) {
      throw new Error('Only the reporter can update this item status.');
    }
    await update(targetRef, { status: nextStatus });
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}

export async function deleteLostFoundItem(itemId: string, userId: string): Promise<void> {
  assertFirebaseReady();
  try {
    const targetRef = ref(rtdb, `lost_and_found/${itemId}`);
    const snap = await get(targetRef);
    if (!snap.exists()) return;
    if (snap.val()?.user_id !== userId) {
      throw new Error('Only the reporter can delete this post.');
    }
    await remove(targetRef);
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}

// ============================================================================
// Real-Time E2E Encrypted Chats (RTDB)
// Optimizations:
// 1. Separated paths (/user_chats, /chat_meta, /chat_messages) so listing chats
//    never downloads full message history (only inbox summaries).
// 2. Deterministic chatId = sorted(buyerId, sellerId)__listingId (O(1) lookup).
// 3. limitToLast(40) real-time subscription on /chat_messages/$chatId.
// 4. Atomic multi-path update() writes message + both users' inbox previews in 1 round-trip.
// 5. ECDH P-256 + SHA-256 key derivation & integrity hash + AES-256-GCM encryption.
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

  const blocked = await getBlockedStatus(input.buyerId, input.sellerId);
  if (blocked.blockedByMe) {
    throw new Error('You blocked this user. Unblock them in Messages to chat.');
  }
  if (blocked.blockedByPeer) {
    throw new Error('Unable to message this seller.');
  }

  const chatId = buildDeterministicChatId(input.buyerId, input.sellerId, input.listingId);

  try {
    const existingSnap = await get(ref(rtdb, `user_chats/${input.buyerId}/${chatId}`));
    if (existingSnap.exists()) {
      return formatChatForUser(
        { id: chatId, ...(existingSnap.val() as Omit<ChatItem, 'id'>) },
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

    const now = new Date().toISOString();

    // 1. Write chat_meta first so security rules verify participants on multi-path update
    await set(ref(rtdb, `chat_meta/${chatId}`), {
      buyer_id: input.buyerId,
      seller_id: input.sellerId,
      participants: {
        [input.buyerId]: true,
        [input.sellerId]: true,
      },
      participant_keys: participantKeys,
      created_at: now,
    });

    const inboxSummary: Omit<ChatItem, 'id'> = {
      listing_id: input.listingId,
      listing_title: input.listingTitle,
      buyer_id: input.buyerId,
      seller_id: input.sellerId,
      buyer_name: input.buyerName,
      seller_name: input.sellerName,
      participants: [input.buyerId, input.sellerId],
      participant_keys: participantKeys,
      updated_at: now,
    };

    // 2. Write both participants' inbox summaries in one atomic update
    await update(ref(rtdb), {
      [`user_chats/${input.buyerId}/${chatId}`]: inboxSummary,
      [`user_chats/${input.sellerId}/${chatId}`]: inboxSummary,
    });

    return formatChatForUser({ id: chatId, ...inboxSummary }, input.buyerId);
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
    ref(rtdb, `user_chats/${userId}`),
    orderByChild('updated_at'),
    limitToLast(30)
  );

  return onValue(
    q,
    (snap) => {
      const list: ChatItem[] = [];
      snap.forEach((child) => {
        if (child.key) {
          list.push(
            formatChatForUser({ id: child.key, ...(child.val() as Omit<ChatItem, 'id'>) }, userId)
          );
        }
      });
      list.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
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
    ref(rtdb, `chat_messages/${chatId}`),
    orderByChild('created_at'),
    limitToLast(pageLimit)
  );

  return onValue(
    q,
    (snap) => {
      const msgs: EncryptedChatMessage[] = [];
      snap.forEach((child) => {
        if (child.key) {
          msgs.push({
            id: child.key,
            ...(child.val() as Omit<EncryptedChatMessage, 'id'>),
          });
        }
      });
      msgs.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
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
    const keyInfo = {
      publicJwk: peerProfile.e2ee_public_key,
      fingerprint: peerProfile.e2ee_key_fingerprint,
    };
    void update(ref(rtdb), {
      [`user_chats/${myUid}/${chat.id}/participant_keys/${peerId}`]: keyInfo,
      [`chat_meta/${chat.id}/participant_keys/${peerId}`]: keyInfo,
    }).catch(() => {});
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

  const receiverId = chat.buyer_id === senderId ? chat.seller_id : chat.buyer_id;
  const blockedStatus = await getBlockedStatus(senderId, receiverId, chat.id);
  if (blockedStatus.blockedByMe) {
    throw new Error('You blocked this contact. Unblock them to send messages.');
  }
  if (blockedStatus.blockedByPeer) {
    throw new Error('Message cannot be delivered because this user blocked you.');
  }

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

  const msgRef = push(ref(rtdb, `chat_messages/${chat.id}`));
  if (!msgRef.key) {
    throw new Error('Failed to generate encrypted message key.');
  }

  const msgPayload = {
    sender_id: senderId,
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    sha256: encrypted.sha256,
    e2ee_v: encrypted.e2ee_v,
    created_at: createdAt,
  };

  const myKeyInfo = {
    publicJwk: myIdentity.publicJwk,
    fingerprint: myIdentity.fingerprint,
  };

  // Atomic multi-path RTDB write: message + both participants' previews + unread badge in 1 round-trip
  const updates: Record<string, unknown> = {
    [`chat_messages/${chat.id}/${msgRef.key}`]: msgPayload,
    [`user_chats/${senderId}/${chat.id}/last_message_ct`]: encrypted.ciphertext,
    [`user_chats/${senderId}/${chat.id}/last_message_iv`]: encrypted.iv,
    [`user_chats/${senderId}/${chat.id}/last_message_sha256`]: encrypted.sha256,
    [`user_chats/${senderId}/${chat.id}/last_message_sender`]: senderId,
    [`user_chats/${senderId}/${chat.id}/updated_at`]: createdAt,
    [`user_chats/${senderId}/${chat.id}/unread_count`]: 0,
    [`user_chats/${senderId}/${chat.id}/participant_keys/${senderId}`]: myKeyInfo,
    [`user_chats/${receiverId}/${chat.id}/last_message_ct`]: encrypted.ciphertext,
    [`user_chats/${receiverId}/${chat.id}/last_message_iv`]: encrypted.iv,
    [`user_chats/${receiverId}/${chat.id}/last_message_sha256`]: encrypted.sha256,
    [`user_chats/${receiverId}/${chat.id}/last_message_sender`]: senderId,
    [`user_chats/${receiverId}/${chat.id}/updated_at`]: createdAt,
    [`user_chats/${receiverId}/${chat.id}/unread_count`]: increment(1),
    [`user_chats/${receiverId}/${chat.id}/participant_keys/${senderId}`]: myKeyInfo,
    [`chat_meta/${chat.id}/receipts/${senderId}/delivered_at`]: createdAt,
    [`chat_meta/${chat.id}/receipts/${senderId}/read_at`]: createdAt,
  };

  try {
    await update(ref(rtdb), updates);
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}

export function subscribeToChatMeta(
  chatId: string,
  onMeta: (meta: ChatMeta) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onValue(
    ref(rtdb, `chat_meta/${chatId}`),
    (snap) => {
      const val = snap.val() as ChatMeta | null;
      onMeta(val || {});
    },
    (err) => {
      onError(formatFirebaseStoreError(err));
    }
  );
}

export async function markChatDelivered(chat: ChatItem, myUid: string): Promise<void> {
  if (!chat.last_message_sender || chat.last_message_sender === myUid) return;
  const markerKey = `${chat.id}:${myUid}`;
  if (deliveredMarkerCache.get(markerKey) === chat.updated_at) return;
  deliveredMarkerCache.set(markerKey, chat.updated_at);

  const now = new Date().toISOString();
  try {
    await update(ref(rtdb, `chat_meta/${chat.id}/receipts/${myUid}`), {
      delivered_at: now,
    });
  } catch {
    // Non-blocking delivery receipt
  }
}

export async function markChatRead(chat: ChatItem, myUid: string): Promise<void> {
  const markerKey = `${chat.id}:${myUid}`;
  const hasUnread = (chat.unread_count || 0) > 0;
  const needsReceipt = chat.last_message_sender && chat.last_message_sender !== myUid;
  if (!hasUnread && (!needsReceipt || readMarkerCache.get(markerKey) === chat.updated_at)) {
    return;
  }
  readMarkerCache.set(markerKey, chat.updated_at);

  const now = new Date().toISOString();
  try {
    await update(ref(rtdb), {
      [`chat_meta/${chat.id}/receipts/${myUid}/delivered_at`]: now,
      [`chat_meta/${chat.id}/receipts/${myUid}/read_at`]: now,
      [`user_chats/${myUid}/${chat.id}/unread_count`]: 0,
    });
  } catch {
    // Non-blocking read receipt
  }
}

export async function getBlockedStatus(
  myUid: string,
  peerId: string,
  chatId?: string
): Promise<{ blockedByMe: boolean; blockedByPeer: boolean }> {
  try {
    const reads = [
      get(ref(rtdb, `blocked_users/${myUid}/${peerId}`)),
      get(ref(rtdb, `blocked_users/${peerId}/${myUid}`)),
      ...(chatId ? [get(ref(rtdb, `chat_meta/${chatId}/blocked_by`))] : []),
    ];
    const [byMeSnap, byPeerSnap, metaBlockedSnap] = await Promise.all(reads);
    const metaBlocked = (metaBlockedSnap?.exists() ? metaBlockedSnap.val() : {}) as Record<string, boolean>;
    return {
      blockedByMe: Boolean((byMeSnap.exists() && byMeSnap.val()) || metaBlocked[myUid]),
      blockedByPeer: Boolean((byPeerSnap.exists() && byPeerSnap.val()) || metaBlocked[peerId]),
    };
  } catch {
    return { blockedByMe: false, blockedByPeer: false };
  }
}

export function subscribeToBlockedStatus(
  myUid: string,
  peerId: string,
  onStatus: (status: { blockedByMe: boolean; blockedByPeer: boolean }) => void
): Unsubscribe {
  let byMe = false;
  let byPeer = false;

  const unsubMe = onValue(
    ref(rtdb, `blocked_users/${myUid}/${peerId}`),
    (snap) => {
      byMe = Boolean(snap.exists() && snap.val());
      onStatus({ blockedByMe: byMe, blockedByPeer: byPeer });
    },
    () => {}
  );

  const unsubPeer = onValue(
    ref(rtdb, `blocked_users/${peerId}/${myUid}`),
    (snap) => {
      byPeer = Boolean(snap.exists() && snap.val());
      onStatus({ blockedByMe: byMe, blockedByPeer: byPeer });
    },
    () => {}
  );

  return () => {
    unsubMe();
    unsubPeer();
  };
}

export async function blockChatUser(
  myUid: string,
  peerId: string,
  chatId?: string
): Promise<void> {
  assertFirebaseReady();
  try {
    await set(ref(rtdb, `blocked_users/${myUid}/${peerId}`), true);
    if (chatId) {
      await set(ref(rtdb, `chat_meta/${chatId}/blocked_by/${myUid}`), true).catch(() => {});
    }
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}

export async function unblockChatUser(
  myUid: string,
  peerId: string,
  chatId?: string
): Promise<void> {
  assertFirebaseReady();
  try {
    await set(ref(rtdb, `blocked_users/${myUid}/${peerId}`), null);
    if (chatId) {
      await set(ref(rtdb, `chat_meta/${chatId}/blocked_by/${myUid}`), null).catch(() => {});
    }
  } catch (err) {
    throw formatFirebaseStoreError(err);
  }
}
