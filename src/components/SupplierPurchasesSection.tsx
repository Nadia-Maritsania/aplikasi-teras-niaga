import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { dataService } from '../services/dataService';
import { Product, StockPaymentStatus, StockPurchase, Supplier } from '../types/pos';
import { formatRupiah, formatTanggalJam } from '../utils/format';

interface SupplierTabProps {
  suppliers: Supplier[];
  products: Product[];
  stockPurchases: StockPurchase[];
  onRecordPurchaseForSupplier: (supplierId: string) => void;
  onOpenPurchaseTab?: () => void;
}

const SUPPLIER_CATEGORIES = [
  'Sembako & Beras',
  'Minuman Kemasan',
  'Bahan Dapur & Lauk',
  'ATK & Rumah Tangga',
  'Makanan Ringan & Kemasan',
];

interface SupplierFormState {
  id?: string;
  name: string;
  contactPerson: string;
  phone: string;
  address: string;
  category: string;
  notes: string;
  active: boolean;
}

const emptySupplierForm = (): SupplierFormState => ({
  name: '',
  contactPerson: '',
  phone: '',
  address: '',
  category: 'Sembako & Beras',
  notes: '',
  active: true,
});

export const SuppliersTab: React.FC<SupplierTabProps> = ({
  suppliers,
  products,
  stockPurchases,
  onRecordPurchaseForSupplier,
  onOpenPurchaseTab,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<SupplierFormState>(emptySupplierForm());
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const productUnitMap = useMemo(() => {
    const map = new Map<string, Product['businessUnit']>();
    for (const p of products) {
      map.set(p.id, p.businessUnit);
    }
    return map;
  }, [products]);

  const toserbaPurchases = useMemo(() => {
    return stockPurchases.filter((po) => {
      const unit = productUnitMap.get(po.productId);
      const isToserba = unit ? unit === 'toserba' : true;
      if (!isToserba) return false;
      if (selectedSupplierId !== 'all' && po.supplierId !== selectedSupplierId) {
        return false;
      }
      return true;
    });
  }, [stockPurchases, productUnitMap, selectedSupplierId]);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === selectedSupplierId) || null,
    [suppliers, selectedSupplierId]
  );

  const purchaseStatsBySupplier = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    for (const po of stockPurchases) {
      const prev = map.get(po.supplierId) || { count: 0, total: 0 };
      map.set(po.supplierId, {
        count: prev.count + 1,
        total: prev.total + po.totalCost,
      });
    }
    return map;
  }, [stockPurchases]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (statusFilter === 'active' && !s.active) return false;
      if (statusFilter === 'inactive' && s.active) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.contactPerson.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [suppliers, search, statusFilter]);

  const openAdd = () => {
    setForm(emptySupplierForm());
    setModalOpen(true);
  };

  const openEdit = (sup: Supplier) => {
    setForm({
      id: sup.id,
      name: sup.name,
      contactPerson: sup.contactPerson,
      phone: sup.phone,
      address: sup.address,
      category: sup.category,
      notes: sup.notes,
      active: sup.active,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      await dataService.saveSupplier(form);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama supplier, sales, atau kategori..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'active', label: 'Aktif' },
                { id: 'inactive', label: 'Nonaktif' },
              ] as { id: 'all' | 'active' | 'inactive'; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Tambah Supplier
        </button>
      </div>

      {/* Supplier Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Truck className="w-9 h-9 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">
              Belum ada data supplier yang sesuai
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Tambahkan data distributor atau pemasok untuk memudahkan pencatatan barang masuk.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-4">Nama Pemasok</th>
                  <th className="py-3.5 px-4">Kontak / Sales</th>
                  <th className="py-3.5 px-4">Alamat & Catatan</th>
                  <th className="py-3.5 px-4 text-right">Riwayat Pasokan</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((sup) => {
                  const stats = purchaseStatsBySupplier.get(sup.id) || { count: 0, total: 0 };
                  const isSelected = selectedSupplierId === sup.id;
                  return (
                    <tr
                      key={sup.id}
                      className={`hover:bg-slate-50/70 align-top ${
                        isSelected ? 'bg-emerald-50/50' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-900">{sup.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{sup.category}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p className="font-medium text-slate-900">
                          {sup.contactPerson || '-'}
                        </p>
                        <p className="font-mono-tabular text-slate-500 mt-0.5">
                          {sup.phone || '-'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                        <p className="line-clamp-1 text-slate-800">{sup.address || '-'}</p>
                        {sup.notes && (
                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                            {sup.notes}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <p className="font-mono-tabular text-xs font-bold text-slate-900">
                          {formatRupiah(stats.total)}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSupplierId((prev) =>
                              prev === sup.id ? 'all' : sup.id
                            )
                          }
                          className="font-mono-tabular text-[11px] text-emerald-700 hover:underline mt-0.5 cursor-pointer"
                        >
                          {isSelected ? 'Filter aktif · ' : ''}
                          {stats.count} faktur masuk
                        </button>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-semibold ${
                            sup.active ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {sup.active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onRecordPurchaseForSupplier(sup.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap cursor-pointer"
                          >
                            <PackagePlus className="w-3.5 h-3.5" />
                            Stok Masuk
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(sup)}
                            aria-label={`Edit ${sup.name}`}
                            className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {confirmDeleteId === sup.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await dataService.deleteSupplier(sup.id);
                                  setConfirmDeleteId(null);
                                  if (selectedSupplierId === sup.id) {
                                    setSelectedSupplierId('all');
                                  }
                                }}
                                className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(sup.id)}
                              aria-label={`Hapus ${sup.name}`}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Riwayat Pembelian Stok Barang Toserba */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Riwayat Pembelian Stok Barang Toserba
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {selectedSupplier
                ? `Menampilkan barang masuk dari ${selectedSupplier.name} (${toserbaPurchases.length} faktur)`
                : `Menampilkan ${toserbaPurchases.length} catatan barang masuk Toserba dari seluruh pemasok`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedSupplier && (
              <button
                type="button"
                onClick={() => setSelectedSupplierId('all')}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap cursor-pointer"
              >
                Semua Supplier
              </button>
            )}
            {onOpenPurchaseTab && (
              <button
                type="button"
                onClick={onOpenPurchaseTab}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer"
              >
                Lihat Semua Riwayat
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onRecordPurchaseForSupplier(
                  selectedSupplier?.id || suppliers[0]?.id || ''
                )
              }
              disabled={suppliers.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
            >
              <PackagePlus className="w-3.5 h-3.5" />
              Catat Barang Masuk
            </button>
          </div>
        </div>

        {toserbaPurchases.length === 0 ? (
          <div className="p-10 text-center">
            <PackagePlus className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">
              Belum ada riwayat pembelian stok Toserba
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Klik Stok Masuk pada salah satu pemasok untuk mencatat penerimaan barang baru.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">No. Faktur & Waktu</th>
                  <th className="py-3 px-4">Supplier / Pemasok</th>
                  <th className="py-3 px-4">Barang Toserba & Qty</th>
                  <th className="py-3 px-4 text-right">Harga Beli / Unit</th>
                  <th className="py-3 px-4 text-right">Total Biaya</th>
                  <th className="py-3 px-4">Pembayaran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {toserbaPurchases.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-mono-tabular font-semibold text-slate-900 text-xs">
                        {po.invoiceNo}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {formatTanggalJam(po.purchasedAt)}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-800">
                      {po.supplierName}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 text-xs">
                        {po.productName}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                        +{po.qty} {po.unit}
                        {po.notes ? ` · ${po.notes}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs text-slate-600">
                      {formatRupiah(po.unitCost)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs font-bold text-slate-900">
                      {formatRupiah(po.totalCost)}
                    </td>
                    <td className="py-3 px-4">
                      {po.paymentStatus === 'lunas' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Lunas
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            void dataService.updateStockPurchaseStatus(po.id, 'lunas')
                          }
                          title="Klik untuk tandai sudah lunas"
                          className="px-2.5 py-1 text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Tempo · Tandai Lunas
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Supplier Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-slate-200 rounded-2xl shadow-lg w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {form.id ? 'Ubah Data Supplier' : 'Tambah Supplier Baru'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Simpan identitas distributor untuk pencatatan asal barang masuk.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal supplier"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Perusahaan / Pemasok
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Contoh: UD Sumber Pangan Nusantara"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Kategori Pasokan
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {SUPPLIER_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Kontak / Sales
                  </label>
                  <input
                    type="text"
                    value={form.contactPerson}
                    onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                    placeholder="Contoh: Pak Agus Wijaya"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nomor Telepon / WhatsApp
                </label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="Contoh: 0812-2201-4455"
                  className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Alamat Gudang / Toko Pemasok
                </label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Jl. Soekarno Hatta No. 142, Bandung"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Catatan Kerjasama / Jadwal Kirim
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Misal: Pengiriman rutin Selasa & Jumat, tempo 14 hari..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <label className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                <span className="text-xs font-semibold text-slate-900">
                  Status Supplier Aktif
                </span>
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="w-4 h-4 accent-emerald-600 rounded"
                />
              </label>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3 bg-slate-50">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/70 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-sm font-semibold rounded-xl cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan Supplier'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

interface PurchaseHistoryTabProps {
  suppliers: Supplier[];
  products: Product[];
  stockPurchases: StockPurchase[];
  openPurchaseModalSignal: { open: boolean; supplierId?: string };
  onClosePurchaseModal: () => void;
  onOpenPurchaseModal: () => void;
}

export const PurchaseHistoryTab: React.FC<PurchaseHistoryTabProps> = ({
  suppliers,
  products,
  stockPurchases,
  openPurchaseModalSignal,
  onClosePurchaseModal,
  onOpenPurchaseModal,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StockPaymentStatus>('all');
  const [supplierFilter, setSupplierFilter] = useState<string>('all');
  const [unitFilter, setUnitFilter] = useState<'all' | 'toserba' | 'rumah_makan'>('all');
  const [saving, setSaving] = useState(false);

  const productUnitMap = useMemo(() => {
    const map = new Map<string, Product['businessUnit']>();
    for (const p of products) {
      map.set(p.id, p.businessUnit);
    }
    return map;
  }, [products]);

  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.active),
    [suppliers]
  );

  const toserbaProducts = useMemo(
    () => products.filter((p) => p.businessUnit === 'toserba'),
    [products]
  );
  const selectableProducts = toserbaProducts.length > 0 ? toserbaProducts : products;

  const [poForm, setPoForm] = useState({
    supplierId: '',
    productId: '',
    invoiceNo: '',
    qty: 10,
    unitCost: 0,
    paymentStatus: 'lunas' as StockPaymentStatus,
    purchasedAt: new Date().toISOString().slice(0, 10),
    notes: '',
    updateCostPrice: true,
  });

  // Sync defaults when modal opens
  React.useEffect(() => {
    if (!openPurchaseModalSignal.open) return;
    const defaultSupId =
      openPurchaseModalSignal.supplierId ||
      activeSuppliers[0]?.id ||
      suppliers[0]?.id ||
      '';
    const defaultProd = selectableProducts[0];
    setPoForm({
      supplierId: defaultSupId,
      productId: defaultProd?.id || '',
      invoiceNo: '',
      qty: 10,
      unitCost: defaultProd?.costPrice || 0,
      paymentStatus: 'lunas',
      purchasedAt: new Date().toISOString().slice(0, 10),
      notes: '',
      updateCostPrice: true,
    });
  }, [openPurchaseModalSignal, activeSuppliers, suppliers, selectableProducts]);

  const handleProductChange = (productId: string) => {
    const matched = products.find((p) => p.id === productId);
    setPoForm((prev) => ({
      ...prev,
      productId,
      unitCost: matched ? matched.costPrice : prev.unitCost,
    }));
  };

  const summary = useMemo(() => {
    let totalAmount = 0;
    let tempoAmount = 0;
    let tempoCount = 0;
    for (const po of stockPurchases) {
      totalAmount += po.totalCost;
      if (po.paymentStatus === 'tempo') {
        tempoAmount += po.totalCost;
        tempoCount += 1;
      }
    }
    return { totalAmount, tempoAmount, tempoCount };
  }, [stockPurchases]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stockPurchases.filter((po) => {
      if (statusFilter !== 'all' && po.paymentStatus !== statusFilter) return false;
      if (supplierFilter !== 'all' && po.supplierId !== supplierFilter) return false;
      if (unitFilter !== 'all') {
        const unit = productUnitMap.get(po.productId);
        if (unit && unit !== unitFilter) return false;
      }
      if (!q) return true;
      return (
        po.invoiceNo.toLowerCase().includes(q) ||
        po.supplierName.toLowerCase().includes(q) ||
        po.productName.toLowerCase().includes(q)
      );
    });
  }, [stockPurchases, statusFilter, supplierFilter, unitFilter, productUnitMap, search]);

  const handleRecordPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poForm.supplierId || !poForm.productId) return;
    setSaving(true);
    try {
      const purchasedIso = poForm.purchasedAt
        ? new Date(`${poForm.purchasedAt}T${new Date().toTimeString().slice(0, 8)}`).toISOString()
        : new Date().toISOString();
      await dataService.recordStockPurchase({
        supplierId: poForm.supplierId,
        productId: poForm.productId,
        invoiceNo: poForm.invoiceNo,
        qty: poForm.qty,
        unitCost: poForm.unitCost,
        paymentStatus: poForm.paymentStatus,
        purchasedAt: purchasedIso,
        notes: poForm.notes,
        updateCostPrice: poForm.updateCostPrice,
      });
      onClosePurchaseModal();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Compact 3-Metric Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Faktur Pembelian</p>
          <p className="text-xl font-bold text-slate-900 font-mono-tabular mt-1">
            {stockPurchases.length} Faktur
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500">Akumulasi Pembelian Stok</p>
          <p className="text-xl font-bold text-emerald-700 font-mono-tabular mt-1">
            {formatRupiah(summary.totalAmount)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500">
            Tagihan Tempo ({summary.tempoCount} faktur)
          </p>
          <p
            className={`text-xl font-bold font-mono-tabular mt-1 ${
              summary.tempoAmount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {formatRupiah(summary.tempoAmount)}
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari no. faktur, barang, supplier..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <select
            value={unitFilter}
            onChange={(e) =>
              setUnitFilter(e.target.value as 'all' | 'toserba' | 'rumah_makan')
            }
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="all">Semua Unit</option>
            <option value="toserba">Barang Toserba</option>
            <option value="rumah_makan">Menu Rumah Makan</option>
          </select>

          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="all">Semua Supplier</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'lunas', label: 'Lunas' },
                { id: 'tempo', label: 'Tempo' },
              ] as { id: 'all' | StockPaymentStatus; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenPurchaseModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
        >
          <PackagePlus className="w-4 h-4" />
          Catat Barang Masuk
        </button>
      </div>

      {/* Stock Purchases Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <PackagePlus className="w-9 h-9 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">
              Belum ada riwayat pembelian stok
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Catat barang masuk dari pemasok untuk menambah stok Toserba dan melacak biaya kulakan.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-4">No. Faktur & Waktu</th>
                  <th className="py-3.5 px-4">Supplier / Pemasok</th>
                  <th className="py-3.5 px-4">Barang & Jumlah</th>
                  <th className="py-3.5 px-4 text-right">Harga Beli / Unit</th>
                  <th className="py-3.5 px-4 text-right">Total Biaya</th>
                  <th className="py-3.5 px-4">Pembayaran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <p className="font-mono-tabular font-semibold text-slate-900 text-xs">
                        {po.invoiceNo}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {formatTanggalJam(po.purchasedAt)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-800">
                      {po.supplierName}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-900 text-xs">
                        {po.productName}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                        +{po.qty} {po.unit}
                        {po.notes ? ` · ${po.notes}` : ''}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-xs text-slate-600">
                      {formatRupiah(po.unitCost)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-xs font-bold text-slate-900">
                      {formatRupiah(po.totalCost)}
                    </td>
                    <td className="py-3.5 px-4">
                      {po.paymentStatus === 'lunas' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Lunas
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            void dataService.updateStockPurchaseStatus(po.id, 'lunas')
                          }
                          title="Klik untuk tandai sudah lunas"
                          className="px-2.5 py-1 text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Tempo · Tandai Lunas
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Catat Pembelian Stok / Barang Masuk */}
      {openPurchaseModalSignal.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordPurchase}
            className="bg-white border border-slate-200 rounded-2xl shadow-lg w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Catat Pembelian Stok / Barang Masuk
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Stok barang Toserba akan bertambah otomatis sesuai jumlah masuk.
                </p>
              </div>
              <button
                type="button"
                onClick={onClosePurchaseModal}
                aria-label="Tutup modal pembelian stok"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              {suppliers.length === 0 ? (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                  Anda belum memiliki data supplier. Tambahkan supplier terlebih dahulu pada tab Data Supplier.
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Pilih Supplier / Pemasok
                    </label>
                    <select
                      required
                      value={poForm.supplierId}
                      onChange={(e) =>
                        setPoForm({ ...poForm, supplierId: e.target.value })
                      }
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      {suppliers.map((sup) => (
                        <option key={sup.id} value={sup.id}>
                          {sup.name} ({sup.category})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Pilih Barang / Item
                    </label>
                    <select
                      required
                      value={poForm.productId}
                      onChange={(e) => handleProductChange(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.businessUnit === 'toserba' ? 'Toserba' : 'RM'}] {p.name}{' '}
                          {p.businessUnit === 'toserba'
                            ? `(Stok: ${p.stock} ${p.unit})`
                            : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Nomor Faktur / Nota
                      </label>
                      <input
                        type="text"
                        value={poForm.invoiceNo}
                        onChange={(e) =>
                          setPoForm({ ...poForm, invoiceNo: e.target.value })
                        }
                        placeholder="Otomatis jika kosong"
                        className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Tanggal Barang Masuk
                      </label>
                      <input
                        type="date"
                        required
                        value={poForm.purchasedAt}
                        onChange={(e) =>
                          setPoForm({ ...poForm, purchasedAt: e.target.value })
                        }
                        className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Jumlah Masuk
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={poForm.qty}
                        onChange={(e) =>
                          setPoForm({ ...poForm, qty: Math.max(1, Number(e.target.value)) })
                        }
                        className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Harga Beli Satuan (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={100}
                        required
                        value={poForm.unitCost}
                        onChange={(e) =>
                          setPoForm({
                            ...poForm,
                            unitCost: Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Status Bayar
                      </label>
                      <select
                        value={poForm.paymentStatus}
                        onChange={(e) =>
                          setPoForm({
                            ...poForm,
                            paymentStatus: e.target.value as StockPaymentStatus,
                          })
                        }
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        <option value="lunas">Lunas (Tunai/TF)</option>
                        <option value="tempo">Tempo / Kredit</option>
                      </select>
                    </div>
                  </div>

                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      Total Nilai Pembelian
                    </span>
                    <span className="text-base font-extrabold text-emerald-700 font-mono-tabular">
                      {formatRupiah(poForm.qty * poForm.unitCost)}
                    </span>
                  </div>

                  <label className="flex items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                    <div>
                      <span className="text-xs font-semibold text-slate-900 block">
                        Perbarui Harga Modal Barang
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Sesuaikan harga beli produk di inventaris dengan harga faktur ini.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={poForm.updateCostPrice}
                      onChange={(e) =>
                        setPoForm({ ...poForm, updateCostPrice: e.target.checked })
                      }
                      className="w-4 h-4 accent-emerald-600 rounded"
                    />
                  </label>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Catatan Penerimaan
                    </label>
                    <input
                      type="text"
                      value={poForm.notes}
                      onChange={(e) => setPoForm({ ...poForm, notes: e.target.value })}
                      placeholder="Misal: Kondisi segel baik, diterima di gudang..."
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3 bg-slate-50">
              <button
                type="button"
                onClick={onClosePurchaseModal}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/70 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || suppliers.length === 0 || products.length === 0}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-sm font-semibold rounded-xl cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan & Tambah Stok'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
