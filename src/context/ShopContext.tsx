import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { Product, Category, CartItem, Order, Coupon, Review, CustomerInquiry, OrderStage, Address } from '../types';
import { INITIAL_PRODUCTS, INITIAL_CATEGORIES, INITIAL_DEMO_ORDERS, INITIAL_COUPONS, INITIAL_REVIEWS } from '../data/mockData';
import {
  subscribeToProducts,
  subscribeToCategories,
  createProductInFirestore,
  updateProductInFirestore,
  deleteProductFromFirestore,
} from '../services/catalogService';
import {
  subscribeToUserProfile,
  subscribeToUserAddresses,
  saveUserProfile,
  addUserAddress,
  deleteUserAddress,
} from '../services/userProfileService';
import {
  subscribeToUserCart,
  subscribeToUserWishlist,
  saveUserCart,
  saveUserWishlist,
} from '../services/cartWishlistService';
import { useAuth } from './AuthContext';

interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  type?: 'success' | 'info' | 'error';
}

interface UserProfile {
  name: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
  addresses: Address[];
}

interface CatalogWriteResult {
  success: boolean;
  message?: string;
  product?: Product;
}

interface ProfileWriteResult {
  success: boolean;
  message?: string;
}

interface ShopContextType {
  products: Product[];
  categories: Category[];
  catalogLoading: boolean;
  catalogError: string | null;
  profileLoading: boolean;
  profileError: string | null;
  cart: CartItem[];
  wishlist: string[];
  orders: Order[];
  coupons: Coupon[];
  appliedCoupon: Coupon | null;
  reviews: Review[];
  inquiries: CustomerInquiry[];
  user: UserProfile;
  isCartOpen: boolean;
  toasts: ToastMessage[];
  
  // Navigation & UI controls
  setIsCartOpen: (open: boolean) => void;
  showToast: (title: string, description?: string, type?: 'success' | 'info' | 'error') => void;
  dismissToast: (id: string) => void;
  
  // Cart Actions
  addToCart: (product: Product, quantity?: number, selectedColor?: string, blouseStitching?: 'unstitched' | 'standard' | 'custom') => void;
  removeFromCart: (cartItemId: string) => void;
  updateCartQuantity: (cartItemId: string, quantity: number) => void;
  clearCart: () => void;
  cartSubtotal: number;
  cartDiscount: number;
  cartShippingFee: number;
  cartTax: number;
  cartTotal: number;
  
  // Wishlist Actions
  toggleWishlist: (productId: string) => void;
  isInWishlist: (productId: string) => boolean;
  moveToCartFromWishlist: (product: Product) => void;
  
  // Coupon Actions
  applyCoupon: (code: string) => { success: boolean; message: string };
  removeCoupon: () => void;
  
  // Order Actions
  createOrder: (order: Omit<Order, 'id' | 'orderNumber' | 'createdAt' | 'tracking' | 'estimatedDeliveryDate'> & { estimatedDeliveryDate?: string }) => Order;
  updateOrderStatus: (orderId: string, status: OrderStage) => void;
  getOrderById: (orderIdOrNumber: string) => Order | undefined;
  
  // Admin & Catalog Actions
  addProduct: (product: Omit<Product, 'id'>) => Promise<CatalogWriteResult>;
  updateProduct: (product: Product) => Promise<CatalogWriteResult>;
  deleteProduct: (productId: string) => Promise<CatalogWriteResult>;
  addReview: (review: Omit<Review, 'id' | 'date'>) => void;
  submitInquiry: (inquiry: Omit<CustomerInquiry, 'id' | 'date' | 'status'>) => void;
  updateUserProfile: (data: Partial<Pick<UserProfile, 'name' | 'phone'>>) => Promise<ProfileWriteResult>;
  addAddress: (addr: Omit<Address, 'id'>) => Promise<ProfileWriteResult>;
  deleteAddress: (id: string) => Promise<ProfileWriteResult>;
}

const ShopContext = createContext<ShopContextType | undefined>(undefined);

export const ShopProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Products (initialized from localStorage/mock fallback until Firestore returns data)
  const [localProducts, setLocalProducts] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem('sareaura_products_v15');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length >= INITIAL_PRODUCTS.length) {
          return parsed;
        }
      }
    } catch {
      // fallback
    }
    return INITIAL_PRODUCTS;
  });
  const [firestoreProducts, setFirestoreProducts] = useState<Product[] | null>(null);
  const [firestoreCategories, setFirestoreCategories] = useState<Category[] | null>(null);
  const [productsLoaded, setProductsLoaded] = useState<boolean>(false);
  const [categoriesLoaded, setCategoriesLoaded] = useState<boolean>(false);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const catalogSubscriptionsActive = useRef<boolean>(false);

  const products = firestoreProducts && firestoreProducts.length > 0 ? firestoreProducts : localProducts;
  const categories = firestoreCategories && firestoreCategories.length > 0 ? firestoreCategories : INITIAL_CATEGORIES;
  const catalogLoading = !productsLoaded || !categoriesLoaded;
  const catalogError = productsError || categoriesError;

  // Real-time Firestore listeners for products & categories (read-only; preserves local fallback).
  useEffect(() => {
    let active = true;
    if (catalogSubscriptionsActive.current) {
      return;
    }
    catalogSubscriptionsActive.current = true;

    const unsubscribeProducts = subscribeToProducts(
      (items) => {
        if (!active) return;
        setFirestoreProducts(items.length > 0 ? items : null);
        setProductsError(null);
        setProductsLoaded(true);
      },
      (err) => {
        if (!active) return;
        setProductsError(err.message);
        setProductsLoaded(true);
      }
    );

    const unsubscribeCategories = subscribeToCategories(
      (items) => {
        if (!active) return;
        setFirestoreCategories(items.length > 0 ? items : null);
        setCategoriesError(null);
        setCategoriesLoaded(true);
      },
      (err) => {
        if (!active) return;
        setCategoriesError(err.message);
        setCategoriesLoaded(true);
      }
    );

    return () => {
      active = false;
      catalogSubscriptionsActive.current = false;
      unsubscribeProducts();
      unsubscribeCategories();
    };
  }, []);

  // Guest cart & wishlist (localStorage only when signed out; never leaked across accounts).
  const [guestCart, setGuestCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('sareaura_cart');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [guestWishlist, setGuestWishlist] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('sareaura_wishlist');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // UID-scoped Firestore cart & wishlist (cleared immediately on sign-out / account switch).
  const [firestoreCart, setFirestoreCart] = useState<CartItem[]>([]);
  const [firestoreWishlist, setFirestoreWishlist] = useState<string[]>([]);

  // Orders
  const [orders, setOrders] = useState<Order[]>(() => {
    const saved = localStorage.getItem('sareaura_orders');
    return saved ? JSON.parse(saved) : INITIAL_DEMO_ORDERS;
  });

  // Coupons
  const [coupons, setCoupons] = useState<Coupon[]>(INITIAL_COUPONS);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);

  // Reviews
  const [reviews, setReviews] = useState<Review[]>(() => {
    const saved = localStorage.getItem('sareaura_reviews');
    return saved ? JSON.parse(saved) : INITIAL_REVIEWS;
  });

  // Inquiries
  const [inquiries, setInquiries] = useState<CustomerInquiry[]>(() => {
    const saved = localStorage.getItem('sareaura_inquiries');
    return saved ? JSON.parse(saved) : [];
  });

  const { firebaseUser, userDisplayName, authLoading, isAdmin } = useAuth();

  // UID-scoped private profile & saved addresses synced in real time via Firestore.
  // Clears immediately on sign-out or account switch. Never auto-migrates localStorage.
  const [profileName, setProfileName] = useState<string>('');
  const [profilePhone, setProfilePhone] = useState<string>('');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [profileLoaded, setProfileLoaded] = useState<boolean>(false);
  const [addressesLoaded, setAddressesLoaded] = useState<boolean>(false);
  const [profileDocError, setProfileDocError] = useState<string | null>(null);
  const [addressesDocError, setAddressesDocError] = useState<string | null>(null);

  const activeUid = firebaseUser?.uid ?? null;
  const profileLoading = Boolean(activeUid) && (!profileLoaded || !addressesLoaded);
  const profileError = activeUid ? (profileDocError || addressesDocError) : null;

  // Active cart & wishlist switch strictly between guest local state and signed-in UID Firestore state.
  const cart = activeUid ? firestoreCart : guestCart;
  const wishlist = activeUid ? firestoreWishlist : guestWishlist;
  const latestCartRef = useRef<CartItem[]>(cart);
  const latestWishlistRef = useRef<string[]>(wishlist);
  const guestCartRef = useRef<CartItem[]>(guestCart);
  const guestWishlistRef = useRef<string[]>(guestWishlist);
  const activeUidRef = useRef<string | null>(activeUid);
  const cartWriteVersionRef = useRef<number>(0);
  const wishlistWriteVersionRef = useRef<number>(0);

  useEffect(() => {
    guestCartRef.current = guestCart;
  }, [guestCart]);

  useEffect(() => {
    guestWishlistRef.current = guestWishlist;
  }, [guestWishlist]);

  useEffect(() => {
    activeUidRef.current = activeUid;
  }, [activeUid]);

  useEffect(() => {
    latestCartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    latestWishlistRef.current = wishlist;
  }, [wishlist]);

  useEffect(() => {
    // Always clear previous user's private state and refs immediately when auth changes.
    activeUidRef.current = activeUid;
    cartWriteVersionRef.current += 1;
    wishlistWriteVersionRef.current += 1;
    latestCartRef.current = activeUid ? [] : guestCartRef.current;
    latestWishlistRef.current = activeUid ? [] : guestWishlistRef.current;

    setProfileName('');
    setProfilePhone('');
    setAddresses([]);
    setProfileDocError(null);
    setAddressesDocError(null);
    setFirestoreCart([]);
    setFirestoreWishlist([]);
    setAppliedCoupon(null);

    if (authLoading || !activeUid) {
      setProfileLoaded(!authLoading);
      setAddressesLoaded(!authLoading);
      return;
    }

    let active = true;
    setProfileLoaded(false);
    setAddressesLoaded(false);

    const unsubscribeProfile = subscribeToUserProfile(
      activeUid,
      (profile) => {
        if (!active) return;
        setProfileName(profile?.name ?? '');
        setProfilePhone(profile?.phone ?? '');
        setProfileDocError(null);
        setProfileLoaded(true);
      },
      (err) => {
        if (!active) return;
        setProfileDocError(err.message);
        setProfileLoaded(true);
      }
    );

    const unsubscribeAddresses = subscribeToUserAddresses(
      activeUid,
      (items) => {
        if (!active) return;
        setAddresses(items);
        setAddressesDocError(null);
        setAddressesLoaded(true);
      },
      (err) => {
        if (!active) return;
        setAddressesDocError(err.message);
        setAddressesLoaded(true);
      }
    );

    const unsubscribeCart = subscribeToUserCart(
      activeUid,
      (items) => {
        if (!active) return;
        cartWriteVersionRef.current += 1;
        latestCartRef.current = items;
        setFirestoreCart(items);
      },
      (err) => {
        if (!active) return;
        showToast('Cart Sync Warning', err.message, 'error');
      }
    );

    const unsubscribeWishlist = subscribeToUserWishlist(
      activeUid,
      (productIds) => {
        if (!active) return;
        wishlistWriteVersionRef.current += 1;
        latestWishlistRef.current = productIds;
        setFirestoreWishlist(productIds);
      },
      (err) => {
        if (!active) return;
        showToast('Wishlist Sync Warning', err.message, 'error');
      }
    );

    return () => {
      active = false;
      unsubscribeProfile();
      unsubscribeAddresses();
      unsubscribeCart();
      unsubscribeWishlist();
    };
  }, [activeUid, authLoading]);

  // Derived user profile strictly backed by Firebase Auth + owner-only Firestore doc.
  // Never self-elevatable to admin.
  const user: UserProfile = useMemo(() => ({
    name: profileName || userDisplayName || firebaseUser?.displayName || '',
    email: firebaseUser?.email || '',
    phone: profilePhone,
    role: isAdmin ? 'admin' : 'customer',
    addresses
  }), [firebaseUser, userDisplayName, isAdmin, profileName, profilePhone, addresses]);

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // LocalStorage sync (preserve local product backup independently from live Firestore snapshots)
  useEffect(() => {
    try {
      localStorage.setItem('sareaura_products_v15', JSON.stringify(localProducts));
    } catch {
      // ignore storage errors
    }
  }, [localProducts]);

  // Persist guest cart/wishlist only (signed-in users sync directly to Firestore, never shared localStorage).
  useEffect(() => {
    try {
      localStorage.setItem('sareaura_cart', JSON.stringify(guestCart));
    } catch {
      // ignore storage errors
    }
  }, [guestCart]);

  useEffect(() => {
    try {
      localStorage.setItem('sareaura_wishlist', JSON.stringify(guestWishlist));
    } catch {
      // ignore storage errors
    }
  }, [guestWishlist]);

  useEffect(() => {
    localStorage.setItem('sareaura_orders', JSON.stringify(orders));
  }, [orders]);

  useEffect(() => {
    localStorage.setItem('sareaura_reviews', JSON.stringify(reviews));
  }, [reviews]);

  useEffect(() => {
    localStorage.setItem('sareaura_inquiries', JSON.stringify(inquiries));
  }, [inquiries]);

  // Toast handler
  const showToast = (title: string, description?: string, type: 'success' | 'info' | 'error' = 'success') => {
    const id = Date.now().toString();
    setToasts(prev => [...prev, { id, title, description, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  const dismissToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  // Cart Calculations
  const cartSubtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

  let cartDiscount = 0;
  if (appliedCoupon) {
    if (cartSubtotal >= appliedCoupon.minOrder) {
      if (appliedCoupon.discountType === 'percentage') {
        cartDiscount = Math.round((cartSubtotal * appliedCoupon.value) / 100);
      } else {
        cartDiscount = appliedCoupon.value;
      }
    }
  }

  // Free shipping on orders above Rs. 3000
  const cartShippingFee = cartSubtotal === 0 || cartSubtotal >= 3000 ? 0 : 250;
  // 5% GST on silk textiles
  const cartTax = Math.round((cartSubtotal - cartDiscount) * 0.05);
  const cartTotal = Math.max(0, cartSubtotal - cartDiscount + cartShippingFee + cartTax);

  // Helper to commit cart updates to either UID-scoped Firestore or guest local state.
  // Rolls back optimistic state only if this write is still the latest for the same UID.
  const commitCart = (updater: (prev: CartItem[]) => CartItem[]) => {
    const previous = latestCartRef.current;
    const next = updater(previous);
    latestCartRef.current = next;

    if (activeUid) {
      const targetUid = activeUid;
      const version = cartWriteVersionRef.current + 1;
      cartWriteVersionRef.current = version;
      setFirestoreCart(next);
      void saveUserCart(targetUid, next).catch((error) => {
        if (activeUidRef.current === targetUid && cartWriteVersionRef.current === version) {
          latestCartRef.current = previous;
          setFirestoreCart(previous);
        }
        const message = error instanceof Error ? error.message : 'Could not sync shopping bag.';
        showToast('Cart Sync Error', message, 'error');
      });
    } else {
      setGuestCart(next);
    }
  };

  // Helper to commit wishlist updates to either UID-scoped Firestore or guest local state.
  // Rolls back optimistic state only if this write is still the latest for the same UID.
  const commitWishlist = (updater: (prev: string[]) => string[]) => {
    const previous = latestWishlistRef.current;
    const next = updater(previous);
    latestWishlistRef.current = next;

    if (activeUid) {
      const targetUid = activeUid;
      const version = wishlistWriteVersionRef.current + 1;
      wishlistWriteVersionRef.current = version;
      setFirestoreWishlist(next);
      void saveUserWishlist(targetUid, next).catch((error) => {
        if (activeUidRef.current === targetUid && wishlistWriteVersionRef.current === version) {
          latestWishlistRef.current = previous;
          setFirestoreWishlist(previous);
        }
        const message = error instanceof Error ? error.message : 'Could not sync wishlist.';
        showToast('Wishlist Sync Error', message, 'error');
      });
    } else {
      setGuestWishlist(next);
    }
  };

  // Cart Actions
  const addToCart = (
    product: Product,
    quantity = 1,
    selectedColor = product.color,
    blouseStitching: 'unstitched' | 'standard' | 'custom' = 'unstitched'
  ) => {
    commitCart(prev => {
      const existingIndex = prev.findIndex(
        item => item.product.id === product.id &&
                item.selectedColor === selectedColor &&
                item.blouseStitching === blouseStitching
      );
      if (existingIndex > -1) {
        const next = [...prev];
        next[existingIndex] = {
          ...next[existingIndex],
          quantity: next[existingIndex].quantity + quantity
        };
        return next;
      } else {
        const newItem: CartItem = {
          id: `${product.id}-${Date.now()}`,
          product,
          quantity,
          selectedColor,
          blouseStitching,
          unitPrice: product.price
        };
        return [...prev, newItem];
      }
    });

    showToast('Added to Shopping Bag', `${product.name} (Qty: ${quantity}) has been added.`);
    setIsCartOpen(true);
  };

  const removeFromCart = (cartItemId: string) => {
    commitCart(prev => prev.filter(i => i.id !== cartItemId));
    showToast('Removed from Bag', 'Item removed from your cart.', 'info');
  };

  const updateCartQuantity = (cartItemId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(cartItemId);
      return;
    }
    commitCart(prev => prev.map(item => item.id === cartItemId ? { ...item, quantity } : item));
  };

  const clearCart = () => {
    commitCart(() => []);
    setAppliedCoupon(null);
  };

  // Wishlist Actions
  const toggleWishlist = (productId: string) => {
    const isSaved = latestWishlistRef.current.includes(productId);
    const prod = products.find(p => p.id === productId);
    if (isSaved) {
      commitWishlist(prev => prev.filter(id => id !== productId));
      showToast('Removed from Wishlist', `${prod?.name || 'Item'} removed from saved collection.`, 'info');
    } else {
      commitWishlist(prev => prev.includes(productId) ? prev : [...prev, productId]);
      showToast('Saved to Wishlist', `${prod?.name || 'Item'} saved to your wishlist.`);
    }
  };

  const isInWishlist = (productId: string) => wishlist.includes(productId);

  const moveToCartFromWishlist = (product: Product) => {
    addToCart(product, 1);
    commitWishlist(prev => prev.filter(id => id !== product.id));
  };

  // Coupon Actions
  const applyCoupon = (code: string) => {
    const cleanCode = code.trim().toUpperCase();
    const found = coupons.find(c => c.code.toUpperCase() === cleanCode && c.isActive);
    if (!found) {
      return { success: false, message: 'Invalid or expired promo code.' };
    }
    if (cartSubtotal < found.minOrder) {
      return {
        success: false,
        message: `This coupon requires a minimum purchase of ₹${found.minOrder.toLocaleString('en-IN')}.`
      };
    }
    setAppliedCoupon(found);
    showToast('Coupon Applied!', `You saved with code ${found.code}`);
    return { success: true, message: `Coupon ${found.code} applied successfully!` };
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    showToast('Coupon Removed', 'Discount removed from order.', 'info');
  };

  // Order Actions
  const createOrder = (orderData: Omit<Order, 'id' | 'orderNumber' | 'createdAt' | 'tracking' | 'estimatedDeliveryDate'> & { estimatedDeliveryDate?: string }): Order => {
    const randNum = Math.floor(1000 + Math.random() * 9000);
    const orderNumber = `SA-2026-${randNum}`;
    const id = `ord-${Date.now()}`;
    const now = new Date();
    
    // Delivery 4 days out
    const deliveryDate = new Date();
    deliveryDate.setDate(deliveryDate.getDate() + 4);
    const estDateStr = deliveryDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

    const newOrder: Order = {
      ...orderData,
      id,
      orderNumber,
      createdAt: now.toISOString(),
      estimatedDeliveryDate: orderData.estimatedDeliveryDate || estDateStr,
      tracking: {
        courier: 'BlueDart Express Air',
        awbNumber: `BD${Math.floor(10000000000 + Math.random() * 90000000000)}`,
        trackingUrl: 'https://www.bluedart.com',
        events: [
          {
            timestamp: now.toISOString().slice(0, 16).replace('T', ' '),
            status: 'Order Placed',
            location: 'Online Store',
            description: 'Order successfully verified and logged into SareeAura dispatch queue.'
          },
          {
            timestamp: now.toISOString().slice(0, 16).replace('T', ' '),
            status: orderData.paymentMethod === 'razorpay' ? 'Payment Confirmed' : 'COD Verified',
            location: 'SareeAura Payments Gateway',
            description: orderData.paymentMethod === 'razorpay'
              ? 'Online payment confirmed and authenticated.'
              : 'Cash on delivery payment verified for dispatch.'
          }
        ]
      }
    };

    setOrders(prev => [newOrder, ...prev]);
    clearCart();
    return newOrder;
  };

  const updateOrderStatus = (orderId: string, status: OrderStage) => {
    setOrders(prev => prev.map(order => {
      if (order.id !== orderId) return order;

      const stageLabels: Record<OrderStage, string> = {
        placed: 'Order Placed',
        confirmed: 'Confirmed',
        processing: 'In Quality Inspection',
        packed: 'Packed & Silk Mark Tagged',
        shipped: 'Dispatched via Air Courier',
        out_for_delivery: 'Out for Delivery with Courier Agent',
        delivered: 'Delivered to Customer Doorstep',
        cancelled: 'Order Cancelled'
      };

      const newEvent: { timestamp: string; status: string; location: string; description: string } = {
        timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
        status: stageLabels[status],
        location: status === 'delivered' ? order.shippingAddress.city : 'Varanasi Central Warehouse',
        description: `Order status transitioned to ${stageLabels[status]}.`
      };

      return {
        ...order,
        orderStatus: status,
        tracking: {
          ...order.tracking,
          events: [newEvent, ...order.tracking.events]
        }
      };
    }));
    showToast('Order Status Updated', `Order transitioned to ${status.replace('_', ' ').toUpperCase()}`);
  };

  const getOrderById = (orderIdOrNumber: string) => {
    const clean = orderIdOrNumber.trim().toLowerCase();
    return orders.find(o => o.id.toLowerCase() === clean || o.orderNumber.toLowerCase() === clean);
  };

  // Product Admin Actions (Firestore-backed; requires verified admin custom claim).
  // Live updates flow back into `products` via the existing onSnapshot listener.
  const addProduct = async (prodData: Omit<Product, 'id'>): Promise<CatalogWriteResult> => {
    if (!isAdmin) {
      const message = 'Permission denied. Only authenticated administrators can add products.';
      showToast('Access Denied', message, 'error');
      return { success: false, message };
    }
    try {
      const created = await createProductInFirestore(prodData);
      showToast('Product Created', `${created.name} is now live in Firestore.`);
      return { success: true, product: created };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not create product.';
      showToast('Create Failed', message, 'error');
      return { success: false, message };
    }
  };

  const updateProduct = async (updated: Product): Promise<CatalogWriteResult> => {
    if (!isAdmin) {
      const message = 'Permission denied. Only authenticated administrators can edit products.';
      showToast('Access Denied', message, 'error');
      return { success: false, message };
    }
    try {
      await updateProductInFirestore(updated);
      showToast('Product Updated', `${updated.name} updated successfully.`);
      return { success: true, product: updated };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not update product.';
      showToast('Update Failed', message, 'error');
      return { success: false, message };
    }
  };

  const deleteProduct = async (id: string): Promise<CatalogWriteResult> => {
    if (!isAdmin) {
      const message = 'Permission denied. Only authenticated administrators can delete products.';
      showToast('Access Denied', message, 'error');
      return { success: false, message };
    }
    try {
      await deleteProductFromFirestore(id);
      showToast('Product Deleted', 'Item removed from Firestore catalogue.', 'info');
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not delete product.';
      showToast('Delete Failed', message, 'error');
      return { success: false, message };
    }
  };

  const addReview = (reviewData: Omit<Review, 'id' | 'date'>) => {
    const newRev: Review = {
      ...reviewData,
      id: `rev-${Date.now()}`,
      date: new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    };
    setReviews(prev => [newRev, ...prev]);
    showToast('Review Submitted', 'Thank you for your valuable feedback!');
  };

  const submitInquiry = (inq: Omit<CustomerInquiry, 'id' | 'date' | 'status'>) => {
    const newInq: CustomerInquiry = {
      ...inq,
      id: `inq-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      status: 'new'
    };
    setInquiries(prev => [newInq, ...prev]);
    showToast('Message Received', 'Our bridal stylist will respond within 24 hours.');
  };

  const updateUserProfile = async (
    data: Partial<Pick<UserProfile, 'name' | 'phone'>>
  ): Promise<ProfileWriteResult> => {
    if (!firebaseUser) {
      const message = 'Please sign in to update your profile.';
      showToast('Sign In Required', message, 'error');
      return { success: false, message };
    }
    try {
      await saveUserProfile(firebaseUser.uid, {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
      });
      showToast('Profile Updated', 'Your contact details have been saved.');
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not update your profile.';
      showToast('Update Failed', message, 'error');
      return { success: false, message };
    }
  };

  const addAddress = async (addr: Omit<Address, 'id'>): Promise<ProfileWriteResult> => {
    if (!firebaseUser) {
      const message = 'Please sign in to save a delivery address.';
      showToast('Sign In Required', message, 'error');
      return { success: false, message };
    }
    try {
      await addUserAddress(firebaseUser.uid, addr);
      showToast('Address Saved', 'New delivery address added.');
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save delivery address.';
      showToast('Save Failed', message, 'error');
      return { success: false, message };
    }
  };

  const deleteAddress = async (id: string): Promise<ProfileWriteResult> => {
    if (!firebaseUser) {
      const message = 'Please sign in to manage your saved addresses.';
      showToast('Sign In Required', message, 'error');
      return { success: false, message };
    }
    try {
      await deleteUserAddress(firebaseUser.uid, id);
      showToast('Address Removed', 'Delivery address removed.', 'info');
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not remove delivery address.';
      showToast('Delete Failed', message, 'error');
      return { success: false, message };
    }
  };

  return (
    <ShopContext.Provider
      value={{
        products,
        categories,
        catalogLoading,
        catalogError,
        profileLoading,
        profileError,
        cart,
        wishlist,
        orders,
        coupons,
        appliedCoupon,
        reviews,
        inquiries,
        user,
        isCartOpen,
        toasts,
        setIsCartOpen,
        showToast,
        dismissToast,
        addToCart,
        removeFromCart,
        updateCartQuantity,
        clearCart,
        cartSubtotal,
        cartDiscount,
        cartShippingFee,
        cartTax,
        cartTotal,
        toggleWishlist,
        isInWishlist,
        moveToCartFromWishlist,
        applyCoupon,
        removeCoupon,
        createOrder,
        updateOrderStatus,
        getOrderById,
        addProduct,
        updateProduct,
        deleteProduct,
        addReview,
        submitInquiry,
        updateUserProfile,
        addAddress,
        deleteAddress
      }}
    >
      {children}
    </ShopContext.Provider>
  );
};

export const useShop = () => {
  const context = useContext(ShopContext);
  if (!context) {
    throw new Error('useShop must be used within a ShopProvider');
  }
  return context;
};
