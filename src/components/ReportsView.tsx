import React, { useMemo, useState } from 'react';
import {
  Ban,
  Download,
  FileDown,
  FileSpreadsheet,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { dataService } from '../services/dataService';
import { AppUser, Shift, StoreSettings, Transaction } from '../types/pos';
import {
  exportTransactionsToCSV,
  formatRupiah,
  formatTanggal,
  formatTanggalJam,
  isSameDay,
} from '../utils/format';
import { exportFinancialReportPDF, exportShiftRecapPDF } from '../utils/pdfExport';

interface ReportsViewProps {
  currentUser: AppUser;
  transactions: Transaction[];
  shifts: Shift[];
  settings: StoreSettings;
  onPreviewReceipt: (tx: Transaction) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  currentUser,
  transactions,
  shifts,
  settings,
  onPreviewReceipt,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const [dateFilter, setDateFilter] = useState<string>(
    isAdmin ? '' : new Date().toISOString().slice(0, 10)
  );
  const [shiftFilter, setShiftFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [voidTarget, setVoidTarget] = useState<Transaction | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [exportingPdf, setExportingPdf] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (!isAdmin && !isSameDay(tx.createdAt)) return false;
      if (dateFilter) {
        const txDate = new Date(tx.createdAt).toISOString().slice(0, 10);
        if (txDate !== dateFilter) return false;
      }
      if (shiftFilter !== 'all' && tx.shiftId !== shiftFilter) return false;
      if (!q) return true;
      return (
        tx.receiptNo.toLowerCase().includes(q) ||
        tx.cashierName.toLowerCase().includes(q) ||
        tx.itemsSummary.toLowerCase().includes(q)
      );
    });
  }, [transactions, isAdmin, dateFilter, shiftFilter, search]);

  const summary = useMemo(() => {
    const completed = filtered.filter((t) => t.status === 'completed');
    const gross = completed.reduce((sum, t) => sum + t.total, 0);
    const cash = completed
      .filter((t) => t.paymentMethod === 'tunai')
      .reduce((sum, t) => sum + t.total, 0);
    const nonCash = completed
      .filter((t) => t.paymentMethod !== 'tunai')
      .reduce((sum, t) => sum + t.total, 0);
    return { count: completed.length, gross, cash, nonCash };
  }, [filtered]);

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    await dataService.voidTransaction(voidTarget.id, voidReason);
    setVoidTarget(null);
    setVoidReason('');
  };

  const handleDownloadFinancialPDF = async () => {
    setExportingPdf(true);
    try {
      const hydrated = await Promise.all(
        filtered.map((tx) =>
          tx.items.length > 0 ? Promise.resolve(tx) : dataService.getTransactionWithItems(tx)
        )
      );

      const periodLabel = dateFilter
        ? formatTanggal(`${dateFilter}T00:00:00`)
        : isAdmin
        ? 'Semua Tanggal'
        : `Hari Ini (${formatTanggal(new Date().toISOString())})`;

      const matchedShift = shifts.find((s) => s.id === shiftFilter);
      const shiftLabel =
        shiftFilter === 'all' || !matchedShift
          ? 'Semua Shift'
          : `${matchedShift.cashierName} (${matchedShift.status === 'open' ? 'Aktif' : 'Tutup'})`;

      exportFinancialReportPDF({
        transactions: hydrated,
        settings,
        printedBy: currentUser.name,
        isAdmin,
        periodLabel,
        shiftLabel,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadShiftRecapPDF = () => {
    const visibleShifts = isAdmin
      ? shifts
      : shifts.filter((s) => isSameDay(s.openedAt) || s.status === 'open');

    exportShiftRecapPDF({
      shifts: visibleShifts,
      transactions,
      settings,
      printedBy: currentUser.name,
      selectedShiftId: shiftFilter,
    });
  };

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-xs text-slate-500 block">Transaksi Sukses</span>
          <span className="text-xl font-bold font-mono-tabular text-slate-900">
            {summary.count} Struk
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-xs text-slate-500 block">Total Omzet</span>
          <span className="text-xl font-bold font-mono-tabular text-emerald-700">
            {formatRupiah(summary.gross)}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-xs text-slate-500 block">Pembayaran Tunai</span>
          <span className="text-xl font-bold font-mono-tabular text-slate-900">
            {formatRupiah(summary.cash)}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <span className="text-xs text-slate-500 block">Non-Tunai (QRIS/Transfer)</span>
          <span className="text-xl font-bold font-mono-tabular text-slate-900">
            {formatRupiah(summary.nonCash)}
          </span>
        </div>
      </div>

      {/* Filters & Export */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari no. struk, item, atau kasir..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {isAdmin && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Reset Tanggal
                </button>
              )}
            </div>
          )}

          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="all">Semua Shift</option>
            {shifts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.cashierName} · {s.status === 'open' ? 'Aktif' : 'Tutup'}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exportingPdf}
            onClick={() => void handleDownloadFinancialPDF()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            {exportingPdf ? 'Membuat PDF...' : 'Unduh Laporan PDF'}
          </button>

          <button
            type="button"
            onClick={handleDownloadShiftRecapPDF}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Rekap Shift PDF
          </button>

          <button
            type="button"
            onClick={() => exportTransactionsToCSV(filtered)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Ekspor CSV
          </button>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-4">No. Struk</th>
                <th className="py-3.5 px-4">Waktu</th>
                <th className="py-3.5 px-4">Kasir & Tipe</th>
                <th className="py-3.5 px-4">Rincian Item</th>
                <th className="py-3.5 px-4">Pembayaran</th>
                <th className="py-3.5 px-4 text-right">Total</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    Tidak ada transaksi yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                      {tx.receiptNo}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                      {formatTanggalJam(tx.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900 block">
                        {tx.cashierName}
                      </span>
                      <span>
                        {tx.orderType === 'dine_in'
                          ? `Makan di Tempat (Meja ${tx.tableNumber || '-'})`
                          : tx.orderType === 'take_away'
                          ? 'Bungkus'
                          : 'Toserba'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                      {tx.itemsSummary}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold uppercase text-slate-700">
                      {tx.paymentMethod}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-bold text-slate-900 whitespace-nowrap">
                      {formatRupiah(tx.total)}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                      {tx.status === 'completed' ? (
                        <span className="text-emerald-700">Selesai</span>
                      ) : (
                        <span className="text-rose-600">Void</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPreviewReceipt(tx)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Struk
                        </button>
                        {isAdmin && tx.status === 'completed' && (
                          <button
                            type="button"
                            onClick={() => setVoidTarget(tx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Void
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Void Confirmation Modal */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-lg w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Batalkan Transaksi (Void)
              </h3>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmVoid} className="p-6 space-y-4">
              <p className="text-sm text-slate-600">
                Anda akan membatalkan transaksi{' '}
                <strong className="font-mono-tabular text-slate-900">
                  {voidTarget.receiptNo}
                </strong>{' '}
                senilai{' '}
                <strong className="font-mono-tabular text-slate-900">
                  {formatRupiah(voidTarget.total)}
                </strong>
                .
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Alasan Pembatalan
                </label>
                <input
                  type="text"
                  required
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="Contoh: Salah input metode pembayaran"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-600"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setVoidTarget(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold rounded-xl cursor-pointer"
                >
                  Konfirmasi Void
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
