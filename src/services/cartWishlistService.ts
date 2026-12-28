import {
  doc,
  onSnapshot,
  setDoc,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import { FirebaseError } from 'firebase/app';
import { auth, db } from '../lib/firebase';
import type { CartItem } from '../types';

export const CARTS_COLLECTION = 'carts' as const;
export const WISHLISTS_COLLECTION = 'wishlists' as const;
export const MAX_CART_ITEMS = 50;
export const MAX_WISHLIST_ITEMS = 200;

export interface SyncServiceError {
  code: string;
  message: string;
}

function getSafeSyncErrorMessage(
  error: unknown,
  target: 'cart' | 'wishlist',
  action: 'load' | 'save'
): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'permission-denied':
        return `Access denied while trying to ${action} your ${target}. Please ensure Firestore rules are published.`;
      case 'unauthenticated':
        return `Please sign in to sync your ${target}.`;
      case 'invalid-argument':
        return `Invalid ${target} data. Please try again.`;
      case 'unavailable':
        return `Unable to reach Firebase right now. Your ${target} will sync when reconnected.`;
      default:
        break;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return `Could not ${action} your ${target} right now.`;
}

function toServiceError(
  error: unknown,
  target: 'cart' | 'wishlist',
  action: 'load' | 'save'
): SyncServiceError {
  return {
    code: error instanceof FirebaseError ? error.code : 'unknown',
    message: getSafeSyncErrorMessage(error, target, action),
  };
}

function assertSignedInOwner(uid: string, target: 'cart' | 'wishlist'): void {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error(`Please sign in to manage your ${target}.`);
  }
  if (!uid || currentUser.uid !== uid) {
    throw new Error(`Access denied. You can only manage your own ${target}.`);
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

function normalizeCartItems(data: DocumentData): CartItem[] {
  if (!Array.isArray(data.items)) return [];

  const validItems: CartItem[] = [];
  for (const raw of data.items) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const product = item.product;
    const quantity = typeof item.quantity === 'number' && Number.isInteger(item.quantity) ? item.quantity : 0;
    const unitPrice = typeof item.unitPrice === 'number' && Number.isFinite(item.unitPrice) ? item.unitPrice : -1;
    const blouse = item.blouseStitching;

    if (
      !id ||
      !product ||
      typeof product !== 'object' ||
      typeof (product as Record<string, unknown>).id !== 'string' ||
      ((product as Record<string, unknown>).id as string).trim().length === 0 ||
      quantity <= 0 ||
      quantity > 99 ||
      unitPrice < 0 ||
      (blouse !== 'unstitched' && blouse !== 'standard' && blouse !== 'custom')
    ) {
      continue;
    }

    validItems.push({
      id,
      product: product as CartItem['product'],
      quantity,
      ...(typeof item.selectedColor === 'string' ? { selectedColor: item.selectedColor } : {}),
      blouseStitching: blouse,
      unitPrice,
    });
  }

  return validItems.slice(0, MAX_CART_ITEMS);
}

function normalizeWishlistIds(data: DocumentData): string[] {
  if (!Array.isArray(data.productIds)) return [];

  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of data.productIds) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 100 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= MAX_WISHLIST_ITEMS) break;
  }
  return result;
}

function validateCartItems(items: CartItem[]): CartItem[] {
  if (!Array.isArray(items) || items.length > MAX_CART_ITEMS) {
    throw new Error(`Your shopping bag cannot exceed ${MAX_CART_ITEMS} unique items.`);
  }

  return items.map((item) => {
    if (
      !item.id ||
      typeof item.id !== 'string' ||
      item.id.trim().length === 0 ||
      !item.product ||
      typeof item.product.id !== 'string' ||
      item.product.id.trim().length === 0
    ) {
      throw new Error('Invalid cart item.');
    }
    if (
      typeof item.quantity !== 'number' ||
      !Number.isFinite(item.quantity) ||
      !Number.isInteger(item.quantity) ||
      item.quantity <= 0 ||
      item.quantity > 99
    ) {
      throw new Error('Item quantity must be a whole number between 1 and 99.');
    }
    if (typeof item.unitPrice !== 'number' || !Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new Error('Invalid item price.');
    }
    if (
      item.blouseStitching !== 'unstitched' &&
      item.blouseStitching !== 'standard' &&
      item.blouseStitching !== 'custom'
    ) {
      throw new Error('Invalid blouse stitching selection.');
    }

    return stripUndefined({
      ...item,
      quantity: item.quantity,
    });
  });
}

function validateWishlistIds(productIds: string[]): string[] {
  if (!Array.isArray(productIds) || productIds.length > MAX_WISHLIST_ITEMS) {
    throw new Error(`Your wishlist cannot exceed ${MAX_WISHLIST_ITEMS} items.`);
  }

  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of productIds) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 100 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    cleaned.push(trimmed);
  }
  return cleaned;
}

export function subscribeToUserCart(
  uid: string,
  onData: (items: CartItem[]) => void,
  onError: (error: SyncServiceError) => void
): Unsubscribe {
  const ref = doc(db, CARTS_COLLECTION, uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData([]);
        return;
      }
      onData(normalizeCartItems(snap.data()));
    },
    (error) => {
      onError(toServiceError(error, 'cart', 'load'));
    }
  );
}

export function subscribeToUserWishlist(
  uid: string,
  onData: (productIds: string[]) => void,
  onError: (error: SyncServiceError) => void
): Unsubscribe {
  const ref = doc(db, WISHLISTS_COLLECTION, uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData([]);
        return;
      }
      onData(normalizeWishlistIds(snap.data()));
    },
    (error) => {
      onError(toServiceError(error, 'wishlist', 'load'));
    }
  );
}

export async function saveUserCart(uid: string, items: CartItem[]): Promise<void> {
  try {
    assertSignedInOwner(uid, 'cart');
    const validatedItems = validateCartItems(items);
    const payload = {
      items: validatedItems,
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, CARTS_COLLECTION, uid), payload);
  } catch (error) {
    throw new Error(getSafeSyncErrorMessage(error, 'cart', 'save'));
  }
}

export async function saveUserWishlist(uid: string, productIds: string[]): Promise<void> {
  try {
    assertSignedInOwner(uid, 'wishlist');
    const validatedIds = validateWishlistIds(productIds);
    const payload = {
      productIds: validatedIds,
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, WISHLISTS_COLLECTION, uid), payload);
  } catch (error) {
    throw new Error(getSafeSyncErrorMessage(error, 'wishlist', 'save'));
  }
}
