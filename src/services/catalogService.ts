import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import { getIdTokenResult } from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { auth, db } from '../lib/firebase';
import type { Category, Product, StoreBranch } from '../types';

export const CATALOG_COLLECTIONS = {
  products: 'products',
  categories: 'categories',
  stores: 'stores',
} as const;

export interface CatalogSubscriptionError {
  collection: keyof typeof CATALOG_COLLECTIONS;
  code: string;
  message: string;
}

function getSafeFirestoreErrorMessage(error: unknown, label: string): CatalogSubscriptionError['message'] {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'permission-denied':
        return `Live ${label} access is currently restricted. Showing saved catalog data.`;
      case 'unavailable':
        return `Unable to reach live ${label} right now. Showing saved catalog data.`;
      case 'failed-precondition':
      case 'not-found':
        return `Live ${label} service is not initialized yet. Showing saved catalog data.`;
      default:
        break;
    }
  }
  return `Could not load live ${label}. Showing saved catalog data.`;
}

function toSubscriptionError(
  col: keyof typeof CATALOG_COLLECTIONS,
  error: unknown
): CatalogSubscriptionError {
  const code = error instanceof FirebaseError ? error.code : 'unknown';
  return {
    collection: col,
    code,
    message: getSafeFirestoreErrorMessage(error, col),
  };
}

function getSafeFirestoreWriteErrorMessage(error: unknown, action: 'create' | 'update' | 'delete'): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'permission-denied':
        return 'Permission denied. Only authenticated administrators can modify products.';
      case 'unauthenticated':
        return 'Please sign in as an administrator to modify products.';
      case 'invalid-argument':
        return 'Invalid product data. Please verify title, prices, stock, and images.';
      case 'not-found':
        return 'The product could not be found in Firestore.';
      case 'unavailable':
        return 'Firestore is temporarily unavailable. Please try again.';
      default:
        break;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return `Could not ${action} product right now. Please try again.`;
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

function isNonEmptyBoundedString(value: unknown, maxLen: number): boolean {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLen;
}

function validateProductWrite(product: Product): void {
  if (!isNonEmptyBoundedString(product.id, 100)) {
    throw new Error('Product ID is missing or invalid.');
  }
  if (!isNonEmptyBoundedString(product.name, 200)) {
    throw new Error('Product title is required and must be 200 characters or fewer.');
  }
  if (!isNonEmptyBoundedString(product.slug, 200)) {
    throw new Error('Product slug is required and must be 200 characters or fewer.');
  }
  if (!isNonEmptyBoundedString(product.category, 100)) {
    throw new Error('Product category is required and must be 100 characters or fewer.');
  }
  if (typeof product.price !== 'number' || !Number.isFinite(product.price) || product.price < 0) {
    throw new Error('Selling price must be a valid non-negative number.');
  }
  if (
    typeof product.originalPrice !== 'number' ||
    !Number.isFinite(product.originalPrice) ||
    product.originalPrice < 0
  ) {
    throw new Error('MRP price must be a valid non-negative number.');
  }
  if (!Number.isInteger(product.stockCount) || product.stockCount < 0) {
    throw new Error('Stock units must be a non-negative whole number.');
  }
  if (typeof product.inStock !== 'boolean') {
    throw new Error('Stock availability flag must be a boolean.');
  }
  if (!Array.isArray(product.images) || product.images.length > 20) {
    throw new Error('Product images must be a list of at most 20 items.');
  }
}

async function assertAdminToken(): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in as an administrator to modify products.');
  }
  const tokenResult = await getIdTokenResult(currentUser, false);
  if (tokenResult.claims.admin !== true) {
    throw new Error('Permission denied. Only authenticated administrators can modify products.');
  }
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function normalizeProduct(id: string, data: DocumentData): Product | null {
  const name = asString(data.name).trim();
  const slug = asString(data.slug).trim();
  const category = asString(data.category).trim();
  if (!name || !slug || !category) return null;

  const rawDetails = (data.details && typeof data.details === 'object') ? data.details : {};
  const detailsRecord = rawDetails as Record<string, unknown>;

  const rawVariants = Array.isArray(data.variants) ? data.variants : undefined;
  const variants = rawVariants
    ?.filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
    .map((v) => ({
      colorName: asString(v.colorName),
      colorHex: asString(v.colorHex),
      image: asString(v.image),
    }))
    .filter((v) => v.colorName && v.image);

  const price = Math.max(0, asNumber(data.price, 0));
  const originalPrice = Math.max(0, asNumber(data.originalPrice, price));
  const computedDiscount =
    originalPrice > price && originalPrice > 0
      ? Math.round(((originalPrice - price) / originalPrice) * 100)
      : 0;
  const stockCount = Math.max(0, Math.trunc(asNumber(data.stockCount, 0)));

  return {
    id: asString(data.id, id) || id,
    name,
    slug,
    category,
    fabric: asString(data.fabric),
    color: asString(data.color),
    occasion: asString(data.occasion),
    zariType: asString(data.zariType),
    price,
    originalPrice,
    discountPercent: asNumber(data.discountPercent, computedDiscount),
    description: asString(data.description),
    details: {
      weave: asString(detailsRecord.weave),
      length: asString(detailsRecord.length),
      blousePiece: asString(detailsRecord.blousePiece),
      weight: asString(detailsRecord.weight),
      origin: asString(detailsRecord.origin),
      certification: asString(detailsRecord.certification),
    },
    careInstructions: asStringArray(data.careInstructions),
    images: asStringArray(data.images),
    rating: asNumber(data.rating, 0),
    reviewCount: Math.max(0, Math.trunc(asNumber(data.reviewCount, 0))),
    inStock: asBoolean(data.inStock, stockCount > 0),
    stockCount,
    ...(typeof data.isBestSeller === 'boolean' ? { isBestSeller: data.isBestSeller } : {}),
    ...(typeof data.isFeatured === 'boolean' ? { isFeatured: data.isFeatured } : {}),
    ...(typeof data.isNewArrival === 'boolean' ? { isNewArrival: data.isNewArrival } : {}),
    ...(variants && variants.length > 0 ? { variants } : {}),
  };
}

function normalizeCategory(id: string, data: DocumentData): Category | null {
  const name = asString(data.name).trim();
  const slug = asString(data.slug).trim();
  if (!name || !slug) return null;

  return {
    id: asString(data.id, id) || id,
    name,
    slug,
    subtitle: asString(data.subtitle),
    image: asString(data.image),
    description: asString(data.description),
  };
}

function normalizeStore(id: string, data: DocumentData): StoreBranch | null {
  const name = asString(data.name).trim();
  const city = asString(data.city).trim();
  if (!name || !city) return null;

  return {
    id: asString(data.id, id) || id,
    name,
    city,
    address: asString(data.address),
    pincode: asString(data.pincode),
    phone: asString(data.phone),
    email: asString(data.email),
    timings: asString(data.timings),
    mapQuery: asString(data.mapQuery),
    image: asString(data.image),
  };
}

export function subscribeToProducts(
  onData: (products: Product[]) => void,
  onError: (error: CatalogSubscriptionError) => void
): Unsubscribe {
  const ref = collection(db, CATALOG_COLLECTIONS.products);
  return onSnapshot(
    ref,
    (snapshot) => {
      const items: Product[] = [];
      snapshot.forEach((docSnap) => {
        const normalized = normalizeProduct(docSnap.id, docSnap.data());
        if (normalized) items.push(normalized);
      });
      onData(items);
    },
    (error) => {
      onError(toSubscriptionError('products', error));
    }
  );
}

export function subscribeToCategories(
  onData: (categories: Category[]) => void,
  onError: (error: CatalogSubscriptionError) => void
): Unsubscribe {
  const ref = collection(db, CATALOG_COLLECTIONS.categories);
  return onSnapshot(
    ref,
    (snapshot) => {
      const items: Category[] = [];
      snapshot.forEach((docSnap) => {
        const normalized = normalizeCategory(docSnap.id, docSnap.data());
        if (normalized) items.push(normalized);
      });
      onData(items);
    },
    (error) => {
      onError(toSubscriptionError('categories', error));
    }
  );
}

export function subscribeToStores(
  onData: (stores: StoreBranch[]) => void,
  onError: (error: CatalogSubscriptionError) => void
): Unsubscribe {
  const ref = collection(db, CATALOG_COLLECTIONS.stores);
  return onSnapshot(
    ref,
    (snapshot) => {
      const items: StoreBranch[] = [];
      snapshot.forEach((docSnap) => {
        const normalized = normalizeStore(docSnap.id, docSnap.data());
        if (normalized) items.push(normalized);
      });
      onData(items);
    },
    (error) => {
      onError(toSubscriptionError('stores', error));
    }
  );
}

export async function createProductInFirestore(productData: Omit<Product, 'id'>): Promise<Product> {
  try {
    await assertAdminToken();
    const id = `prod-${Date.now()}`;
    const newProduct: Product = stripUndefined({
      ...productData,
      id,
      name: productData.name.trim(),
      slug: productData.slug.trim(),
      category: productData.category.trim(),
      stockCount: Math.max(0, Math.trunc(productData.stockCount)),
      inStock: Math.max(0, Math.trunc(productData.stockCount)) > 0,
    });

    validateProductWrite(newProduct);
    await setDoc(doc(db, CATALOG_COLLECTIONS.products, id), newProduct);
    return newProduct;
  } catch (error) {
    throw new Error(getSafeFirestoreWriteErrorMessage(error, 'create'));
  }
}

export async function updateProductInFirestore(product: Product): Promise<void> {
  try {
    await assertAdminToken();
    const sanitized: Product = stripUndefined({
      ...product,
      name: product.name.trim(),
      slug: product.slug.trim(),
      category: product.category.trim(),
      stockCount: Math.max(0, Math.trunc(product.stockCount)),
      inStock: Math.max(0, Math.trunc(product.stockCount)) > 0,
    });

    validateProductWrite(sanitized);
    await setDoc(doc(db, CATALOG_COLLECTIONS.products, sanitized.id), sanitized, { merge: true });
  } catch (error) {
    throw new Error(getSafeFirestoreWriteErrorMessage(error, 'update'));
  }
}

export async function deleteProductFromFirestore(productId: string): Promise<void> {
  try {
    await assertAdminToken();
    if (!isNonEmptyBoundedString(productId, 100)) {
      throw new Error('Invalid product ID.');
    }
    await deleteDoc(doc(db, CATALOG_COLLECTIONS.products, productId));
  } catch (error) {
    throw new Error(getSafeFirestoreWriteErrorMessage(error, 'delete'));
  }
}
