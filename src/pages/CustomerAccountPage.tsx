import React, { useState, useEffect } from 'react';
import { User, Package, MapPin, Heart, ShieldCheck, Plus, Trash2, Mail, LogOut, RefreshCw, AlertTriangle, Loader2, LogIn } from 'lucide-react';
import { useShop } from '../context/ShopContext';
import { useAuth } from '../context/AuthContext';
import { Order } from '../types';
import { EmailConfirmationModal } from '../components/EmailConfirmationModal';
import type { AuthModalMode } from '../components/AuthModal';

type AccountTab = 'orders' | 'addresses' | 'wishlist' | 'profile';

interface CustomerAccountPageProps {
  onNavigate: (view: string, param?: string) => void;
  onTrackOrder: (orderId: string) => void;
  onOpenAuth: (mode?: AuthModalMode) => void;
  initialTab?: AccountTab;
}

export const CustomerAccountPage: React.FC<CustomerAccountPageProps> = ({
  onNavigate,
  onTrackOrder,
  onOpenAuth,
  initialTab = 'orders',
}) => {
  const {
    user,
    orders,
    wishlist,
    products,
    moveToCartFromWishlist,
    toggleWishlist,
    addAddress,
    deleteAddress,
    updateUserProfile,
    profileLoading,
    profileError,
    showToast
  } = useShop();

  const {
    firebaseUser,
    authLoading,
    isAuthenticated,
    isEmailVerified,
    isAdmin,
    logout,
    resendVerificationEmail,
    refreshAuthUser,
    updateDisplayName,
    resetPassword
  } = useAuth();

  const [activeTab, setActiveTab] = useState<AccountTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [selectedOrderForEmail, setSelectedOrderForEmail] = useState<Order | null>(null);
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [profileName, setProfileName] = useState(user.name);
  const [profilePhone, setProfilePhone] = useState(user.phone);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFormError, setProfileFormError] = useState<string | null>(null);

  // Address modal form
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressFormError, setAddressFormError] = useState<string | null>(null);
  const [deletingAddressId, setDeletingAddressId] = useState<string | null>(null);
  const [newFullName, setNewFullName] = useState(user.name);
  const [newPhone, setNewPhone] = useState(user.phone);
  const [newLine1, setNewLine1] = useState('');
  const [newLine2, setNewLine2] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newState, setNewState] = useState('');
  const [newPincode, setNewPincode] = useState('');

  useEffect(() => {
    setProfileName(user.name);
    setProfilePhone(user.phone);
    setNewFullName(user.name);
    setNewPhone(user.phone);
  }, [user.name, user.phone]);

  const handleResendVerification = async () => {
    setVerificationBusy(true);
    try {
      const res = await resendVerificationEmail();
      showToast(res.success ? 'Verification Email Sent' : 'Verification Error', res.message, res.success ? 'success' : 'error');
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleRefreshVerification = async () => {
    setVerificationBusy(true);
    try {
      const res = await refreshAuthUser();
      showToast(res.success ? 'Status Checked' : 'Error', res.message, res.success ? 'info' : 'error');
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleLogout = async () => {
    const res = await logout();
    showToast(res.success ? 'Signed Out' : 'Sign Out Error', res.message, res.success ? 'info' : 'error');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setProfileFormError(null);
    setSavingProfile(true);
    try {
      const trimmedName = profileName.trim();
      const trimmedPhone = profilePhone.trim();

      if (trimmedName.length > 150) {
        setProfileFormError('Full name must be 150 characters or fewer.');
        return;
      }
      if (trimmedPhone.length > 25) {
        setProfileFormError('Phone number must be 25 characters or fewer.');
        return;
      }

      if (trimmedName && trimmedName !== user.name) {
        const authRes = await updateDisplayName(trimmedName);
        if (!authRes.success) {
          setProfileFormError(authRes.message);
          showToast('Update Failed', authRes.message, 'error');
          return;
        }
      }

      const result = await updateUserProfile({ name: trimmedName, phone: trimmedPhone });
      if (!result.success) {
        setProfileFormError(result.message || 'Could not save profile changes.');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!firebaseUser?.email) return;
    const res = await resetPassword(firebaseUser.email);
    showToast(res.success ? 'Password Reset' : 'Error', res.message, res.success ? 'info' : 'error');
  };

  const handleCreateAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingAddress) return;
    setAddressFormError(null);

    if (!newFullName.trim() || !newPhone.trim() || !newLine1.trim() || !newCity.trim() || !newPincode.trim()) {
      setAddressFormError('Please fill in all required address fields.');
      return;
    }

    setSavingAddress(true);
    try {
      const result = await addAddress({
        fullName: newFullName.trim(),
        phone: newPhone.trim(),
        addressLine1: newLine1.trim(),
        addressLine2: newLine2.trim(),
        city: newCity.trim(),
        state: newState.trim(),
        pincode: newPincode.trim(),
        isDefault: user.addresses.length === 0
      });

      if (result.success) {
        setShowAddressModal(false);
        setAddressFormError(null);
        setNewLine1('');
        setNewLine2('');
        setNewCity('');
        setNewState('');
        setNewPincode('');
      } else {
        setAddressFormError(result.message || 'Could not save delivery address.');
      }
    } finally {
      setSavingAddress(false);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    if (deletingAddressId) return;
    setDeletingAddressId(id);
    try {
      await deleteAddress(id);
    } finally {
      setDeletingAddressId(null);
    }
  };

  const wishlistProducts = products.filter(p => wishlist.includes(p.id));
  const displayName = user.name || user.email || 'Patron';

  if (authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#581C4E] mx-auto" />
        <p className="text-xs text-[#845377]">Loading your SareeAura account...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
        <div className="bg-white p-8 sm:p-10 rounded-2xl border border-[#E8DEC8] text-center space-y-4 shadow-xs">
          <div className="w-16 h-16 rounded-full bg-[#3B1637] text-[#E8C888] flex items-center justify-center mx-auto shadow-md">
            <User className="w-8 h-8" />
          </div>
          <h1 className="font-serif text-3xl text-[#3B1637] font-semibold">Your SareeAura Account</h1>
          <p className="text-xs sm:text-sm text-[#7B6976] max-w-md mx-auto leading-relaxed">
            Sign in or create an account to view your orders, manage saved delivery addresses, verify your email, and save favourite sarees.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              onClick={() => onOpenAuth('login')}
              className="w-full sm:w-auto px-7 py-2.5 rounded-full bg-[#581C4E] hover:bg-[#3B1637] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shadow-sm"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In</span>
            </button>
            <button
              onClick={() => onOpenAuth('register')}
              className="w-full sm:w-auto px-7 py-2.5 rounded-full border border-[#581C4E] text-[#581C4E] hover:bg-[#581C4E]/5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              Create Account
            </button>
          </div>
          <div className="pt-4 border-t border-[#E8DEC8] flex items-center justify-center gap-6 text-xs text-[#581C4E]">
            <button onClick={() => onNavigate('track-order')} className="hover:underline font-medium cursor-pointer">
              Track an Order
            </button>
            <button onClick={() => onNavigate('shop')} className="hover:underline font-medium cursor-pointer">
              Explore Collections
            </button>
          </div>
        </div>

        {/* Preserve wishlist visibility for browsing visitors */}
        {wishlistProducts.length > 0 && (
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-semibold text-[#3B1637]">
              Saved in This Browser ({wishlistProducts.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {wishlistProducts.map(p => (
                <div key={p.id} className="bg-white p-4 rounded-xl border border-[#E8DEC8] flex gap-3 shadow-xs">
                  <img
                    src={p.images[0]}
                    alt={p.name}
                    referrerPolicy="no-referrer"
                    className="w-20 h-28 object-cover rounded-md bg-[#FAF7F2]"
                  />
                  <div className="flex-1 flex flex-col justify-between text-xs">
                    <div>
                      <p className="font-semibold text-[#221C20] line-clamp-1">{p.name}</p>
                      <p className="text-[11px] text-[#845377]">{p.fabric}</p>
                      <p className="font-bold text-[#581C4E] mt-1 tabular-nums">₹{p.price.toLocaleString('en-IN')}</p>
                    </div>
                    <div className="flex items-center gap-2 pt-2">
                      <button
                        onClick={() => moveToCartFromWishlist(p)}
                        className="px-3 py-1.5 bg-[#581C4E] text-white rounded-md font-semibold text-[11px] hover:bg-[#3B1637] transition-colors cursor-pointer"
                      >
                        Move to Bag
                      </button>
                      <button
                        onClick={() => toggleWishlist(p.id)}
                        className="text-[#845377] hover:text-red-700 text-[11px] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      {/* Account Header */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl border border-[#E8DEC8] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-[#3B1637] text-white flex items-center justify-center font-serif text-2xl font-bold shadow-md">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="font-serif text-2xl font-semibold text-[#3B1637]">{displayName}</h1>
            <p className="text-xs text-[#845377]">
              {user.email}{user.phone ? ` · ${user.phone}` : ''}
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-medium inline-flex items-center gap-1 ${
                  isEmailVerified
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {isEmailVerified ? <ShieldCheck className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                <span>{isEmailVerified ? 'Email Verified' : 'Email Not Verified'}</span>
              </span>
              {isAdmin && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#FAF7F2] text-[#581C4E] border border-[#E8DEC8] font-medium">
                  Admin Account
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <button
              onClick={() => onNavigate('admin')}
              className="px-4 py-2 text-xs font-semibold rounded-full bg-[#581C4E] text-white hover:bg-[#3B1637] transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Dashboard</span>
            </button>
          )}
          <button
            onClick={handleLogout}
            className="px-4 py-2 text-xs font-semibold rounded-full border border-[#E8DEC8] text-[#7B6976] hover:border-red-300 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Email Verification Banner */}
      {!isEmailVerified && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Mail className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-semibold text-amber-900">Please verify your email address</p>
              <p className="text-amber-800 mt-0.5">
                We sent a verification link to <strong>{user.email}</strong>. Verify your email to keep your SareeAura account secure.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleResendVerification}
              disabled={verificationBusy}
              className="px-3.5 py-1.5 rounded-full bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {verificationBusy ? 'Sending...' : 'Resend Email'}
            </button>
            <button
              onClick={handleRefreshVerification}
              disabled={verificationBusy}
              className="px-3 py-1.5 rounded-full border border-amber-300 bg-white hover:bg-amber-100 disabled:opacity-60 text-amber-900 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${verificationBusy ? 'animate-spin' : ''}`} />
              <span>I&apos;ve Verified</span>
            </button>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-[#E8DEC8] gap-6 text-xs sm:text-sm font-semibold">
        <button
          onClick={() => setActiveTab('orders')}
          className={`pb-3 border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'orders' ? 'border-[#581C4E] text-[#581C4E]' : 'border-transparent text-[#7B6976] hover:text-[#3B1637]'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>My Orders ({orders.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('addresses')}
          className={`pb-3 border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'addresses' ? 'border-[#581C4E] text-[#581C4E]' : 'border-transparent text-[#7B6976] hover:text-[#3B1637]'
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>Saved Addresses ({user.addresses.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('wishlist')}
          className={`pb-3 border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'wishlist' ? 'border-[#581C4E] text-[#581C4E]' : 'border-transparent text-[#7B6976] hover:text-[#3B1637]'
          }`}
        >
          <Heart className="w-4 h-4" />
          <span>Saved Sarees ({wishlist.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('profile')}
          className={`pb-3 border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'profile' ? 'border-[#581C4E] text-[#581C4E]' : 'border-transparent text-[#7B6976] hover:text-[#3B1637]'
          }`}
        >
          <User className="w-4 h-4" />
          <span>Account Settings</span>
        </button>
      </div>

      {/* Tab 1: Orders */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="bg-white p-12 text-center rounded-2xl border border-[#E8DEC8] space-y-3">
              <Package className="w-10 h-10 mx-auto text-[#845377] opacity-60" />
              <p className="font-serif text-lg text-[#3B1637]">No orders placed yet</p>
              <button
                onClick={() => onNavigate('shop')}
                className="px-5 py-2 rounded-full bg-[#581C4E] text-white text-xs font-semibold"
              >
                Start Shopping
              </button>
            </div>
          ) : (
            orders.map(order => (
              <div key={order.id} className="bg-white p-6 rounded-2xl border border-[#E8DEC8] space-y-4 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E8DEC8]">
                  <div className="flex items-center gap-3">
                    <span className="font-serif text-lg font-semibold text-[#3B1637]">{order.orderNumber}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#FAF7F2] text-[#581C4E] border border-[#E8DEC8] font-medium capitalize">
                      {order.orderStatus.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-xs text-[#845377]">
                    Placed on {new Date(order.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </div>
                </div>

                <div className="space-y-3">
                  {order.items.map(item => (
                    <div key={item.id} className="flex items-center justify-between gap-4 text-xs">
                      <div className="flex items-center gap-3">
                        <img
                          src={item.product.images[0]}
                          alt={item.product.name}
                          referrerPolicy="no-referrer"
                          className="w-12 h-16 object-cover rounded-md bg-[#FAF7F2]"
                        />
                        <div>
                          <p className="font-semibold text-[#221C20]">{item.product.name}</p>
                          <p className="text-[11px] text-[#845377]">Qty: {item.quantity} · Color: {item.selectedColor || item.product.color}</p>
                        </div>
                      </div>
                      <span className="font-semibold tabular-nums text-[#221C20]">
                        ₹{(item.unitPrice * item.quantity).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#E8DEC8] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="text-[#845377]">Total Paid: </span>
                    <strong className="text-sm text-[#581C4E] tabular-nums">₹{order.total.toLocaleString('en-IN')}</strong>
                    <span className="text-[11px] text-[#845377] ml-2">({order.paymentMethod.toUpperCase()})</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setSelectedOrderForEmail(order)}
                      className="px-3.5 py-1.5 rounded-md border border-[#581C4E] text-[#581C4E] hover:bg-[#581C4E] hover:text-white transition-colors cursor-pointer"
                    >
                      View Receipt / Email
                    </button>
                    <button
                      onClick={() => onTrackOrder(order.id)}
                      className="px-4 py-1.5 rounded-md bg-[#581C4E] text-white font-medium hover:bg-[#3B1637] transition-colors cursor-pointer"
                    >
                      Track Order
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 2: Addresses */}
      {activeTab === 'addresses' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-serif text-lg font-semibold text-[#3B1637]">Delivery Addresses</h2>
            <button
              onClick={() => {
                setAddressFormError(null);
                setShowAddressModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#581C4E] text-white text-xs font-semibold hover:bg-[#3B1637] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add New Address</span>
            </button>
          </div>

          {profileError && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
              {profileError}
            </div>
          )}

          {profileLoading ? (
            <div className="bg-white p-10 text-center rounded-2xl border border-[#E8DEC8] space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#581C4E] mx-auto" />
              <p className="text-xs text-[#845377]">Loading saved addresses...</p>
            </div>
          ) : user.addresses.length === 0 ? (
            <div className="bg-white p-10 text-center rounded-2xl border border-[#E8DEC8] space-y-2">
              <MapPin className="w-8 h-8 mx-auto text-[#845377] opacity-60" />
              <p className="font-serif text-lg text-[#3B1637]">No saved addresses yet</p>
              <p className="text-xs text-[#7B6976]">Add a delivery address to sync it securely with your account.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {user.addresses.map(addr => (
                <div key={addr.id} className="bg-white p-5 rounded-2xl border border-[#E8DEC8] space-y-2 relative shadow-xs">
                  {addr.isDefault && (
                    <span className="absolute top-4 right-4 text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-medium">
                      Default Address
                    </span>
                  )}
                  <p className="font-semibold text-xs text-[#3B1637]">{addr.fullName}</p>
                  <p className="text-xs text-[#5B4856] leading-relaxed">
                    {addr.addressLine1}{addr.addressLine2 ? `, ${addr.addressLine2}` : ''}<br />
                    {addr.city}{addr.state ? `, ${addr.state}` : ''} – <strong>{addr.pincode}</strong>
                  </p>
                  <p className="text-xs text-[#845377]">Phone: {addr.phone}</p>
                  <div className="pt-2 flex justify-end">
                    <button
                      onClick={() => handleDeleteAddress(addr.id)}
                      disabled={deletingAddressId === addr.id}
                      className="text-xs text-red-600 hover:text-red-700 disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                    >
                      {deletingAddressId === addr.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Trash2 className="w-3 h-3" />
                      )}
                      <span>{deletingAddressId === addr.id ? 'Removing...' : 'Remove'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Wishlist */}
      {activeTab === 'wishlist' && (
        <div className="space-y-4">
          <h2 className="font-serif text-lg font-semibold text-[#3B1637]">Your Saved Weaves</h2>
          {wishlistProducts.length === 0 ? (
            <div className="bg-white p-12 text-center rounded-2xl border border-[#E8DEC8] space-y-2">
              <Heart className="w-10 h-10 mx-auto text-[#845377] opacity-60" />
              <p className="font-serif text-lg text-[#3B1637]">No sarees saved in wishlist</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {wishlistProducts.map(p => (
                <div key={p.id} className="bg-white p-4 rounded-xl border border-[#E8DEC8] flex gap-3 shadow-xs">
                  <img
                    src={p.images[0]}
                    alt={p.name}
                    referrerPolicy="no-referrer"
                    className="w-20 h-28 object-cover rounded-md bg-[#FAF7F2]"
                  />
                  <div className="flex-1 flex flex-col justify-between text-xs">
                    <div>
                      <p className="font-semibold text-[#221C20] line-clamp-1">{p.name}</p>
                      <p className="text-[11px] text-[#845377]">{p.fabric}</p>
                      <p className="font-bold text-[#581C4E] mt-1 tabular-nums">₹{p.price.toLocaleString('en-IN')}</p>
                    </div>
                    <div className="flex items-center gap-2 pt-2">
                      <button
                        onClick={() => moveToCartFromWishlist(p)}
                        className="px-3 py-1.5 bg-[#581C4E] text-white rounded-md font-semibold text-[11px] hover:bg-[#3B1637] transition-colors"
                      >
                        Move to Bag
                      </button>
                      <button
                        onClick={() => toggleWishlist(p.id)}
                        className="text-[#845377] hover:text-red-700 text-[11px]"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Profile Settings */}
      {activeTab === 'profile' && (
        <div className="bg-white p-6 rounded-2xl border border-[#E8DEC8] max-w-xl space-y-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-semibold text-[#3B1637]">Personal Information</h2>
            {profileLoading && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#845377]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Syncing...</span>
              </span>
            )}
          </div>

          {profileError && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">
              {profileError}
            </div>
          )}

          {profileFormError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs">
              {profileFormError}
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-3 text-xs">
            <div>
              <label className="block text-[#3B1637] font-medium mb-1">Full Name</label>
              <input
                type="text"
                maxLength={150}
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="w-full p-2.5 border border-[#E8DEC8] rounded-md focus:outline-none focus:border-[#581C4E]"
              />
            </div>
            <div>
              <label className="block text-[#3B1637] font-medium mb-1">Email Address</label>
              <input
                type="email"
                value={user.email}
                readOnly
                disabled
                className="w-full p-2.5 border border-[#E8DEC8] rounded-md bg-[#FAF7F2] text-[#7B6976]"
              />
              <p className="text-[11px] text-[#845377] mt-1">
                Status: {isEmailVerified ? 'Verified' : 'Pending verification'}
              </p>
            </div>
            <div>
              <label className="block text-[#3B1637] font-medium mb-1">Phone Number</label>
              <input
                type="tel"
                maxLength={25}
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full p-2.5 border border-[#E8DEC8] rounded-md focus:outline-none focus:border-[#581C4E]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2 rounded-full bg-[#581C4E] hover:bg-[#3B1637] disabled:opacity-60 text-white font-semibold transition-colors cursor-pointer inline-flex items-center gap-2"
              >
                {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{savingProfile ? 'Saving...' : 'Save Changes'}</span>
              </button>
              <button
                type="button"
                onClick={handleSendPasswordReset}
                className="px-4 py-2 rounded-full border border-[#581C4E] text-[#581C4E] hover:bg-[#581C4E]/5 font-semibold transition-colors cursor-pointer"
              >
                Send Password Reset Email
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Address Modal */}
      {showAddressModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="font-serif text-xl font-semibold text-[#3B1637]">Add Delivery Address</h3>
            {addressFormError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs">
                {addressFormError}
              </div>
            )}
            <form onSubmit={handleCreateAddress} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Recipient Name</label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  className="w-full p-2 border border-[#E8DEC8] rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Phone</label>
                <input
                  type="tel"
                  required
                  maxLength={25}
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="w-full p-2 border border-[#E8DEC8] rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Address Line 1</label>
                <input
                  type="text"
                  required
                  maxLength={250}
                  value={newLine1}
                  onChange={(e) => setNewLine1(e.target.value)}
                  placeholder="House, Flat or Street"
                  className="w-full p-2 border border-[#E8DEC8] rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Address Line 2 (Optional)</label>
                <input
                  type="text"
                  maxLength={250}
                  value={newLine2}
                  onChange={(e) => setNewLine2(e.target.value)}
                  placeholder="Area, Colony or Apartment"
                  className="w-full p-2 border border-[#E8DEC8] rounded-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium mb-1">City</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    className="w-full p-2 border border-[#E8DEC8] rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">State (Optional)</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={newState}
                    onChange={(e) => setNewState(e.target.value)}
                    className="w-full p-2 border border-[#E8DEC8] rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">PIN Code</label>
                <input
                  type="text"
                  required
                  maxLength={12}
                  value={newPincode}
                  onChange={(e) => setNewPincode(e.target.value)}
                  className="w-full p-2 border border-[#E8DEC8] rounded-md"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingAddress}
                  onClick={() => {
                    setShowAddressModal(false);
                    setAddressFormError(null);
                  }}
                  className="px-3 py-1.5 border border-[#E8DEC8] rounded-md text-[#845377] disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAddress}
                  className="px-4 py-1.5 bg-[#581C4E] text-white rounded-md font-semibold disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {savingAddress && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{savingAddress ? 'Saving...' : 'Save Address'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Email Preview Modal */}
      {selectedOrderForEmail && (
        <EmailConfirmationModal
          order={selectedOrderForEmail}
          onClose={() => setSelectedOrderForEmail(null)}
          onTrackOrder={onTrackOrder}
        />
      )}
    </div>
  );
};
