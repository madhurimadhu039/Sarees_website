import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import { FirebaseError } from 'firebase/app';
import { auth, db } from '../lib/firebase';
import type { Address } from '../types';

export const USER_COLLECTION = 'users' as const;
export const ADDRESSES_SUBCOLLECTION = 'addresses' as const;

export interface UserProfileDoc {
  name?: string;
  email?: string;
  phone?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProfileServiceError {
  code: string;
  message: string;
}

function getSafeProfileErrorMessage(
  error: unknown,
  action: 'load' | 'save' | 'add-address' | 'delete-address'
): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'permission-denied':
        return 'Access denied. You can only manage your own profile and saved addresses.';
      case 'unauthenticated':
        return 'Please sign in to access your profile and saved addresses.';
      case 'invalid-argument':
        return 'Invalid profile or address details. Please check the fields and try again.';
      case 'not-found':
        return 'The requested record could not be found.';
      case 'unavailable':
        return 'Unable to reach Firebase right now. Please check your connection and try again.';
      default:
        break;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  switch (action) {
    case 'load':
      return 'Could not load your profile details right now.';
    case 'save':
      return 'Could not save your profile details right now.';
    case 'add-address':
      return 'Could not save the delivery address right now.';
    case 'delete-address':
      return 'Could not delete the delivery address right now.';
  }
}

function toServiceError(
  error: unknown,
  action: 'load' | 'save' | 'add-address' | 'delete-address'
): ProfileServiceError {
  return {
    code: error instanceof FirebaseError ? error.code : 'unknown',
    message: getSafeProfileErrorMessage(error, action),
  };
}

function assertSignedInOwner(uid: string): void {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in to manage your profile and saved addresses.');
  }
  if (!uid || currentUser.uid !== uid) {
    throw new Error('Access denied. You can only manage your own profile and saved addresses.');
  }
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (entry !== undefined) {
        cleaned[key] = stripUndefined(entry);
      }
    }
    return cleaned as T;
  }
  return value;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function normalizeUserProfile(data: DocumentData): UserProfileDoc {
  return {
    ...(typeof data.name === 'string' ? { name: data.name } : {}),
    ...(typeof data.email === 'string' ? { email: data.email } : {}),
    ...(typeof data.phone === 'string' ? { phone: data.phone } : {}),
    ...(typeof data.createdAt === 'string' ? { createdAt: data.createdAt } : {}),
    ...(typeof data.updatedAt === 'string' ? { updatedAt: data.updatedAt } : {}),
  };
}

function normalizeAddress(id: string, data: DocumentData): Address | null {
  const fullName = asString(data.fullName).trim();
  const phone = asString(data.phone).trim();
  const addressLine1 = asString(data.addressLine1).trim();
  const city = asString(data.city).trim();
  const pincode = asString(data.pincode).trim();

  if (!fullName || !phone || !addressLine1 || !city || !pincode) {
    return null;
  }

  return {
    id: asString(data.id, id) || id,
    fullName,
    phone,
    addressLine1,
    ...(asOptionalString(data.addressLine2) !== undefined
      ? { addressLine2: asOptionalString(data.addressLine2) }
      : {}),
    ...(asOptionalString(data.landmark) !== undefined
      ? { landmark: asOptionalString(data.landmark) }
      : {}),
    city,
    state: asString(data.state),
    pincode,
    isDefault: asBoolean(data.isDefault, false),
  };
}

function validateProfileWrite(data: { name?: string; phone?: string; email?: string }): void {
  if (data.name !== undefined && data.name.length > 150) {
    throw new Error('Full name must be 150 characters or fewer.');
  }
  if (data.phone !== undefined && data.phone.length > 25) {
    throw new Error('Phone number must be 25 characters or fewer.');
  }
  if (data.email !== undefined && data.email.length > 200) {
    throw new Error('Email address exceeds allowed length.');
  }
}

function validateAddressWrite(addr: Address): void {
  if (!addr.id || addr.id.length > 100) {
    throw new Error('Invalid address ID.');
  }
  if (!addr.fullName.trim() || addr.fullName.length > 150) {
    throw new Error('Recipient name is required (maximum 150 characters).');
  }
  if (!addr.phone.trim() || addr.phone.length > 25) {
    throw new Error('Phone number is required (maximum 25 characters).');
  }
  if (!addr.addressLine1.trim() || addr.addressLine1.length > 250) {
    throw new Error('Address Line 1 is required (maximum 250 characters).');
  }
  if (addr.addressLine2 !== undefined && addr.addressLine2.length > 250) {
    throw new Error('Address Line 2 must be 250 characters or fewer.');
  }
  if (addr.landmark !== undefined && addr.landmark.length > 150) {
    throw new Error('Landmark must be 150 characters or fewer.');
  }
  if (!addr.city.trim() || addr.city.length > 100) {
    throw new Error('City is required (maximum 100 characters).');
  }
  if (addr.state.length > 100) {
    throw new Error('State must be 100 characters or fewer.');
  }
  if (!addr.pincode.trim() || addr.pincode.length > 12) {
    throw new Error('PIN code is required (maximum 12 characters).');
  }
  if (typeof addr.isDefault !== 'boolean') {
    throw new Error('Invalid default address flag.');
  }
}

export function subscribeToUserProfile(
  uid: string,
  onData: (profile: UserProfileDoc | null) => void,
  onError: (error: ProfileServiceError) => void
): Unsubscribe {
  const ref = doc(db, USER_COLLECTION, uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(normalizeUserProfile(snap.data()));
    },
    (error) => {
      onError(toServiceError(error, 'load'));
    }
  );
}

export function subscribeToUserAddresses(
  uid: string,
  onData: (addresses: Address[]) => void,
  onError: (error: ProfileServiceError) => void
): Unsubscribe {
  const ref = collection(db, USER_COLLECTION, uid, ADDRESSES_SUBCOLLECTION);
  return onSnapshot(
    ref,
    (snapshot) => {
      const entries: Array<{ address: Address; createdAt: string }> = [];
      snapshot.forEach((docSnap) => {
        const raw = docSnap.data();
        const normalized = normalizeAddress(docSnap.id, raw);
        if (normalized) {
          entries.push({
            address: normalized,
            createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
          });
        }
      });

      // Default address first, then newest first
      entries.sort((a, b) => {
        if (a.address.isDefault !== b.address.isDefault) {
          return a.address.isDefault ? -1 : 1;
        }
        return b.createdAt.localeCompare(a.createdAt);
      });

      onData(entries.map((entry) => entry.address));
    },
    (error) => {
      onError(toServiceError(error, 'load'));
    }
  );
}

export async function saveUserProfile(
  uid: string,
  updates: { name?: string; phone?: string }
): Promise<UserProfileDoc> {
  try {
    assertSignedInOwner(uid);
    const currentUser = auth.currentUser!;

    const trimmedName = updates.name !== undefined ? updates.name.trim() : undefined;
    const trimmedPhone = updates.phone !== undefined ? updates.phone.trim() : undefined;
    const authEmail = typeof currentUser.email === 'string' && currentUser.email.trim().length > 0
      ? currentUser.email
      : undefined;

    validateProfileWrite({ name: trimmedName, phone: trimmedPhone, email: authEmail });

    const ref = doc(db, USER_COLLECTION, uid);
    const existingSnap = await getDoc(ref);
    const now = new Date().toISOString();

    // Only allow strictly permitted fields (never role, admin, or arbitrary keys).
    // Preserve immutable `createdAt` when the profile document already exists.
    const existingData = existingSnap.exists() ? existingSnap.data() : null;
    const payload: UserProfileDoc = stripUndefined({
      ...(trimmedName !== undefined
        ? { name: trimmedName }
        : typeof existingData?.name === 'string'
        ? { name: existingData.name }
        : {}),
      ...(trimmedPhone !== undefined
        ? { phone: trimmedPhone }
        : typeof existingData?.phone === 'string'
        ? { phone: existingData.phone }
        : {}),
      ...(authEmail !== undefined ? { email: authEmail } : {}),
      createdAt:
        typeof existingData?.createdAt === 'string' ? existingData.createdAt : now,
      updatedAt: now,
    });

    await setDoc(ref, payload);
    return payload;
  } catch (error) {
    throw new Error(getSafeProfileErrorMessage(error, 'save'));
  }
}

export async function addUserAddress(
  uid: string,
  addr: Omit<Address, 'id'>
): Promise<Address> {
  try {
    assertSignedInOwner(uid);
    const id = `addr-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const now = new Date().toISOString();

    const normalizedAddress: Address = stripUndefined({
      id,
      fullName: addr.fullName.trim(),
      phone: addr.phone.trim(),
      addressLine1: addr.addressLine1.trim(),
      ...(addr.addressLine2 !== undefined ? { addressLine2: addr.addressLine2.trim() } : {}),
      ...(addr.landmark !== undefined ? { landmark: addr.landmark.trim() } : {}),
      city: addr.city.trim(),
      state: (addr.state ?? '').trim(),
      pincode: addr.pincode.trim(),
      isDefault: Boolean(addr.isDefault),
    });

    validateAddressWrite(normalizedAddress);

    const payload = stripUndefined({
      ...normalizedAddress,
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, USER_COLLECTION, uid, ADDRESSES_SUBCOLLECTION, id), payload);
    return normalizedAddress;
  } catch (error) {
    throw new Error(getSafeProfileErrorMessage(error, 'add-address'));
  }
}

export async function deleteUserAddress(uid: string, addressId: string): Promise<void> {
  try {
    assertSignedInOwner(uid);
    if (!addressId || addressId.length > 100) {
      throw new Error('Invalid address ID.');
    }
    await deleteDoc(doc(db, USER_COLLECTION, uid, ADDRESSES_SUBCOLLECTION, addressId));
  } catch (error) {
    throw new Error(getSafeProfileErrorMessage(error, 'delete-address'));
  }
}
