import { supabase, isSupabaseConfigured } from './supabase';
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

const LISTINGS_STORAGE_KEY = 'unimart_listings_v1';
const NOTES_STORAGE_KEY = 'unimart_notes_v1';
const SAVED_PREFIX = 'unimart_saved_v1_';

let supabaseOffline = !isSupabaseConfigured;

function isNetworkFailure(err: unknown): boolean {
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message)
      : String(err || '');
  return (
    msg.includes('Failed to fetch') ||
    msg.includes('NetworkError') ||
    msg.includes('Load failed') ||
    msg.includes('ENOTFOUND') ||
    err instanceof TypeError
  );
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

function readLocalListings(): Listing[] {
  try {
    const raw = window.localStorage.getItem(LISTINGS_STORAGE_KEY);
    if (!raw) {
      const seeded = seedListings();
      window.localStorage.setItem(LISTINGS_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : seedListings();
  } catch {
    return seedListings();
  }
}

function writeLocalListings(items: Listing[]): void {
  try {
    window.localStorage.setItem(LISTINGS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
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

function readLocalNotes(): NoteItem[] {
  try {
    const raw = window.localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) {
      const seeded = seedNotes();
      window.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : seedNotes();
  } catch {
    return seedNotes();
  }
}

function writeLocalNotes(items: NoteItem[]): void {
  try {
    window.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export async function getActiveListings(filters?: {
  category?: string;
  search?: string;
  type?: string;
  userId?: string;
}): Promise<Listing[]> {
  if (!supabaseOffline) {
    try {
      let query = supabase
        .from('listings')
        .select('*, profiles(name, college_verified)')
        .eq('status', 'active')
        .order('created_at', { ascending: false });

      if (filters?.category && filters.category !== 'All') {
        query = query.eq('category_id', filters.category);
      }
      if (filters?.type && ['sell', 'lend', 'free'].includes(filters.type)) {
        query = query.eq('type', filters.type);
      }
      if (filters?.search) {
        query = query.ilike('title', `%${filters.search}%`);
      }
      if (filters?.userId) {
        query = query.eq('user_id', filters.userId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data as Listing[]) || [];
    } catch (err) {
      if (isNetworkFailure(err)) supabaseOffline = true;
      console.warn('Using local marketplace store for listings:', err);
    }
  }

  let items = readLocalListings().filter((item) => item.status === 'active');

  if (filters?.category && filters.category !== 'All') {
    items = items.filter((item) => item.category_id === filters.category);
  }
  if (filters?.type && ['sell', 'lend', 'free'].includes(filters.type)) {
    items = items.filter((item) => item.type === filters.type);
  }
  if (filters?.search) {
    const q = filters.search.toLowerCase();
    items = items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.course_code || '').toLowerCase().includes(q)
    );
  }
  if (filters?.userId) {
    items = items.filter((item) => item.user_id === filters.userId);
  }

  return items.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function getListingById(id: string): Promise<Listing | null> {
  if (!supabaseOffline) {
    try {
      const { data, error } = await supabase
        .from('listings')
        .select('*, profiles(name, college_verified, department, semester)')
        .eq('id', id)
        .single();

      if (error) throw error;
      return data as Listing;
    } catch (err) {
      if (isNetworkFailure(err)) supabaseOffline = true;
    }
  }

  const local = readLocalListings();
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

  if (!supabaseOffline) {
    try {
      const { data, error } = await supabase
        .from('listings')
        .insert([
          {
            user_id: input.user_id,
            title: input.title,
            description: input.description,
            type: input.type,
            category_id: input.category_id,
            price: input.type === 'free' ? 0 : Number(input.price) || 0,
            condition: input.condition,
            course_code: input.course_code || '',
            image_url: cleanImage,
            status: 'active',
          },
        ])
        .select('*, profiles(name, college_verified)')
        .single();

      if (error) throw error;
      if (data) return data as Listing;
    } catch (err) {
      if (isNetworkFailure(err)) supabaseOffline = true;
      console.warn('Saving listing to local marketplace store:', err);
    }
  }

  const newListing: Listing = {
    id:
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `listing-${Date.now()}`,
    user_id: input.user_id,
    title: input.title.trim(),
    description: input.description.trim(),
    type: input.type,
    category_id: input.category_id,
    price: input.type === 'free' ? 0 : Number(input.price) || 0,
    condition: input.condition,
    department: 'Amrita Campus',
    semester: 'Current',
    course_code: input.course_code?.trim() || undefined,
    image_url: cleanImage,
    status: 'active',
    created_at: new Date().toISOString(),
    profiles: {
      name: input.sellerName || 'Campus Student',
      college_verified: true,
    },
  };

  const existing = readLocalListings();
  writeLocalListings([newListing, ...existing]);
  return newListing;
}

function getLocalSavedIds(userId: string): string[] {
  try {
    const raw = window.localStorage.getItem(`${SAVED_PREFIX}${userId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function isListingSavedLocally(userId: string, listingId: string): boolean {
  return getLocalSavedIds(userId).includes(listingId);
}

export async function toggleSavedListing(userId: string, listingId: string): Promise<boolean> {
  const current = getLocalSavedIds(userId);
  const exists = current.includes(listingId);
  const next = exists ? current.filter((id) => id !== listingId) : [listingId, ...current];

  try {
    window.localStorage.setItem(`${SAVED_PREFIX}${userId}`, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }

  if (!supabaseOffline) {
    try {
      if (exists) {
        await supabase
          .from('saved_listings')
          .delete()
          .eq('user_id', userId)
          .eq('listing_id', listingId);
      } else {
        await supabase
          .from('saved_listings')
          .insert([{ user_id: userId, listing_id: listingId }]);
      }
    } catch (err) {
      if (isNetworkFailure(err)) supabaseOffline = true;
    }
  }

  return !exists;
}

export async function getSavedListings(userId: string): Promise<Listing[]> {
  if (!supabaseOffline) {
    try {
      const { data, error } = await supabase
        .from('saved_listings')
        .select('listing_id, listings (*, profiles(name, college_verified))')
        .eq('user_id', userId);

      if (error) throw error;
      return ((data?.map((item) => item.listings) as unknown) as Listing[]) || [];
    } catch (err) {
      if (isNetworkFailure(err)) supabaseOffline = true;
    }
  }

  const savedIds = getLocalSavedIds(userId);
  const all = readLocalListings();
  return all.filter((item) => savedIds.includes(item.id));
}

export async function getProfileById(userId: string): Promise<Profile | null> {
  if (!supabaseOffline) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) throw error;
      return data as Profile;
    } catch (err) {
      if (isNetworkFailure(err)) supabaseOffline = true;
    }
  }
  return null;
}

export async function getNotesList(search?: string): Promise<NoteItem[]> {
  if (!supabaseOffline) {
    try {
      let queryBuilder = supabase
        .from('notes')
        .select('*, profiles(name)')
        .order('upvotes', { ascending: false });

      if (search) {
        queryBuilder = queryBuilder.ilike('title', `%${search}%`);
      }

      const { data, error } = await queryBuilder;
      if (error) throw error;
      return (data as NoteItem[]) || [];
    } catch (err) {
      if (isNetworkFailure(err)) supabaseOffline = true;
    }
  }

  let items = readLocalNotes();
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
  if (!supabaseOffline) {
    try {
      const { data, error } = await supabase
        .from('notes')
        .insert([
          {
            user_id: input.user_id,
            title: input.title,
            description: input.description,
            course_code: input.course_code,
            department: input.department,
            semester: input.semester,
            file_url: input.file_url,
            file_type: input.file_type,
          },
        ])
        .select('*, profiles(name)')
        .single();

      if (error) throw error;
      if (data) return data as NoteItem;
    } catch (err) {
      if (isNetworkFailure(err)) supabaseOffline = true;
    }
  }

  const newNote: NoteItem = {
    id:
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `note-${Date.now()}`,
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
  const existing = readLocalNotes();
  writeLocalNotes([newNote, ...existing]);
  return newNote;
}

export async function upvoteNoteItem(noteId: string, currentUpvotes: number): Promise<void> {
  if (!supabaseOffline) {
    try {
      const { error } = await supabase
        .from('notes')
        .update({ upvotes: currentUpvotes + 1 })
        .eq('id', noteId);
      if (!error) return;
    } catch (err) {
      if (isNetworkFailure(err)) supabaseOffline = true;
    }
  }

  const notes = readLocalNotes().map((n) =>
    n.id === noteId ? { ...n, upvotes: currentUpvotes + 1 } : n
  );
  writeLocalNotes(notes);
}

export async function incrementNoteDownloads(noteId: string, currentDownloads: number): Promise<void> {
  if (!supabaseOffline) {
    try {
      const { error } = await supabase
        .from('notes')
        .update({ downloads: currentDownloads + 1 })
        .eq('id', noteId);
      if (!error) return;
    } catch (err) {
      if (isNetworkFailure(err)) supabaseOffline = true;
    }
  }

  const notes = readLocalNotes().map((n) =>
    n.id === noteId ? { ...n, downloads: currentDownloads + 1 } : n
  );
  writeLocalNotes(notes);
}
