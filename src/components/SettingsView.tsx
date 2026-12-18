import React, { useMemo, useState } from 'react';
import {
  Check,
  CloudUpload,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { dataService } from '../services/dataService';
import {
  DataSourceMode,
  Product,
  PromoDiscountType,
  PromoRule,
  PromoTargetScope,
  PromoType,
  StoreSettings,
} from '../types/pos';
import { formatRupiah } from '../utils/format';

interface SettingsViewProps {
  settings: StoreSettings;
  mode: DataSourceMode;
  promos: PromoRule[];
  products: Product[];
}

type SettingsTab = 'store' | 'promos';

const DAY_LABELS = [
  { id: 0, short: 'Min', full: 'Minggu' },
  { id: 1, short: 'Sen', full: 'Senin' },
  { id: 2, short: 'Sel', full: 'Selasa' },
  { id: 3, short: 'Rab', full: 'Rabu' },
  { id: 4, short: 'Kam', full: 'Kamis' },
  { id: 5, short: 'Jum', full: 'Jumat' },
  { id: 6, short: 'Sab', full: 'Sabtu' },
];

const PROMO_TYPE_LABELS: Record<PromoType, string> = {
  weekly: 'Promo Mingguan',
  member: 'Khusus Member',
  general: 'Promo Umum',
};

interface PromoFormState {
  id?: string;
  name: string;
  promoType: PromoType;
  targetScope: PromoTargetScope;
  targetValue: string;
  discountType: PromoDiscountType;
  discountValue: number;
  minSubtotal: number;
  autoApply: boolean;
  activeDays: number[];
  active: boolean;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  mode,
  promos,
  products,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('store');
  const [form, setForm] = useState(settings);
  const [savedBanner, setSavedBanner] = useState(false);
  const [seedingCloud, setSeedingCloud] = useState(false);

  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [savingPromo, setSavingPromo] = useState(false);

  const categories = useMemo(() => {
    return Array.from(new Set(products.map((p) => p.category))).sort((a, b) =>
      a.localeCompare(b)
    );
  }, [products]);

  const productNameMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) {
      map.set(p.id, p);
    }
    return map;
  }, [products]);

  const activePromoCount = useMemo(
    () => promos.filter((p) => p.active).length,
    [promos]
  );

  const [promoForm, setPromoForm] = useState<PromoFormState>({
    name: '',
    promoType: 'weekly',
    targetScope: 'all',
    targetValue: '',
    discountType: 'percent',
    discountValue: 10,
    minSubtotal: 0,
    autoApply: true,
    activeDays: [],
    active: true,
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await dataService.saveSettings({
      storeName: form.storeName,
      storeAddress: form.storeAddress,
      storePhone: form.storePhone,
      taxEnabled: form.taxEnabled,
      taxRate: form.taxRate,
      serviceChargeRate: form.serviceChargeRate,
      receiptFooter: form.receiptFooter,
      printerWidth: form.printerWidth,
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2500);
  };

  const handleSeedCloud = async () => {
    setSeedingCloud(true);
    try {
      await dataService.seedSampleDataToCloud();
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2500);
    } finally {
      setSeedingCloud(false);
    }
  };

  const openCreatePromo = () => {
    setPromoForm({
      name: '',
      promoType: 'weekly',
      targetScope: 'category',
      targetValue: categories[0] || '',
      discountType: 'percent',
      discountValue: 10,
      minSubtotal: 0,
      autoApply: true,
      activeDays: [],
      active: true,
    });
    setPromoModalOpen(true);
  };

  const openEditPromo = (promo: PromoRule) => {
    setPromoForm({
      id: promo.id,
      name: promo.name,
      promoType: promo.promoType,
      targetScope: promo.targetScope,
      targetValue: promo.targetValue,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      minSubtotal: promo.minSubtotal,
      autoApply: promo.autoApply,
      activeDays: [...promo.activeDays],
      active: promo.active,
    });
    setPromoModalOpen(true);
  };

  const handleScopeChange = (nextScope: PromoTargetScope) => {
    let nextTarget = '';
    if (nextScope === 'category') {
      nextTarget = categories[0] || '';
    } else if (nextScope === 'product') {
      nextTarget = products[0]?.id || '';
    }
    setPromoForm((prev) => ({
      ...prev,
      targetScope: nextScope,
      targetValue: nextTarget,
    }));
  };

  const toggleDay = (dayId: number) => {
    setPromoForm((prev) => {
      const exists = prev.activeDays.includes(dayId);
      const nextDays = exists
        ? prev.activeDays.filter((d) => d !== dayId)
        : [...prev.activeDays, dayId].sort((a, b) => a - b);
      return { ...prev, activeDays: nextDays };
    });
  };

  const handlePromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoForm.name.trim()) return;
    if (promoForm.targetScope !== 'all' && !promoForm.targetValue.trim()) return;

    setSavingPromo(true);
    try {
      await dataService.savePromo({
        id: promoForm.id,
        name: promoForm.name,
        promoType: promoForm.promoType,
        targetScope: promoForm.targetScope,
        targetValue: promoForm.targetScope === 'all' ? '' : promoForm.targetValue,
        discountType: promoForm.discountType,
        discountValue: promoForm.discountValue,
        minSubtotal: promoForm.minSubtotal,
        autoApply: promoForm.autoApply,
        activeDays: promoForm.activeDays,
        active: promoForm.active,
      });
      setPromoModalOpen(false);
    } finally {
      setSavingPromo(false);
    }
  };

  const describeTarget = (promo: PromoRule): string => {
    if (promo.targetScope === 'all') return 'Semua Produk & Menu';
    if (promo.targetScope === 'category') return `Kategori: ${promo.targetValue || '-'}`;
    const matched =
      productNameMap.get(promo.targetValue) ||
      products.find((p) => p.id.endsWith(`_${promo.targetValue}`));
    return `Item: ${matched ? matched.name : promo.targetValue}`;
  };

  const describeDays = (days: number[]): string => {
    if (!days || days.length === 0 || days.length === 7) return 'Setiap Hari';
    return days
      .map((d) => DAY_LABELS.find((l) => l.id === d)?.short)
      .filter(Boolean)
      .join(', ');
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Top Segmented Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('store')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'store'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Identitas Toko & Struk
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('promos')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'promos'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Diskon & Promo</span>
            <span className="font-mono-tabular text-[11px] opacity-80">
              ({activePromoCount} aktif)
            </span>
          </button>
        </div>

        {savedBanner && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <Check className="w-4 h-4" />
            Perubahan tersimpan
          </span>
        )}
      </div>

      {activeTab === 'store' ? (
        <>
          <form
            onSubmit={handleSave}
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
          >
            <div className="pb-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">
                Identitas Usaha & Pengaturan Struk
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Informasi ini tampil pada header struk thermal dan laporan shift.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Toserba / Rumah Makan
                </label>
                <input
                  type="text"
                  required
                  value={form.storeName}
                  onChange={(e) => setForm({ ...form, storeName: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Alamat Lengkap
                </label>
                <input
                  type="text"
                  value={form.storeAddress}
                  onChange={(e) => setForm({ ...form, storeAddress: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nomor Telepon
                </label>
                <input
                  type="text"
                  value={form.storePhone}
                  onChange={(e) => setForm({ ...form, storePhone: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Ukuran Kertas Printer Thermal
                </label>
                <select
                  value={form.printerWidth}
                  onChange={(e) =>
                    setForm({ ...form, printerWidth: e.target.value as '58mm' | '80mm' })
                  }
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="58mm">Thermal 58 mm</option>
                  <option value="80mm">Thermal 80 mm</option>
                </select>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Aktifkan Pajak & Biaya Layanan Otomatis
                  </p>
                  <p className="text-xs text-slate-500">
                    Jika aktif, pajak dan biaya layanan ditambahkan otomatis di layar Kasir.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, taxEnabled: !form.taxEnabled })}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    form.taxEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-800'
                  }`}
                >
                  {form.taxEnabled ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>

              {form.taxEnabled && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tarif Pajak / PB1 (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={form.taxRate}
                      onChange={(e) =>
                        setForm({ ...form, taxRate: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Biaya Layanan (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={form.serviceChargeRate}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          serviceChargeRate: Math.max(0, Number(e.target.value)),
                        })
                      }
                      className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Catatan Kaki Struk (Footer)
              </label>
              <textarea
                rows={2}
                value={form.receiptFooter}
                onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="flex items-center justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Simpan Pengaturan
              </button>
            </div>
          </form>

          {/* Cloud / Local Data Management */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Sinkronisasi & Data Contoh
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {mode === 'firebase'
                  ? 'Anda sedang terhubung ke Firebase Firestore Cloud. Anda dapat mengisi katalog & promo awal ke akun cloud Anda.'
                  : 'Aplikasi sedang berjalan di mode LocalStorage dengan data contoh Toserba, Rumah Makan, dan Promo.'}
              </p>
            </div>

            {mode === 'firebase' ? (
              <button
                type="button"
                disabled={seedingCloud}
                onClick={handleSeedCloud}
                className="inline-flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                <CloudUpload className="w-4 h-4" />
                {seedingCloud ? 'Mengunggah...' : 'Isi Data Contoh ke Cloud'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => dataService.resetDemoData()}
                className="inline-flex items-center gap-2 px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Reset Data Contoh Lokal
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Manajemen Diskon & Promo Otomatis
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Atur promo mingguan, diskon khusus member, atau potongan per kategori/produk yang diterapkan otomatis di layar Kasir.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreatePromo}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Promo
            </button>
          </div>

          {promos.length === 0 ? (
            <div className="p-10 text-center">
              <Tag className="w-9 h-9 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">
                Belum ada aturan diskon atau promo
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Klik tombol &ldquo;Tambah Promo&rdquo; untuk membuat promo mingguan atau diskon member.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {promos.map((promo) => (
                <div
                  key={promo.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3
                        className={`text-sm font-bold ${
                          promo.active ? 'text-slate-900' : 'text-slate-400 line-through'
                        }`}
                      >
                        {promo.name}
                      </h3>
                      <span
                        className={`text-xs font-bold font-mono-tabular ${
                          promo.active ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {promo.discountType === 'percent'
                          ? `-${promo.discountValue}%`
                          : `-${formatRupiah(promo.discountValue)}`}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500">
                      {PROMO_TYPE_LABELS[promo.promoType]} · {describeTarget(promo)} ·{' '}
                      {describeDays(promo.activeDays)}
                      {promo.minSubtotal > 0
                        ? ` · Min. ${formatRupiah(promo.minSubtotal)}`
                        : ''}
                      {' · '}
                      {promo.autoApply ? 'Terap Otomatis' : 'Manual'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void dataService.togglePromoActive(promo.id, !promo.active)
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        promo.active
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                          : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                      }`}
                    >
                      {promo.active ? 'Aktif' : 'Nonaktif'}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditPromo(promo)}
                      aria-label={`Edit ${promo.name}`}
                      className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    {confirmDeleteId === promo.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await dataService.deletePromo(promo.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(promo.id)}
                        aria-label={`Hapus ${promo.name}`}
                        className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Tambah / Edit Promo */}
      {promoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handlePromoSubmit}
            className="bg-white border border-slate-200 rounded-2xl shadow-lg w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {promoForm.id ? 'Edit Aturan Promo' : 'Tambah Diskon / Promo Baru'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Konfigurasikan target produk atau kategori serta jadwal berlakunya.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPromoModalOpen(false)}
                aria-label="Tutup modal promo"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Promo
                </label>
                <input
                  type="text"
                  required
                  value={promoForm.name}
                  onChange={(e) => setPromoForm({ ...promoForm, name: e.target.value })}
                  placeholder="Contoh: Promo Jumat Berkah Minuman 15%"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Jenis Promo
                  </label>
                  <select
                    value={promoForm.promoType}
                    onChange={(e) =>
                      setPromoForm({
                        ...promoForm,
                        promoType: e.target.value as PromoType,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="weekly">Promo Mingguan</option>
                    <option value="member">Khusus Member</option>
                    <option value="general">Promo Umum / Spesial</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Target Diskon
                  </label>
                  <select
                    value={promoForm.targetScope}
                    onChange={(e) =>
                      handleScopeChange(e.target.value as PromoTargetScope)
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="all">Semua Produk & Menu</option>
                    <option value="category">Kategori Tertentu</option>
                    <option value="product">Produk / Menu Tertentu</option>
                  </select>
                </div>
              </div>

              {promoForm.targetScope === 'category' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Pilih Kategori Target
                  </label>
                  <select
                    value={promoForm.targetValue}
                    onChange={(e) =>
                      setPromoForm({ ...promoForm, targetValue: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {promoForm.targetScope === 'product' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Pilih Produk / Menu Target
                  </label>
                  <select
                    value={promoForm.targetValue}
                    onChange={(e) =>
                      setPromoForm({ ...promoForm, targetValue: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.businessUnit === 'toserba' ? 'Toserba' : 'RM'}] {p.name} —{' '}
                        {formatRupiah(p.sellPrice)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tipe Potongan
                  </label>
                  <select
                    value={promoForm.discountType}
                    onChange={(e) =>
                      setPromoForm({
                        ...promoForm,
                        discountType: e.target.value as PromoDiscountType,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="percent">Persentase (%)</option>
                    <option value="fixed">Nominal (Rp)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {promoForm.discountType === 'percent'
                      ? 'Nilai Diskon (%)'
                      : promoForm.targetScope === 'product'
                      ? 'Potongan / Item (Rp)'
                      : 'Potongan Total (Rp)'}
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={promoForm.discountType === 'percent' ? 100 : undefined}
                    step={promoForm.discountType === 'percent' ? 1 : 500}
                    value={promoForm.discountValue || ''}
                    onChange={(e) =>
                      setPromoForm({
                        ...promoForm,
                        discountValue: Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Min. Belanja (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={promoForm.minSubtotal || ''}
                    onChange={(e) =>
                      setPromoForm({
                        ...promoForm,
                        minSubtotal: Math.max(0, Number(e.target.value)),
                      })
                    }
                    placeholder="0"
                    className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Jadwal Hari Berlaku
                  </label>
                  <button
                    type="button"
                    onClick={() => setPromoForm({ ...promoForm, activeDays: [] })}
                    className="text-[11px] font-medium text-emerald-700 hover:underline cursor-pointer"
                  >
                    {promoForm.activeDays.length === 0
                      ? 'Berlaku Setiap Hari'
                      : 'Reset ke Setiap Hari'}
                  </button>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {DAY_LABELS.map((day) => {
                    const selected = promoForm.activeDays.includes(day.id);
                    return (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => toggleDay(day.id)}
                        title={day.full}
                        className={`py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {day.short}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Biarkan tidak ada hari yang dipilih jika promo berlaku setiap hari.
                </p>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <span className="text-xs font-semibold text-slate-900 block">
                      Terapkan Otomatis di Kasir
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Potongan langsung dihitung saat kasir memilih produk/member.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={promoForm.autoApply}
                    onChange={(e) =>
                      setPromoForm({ ...promoForm, autoApply: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer pt-2 border-t border-slate-200">
                  <span className="text-xs font-semibold text-slate-900">
                    Status Promo Aktif
                  </span>
                  <input
                    type="checkbox"
                    checked={promoForm.active}
                    onChange={(e) =>
                      setPromoForm({ ...promoForm, active: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3 bg-slate-50">
              <button
                type="button"
                onClick={() => setPromoModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/70 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingPromo}
                className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-sm font-semibold rounded-xl cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {savingPromo ? 'Menyimpan...' : 'Simpan Promo'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
