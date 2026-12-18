import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  History,
  Package,
  PackagePlus,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Truck,
  Utensils,
  X,
} from 'lucide-react';
import { dataService } from '../services/dataService';
import {
  BusinessUnit,
  MenuVariant,
  MenuVariantType,
  Product,
  StockPurchase,
  Supplier,
} from '../types/pos';
import { formatRupiah } from '../utils/format';
import { PurchaseHistoryTab, SuppliersTab } from './SupplierPurchasesSection';

export type InventorySection = 'catalog' | 'suppliers' | 'purchases';

interface InventoryViewProps {
  products: Product[];
  suppliers: Supplier[];
  stockPurchases: StockPurchase[];
  activeSection?: InventorySection;
  onSectionChange?: (section: InventorySection) => void;
}

const TOSERBA_CATEGORIES = [
  'Sembako',
  'Minuman Kemasan',
  'ATK',
  'Kebutuhan Rumah Tangga',
  'Makanan Ringan',
];

const RUMAH_MAKAN_CATEGORIES = ['Makanan Utama', 'Lauk', 'Minuman', 'Paket', 'Camilan'];

interface ProductFormState {
  id?: string;
  name: string;
  businessUnit: BusinessUnit;
  category: string;
  sku: string;
  barcode: string;
  costPrice: number;
  sellPrice: number;
  stock: number;
  minStock: number;
  unit: string;
  isAvailable: boolean;
  variants: MenuVariant[];
  imageUrl: string;
}

const emptyForm = (unit: BusinessUnit = 'toserba'): ProductFormState => ({
  name: '',
  businessUnit: unit,
  category: unit === 'toserba' ? 'Sembako' : 'Makanan Utama',
  sku: '',
  barcode: '',
  costPrice: 0,
  sellPrice: 0,
  stock: unit === 'toserba' ? 20 : 999,
  minStock: unit === 'toserba' ? 5 : 0,
  unit: unit === 'toserba' ? 'Pcs' : 'Porsi',
  isAvailable: true,
  variants: [],
  imageUrl: '',
});

const makeVariantId = () =>
  `var_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

const formatVariantSummary = (variants?: MenuVariant[]): string => {
  if (!variants || variants.length === 0) return '';
  const sizes = variants.filter((v) => v.type === 'ukuran');
  const flavors = variants.filter((v) => v.type === 'level_rasa');
  const parts: string[] = [];
  if (sizes.length > 0) {
    parts.push(`Ukuran: ${sizes.map((s) => s.name).join(', ')}`);
  }
  if (flavors.length > 0) {
    parts.push(`Level Rasa: ${flavors.map((f) => f.name).join(', ')}`);
  }
  return parts.join(' · ');
};

export const InventoryView: React.FC<InventoryViewProps> = ({
  products,
  suppliers,
  stockPurchases,
  activeSection,
  onSectionChange,
}) => {
  const [internalSection, setInternalSection] = useState<InventorySection>('catalog');
  const section = activeSection ?? internalSection;
  const setSection = onSectionChange ?? setInternalSection;
  const [unitTab, setUnitTab] = useState<'semua' | BusinessUnit>('semua');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'info' | 'variants'>('info');
  const [form, setForm] = useState<ProductFormState>(emptyForm('toserba'));
  const [saving, setSaving] = useState(false);
  const [purchaseModalSignal, setPurchaseModalSignal] = useState<{
    open: boolean;
    supplierId?: string;
  }>({ open: false });

  const lowStockItems = useMemo(
    () =>
      products.filter(
        (p) => p.businessUnit === 'toserba' && p.stock <= p.minStock
      ),
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (unitTab !== 'semua' && p.businessUnit !== unitTab) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, unitTab, search]);

  const openAddModal = (unit: BusinessUnit) => {
    setForm(emptyForm(unit));
    setModalTab('info');
    setModalOpen(true);
  };

  const openEditModal = (prod: Product, initialTab: 'info' | 'variants' = 'info') => {
    setForm({
      id: prod.id,
      name: prod.name,
      businessUnit: prod.businessUnit,
      category: prod.category,
      sku: prod.sku,
      barcode: prod.barcode,
      costPrice: prod.costPrice,
      sellPrice: prod.sellPrice,
      stock: prod.stock,
      minStock: prod.minStock,
      unit: prod.unit,
      isAvailable: prod.isAvailable,
      variants: prod.variants ? prod.variants.map((v) => ({ ...v })) : [],
      imageUrl: prod.imageUrl || '',
    });
    setModalTab(prod.businessUnit === 'rumah_makan' ? initialTab : 'info');
    setModalOpen(true);
  };

  const addVariantRow = (type: MenuVariantType = 'ukuran') => {
    setForm((prev) => {
      if (prev.variants.length >= 20) return prev;
      return {
        ...prev,
        variants: [
          ...prev.variants,
          {
            id: makeVariantId(),
            type,
            name: '',
            priceDelta: 0,
          },
        ],
      };
    });
  };

  const applyVariantPreset = (preset: 'ukuran_porsi' | 'level_pedas' | 'level_manis') => {
    const template: Omit<MenuVariant, 'id'>[] =
      preset === 'ukuran_porsi'
        ? [
            { type: 'ukuran', name: 'Porsi Reguler', priceDelta: 0 },
            { type: 'ukuran', name: 'Porsi Jumbo', priceDelta: 5000 },
          ]
        : preset === 'level_pedas'
        ? [
            { type: 'level_rasa', name: 'Tidak Pedas', priceDelta: 0 },
            { type: 'level_rasa', name: 'Pedas Sedang', priceDelta: 0 },
            { type: 'level_rasa', name: 'Extra Pedas', priceDelta: 2000 },
          ]
        : [
            { type: 'level_rasa', name: 'Manis Normal', priceDelta: 0 },
            { type: 'level_rasa', name: 'Less Sugar', priceDelta: 0 },
            { type: 'level_rasa', name: 'Tanpa Gula', priceDelta: 0 },
          ];

    setForm((prev) => {
      const existingNames = new Set(
        prev.variants.map((v) => `${v.type}:${v.name.trim().toLowerCase()}`)
      );
      const additions = template
        .filter((t) => !existingNames.has(`${t.type}:${t.name.toLowerCase()}`))
        .map((t) => ({ ...t, id: makeVariantId() }));
      return {
        ...prev,
        variants: [...prev.variants, ...additions].slice(0, 20),
      };
    });
  };

  const updateVariantRow = (
    id: string,
    patch: Partial<Pick<MenuVariant, 'type' | 'name' | 'priceDelta'>>
  ) => {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.map((v) => (v.id === id ? { ...v, ...patch } : v)),
    }));
  };

  const removeVariantRow = (id: string) => {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.filter((v) => v.id !== id),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setModalTab('info');
      return;
    }
    setSaving(true);
    try {
      const cleanVariants =
        form.businessUnit === 'rumah_makan'
          ? form.variants
              .map((v) => ({
                ...v,
                name: v.name.trim().slice(0, 40),
                priceDelta: Math.max(0, Number(v.priceDelta || 0)),
              }))
              .filter((v) => v.name.length > 0)
              .slice(0, 20)
          : [];
      await dataService.saveProduct({
        id: form.id,
        name: form.name.trim(),
        businessUnit: form.businessUnit,
        category: form.category,
        sku: form.sku.trim(),
        barcode: form.businessUnit === 'toserba' ? form.barcode.trim() : '',
        costPrice: form.costPrice,
        sellPrice: form.sellPrice,
        stock: form.businessUnit === 'toserba' ? form.stock : 999,
        minStock: form.businessUnit === 'toserba' ? form.minStock : 0,
        unit: form.unit.trim() || 'Pcs',
        isAvailable: form.isAvailable,
        variants: cleanVariants,
        imageUrl: form.imageUrl.trim() || undefined,
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailability = async (prod: Product) => {
    await dataService.toggleProductAvailability(prod.id, !prod.isAvailable);
  };

  const handleDelete = async (prod: Product) => {
    await dataService.deleteProduct(prod.id);
  };

  return (
    <div className="space-y-5">
      {/* Low Stock Alert Banner */}
      {lowStockItems.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <p className="text-sm text-amber-900">
              <strong>{lowStockItems.length} barang Toserba</strong> mencapai batas stok minimum:{' '}
              <span className="text-amber-800">
                {lowStockItems.map((i) => `${i.name} (sisa ${i.stock})`).join(', ')}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSection('purchases');
              setPurchaseModalSignal({ open: true });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PackagePlus className="w-3.5 h-3.5" />
            Restok Sekarang
          </button>
        </div>
      )}

      {/* Top Inventory Module Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setSection('catalog')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === 'catalog'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Katalog Produk</span>
            <span className="font-mono-tabular text-[11px] opacity-80">({products.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('suppliers')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === 'suppliers'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Data Supplier</span>
            <span className="font-mono-tabular text-[11px] opacity-80">({suppliers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('purchases')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === 'purchases'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Riwayat Pembelian Stok</span>
            <span className="font-mono-tabular text-[11px] opacity-80">
              ({stockPurchases.length})
            </span>
          </button>
        </div>
      </div>

      {section === 'suppliers' && (
        <SuppliersTab
          suppliers={suppliers}
          products={products}
          stockPurchases={stockPurchases}
          onRecordPurchaseForSupplier={(supplierId) => {
            setSection('purchases');
            setPurchaseModalSignal({ open: true, supplierId });
          }}
          onOpenPurchaseTab={() => setSection('purchases')}
        />
      )}

      {section === 'purchases' && (
        <PurchaseHistoryTab
          suppliers={suppliers}
          products={products}
          stockPurchases={stockPurchases}
          openPurchaseModalSignal={purchaseModalSignal}
          onClosePurchaseModal={() => setPurchaseModalSignal({ open: false })}
          onOpenPurchaseModal={() => setPurchaseModalSignal({ open: true })}
        />
      )}

      {section === 'catalog' && (
        <>
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama produk, SKU, atau barcode..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'semua', label: 'Semua Item' },
                { id: 'toserba', label: 'Barang Toserba' },
                { id: 'rumah_makan', label: 'Menu Rumah Makan' },
              ] as { id: 'semua' | BusinessUnit; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setUnitTab(t.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  unitTab === t.id
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => openAddModal('toserba')}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 text-emerald-600" />
            Tambah Barang Toserba
          </button>
          <button
            type="button"
            onClick={() => openAddModal('rumah_makan')}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Menu Rumah Makan
          </button>
        </div>
      </div>

      {/* Product & Menu Data Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-4">Nama Produk / Menu</th>
                <th className="py-3.5 px-4">Unit & Kategori</th>
                <th className="py-3.5 px-4">SKU / Barcode</th>
                <th className="py-3.5 px-4 text-right">Harga Modal</th>
                <th className="py-3.5 px-4 text-right">Harga Jual</th>
                <th className="py-3.5 px-4">Stok / Ketersediaan</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => {
                const isLow = p.businessUnit === 'toserba' && p.stock <= p.minStock;
                const variantSummary =
                  p.businessUnit === 'rumah_makan'
                    ? formatVariantSummary(p.variants)
                    : '';
                const variantCount = p.variants?.length || 0;
                return (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                          {p.imageUrl ? (
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : p.businessUnit === 'rumah_makan' ? (
                            <Utensils className="w-4 h-4 text-teal-600" />
                          ) : (
                            <Package className="w-4 h-4 text-slate-500" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-900 block">
                            {p.name}
                          </span>
                          {p.businessUnit === 'rumah_makan' && (
                            <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                              {variantSummary || 'Tanpa varian ukuran/rasa'}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <span className="font-medium text-slate-800">
                        {p.businessUnit === 'toserba' ? 'Toserba' : 'Rumah Makan'}
                      </span>{' '}
                      · {p.category}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600">
                      {p.sku || '-'}
                      {p.barcode ? ` · ${p.barcode}` : ''}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-slate-600">
                      {formatRupiah(p.costPrice)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-bold text-slate-900">
                      {formatRupiah(p.sellPrice)}
                    </td>
                    <td className="py-3 px-4">
                      {p.businessUnit === 'toserba' ? (
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono-tabular text-xs font-semibold ${
                              p.stock <= 0
                                ? 'text-rose-600'
                                : isLow
                                ? 'text-amber-700'
                                : 'text-slate-900'
                            }`}
                          >
                            {p.stock} {p.unit}
                          </span>
                          {isLow && (
                            <span className="text-[11px] font-medium text-amber-700">
                              (Min {p.minStock})
                            </span>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleAvailability(p)}
                          className={`inline-flex items-center gap-2 px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            p.isAvailable
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                              : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                          }`}
                        >
                          <span>{p.isAvailable ? 'Tersedia' : 'Habis'}</span>
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        {p.businessUnit === 'rumah_makan' && (
                          <button
                            type="button"
                            onClick={() => openEditModal(p, 'variants')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>
                              Varian{variantCount > 0 ? ` (${variantCount})` : ''}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(p, 'info')}
                          aria-label={`Edit ${p.name}`}
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          aria-label={`Hapus ${p.name}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-lg w-full max-w-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {form.id ? 'Ubah Data Produk / Menu' : 'Tambah Item Baru'}
                </h3>
                {form.id && (
                  <p className="text-xs text-slate-500 mt-0.5">{form.name}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto">
              {/* Business Unit Switch */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tipe Unit Bisnis
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    disabled={Boolean(form.id)}
                    onClick={() => {
                      setModalTab('info');
                      setForm((prev) => ({
                        ...prev,
                        businessUnit: 'toserba',
                        category: 'Sembako',
                        unit: 'Pcs',
                        stock: 20,
                        minStock: 5,
                        variants: [],
                      }));
                    }}
                    className={`py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      form.businessUnit === 'toserba'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Barang Toserba (Stok & Barcode)
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(form.id)}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        businessUnit: 'rumah_makan',
                        category: 'Makanan Utama',
                        unit: 'Porsi',
                        stock: 999,
                        minStock: 0,
                      }))
                    }
                    className={`py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      form.businessUnit === 'rumah_makan'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Menu Rumah Makan (Status Cepat)
                  </button>
                </div>
              </div>

              {form.businessUnit === 'rumah_makan' && (
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setModalTab('info')}
                    className={`py-2 px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      modalTab === 'info'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Informasi Menu & Harga
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalTab('variants')}
                    className={`py-2 px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      modalTab === 'variants'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Varian Ukuran & Level Rasa ({form.variants.length})
                  </button>
                </div>
              )}

              {(form.businessUnit === 'toserba' || modalTab === 'info') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Nama {form.businessUnit === 'toserba' ? 'Barang' : 'Menu'}
                    </label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Contoh: Nasi Goreng Spesial"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kategori
                    </label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      {(form.businessUnit === 'toserba'
                        ? TOSERBA_CATEGORIES
                        : RUMAH_MAKAN_CATEGORIES
                      ).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Satuan
                    </label>
                    <input
                      type="text"
                      required
                      value={form.unit}
                      onChange={(e) => setForm({ ...form, unit: e.target.value })}
                      placeholder="Pcs / Porsi / Botol"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kode SKU
                    </label>
                    <input
                      type="text"
                      value={form.sku}
                      onChange={(e) => setForm({ ...form, sku: e.target.value })}
                      placeholder="TSB-011"
                      className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  {form.businessUnit === 'toserba' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Nomor Barcode
                      </label>
                      <input
                        type="text"
                        value={form.barcode}
                        onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                        placeholder="8991001..."
                        className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Harga Modal / Beli (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={form.costPrice}
                      onChange={(e) =>
                        setForm({ ...form, costPrice: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Harga Jual Dasar (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={form.sellPrice}
                      onChange={(e) =>
                        setForm({ ...form, sellPrice: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  {form.businessUnit === 'toserba' ? (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Stok Fisik Saat Ini
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={form.stock}
                          onChange={(e) =>
                            setForm({ ...form, stock: Math.max(0, Number(e.target.value)) })
                          }
                          className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Peringatan Stok Minimum
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={form.minStock}
                          onChange={(e) =>
                            setForm({ ...form, minStock: Math.max(0, Number(e.target.value)) })
                          }
                          className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                    </>
                  ) : (
                    <div className="sm:col-span-2 flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          Ketersediaan Menu Harian
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Aktifkan jika menu siap dipesan di layar Kasir hari ini.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, isAvailable: !form.isAvailable })}
                        className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          form.isAvailable
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-300 text-slate-800'
                        }`}
                      >
                        {form.isAvailable ? 'Tersedia' : 'Habis'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {form.businessUnit === 'rumah_makan' && modalTab === 'variants' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                    <div>
                      <p className="text-xs font-semibold text-slate-900">
                        Template Cepat Varian
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Tambahkan opsi ukuran porsi atau level rasa yang dapat dipilih kasir saat pesan.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyVariantPreset('ukuran_porsi')}
                        className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg whitespace-nowrap cursor-pointer"
                      >
                        + Ukuran Porsi
                      </button>
                      <button
                        type="button"
                        onClick={() => applyVariantPreset('level_pedas')}
                        className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg whitespace-nowrap cursor-pointer"
                      >
                        + Level Pedas
                      </button>
                      <button
                        type="button"
                        onClick={() => applyVariantPreset('level_manis')}
                        className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg whitespace-nowrap cursor-pointer"
                      >
                        + Level Manis
                      </button>
                    </div>
                  </div>

                  {form.variants.length === 0 ? (
                    <div className="py-8 px-4 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50/70">
                      <SlidersHorizontal className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                      <p className="text-xs font-semibold text-slate-700">
                        Belum ada varian ukuran atau level rasa
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Pilih template cepat di atas atau tambah opsi manual di bawah ini.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-12 gap-2 px-1 text-[11px] font-semibold text-slate-500">
                        <span className="col-span-4">Jenis Varian</span>
                        <span className="col-span-4">Nama Pilihan</span>
                        <span className="col-span-3">Tambahan Harga (Rp)</span>
                        <span className="col-span-1 text-right">Aksi</span>
                      </div>

                      {form.variants.map((variant) => (
                        <div
                          key={variant.id}
                          className="grid grid-cols-12 gap-2 items-center"
                        >
                          <select
                            value={variant.type}
                            onChange={(e) =>
                              updateVariantRow(variant.id, {
                                type: e.target.value as MenuVariantType,
                              })
                            }
                            className="col-span-4 px-2.5 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          >
                            <option value="ukuran">Ukuran / Porsi</option>
                            <option value="level_rasa">Level Rasa / Pedas</option>
                          </select>

                          <input
                            type="text"
                            value={variant.name}
                            maxLength={40}
                            onChange={(e) =>
                              updateVariantRow(variant.id, { name: e.target.value })
                            }
                            placeholder={
                              variant.type === 'ukuran'
                                ? 'Misal: Jumbo'
                                : 'Misal: Extra Pedas'
                            }
                            className="col-span-4 px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          />

                          <input
                            type="number"
                            min={0}
                            step={500}
                            value={variant.priceDelta}
                            onChange={(e) =>
                              updateVariantRow(variant.id, {
                                priceDelta: Math.max(0, Number(e.target.value)),
                              })
                            }
                            className="col-span-3 px-3 py-2 text-xs font-mono-tabular text-right border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          />

                          <div className="col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => removeVariantRow(variant.id)}
                              aria-label="Hapus varian"
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={form.variants.length >= 20}
                        onClick={() => addVariantRow('ukuran')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 border border-emerald-200 rounded-xl whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah Ukuran
                      </button>
                      <button
                        type="button"
                        disabled={form.variants.length >= 20}
                        onClick={() => addVariantRow('level_rasa')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 disabled:opacity-50 border border-teal-200 rounded-xl whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah Level Rasa
                      </button>
                    </div>
                    <span className="text-[11px] font-mono-tabular text-slate-500">
                      {form.variants.length}/20 opsi
                    </span>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
