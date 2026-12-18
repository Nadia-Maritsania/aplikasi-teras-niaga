import React, { useState } from 'react';
import { Clock, Lock, Printer, Unlock, X } from 'lucide-react';
import { Shift, StoreSettings, Transaction } from '../types/pos';
import { formatRupiah, formatTanggalJam } from '../utils/format';
import { ThermalShiftReceipt } from './ThermalShiftReceipt';

interface ShiftViewProps {
  shifts: Shift[];
  activeShift: Shift | null;
  settings: StoreSettings;
  transactions: Transaction[];
  onOpenShiftClick: () => void;
  onCloseShiftClick: () => void;
}

export const ShiftView: React.FC<ShiftViewProps> = ({
  shifts,
  activeShift,
  settings,
  transactions,
  onOpenShiftClick,
  onCloseShiftClick,
}) => {
  const [previewShift, setPreviewShift] = useState<Shift | null>(null);
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>(settings.printerWidth);

  return (
    <div className="space-y-6">
      {/* Active Shift Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                activeShift
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {activeShift ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {activeShift ? 'Shift Kasir Sedang Berjalan' : 'Tidak Ada Shift Aktif'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeShift
                  ? `Kasir ${activeShift.cashierName} · Dibuka ${formatTanggalJam(
                      activeShift.openedAt
                    )}`
                  : 'Buka shift terlebih dahulu untuk mencatat transaksi dan modal awal laci.'}
              </p>
            </div>
          </div>

          {activeShift ? (
            <button
              type="button"
              onClick={onCloseShiftClick}
              className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Tutup Shift & Hitung Kas
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenShiftClick}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Buka Shift Baru
            </button>
          )}
        </div>

        {activeShift && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-5">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-xs text-slate-500 block">Modal Awal Laci</span>
              <span className="text-lg font-bold font-mono-tabular text-slate-900 mt-1 block">
                {formatRupiah(activeShift.openingCash)}
              </span>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-xs text-slate-500 block">Penjualan Tunai</span>
              <span className="text-lg font-bold font-mono-tabular text-slate-900 mt-1 block">
                {formatRupiah(activeShift.cashSales)}
              </span>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-xs text-slate-500 block">Non-Tunai (QRIS/Transfer)</span>
              <span className="text-lg font-bold font-mono-tabular text-slate-900 mt-1 block">
                {formatRupiah(activeShift.nonCashSales)}
              </span>
            </div>
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
              <span className="text-xs text-emerald-800 block">Uang Seharusnya di Laci</span>
              <span className="text-lg font-extrabold font-mono-tabular text-emerald-700 mt-1 block">
                {formatRupiah(activeShift.expectedCash)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Shift History Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <Clock className="w-4 h-4 text-slate-500" />
          <h3 className="text-sm font-bold text-slate-900">Riwayat Shift Kasir</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-4">Kasir</th>
                <th className="py-3.5 px-4">Waktu Buka</th>
                <th className="py-3.5 px-4">Waktu Tutup</th>
                <th className="py-3.5 px-4 text-right">Modal Awal</th>
                <th className="py-3.5 px-4 text-right">Penjualan Tunai</th>
                <th className="py-3.5 px-4 text-right">Non-Tunai</th>
                <th className="py-3.5 px-4 text-right">Selisih Kas</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shifts.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-semibold text-slate-900">{s.cashierName}</td>
                  <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600">
                    {formatTanggalJam(s.openedAt)}
                  </td>
                  <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600">
                    {s.closedAt ? formatTanggalJam(s.closedAt) : '-'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular">
                    {formatRupiah(s.openingCash)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular">
                    {formatRupiah(s.cashSales)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular">
                    {formatRupiah(s.nonCashSales)}
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-mono-tabular font-semibold ${
                      s.variance === undefined
                        ? 'text-slate-400'
                        : s.variance === 0
                        ? 'text-emerald-700'
                        : s.variance > 0
                        ? 'text-teal-700'
                        : 'text-rose-600'
                    }`}
                  >
                    {s.variance === undefined
                      ? '-'
                      : s.variance === 0
                      ? 'Rp0 (Pas)'
                      : `${s.variance > 0 ? '+' : ''}${formatRupiah(s.variance)}`}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    {s.status === 'open' ? (
                      <span className="text-emerald-700">Aktif</span>
                    ) : (
                      <span className="text-slate-500">Ditutup</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {s.status === 'closed' && (
                      <button
                        type="button"
                        onClick={() => {
                          setPaperWidth(settings.printerWidth);
                          setPreviewShift(s);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Struk Shift
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Thermal Shift Receipt Preview Modal */}
      {previewShift && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-lg w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Struk Rekap Tutup Shift
                </h3>
                <p className="text-xs text-slate-500">
                  {previewShift.cashierName} · {formatTanggalJam(previewShift.closedAt || '')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setPaperWidth('58mm')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      paperWidth === '58mm'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    58 mm
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperWidth('80mm')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      paperWidth === '80mm'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    80 mm
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewShift(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 bg-slate-100 overflow-y-auto flex justify-center">
              <ThermalShiftReceipt
                shift={previewShift}
                settings={settings}
                transactions={transactions}
                paperWidth={paperWidth}
              />
            </div>

            <div className="px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPreviewShift(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Cetak Struk Thermal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
