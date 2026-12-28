import React, { useState, useRef, useEffect } from 'react';
import { Search, Heart, ShoppingBag, User, Menu, X, ChevronDown, ShieldCheck, LogOut, LogIn } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useShop } from '../context/ShopContext';
import { useAuth } from '../context/AuthContext';
import type { AuthModalMode } from './AuthModal';

interface HeaderProps {
  currentView: string;
  onNavigate: (view: string, param?: string) => void;
  onSearchOpen: () => void;
  onOpenAuth: (mode?: AuthModalMode) => void;
}

export const Header: React.FC<HeaderProps> = ({ currentView, onNavigate, onSearchOpen, onOpenAuth }) => {
  const { cart, wishlist, setIsCartOpen, categories, showToast } = useShop();
  const { firebaseUser, isAuthenticated, isAdmin, isEmailVerified, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collectionsDropdownOpen, setCollectionsDropdownOpen] = useState(false);
  const [mobileCollectionsOpen, setMobileCollectionsOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const collectionsRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const displayName = firebaseUser?.displayName || firebaseUser?.email || 'Account';

  const handleLogout = async () => {
    const res = await logout();
    showToast(res.success ? 'Signed Out' : 'Sign Out Error', res.message, res.success ? 'info' : 'error');
    if (res.success && currentView === 'admin') {
      onNavigate('home');
    }
  };

  // Close dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (collectionsRef.current && !collectionsRef.current.contains(event.target as Node)) {
        setCollectionsDropdownOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const wishlistCount = wishlist.length;

  return (
    <header className="sticky top-0 z-40 bg-[#FAF7F2]/95 backdrop-blur-md border-b border-[#E8DEC8]/60 transition-all duration-200">
      {/* Top Announcement Bar */}
      <div className="bg-[#3B1637] text-[#FAF7F2] py-2 px-4 text-xs font-sans tracking-wide">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-center sm:text-left">
          <div className="flex-1 flex items-center justify-center sm:justify-start gap-4">
            <span className="hidden sm:inline text-[#D4AF37] font-medium">SPECIAL OFFER</span>
            <span className="text-xs sm:text-sm font-light">
              Free Express Shipping on Orders Above ₹3,000 &nbsp;·&nbsp; Use code <strong className="text-[#D4AF37] font-semibold tracking-wider">WELCOME10</strong> for 10% off
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-6 text-[11px] text-[#E8D4C8]">
            <button
              onClick={() => onNavigate('stores')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Find a Boutique
            </button>
            <span className="text-[#845377]">|</span>
            <button
              onClick={() => onNavigate('track-order')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Track Order
            </button>
            <span className="text-[#845377]">|</span>
            {isAuthenticated ? (
              <button
                onClick={() => onNavigate('account')}
                className="flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#581C4E] text-[#F3E5AB] hover:bg-[#6E2462] transition-colors text-[11px] font-medium cursor-pointer"
                title="View your account"
              >
                <ShieldCheck className="w-3 h-3" />
                <span className="max-w-[120px] truncate">{displayName}</span>
              </button>
            ) : (
              <button
                onClick={() => onOpenAuth('login')}
                className="flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#581C4E] text-[#F3E5AB] hover:bg-[#6E2462] transition-colors text-[11px] font-medium cursor-pointer"
              >
                <LogIn className="w-3 h-3" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Navigation Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20 gap-4">
          {/* Mobile menu trigger */}
          <div className="flex items-center lg:hidden">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-[#3B1637] hover:text-[#581C4E] focus:outline-none"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>

          {/* Brand Logo Zone */}
          <button
            onClick={() => onNavigate('home')}
            className="flex items-center cursor-pointer text-left focus:outline-none"
          >
            <BrandLogo />
          </button>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-8">
            <button
              onClick={() => onNavigate('home')}
              className={`text-sm font-medium transition-colors cursor-pointer relative py-1 ${
                currentView === 'home'
                  ? 'text-[#581C4E] font-semibold'
                  : 'text-[#4A3E47] hover:text-[#581C4E]'
              }`}
            >
              Home
              {currentView === 'home' && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#581C4E] rounded-full" />
              )}
            </button>

            <button
              onClick={() => onNavigate('shop')}
              className={`text-sm font-medium transition-colors cursor-pointer relative py-1 ${
                currentView === 'shop'
                  ? 'text-[#581C4E] font-semibold'
                  : 'text-[#4A3E47] hover:text-[#581C4E]'
              }`}
            >
              Shop All
              {currentView === 'shop' && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#581C4E] rounded-full" />
              )}
            </button>

            {/* Collections Dropdown */}
            <div
              ref={collectionsRef}
              className="relative"
              onMouseEnter={() => setCollectionsDropdownOpen(true)}
              onMouseLeave={() => setCollectionsDropdownOpen(false)}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setCollectionsDropdownOpen(prev => !prev);
                }}
                className={`flex items-center gap-1.5 text-sm font-medium transition-colors py-1 cursor-pointer ${
                  collectionsDropdownOpen || (currentView === 'shop')
                    ? 'text-[#581C4E] font-semibold'
                    : 'text-[#4A3E47] hover:text-[#581C4E]'
                }`}
                aria-expanded={collectionsDropdownOpen}
                aria-haspopup="true"
              >
                <span>Collections</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${collectionsDropdownOpen ? 'rotate-180 text-[#581C4E]' : ''}`} />
              </button>

              {collectionsDropdownOpen && (
                <div className="absolute top-full left-0 w-80 pt-2 shadow-2xl animate-in fade-in slide-in-from-top-1 z-50">
                  <div className="bg-[#FAF7F2] border border-[#E8DEC8] rounded-xl shadow-xl p-2 divide-y divide-[#EFE5D5]">
                    <div className="py-1 space-y-1">
                      {categories.map(cat => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setCollectionsDropdownOpen(false);
                            onNavigate('shop', cat.name);
                          }}
                          className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-[#F2ECE1] rounded-lg transition-colors flex items-center gap-3 group cursor-pointer"
                        >
                          <img
                            src={cat.image}
                            alt={cat.name}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover shrink-0 border border-[#E8DEC8] group-hover:border-[#581C4E] shadow-xs transition-colors"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-[#3B1637] group-hover:text-[#581C4E] transition-colors truncate">
                              {cat.name}
                            </div>
                            <div className="text-[10px] text-[#845377] truncate">
                              {cat.subtitle}
                            </div>
                          </div>
                          <span className="text-xs text-[#845377] group-hover:translate-x-0.5 transition-transform opacity-40 group-hover:opacity-100">
                            ›
                          </span>
                        </button>
                      ))}
                    </div>
                    <div className="pt-2 px-3 pb-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setCollectionsDropdownOpen(false);
                          onNavigate('shop');
                        }}
                        className="w-full text-left text-xs font-bold text-[#581C4E] hover:underline flex items-center justify-between cursor-pointer py-1"
                      >
                        <span>View All Handcrafted Collections</span>
                        <span>→</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => onNavigate('about')}
              className={`text-sm font-medium transition-colors cursor-pointer relative py-1 ${
                currentView === 'about'
                  ? 'text-[#581C4E] font-semibold'
                  : 'text-[#4A3E47] hover:text-[#581C4E]'
              }`}
            >
              About
              {currentView === 'about' && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#581C4E] rounded-full" />
              )}
            </button>

            <button
              onClick={() => onNavigate('stores')}
              className={`text-sm font-medium transition-colors cursor-pointer relative py-1 ${
                currentView === 'stores'
                  ? 'text-[#581C4E] font-semibold'
                  : 'text-[#4A3E47] hover:text-[#581C4E]'
              }`}
            >
              Boutiques
              {currentView === 'stores' && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#581C4E] rounded-full" />
              )}
            </button>

            <button
              onClick={() => onNavigate('contact')}
              className={`text-sm font-medium transition-colors cursor-pointer relative py-1 ${
                currentView === 'contact'
                  ? 'text-[#581C4E] font-semibold'
                  : 'text-[#4A3E47] hover:text-[#581C4E]'
              }`}
            >
              Contact
              {currentView === 'contact' && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#581C4E] rounded-full" />
              )}
            </button>

            {isAdmin && (
              <button
                onClick={() => onNavigate('admin')}
                className={`text-xs px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer border ${
                  currentView === 'admin'
                    ? 'bg-[#581C4E] text-white border-[#581C4E]'
                    : 'text-[#581C4E] border-[#581C4E] hover:bg-[#581C4E]/10'
                }`}
              >
                Admin Panel
              </button>
            )}
          </nav>

          {/* Right Action Icons (Search, Account, Wishlist, Cart) */}
          <div className="flex items-center gap-2 sm:gap-4">
            {/* Search Button */}
            <button
              onClick={onSearchOpen}
              className="p-2 text-[#3B1637] hover:text-[#581C4E] transition-colors rounded-full hover:bg-[#F2ECE1] cursor-pointer"
              aria-label="Search sarees"
            >
              <Search className="w-5 h-5 stroke-[1.75]" />
            </button>

            {/* Account Dropdown */}
            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                className="p-2 text-[#3B1637] hover:text-[#581C4E] transition-colors rounded-full hover:bg-[#F2ECE1] cursor-pointer relative"
                aria-label="User Account"
              >
                <User className="w-5 h-5 stroke-[1.75]" />
                {isAuthenticated && (
                  <span
                    className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${
                      isEmailVerified ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                )}
              </button>

              {userDropdownOpen && (
                <div
                  className="absolute right-0 top-full mt-2 w-60 bg-[#FAF7F2] border border-[#E8DEC8] rounded-xl shadow-xl py-2 z-50 text-left animate-in fade-in"
                  onClick={() => setUserDropdownOpen(false)}
                >
                  {isAuthenticated ? (
                    <>
                      <div className="px-4 py-2 border-b border-[#EFE5D5]">
                        <p className="text-[11px] text-[#845377]">Signed in as</p>
                        <p className="text-sm font-semibold text-[#3B1637] truncate">{displayName}</p>
                        <p className="text-[11px] text-[#7B6976] truncate">{firebaseUser?.email}</p>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span
                            className={`text-[10px] inline-block px-1.5 py-0.5 rounded font-medium ${
                              isEmailVerified
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {isEmailVerified ? 'Verified' : 'Unverified'}
                          </span>
                          {isAdmin && (
                            <span className="text-[10px] inline-block px-1.5 py-0.5 rounded bg-[#F2ECE1] text-[#581C4E] font-medium">
                              Admin
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        onClick={() => onNavigate('account')}
                        className="w-full text-left px-4 py-2 text-xs text-[#3B1637] hover:bg-[#F2ECE1] transition-colors cursor-pointer"
                      >
                        My Orders & Addresses
                      </button>

                      <button
                        onClick={() => onNavigate('track-order')}
                        className="w-full text-left px-4 py-2 text-xs text-[#3B1637] hover:bg-[#F2ECE1] transition-colors cursor-pointer"
                      >
                        Track Shipment
                      </button>

                      {isAdmin && (
                        <button
                          onClick={() => onNavigate('admin')}
                          className="w-full text-left px-4 py-2 text-xs font-semibold text-[#581C4E] hover:bg-[#F2ECE1] transition-colors cursor-pointer"
                        >
                          Open Admin Dashboard
                        </button>
                      )}

                      <div className="border-t border-[#EFE5D5] mt-1 pt-1">
                        <button
                          onClick={handleLogout}
                          className="w-full text-left px-4 py-2 text-xs text-red-700 hover:bg-red-50 transition-colors cursor-pointer flex items-center justify-between"
                        >
                          <span>Sign Out</span>
                          <LogOut className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="px-4 py-2.5 border-b border-[#EFE5D5]">
                        <p className="text-sm font-semibold text-[#3B1637]">Welcome to SareeAura</p>
                        <p className="text-[11px] text-[#7B6976] mt-0.5">
                          Sign in to manage orders, addresses, and saved sarees.
                        </p>
                      </div>

                      <div className="px-3 py-2 space-y-1.5">
                        <button
                          onClick={() => onOpenAuth('login')}
                          className="w-full py-2 px-3 rounded-lg bg-[#581C4E] hover:bg-[#3B1637] text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Sign In
                        </button>
                        <button
                          onClick={() => onOpenAuth('register')}
                          className="w-full py-2 px-3 rounded-lg border border-[#581C4E] text-[#581C4E] hover:bg-[#581C4E]/5 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Create Account
                        </button>
                      </div>

                      <div className="border-t border-[#EFE5D5] pt-1">
                        <button
                          onClick={() => onNavigate('track-order')}
                          className="w-full text-left px-4 py-2 text-xs text-[#3B1637] hover:bg-[#F2ECE1] transition-colors cursor-pointer"
                        >
                          Track Shipment
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Wishlist Icon */}
            <button
              onClick={() => onNavigate('wishlist')}
              className="p-2 text-[#3B1637] hover:text-[#581C4E] transition-colors rounded-full hover:bg-[#F2ECE1] relative cursor-pointer"
              aria-label="Wishlist"
            >
              <Heart className="w-5 h-5 stroke-[1.75]" />
              {wishlistCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-[#581C4E] text-[#FAF7F2] text-[10px] font-bold rounded-full flex items-center justify-center">
                  {wishlistCount}
                </span>
              )}
            </button>

            {/* Shopping Bag / Cart */}
            <button
              onClick={() => setIsCartOpen(true)}
              className="p-2 text-[#3B1637] hover:text-[#581C4E] transition-colors rounded-full hover:bg-[#F2ECE1] relative cursor-pointer"
              aria-label="Shopping Cart"
            >
              <ShoppingBag className="w-5 h-5 stroke-[1.75]" />
              {totalCartItems > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-[#581C4E] text-white text-[10px] font-bold rounded-full flex items-center justify-center animate-in zoom-in-50">
                  {totalCartItems}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[#E8DEC8] bg-[#FAF7F2] px-6 py-6 space-y-4 shadow-xl">
          <div className="flex flex-col space-y-3">
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('home');
              }}
              className="text-left font-serif text-lg text-[#3B1637]"
            >
              Home
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('shop');
              }}
              className="text-left font-serif text-lg text-[#3B1637]"
            >
              Shop All Sarees
            </button>

            {/* Mobile Collections Expandable Section */}
            <div className="border-y border-[#E8DEC8]/80 py-2">
              <button
                type="button"
                onClick={() => setMobileCollectionsOpen(prev => !prev)}
                className="w-full flex items-center justify-between font-serif text-lg text-[#3B1637] py-1 text-left"
              >
                <span>Collections</span>
                <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${mobileCollectionsOpen ? 'rotate-180 text-[#581C4E]' : ''}`} />
              </button>
              {mobileCollectionsOpen && (
                <div className="mt-2 pl-3 space-y-1.5 border-l-2 border-[#581C4E]/40 animate-in fade-in">
                  {categories.map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setMobileCollectionsOpen(false);
                        setMobileMenuOpen(false);
                        onNavigate('shop', cat.name);
                      }}
                      className="w-full text-left py-1.5 px-2 text-sm font-medium text-[#4A3E47] hover:text-[#581C4E] hover:bg-[#FAF7F2] rounded-lg flex items-center gap-2.5 transition-colors"
                    >
                      <img
                        src={cat.image}
                        alt={cat.name}
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 rounded-full object-cover shrink-0 border border-[#E8DEC8]"
                      />
                      <div className="flex-1 min-w-0">
                        <span className="truncate block font-semibold text-xs text-[#3B1637]">{cat.name}</span>
                        <span className="text-[10px] text-[#845377] block">{cat.subtitle}</span>
                      </div>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileCollectionsOpen(false);
                      setMobileMenuOpen(false);
                      onNavigate('shop');
                    }}
                    className="w-full text-left py-1.5 text-xs font-bold text-[#581C4E] hover:underline pt-2 block"
                  >
                    View All Collections →
                  </button>
                </div>
              )}
            </div>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('about');
              }}
              className="text-left font-serif text-lg text-[#3B1637]"
            >
              About Our Heritage
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('stores');
              }}
              className="text-left font-serif text-lg text-[#3B1637]"
            >
              Store Locations
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('contact');
              }}
              className="text-left font-serif text-lg text-[#3B1637]"
            >
              Contact Concierge
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('account');
              }}
              className="text-left font-serif text-lg text-[#3B1637]"
            >
              My Account & Orders
            </button>
            {isAdmin && (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('admin');
                }}
                className="text-left font-serif text-lg text-[#581C4E] font-semibold"
              >
                Admin Dashboard
              </button>
            )}
          </div>

          <div className="pt-4 border-t border-[#E8DEC8] flex items-center justify-between text-xs text-[#845377]">
            {isAuthenticated ? (
              <>
                <span className="truncate max-w-[65%]">{displayName}</span>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className="text-red-700 font-semibold underline cursor-pointer"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <div className="w-full flex items-center gap-3">
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('login');
                  }}
                  className="flex-1 py-2 rounded-full bg-[#581C4E] text-white font-semibold cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('register');
                  }}
                  className="flex-1 py-2 rounded-full border border-[#581C4E] text-[#581C4E] font-semibold cursor-pointer"
                >
                  Register
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
