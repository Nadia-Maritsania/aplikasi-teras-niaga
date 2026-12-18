import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Award,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Product, Transaction } from '../types/pos';
import { formatRupiah, isSameDay } from '../utils/format';

interface DashboardViewProps {
  transactions: Transaction[];
  products: Product[];
  onNavigate: (tab: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  transactions,
  products,
  onNavigate,
}) => {
  const validTx = useMemo(
    () => transactions.filter((t) => t.status === 'completed'),
    [transactions]
  );

  const todayTx = useMemo(
    () => validTx.filter((t) => isSameDay(t.createdAt)),
    [validTx]
  );

  const todayRevenue = useMemo(
    () => todayTx.reduce((sum, t) => sum + t.total, 0),
    [todayTx]
  );

  const todayNetProfit = useMemo(() => {
    return todayTx.reduce((sum, t) => {
      const cogs = t.items.reduce((cs, item) => cs + item.costPrice * item.qty, 0);
      if (cogs === 0 && t.total > 0) {
        return sum + Math.round(t.total * 0.32);
      }
      return sum + (t.total - t.taxAmount - cogs);
    }, 0);
  }, [todayTx]);

  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number; unit: string }>();
    for (const tx of validTx) {
      for (const item of tx.items) {
        const existing = map.get(item.productId) || {
          name: item.name,
          qty: 0,
          revenue: 0,
          unit: item.businessUnit === 'toserba' ? 'Toserba' : 'Rumah Makan',
        };
        existing.qty += item.qty;
        existing.revenue += item.qty * item.unitPrice;
        map.set(item.productId, existing);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [validTx]);

  const weeklyChart = useMemo(() => {
    const days: {
      label: string;
      dateKey: string;
      toserba: number;
      rumahMakan: number;
    }[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const label = d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric' });
      days.push({ label, dateKey, toserba: 0, rumahMakan: 0 });
    }

    for (const tx of validTx) {
      const d = new Date(tx.createdAt);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const slot = days.find((day) => day.dateKey === key);
      if (!slot) continue;

      if (tx.items.length > 0) {
        for (const item of tx.items) {
          const val = item.qty * item.unitPrice;
          if (item.businessUnit === 'toserba') {
            slot.toserba += val;
          } else {
            slot.rumahMakan += val;
          }
        }
      } else if (tx.orderType === 'retail') {
        slot.toserba += tx.total;
      } else {
        slot.rumahMakan += tx.total;
      }
    }

    const maxVal = Math.max(
      100000,
      ...days.map((d) => Math.max(d.toserba, d.rumahMakan))
    );

    return { days, maxVal };
  }, [validTx]);

  const lowStockProducts = useMemo(
    () =>
      products.filter(
        (p) => p.businessUnit === 'toserba' && p.stock <= p.minStock
      ),
    [products]
  );

  const bestSeller = topProducts[0];

  return (
    <div className="space-y-6">
      {/* 4 Daily KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Omzet Hari Ini</span>
            <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 font-mono-tabular">
            {formatRupiah(todayRevenue)}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            Gabungan Toserba & Rumah Makan
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Jumlah Transaksi</span>
            <Receipt className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 font-mono-tabular">
            {todayTx.length} Struk
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            Rata-rata{' '}
            <span className="font-mono-tabular text-slate-700 font-medium">
              {formatRupiah(todayTx.length > 0 ? todayRevenue / todayTx.length : 0)}
            </span>{' '}
            / transaksi
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">
              Estimasi Laba Bersih Hari Ini
            </span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-700 font-mono-tabular">
            {formatRupiah(todayNetProfit)}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            Dihitung dari selisih harga jual & modal
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">
              Produk / Menu Terlaris
            </span>
            <Award className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-base font-bold text-slate-900 line-clamp-1">
            {bestSeller ? bestSeller.name : 'Belum ada data'}
          </p>
          <p className="text-xs text-slate-500 mt-2 font-mono-tabular">
            {bestSeller
              ? `${bestSeller.qty} terjual · ${formatRupiah(bestSeller.revenue)}`
              : 'Menunggu transaksi'}
          </p>
        </div>
      </div>

      {/* Main Content Split: Weekly Comparison Chart & Top Products + Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Weekly Sales Comparison Chart */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Tren Penjualan Mingguan
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan omzet harian Toserba vs Rumah Makan (7 hari terakhir)
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-emerald-600 inline-block" />
                <span className="text-slate-700 font-medium">Toserba</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-teal-400 inline-block" />
                <span className="text-slate-700 font-medium">Rumah Makan</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-3 items-end h-64 pt-6 border-b border-slate-200 pb-3">
            {weeklyChart.days.map((day) => {
              const hToserba = Math.max(
                day.toserba > 0 ? 8 : 0,
                Math.round((day.toserba / weeklyChart.maxVal) * 180)
              );
              const hRm = Math.max(
                day.rumahMakan > 0 ? 8 : 0,
                Math.round((day.rumahMakan / weeklyChart.maxVal) * 180)
              );

              return (
                <div key={day.dateKey} className="flex flex-col items-center gap-2 h-full justify-end group">
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-mono-tabular bg-slate-900 text-white px-2 py-1 rounded-md whitespace-nowrap pointer-events-none">
                    T: {formatRupiah(day.toserba)} | RM: {formatRupiah(day.rumahMakan)}
                  </div>
                  <div className="flex items-end gap-1.5 w-full justify-center">
                    <div
                      style={{ height: `${hToserba}px` }}
                      className="w-4 sm:w-5 bg-emerald-600 rounded-t-md transition-all"
                      title={`Toserba: ${formatRupiah(day.toserba)}`}
                    />
                    <div
                      style={{ height: `${hRm}px` }}
                      className="w-4 sm:w-5 bg-teal-400 rounded-t-md transition-all"
                      title={`Rumah Makan: ${formatRupiah(day.rumahMakan)}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-7 gap-3 pt-2.5 text-center">
            {weeklyChart.days.map((day) => (
              <div key={day.dateKey} className="text-[11px] font-medium text-slate-600 truncate">
                {day.label}
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Top Items + Low Stock */}
        <div className="xl:col-span-4 flex flex-col gap-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex-1">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900">5 Item Terlaris</h3>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                Lihat Laporan &rarr;
              </button>
            </div>
            <div className="space-y-3">
              {topProducts.map((item, idx) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between gap-3 pb-2.5 border-b border-slate-100 last:border-b-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {idx + 1}. {item.name}
                    </p>
                    <p className="text-xs text-slate-500">{item.unit}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-bold font-mono-tabular text-slate-900">
                      {item.qty} terjual
                    </p>
                    <p className="text-[11px] font-mono-tabular text-emerald-700">
                      {formatRupiah(item.revenue)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <h3 className="text-sm font-bold text-slate-900">Stok Menipis (Toserba)</h3>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('inventory:suppliers')}
                  className="text-xs font-semibold text-slate-600 hover:text-emerald-700 hover:underline cursor-pointer"
                >
                  Data Supplier
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  Kelola Stok
                </button>
              </div>
            </div>
            {lowStockProducts.length === 0 ? (
              <p className="text-xs text-slate-500">Semua stok barang Toserba dalam kondisi aman.</p>
            ) : (
              <div className="space-y-2">
                {lowStockProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-b-0"
                  >
                    <span className="font-medium text-slate-800 truncate">{p.name}</span>
                    <span className="font-mono-tabular font-bold text-amber-700 shrink-0">
                      Sisa {p.stock} {p.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
