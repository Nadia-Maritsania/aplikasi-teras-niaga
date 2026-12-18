import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Barcode,
  Building2,
  Check,
  CreditCard,
  Lock,
  MessageSquarePlus,
  Minus,
  Package,
  Plus,
  QrCode,
  Search,
  ShoppingCart,
  Tag,
  Trash2,
  UserCheck,
  Users,
  Utensils,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { dataService } from '../services/dataService';
import {
  AppUser,
  CartItem,
  MenuVariant,
  OrderType,
  PaymentMethod,
  Product,
  PromoRule,
  Shift,
  StoreSettings,
  Transaction,
} from '../types/pos';
import { formatRupiah } from '../utils/format';

interface PosViewProps {
  currentUser: AppUser;
  products: Product[];
  promos: PromoRule[];
  activeShift: Shift | null;
  settings: StoreSettings;
  onOpenShiftClick: () => void;
  onCloseShiftClick: () => void;
  onTransactionComplete: (tx: Transaction) => void;
}

type UnitFilter = 'semua' | 'toserba' | 'rumah_makan';

export const PosView: React.FC<PosViewProps> = ({
  products,
  promos,
  activeShift,
  settings,
  onOpenShiftClick,
  onCloseShiftClick,
  onTransactionComplete,
}) => {
  const [unitFilter, setUnitFilter] = useState<UnitFilter>('semua');
  const [categoryFilter, setCategoryFilter] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderType, setOrderType] = useState<OrderType>('retail');
  const [tableNumber, setTableNumber] = useState('');
  const [isMember, setIsMember] = useState(false);
  const [manualDiscount, setManualDiscount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('tunai');
  const [amountPaid, setAmountPaid] = useState<number>(0);
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [barcodeToast, setBarcodeToast] = useState<string>('');
  const [variantModalProduct, setVariantModalProduct] = useState<Product | null>(null);
  const [selectedSizeId, setSelectedSizeId] = useState<string>('');
  const [selectedFlavorId, setSelectedFlavorId] = useState<string>('');
  const [variantNote, setVariantNote] = useState<string>('');

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Auto-focus search/barcode input on mount & keyboard shortcuts
  useEffect(() => {
    searchInputRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2' || (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA')) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === 'Escape') {
        setSearchQuery('');
        setEditingNoteKey(null);
        setVariantModalProduct(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const categories = useMemo(() => {
    const relevant =
      unitFilter === 'semua'
        ? products
        : products.filter((p) => p.businessUnit === unitFilter);
    const set = new Set(relevant.map((p) => p.category));
    return ['Semua', ...Array.from(set)];
  }, [products, unitFilter]);

  useEffect(() => {
    setCategoryFilter('Semua');
  }, [unitFilter]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (unitFilter !== 'semua' && p.businessUnit !== unitFilter) return false;
      if (categoryFilter !== 'Semua' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, unitFilter, categoryFilter, searchQuery]);

  const hasRumahMakanInCart = useMemo(
    () => cart.some((item) => item.product.businessUnit === 'rumah_makan'),
    [cart]
  );

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0),
    [cart]
  );

  const todayDow = new Date().getDay();

  const eligibleTodayPromos = useMemo(() => {
    return promos.filter((p) => {
      if (!p.active || !p.autoApply) return false;
      if (p.activeDays.length > 0 && !p.activeDays.includes(todayDow)) return false;
      if (p.promoType === 'member' && !isMember) return false;
      return true;
    });
  }, [promos, todayDow, isMember]);

  const appliedPromos = useMemo(() => {
    if (cart.length === 0 || subtotal <= 0) return [];
    const results: { id: string; name: string; amount: number }[] = [];
    let remainingCartSubtotal = subtotal;

    for (const promo of eligibleTodayPromos) {
      if (remainingCartSubtotal <= 0) break;
      if (subtotal < promo.minSubtotal) continue;

      let rawDiscount = 0;

      if (promo.targetScope === 'all') {
        rawDiscount =
          promo.discountType === 'percent'
            ? Math.round((subtotal * promo.discountValue) / 100)
            : promo.discountValue;
      } else if (promo.targetScope === 'category') {
        const targetCat = promo.targetValue.trim().toLowerCase();
        const catSubtotal = cart
          .filter((c) => c.product.category.trim().toLowerCase() === targetCat)
          .reduce((sum, c) => sum + c.unitPrice * c.qty, 0);
        if (catSubtotal > 0) {
          rawDiscount =
            promo.discountType === 'percent'
              ? Math.round((catSubtotal * promo.discountValue) / 100)
              : Math.min(catSubtotal, promo.discountValue);
        }
      } else if (promo.targetScope === 'product') {
        const matchingItems = cart.filter(
          (c) =>
            c.product.id === promo.targetValue ||
            c.product.id.endsWith(`_${promo.targetValue}`)
        );
        for (const item of matchingItems) {
          const lineTotal = item.unitPrice * item.qty;
          const lineDisc =
            promo.discountType === 'percent'
              ? Math.round((lineTotal * promo.discountValue) / 100)
              : Math.min(lineTotal, promo.discountValue * item.qty);
          rawDiscount += lineDisc;
        }
      }

      const appliedAmount = Math.min(remainingCartSubtotal, Math.max(0, rawDiscount));
      if (appliedAmount > 0) {
        results.push({ id: promo.id, name: promo.name, amount: appliedAmount });
        remainingCartSubtotal -= appliedAmount;
      }
    }

    return results;
  }, [cart, subtotal, eligibleTodayPromos]);

  const autoPromoDiscount = useMemo(
    () => appliedPromos.reduce((sum, p) => sum + p.amount, 0),
    [appliedPromos]
  );

  const safeManualDiscount = Math.min(
    Math.max(0, subtotal - autoPromoDiscount),
    Math.max(0, manualDiscount)
  );
  const totalDiscount = autoPromoDiscount + safeManualDiscount;
  const afterDiscount = Math.max(0, subtotal - totalDiscount);
  const taxAmount = settings.taxEnabled
    ? Math.round((afterDiscount * (settings.taxRate + settings.serviceChargeRate)) / 100)
    : 0;
  const grandTotal = afterDiscount + taxAmount;
  const changeAmount = paymentMethod === 'tunai' ? Math.max(0, amountPaid - grandTotal) : 0;

  useEffect(() => {
    if (paymentMethod !== 'tunai') {
      setAmountPaid(grandTotal);
    }
  }, [grandTotal, paymentMethod]);

  const pushLineToCart = (
    product: Product,
    options?: {
      ukuran?: MenuVariant;
      levelRasa?: MenuVariant;
      note?: string;
    }
  ) => {
    const ukuran = options?.ukuran;
    const levelRasa = options?.levelRasa;
    const note = (options?.note || '').trim();
    const cartKey = `${product.id}__${ukuran?.id || ''}__${levelRasa?.id || ''}`;
    const variantLabel = [ukuran?.name, levelRasa?.name].filter(Boolean).join(', ');
    const unitPrice =
      product.sellPrice + (ukuran?.priceDelta || 0) + (levelRasa?.priceDelta || 0);

    setCart((prev) => {
      const existing = prev.find((c) => c.cartKey === cartKey);
      if (existing) {
        if (product.businessUnit === 'toserba' && existing.qty >= product.stock) {
          return prev;
        }
        return prev.map((c) =>
          c.cartKey === cartKey
            ? {
                ...c,
                qty: c.qty + 1,
                note: note || c.note,
              }
            : c
        );
      }
      return [
        ...prev,
        {
          cartKey,
          product,
          qty: 1,
          note,
          selectedVariants:
            ukuran || levelRasa ? { ukuran, levelRasa } : undefined,
          variantLabel: variantLabel || undefined,
          unitPrice,
        },
      ];
    });

    if (product.businessUnit === 'rumah_makan' && orderType === 'retail') {
      setOrderType('dine_in');
    }
  };

  const addToCart = (product: Product) => {
    if (!activeShift) {
      onOpenShiftClick();
      return;
    }
    const isOutOfStock =
      !product.isAvailable || (product.businessUnit === 'toserba' && product.stock <= 0);
    if (isOutOfStock) return;

    if (
      product.businessUnit === 'rumah_makan' &&
      product.variants &&
      product.variants.length > 0
    ) {
      const firstSize = product.variants.find((v) => v.type === 'ukuran');
      const firstFlavor = product.variants.find((v) => v.type === 'level_rasa');
      setSelectedSizeId(firstSize?.id || '');
      setSelectedFlavorId(firstFlavor?.id || '');
      setVariantNote('');
      setVariantModalProduct(product);
      return;
    }

    pushLineToCart(product);
  };

  const handleConfirmVariant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!variantModalProduct) return;
    const vars = variantModalProduct.variants || [];
    const ukuran = vars.find(
      (v) => v.type === 'ukuran' && v.id === selectedSizeId
    );
    const levelRasa = vars.find(
      (v) => v.type === 'level_rasa' && v.id === selectedFlavorId
    );
    pushLineToCart(variantModalProduct, {
      ukuran,
      levelRasa,
      note: variantNote,
    });
    setVariantModalProduct(null);
    setVariantNote('');
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const exactMatch = products.find(
        (p) => p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q
      );
      if (exactMatch) {
        e.preventDefault();
        addToCart(exactMatch);
        setSearchQuery('');
        setBarcodeToast(`Ditambahkan: ${exactMatch.name}`);
        setTimeout(() => setBarcodeToast(''), 2000);
      } else if (filteredProducts.length === 1) {
        e.preventDefault();
        addToCart(filteredProducts[0]);
        setSearchQuery('');
      }
    }
  };

  const updateQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.cartKey !== cartKey) return c;
          const nextQty = c.qty + delta;
          if (nextQty <= 0) return null;
          if (c.product.businessUnit === 'toserba' && nextQty > c.product.stock) {
            return c;
          }
          return { ...c, qty: nextQty };
        })
        .filter((item): item is CartItem => item !== null)
    );
  };

  const updateNote = (cartKey: string, note: string) => {
    setCart((prev) =>
      prev.map((c) => (c.cartKey === cartKey ? { ...c, note } : c))
    );
  };

  const handleCheckout = async () => {
    if (!activeShift) {
      onOpenShiftClick();
      return;
    }
    if (cart.length === 0) return;
    if (paymentMethod === 'tunai' && amountPaid < grandTotal) return;
    if (orderType === 'dine_in' && hasRumahMakanInCart && !tableNumber.trim()) {
      return;
    }

    setSubmitting(true);
    try {
      const tx = await dataService.createTransaction({
        shiftId: activeShift.id,
        cart,
        orderType,
        tableNumber: orderType === 'dine_in' ? tableNumber.trim() : undefined,
        discount: totalDiscount,
        taxAmount,
        paymentMethod,
        amountPaid: paymentMethod === 'tunai' ? amountPaid : grandTotal,
      });
      setCart([]);
      setManualDiscount(0);
      setIsMember(false);
      setAmountPaid(0);
      setTableNumber('');
      setEditingNoteKey(null);
      onTransactionComplete(tx);
      setTimeout(() => searchInputRef.current?.focus(), 150);
    } finally {
      setSubmitting(false);
    }
  };

  const canPay =
    Boolean(activeShift) &&
    cart.length > 0 &&
    (paymentMethod !== 'tunai' || amountPaid >= grandTotal) &&
    !(orderType === 'dine_in' && hasRumahMakanInCart && !tableNumber.trim());

  return (
    <div className="flex flex-col lg:flex-row gap-5 h-[calc(100vh-5.5rem)] min-h-[620px]">
      {/* Left Catalog Area */}
      <div className="flex-1 min-w-0 flex flex-col gap-4 overflow-hidden">
        {/* Shift Warning or Quick Shift Bar */}
        {!activeShift ? (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3.5 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3">
              <Lock className="w-5 h-5 text-amber-700 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-amber-900">
                  Shift Kasir Belum Dibuka
                </p>
                <p className="text-xs text-amber-700">
                  Buka shift dan input modal laci kasir terlebih dahulu sebelum memproses transaksi.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenShiftClick}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              Buka Shift Sekarang
            </button>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span>
                Shift Aktif: <strong className="text-slate-900">{activeShift.cashierName}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Kas Laci Estimasi:{' '}
                <strong className="font-mono-tabular text-emerald-700">
                  {formatRupiah(activeShift.expectedCash)}
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={onCloseShiftClick}
              className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Tutup Shift
            </button>
          </div>
        )}

        {/* Search, Barcode Scanner & Unit Tabs */}
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3 shrink-0">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Cari nama barang/menu atau scan barcode USB (Tekan F2 atau /)..."
                className="w-full pl-10 pr-24 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-[11px] font-mono-tabular text-slate-400 pointer-events-none">
                <Barcode className="w-3.5 h-3.5" />
                F2
              </span>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
              {(
                [
                  { id: 'semua', label: 'Semua' },
                  { id: 'toserba', label: 'Toserba' },
                  { id: 'rumah_makan', label: 'Rumah Makan' },
                ] as { id: UnitFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setUnitFilter(tab.id)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    unitFilter === tab.id
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            {barcodeToast && (
              <span className="text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
                {barcodeToast}
              </span>
            )}
          </div>
        </div>

        {/* 4-5 Column Widescreen Catalog Grid */}
        <div className="flex-1 overflow-y-auto pr-1">
          {filteredProducts.length === 0 ? (
            <div className="h-64 bg-white border border-slate-200 rounded-xl flex flex-col items-center justify-center text-center p-6">
              <Search className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-700">
                Produk atau menu tidak ditemukan
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Coba kata kunci lain atau ubah filter kategori di atas.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5 pb-4">
              {filteredProducts.map((product) => {
                const isLowStock =
                  product.businessUnit === 'toserba' &&
                  product.stock > 0 &&
                  product.stock <= product.minStock;
                const isUnavailable =
                  !product.isAvailable ||
                  (product.businessUnit === 'toserba' && product.stock <= 0);
                const inCartQty = cart
                  .filter((c) => c.product.id === product.id)
                  .reduce((sum, c) => sum + c.qty, 0);
                const sizeCount =
                  product.variants?.filter((v) => v.type === 'ukuran').length || 0;
                const flavorCount =
                  product.variants?.filter((v) => v.type === 'level_rasa').length || 0;
                const variantBadgeText = [
                  sizeCount > 0 ? `${sizeCount} Ukuran` : '',
                  flavorCount > 0 ? `${flavorCount} Level Rasa` : '',
                ]
                  .filter(Boolean)
                  .join(' · ');
                const matchingPromo = eligibleTodayPromos.find((pr) => {
                  if (pr.targetScope === 'product') {
                    return (
                      pr.targetValue === product.id ||
                      product.id.endsWith(`_${pr.targetValue}`)
                    );
                  }
                  if (pr.targetScope === 'category') {
                    return (
                      pr.targetValue.trim().toLowerCase() ===
                      product.category.trim().toLowerCase()
                    );
                  }
                  return false;
                });

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={isUnavailable}
                    onClick={() => addToCart(product)}
                    className={`group text-left bg-white border rounded-xl overflow-hidden transition-all duration-150 flex flex-col ${
                      isUnavailable
                        ? 'border-slate-200 opacity-55 cursor-not-allowed'
                        : inCartQty > 0
                        ? 'border-emerald-500 ring-1 ring-emerald-500 shadow-xs cursor-pointer'
                        : 'border-slate-200 hover:border-emerald-400 hover:-translate-y-0.5 hover:shadow-sm cursor-pointer'
                    }`}
                  >
                    {/* Visual Thumbnail Area */}
                    <div className="aspect-[4/3] w-full bg-slate-100 relative overflow-hidden">
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />
                      ) : (
                        <div
                          className={`w-full h-full flex flex-col items-center justify-center p-3 ${
                            product.businessUnit === 'rumah_makan'
                              ? 'bg-gradient-to-br from-teal-50 to-emerald-50 text-teal-700'
                              : 'bg-gradient-to-br from-slate-50 to-slate-100 text-slate-500'
                          }`}
                        >
                          {product.businessUnit === 'rumah_makan' ? (
                            <Utensils className="w-7 h-7 mb-1.5 opacity-80" />
                          ) : (
                            <Package className="w-7 h-7 mb-1.5 opacity-80" />
                          )}
                          <span className="text-[11px] font-medium text-center line-clamp-1 opacity-75">
                            {product.category}
                          </span>
                        </div>
                      )}

                      {inCartQty > 0 && (
                        <div className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-emerald-600 text-white text-xs font-bold font-mono-tabular flex items-center justify-center shadow-sm">
                          {inCartQty}
                        </div>
                      )}
                    </div>

                    {/* Clean Content & Unboxed Metadata */}
                    <div className="p-3 flex-1 flex flex-col justify-between gap-2 w-full">
                      <div>
                        <p className="text-[11px] text-slate-500 truncate">
                          {product.businessUnit === 'toserba' ? 'Toserba' : 'Rumah Makan'} ·{' '}
                          {product.category}
                        </p>
                        <h3 className="text-sm font-semibold text-slate-900 line-clamp-2 mt-0.5 leading-snug">
                          {product.name}
                        </h3>
                        {variantBadgeText && (
                          <p className="text-[11px] text-teal-700 font-medium mt-0.5 truncate">
                            {variantBadgeText}
                          </p>
                        )}
                        {matchingPromo && (
                          <p className="text-[11px] font-semibold text-emerald-700 mt-0.5 truncate">
                            Promo{' '}
                            {matchingPromo.discountType === 'percent'
                              ? `-${matchingPromo.discountValue}%`
                              : `-${formatRupiah(matchingPromo.discountValue)}`}
                          </p>
                        )}
                      </div>

                      <div className="flex items-end justify-between gap-1 pt-1">
                        <span className="text-sm font-bold text-emerald-700 font-mono-tabular">
                          {formatRupiah(product.sellPrice)}
                        </span>
                        <span
                          className={`text-[11px] font-mono-tabular whitespace-nowrap ${
                            isUnavailable
                              ? 'text-rose-600 font-semibold'
                              : isLowStock
                              ? 'text-amber-600 font-semibold'
                              : 'text-slate-500'
                          }`}
                        >
                          {isUnavailable
                            ? 'Habis'
                            : product.businessUnit === 'toserba'
                            ? `Stok ${product.stock}`
                            : 'Tersedia'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Sticky Transaction & Cart Panel */}
      <aside className="w-full lg:w-[400px] xl:w-[430px] shrink-0 bg-white border border-slate-200 rounded-2xl flex flex-col overflow-hidden h-full">
        {/* Cart Header & Order Type */}
        <div className="p-4 border-b border-slate-200 space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-bold text-slate-900">Keranjang Transaksi</h2>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs text-rose-600 hover:text-rose-700 font-medium cursor-pointer"
              >
                Kosongkan
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'retail', label: 'Toserba' },
                { id: 'dine_in', label: 'Dine-in' },
                { id: 'take_away', label: 'Bungkus' },
              ] as { id: OrderType; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOrderType(opt.id)}
                className={`py-1.5 px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  orderType === opt.id
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setIsMember(false)}
              className={`py-1.5 px-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                !isMember
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Pelanggan Umum
            </button>
            <button
              type="button"
              onClick={() => setIsMember(true)}
              className={`py-1.5 px-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                isMember
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              Member Aktif
            </button>
          </div>

          {orderType === 'dine_in' && (
            <div className="flex items-center gap-2.5 bg-teal-50/70 border border-teal-200 rounded-xl px-3 py-2">
              <UtensilsCrossed className="w-4 h-4 text-teal-700 shrink-0" />
              <label htmlFor="table-number" className="text-xs font-semibold text-teal-900 whitespace-nowrap">
                Nomor Meja:
              </label>
              <input
                id="table-number"
                type="text"
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
                placeholder="Misal: 05"
                className="flex-1 min-w-0 bg-white border border-teal-200 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          )}
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-10 text-slate-400">
              <ShoppingCart className="w-10 h-10 mb-2 opacity-40" />
              <p className="text-sm font-medium text-slate-600">Keranjang masih kosong</p>
              <p className="text-xs text-slate-400 mt-1">
                Klik barang/menu atau scan barcode untuk menambahkan item.
              </p>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.cartKey}
                className="p-3 bg-slate-50/80 border border-slate-200 rounded-xl space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 leading-snug truncate">
                      {item.product.name}
                    </p>
                    {item.variantLabel && (
                      <p className="text-[11px] font-medium text-teal-700 truncate mt-0.5">
                        {item.variantLabel}
                      </p>
                    )}
                    <p className="text-xs text-slate-500 font-mono-tabular">
                      {formatRupiah(item.unitPrice)} / {item.product.unit}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateQty(item.cartKey, -item.qty)}
                    aria-label="Hapus item"
                    className="p-1 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateQty(item.cartKey, -1)}
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm font-bold font-mono-tabular">
                      {item.qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.cartKey, 1)}
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setEditingNoteKey(
                          editingNoteKey === item.cartKey ? null : item.cartKey
                        )
                      }
                      className={`ml-1 inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-lg border transition-colors cursor-pointer ${
                        item.note
                          ? 'bg-teal-50 border-teal-300 text-teal-800'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <MessageSquarePlus className="w-3 h-3" />
                      Catatan
                    </button>
                  </div>

                  <span className="text-sm font-bold text-slate-900 font-mono-tabular">
                    {formatRupiah(item.unitPrice * item.qty)}
                  </span>
                </div>

                {(editingNoteKey === item.cartKey || item.note) && (
                  <input
                    type="text"
                    value={item.note}
                    onChange={(e) => updateNote(item.cartKey, e.target.value)}
                    placeholder="Contoh: Pedas sedang, tanpa sayur, es sedikit..."
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  />
                )}
              </div>
            ))
          )}
        </div>

        {/* Totals & Payment Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-3 shrink-0">
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono-tabular font-medium text-slate-900">
                {formatRupiah(subtotal)}
              </span>
            </div>

            {appliedPromos.length > 0 && (
              <div className="bg-emerald-50/80 border border-emerald-200 rounded-lg px-2.5 py-2 space-y-1">
                {appliedPromos.map((ap) => (
                  <div
                    key={ap.id}
                    className="flex items-center justify-between gap-2 text-[11px] text-emerald-800"
                  >
                    <span className="inline-flex items-center gap-1 truncate font-medium">
                      <Tag className="w-3 h-3 shrink-0" />
                      {ap.name}
                    </span>
                    <span className="font-mono-tabular font-bold shrink-0">
                      -{formatRupiah(ap.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between text-slate-600 gap-2">
              <span>Diskon Tambahan (Rp)</span>
              <input
                type="number"
                min={0}
                step={500}
                value={manualDiscount || ''}
                onChange={(e) => setManualDiscount(Math.max(0, Number(e.target.value)))}
                placeholder="0"
                className="w-28 text-right px-2 py-1 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            {settings.taxEnabled && (
              <div className="flex justify-between text-slate-600">
                <span>
                  Pajak & Layanan ({settings.taxRate + settings.serviceChargeRate}%)
                </span>
                <span className="font-mono-tabular font-medium text-slate-900">
                  {formatRupiah(taxAmount)}
                </span>
              </div>
            )}

            <div className="flex justify-between items-baseline pt-2 border-t border-slate-200">
              <span className="text-sm font-bold text-slate-900">Total Tagihan</span>
              <span className="text-xl font-extrabold text-emerald-700 font-mono-tabular">
                {formatRupiah(grandTotal)}
              </span>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'tunai', label: 'Tunai', icon: Banknote },
                { id: 'qris', label: 'QRIS', icon: QrCode },
                { id: 'transfer', label: 'Transfer', icon: Building2 },
              ] as { id: PaymentMethod; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((pm) => {
              const Icon = pm.icon;
              return (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setPaymentMethod(pm.id)}
                  className={`py-2 px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    paymentMethod === pm.id
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {pm.label}
                </button>
              );
            })}
          </div>

          {/* Cash Input & Quick Nominal */}
          {paymentMethod === 'tunai' && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                  Uang Diterima:
                </span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={amountPaid || ''}
                  onChange={(e) => setAmountPaid(Math.max(0, Number(e.target.value)))}
                  placeholder="0"
                  className="flex-1 text-right px-3 py-1.5 text-sm font-bold font-mono-tabular bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setAmountPaid(grandTotal)}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 rounded-lg cursor-pointer"
                >
                  Uang Pas
                </button>
                {[20000, 50000, 100000, 200000].map((nom) => (
                  <button
                    key={nom}
                    type="button"
                    onClick={() => setAmountPaid(nom)}
                    className="px-2.5 py-1 text-[11px] font-medium font-mono-tabular bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    {formatRupiah(nom)}
                  </button>
                ))}
              </div>

              <div className="flex justify-between text-xs pt-1">
                <span className="text-slate-600">Kembalian</span>
                <span className="font-mono-tabular font-bold text-slate-900">
                  {formatRupiah(changeAmount)}
                </span>
              </div>
            </div>
          )}

          {orderType === 'dine_in' && hasRumahMakanInCart && !tableNumber.trim() && (
            <p className="text-[11px] text-rose-600 font-medium">
              Isi Nomor Meja terlebih dahulu untuk pesanan Makan di Tempat.
            </p>
          )}

          <button
            type="button"
            disabled={!canPay || submitting}
            onClick={handleCheckout}
            className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting ? (
              'Memproses Pembayaran...'
            ) : (
              <>
                <CreditCard className="w-4 h-4" />
                Bayar & Cetak Struk ({formatRupiah(grandTotal)})
              </>
            )}
          </button>

          {hasRumahMakanInCart && (
            <p className="text-[11px] text-center text-teal-700 flex items-center justify-center gap-1">
              <Check className="w-3.5 h-3.5" />
              Menu Rumah Makan otomatis dikirim ke Monitor Dapur (KDS)
            </p>
          )}
        </div>
      </aside>
      {/* Variant Selection Modal for Rumah Makan Menu */}
      {variantModalProduct && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmVariant}
            className="bg-white border border-slate-200 rounded-2xl shadow-lg w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 truncate">
                  {variantModalProduct.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 font-mono-tabular">
                  Harga Dasar {formatRupiah(variantModalProduct.sellPrice)} /{' '}
                  {variantModalProduct.unit}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariantModalProduct(null)}
                aria-label="Tutup pilihan varian"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              {(variantModalProduct.variants || []).some((v) => v.type === 'ukuran') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    Pilih Ukuran / Porsi
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(variantModalProduct.variants || [])
                      .filter((v) => v.type === 'ukuran')
                      .map((opt) => {
                        const active = selectedSizeId === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setSelectedSizeId(opt.id)}
                            className={`px-3 py-2.5 text-left rounded-xl border transition-colors cursor-pointer ${
                              active
                                ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="block text-xs font-semibold truncate">
                              {opt.name}
                            </span>
                            <span className="block text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                              {opt.priceDelta > 0
                                ? `+${formatRupiah(opt.priceDelta)}`
                                : 'Harga standar'}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {(variantModalProduct.variants || []).some(
                (v) => v.type === 'level_rasa'
              ) && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    Pilih Level Rasa / Pedas
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(variantModalProduct.variants || [])
                      .filter((v) => v.type === 'level_rasa')
                      .map((opt) => {
                        const active = selectedFlavorId === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setSelectedFlavorId(opt.id)}
                            className={`px-3 py-2.5 text-left rounded-xl border transition-colors cursor-pointer ${
                              active
                                ? 'bg-teal-50 border-teal-600 text-teal-900'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="block text-xs font-semibold truncate">
                              {opt.name}
                            </span>
                            <span className="block text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                              {opt.priceDelta > 0
                                ? `+${formatRupiah(opt.priceDelta)}`
                                : 'Tanpa biaya tambahan'}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Catatan Tambahan Dapur (Opsional)
                </label>
                <input
                  type="text"
                  value={variantNote}
                  onChange={(e) => setVariantNote(e.target.value)}
                  placeholder="Contoh: Tanpa bawang goreng, es dipisah..."
                  className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div>
                <span className="text-[11px] text-slate-500 block">Harga Per Item</span>
                <span className="text-base font-extrabold text-emerald-700 font-mono-tabular">
                  {formatRupiah(
                    variantModalProduct.sellPrice +
                      ((variantModalProduct.variants || []).find(
                        (v) => v.type === 'ukuran' && v.id === selectedSizeId
                      )?.priceDelta || 0) +
                      ((variantModalProduct.variants || []).find(
                        (v) => v.type === 'level_rasa' && v.id === selectedFlavorId
                      )?.priceDelta || 0)
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVariantModalProduct(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200/70 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Tambah ke Keranjang
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
