import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  History,
  LogOut,
  UtensilsCrossed,
} from 'lucide-react';
import { dataService } from '../services/dataService';
import { KitchenOrder, KitchenOrderStatus } from '../types/pos';
import { formatJam, getElapsedMinutes } from '../utils/format';

interface KitchenViewProps {
  orders: KitchenOrder[];
  fullScreen?: boolean;
  userName?: string;
  onLogout?: () => void;
}

const STATUS_META: Record<
  KitchenOrderStatus,
  { label: string; nextLabel?: string; nextStatus?: KitchenOrderStatus; badgeBg: string; badgeText: string; btnClass: string }
> = {
  baru: {
    label: 'Pesanan Baru',
    nextLabel: 'Mulai Masak',
    nextStatus: 'dimasak',
    badgeBg: 'bg-amber-50 border-amber-200',
    badgeText: 'text-amber-800',
    btnClass: 'bg-amber-600 hover:bg-amber-700 text-white',
  },
  dimasak: {
    label: 'Sedang Dimasak',
    nextLabel: 'Tandai Siap Disajikan',
    nextStatus: 'siap',
    badgeBg: 'bg-teal-50 border-teal-200',
    badgeText: 'text-teal-800',
    btnClass: 'bg-teal-600 hover:bg-teal-700 text-white',
  },
  siap: {
    label: 'Siap Disajikan',
    nextLabel: 'Selesai & Arsipkan',
    nextStatus: 'selesai',
    badgeBg: 'bg-emerald-50 border-emerald-200',
    badgeText: 'text-emerald-800',
    btnClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
  },
  selesai: {
    label: 'Selesai',
    badgeBg: 'bg-slate-100 border-slate-200',
    badgeText: 'text-slate-600',
    btnClass: '',
  },
};

export const KitchenView: React.FC<KitchenViewProps> = ({
  orders,
  fullScreen = false,
  userName,
  onLogout,
}) => {
  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const activeOrders = orders.filter((o) => o.status !== 'selesai');
  const completedOrders = orders.filter((o) => o.status === 'selesai');

  const countBaru = activeOrders.filter((o) => o.status === 'baru').length;
  const countDimasak = activeOrders.filter((o) => o.status === 'dimasak').length;
  const countSiap = activeOrders.filter((o) => o.status === 'siap').length;

  const handleAdvance = async (order: KitchenOrder) => {
    const next = STATUS_META[order.status].nextStatus;
    if (!next) return;
    await dataService.updateKitchenOrderStatus(order.id, next);
  };

  return (
    <div className={fullScreen ? 'min-h-screen bg-[#F8FAFC] flex flex-col' : 'space-y-5'}>
      {fullScreen && (
        <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-[152px] h-11 rounded-xl bg-white border border-slate-200 overflow-hidden shrink-0 hidden sm:flex items-center justify-center">
              <img
                src="/assets/aistudio/Logo_Teras_Niaga_467b9151.jpg"
                alt="TerasNiaga"
                className="w-full h-full object-cover object-center scale-[1.36]"
              />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Monitor Pesanan Dapur (KDS)
              </h1>
              <p className="text-xs text-slate-500">
                Petugas Dapur: {userName || 'Tim Dapur'} · Antrean Real-time
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setTab('active')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'active'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Antrean Aktif ({activeOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('history')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'history'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Riwayat Dapur ({completedOrders.length})
              </button>
            </div>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-2 px-4 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Keluar
              </button>
            )}
          </div>
        </header>
      )}

      <div className={fullScreen ? 'p-6 flex-1 max-w-[1600px] w-full mx-auto space-y-5' : 'space-y-5'}>
        {/* Top Summary & Filter Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex flex-wrap items-center gap-6 text-sm">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              <span className="text-slate-600">Pesanan Baru:</span>
              <span className="font-bold font-mono-tabular text-slate-900">{countBaru}</span>
            </div>
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-teal-600" />
              <span className="text-slate-600">Sedang Dimasak:</span>
              <span className="font-bold font-mono-tabular text-slate-900">{countDimasak}</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span className="text-slate-600">Siap Disajikan:</span>
              <span className="font-bold font-mono-tabular text-slate-900">{countSiap}</span>
            </div>
          </div>

          {!fullScreen && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setTab('active')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'active'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Antrean Aktif ({activeOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('history')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'history'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Riwayat Dapur ({completedOrders.length})
              </button>
            </div>
          )}
        </div>

        {/* Active Queue Grid */}
        {tab === 'active' ? (
          activeOrders.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
              <ChefHat className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-900">
                Belum Ada Pesanan Dapur Aktif
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                Pesanan menu Rumah Makan yang dibayar di Kasir akan muncul otomatis di sini.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
              {activeOrders.map((order) => {
                const meta = STATUS_META[order.status];
                const elapsed = getElapsedMinutes(order.createdAt, nowMs);

                return (
                  <div
                    key={order.id}
                    className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs"
                  >
                    <div>
                      <div className={`px-4 py-3 border-b ${meta.badgeBg} flex items-center justify-between gap-2`}>
                        <div>
                          <div className="flex items-center gap-2">
                            <UtensilsCrossed className={`w-4 h-4 ${meta.badgeText}`} />
                            <span className="text-sm font-bold text-slate-900">
                              {order.orderType === 'dine_in'
                                ? `Meja ${order.tableNumber || '-'}`
                                : 'Bungkus (Take Away)'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5 font-mono-tabular">
                            {order.receiptNo} · Masuk {formatJam(order.createdAt)} ({elapsed} mnt)
                          </p>
                        </div>

                        <span className={`text-xs font-bold ${meta.badgeText} whitespace-nowrap`}>
                          {meta.label}
                        </span>
                      </div>

                      <div className="p-4 space-y-3">
                        {order.items.length > 0 ? (
                          order.items.map((item) => (
                            <div
                              key={item.id}
                              className="pb-2.5 border-b border-slate-100 last:border-b-0 last:pb-0"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-sm font-semibold text-slate-900">
                                  {item.productName}
                                </span>
                                <span className="text-sm font-extrabold font-mono-tabular text-emerald-700 shrink-0">
                                  {item.qty}x
                                </span>
                              </div>
                              {item.note && (
                                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 mt-1.5">
                                  Catatan: {item.note}
                                </p>
                              )}
                            </div>
                          ))
                        ) : (
                          <p className="text-sm text-slate-700">{order.itemsSummary}</p>
                        )}
                      </div>
                    </div>

                    <div className="p-4 pt-2 border-t border-slate-100 bg-slate-50/50">
                      {meta.nextLabel && (
                        <button
                          type="button"
                          onClick={() => handleAdvance(order)}
                          className={`w-full py-2.5 px-4 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${meta.btnClass}`}
                        >
                          {meta.nextLabel}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* Kitchen History Table */
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            {completedOrders.length === 0 ? (
              <div className="p-12 text-center">
                <History className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">
                  Belum ada pesanan selesai di riwayat dapur
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">No. Struk</th>
                      <th className="py-3 px-4">Meja / Tipe</th>
                      <th className="py-3 px-4">Pesanan</th>
                      <th className="py-3 px-4">Masuk</th>
                      <th className="py-3 px-4">Selesai</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {completedOrders.map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono-tabular font-semibold text-slate-900">
                          {o.receiptNo}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {o.orderType === 'dine_in'
                            ? `Meja ${o.tableNumber || '-'}`
                            : 'Bungkus'}
                        </td>
                        <td className="py-3 px-4 text-slate-700">{o.itemsSummary}</td>
                        <td className="py-3 px-4 font-mono-tabular text-slate-500">
                          {formatJam(o.createdAt)}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-emerald-700 font-medium">
                          {formatJam(o.updatedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
