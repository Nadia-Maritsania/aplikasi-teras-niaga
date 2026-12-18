import React, { useState } from 'react';
import { Calculator, CheckCircle2, Eye, Printer, X } from 'lucide-react';
import { dataService } from '../services/dataService';
import { Shift, StoreSettings, Transaction } from '../types/pos';
import { formatRupiah, formatTanggalJam } from '../utils/format';
import { ThermalShiftReceipt } from './ThermalShiftReceipt';

interface OpenShiftModalProps {
  defaultCashierName: string;
  onClose: () => void;
  onSuccess?: (shift: Shift) => void;
}

export const OpenShiftModal: React.FC<OpenShiftModalProps> = ({
  defaultCashierName,
  onClose,
  onSuccess,
}) => {
  const [cashierName, setCashierName] = useState(defaultCashierName);
  const [openingCash, setOpeningCash] = useState(500000);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const shift = await dataService.openShift(cashierName, openingCash);
      onSuccess?.(shift);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-lg w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Buka Shift Kasir</h3>
            <p className="text-xs text-slate-500">
              Catat modal uang kembalian awal sebelum memulai transaksi.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Kasir Bertugas
            </label>
            <input
              type="text"
              required
              value={cashierName}
              onChange={(e) => setCashierName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Modal Awal Laci Kasir (Rp)
            </label>
            <input
              type="number"
              min={0}
              step={1000}
              required
              value={openingCash}
              onChange={(e) => setOpeningCash(Math.max(0, Number(e.target.value)))}
              className="w-full px-3.5 py-2.5 text-base font-bold font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <div className="flex flex-wrap gap-2 mt-2.5">
              {[200000, 300000, 500000, 1000000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setOpeningCash(val)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer font-mono-tabular ${
                    openingCash === val
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {formatRupiah(val)}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Mulai Shift Kasir'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface CloseShiftModalProps {
  shift: Shift;
  settings: StoreSettings;
  transactions: Transaction[];
  onClose: () => void;
}

export const CloseShiftModal: React.FC<CloseShiftModalProps> = ({
  shift,
  settings,
  transactions,
  onClose,
}) => {
  const [actualCash, setActualCash] = useState(shift.expectedCash);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>(settings.printerWidth);
  const [showDraftThermal, setShowDraftThermal] = useState(false);
  const [closedResult, setClosedResult] = useState<Shift | null>(null);

  const variance = actualCash - shift.expectedCash;

  const submitCloseShift = async (autoPrint: boolean) => {
    setSaving(true);
    try {
      const closed = await dataService.closeShift(shift.id, actualCash, notes);
      setClosedResult(closed);
      if (autoPrint) {
        setTimeout(() => window.print(), 180);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmClose = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCloseShift(false);
  };

  if (closedResult) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-lg w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 truncate">
                  Struk Rekap Tutup Shift
                </h3>
                <p className="text-xs text-slate-500 truncate">
                  {closedResult.cashierName} · {formatTanggalJam(closedResult.closedAt || '')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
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
                onClick={onClose}
                aria-label="Tutup modal"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="p-6 bg-slate-100 overflow-y-auto flex justify-center">
            <ThermalShiftReceipt
              shift={closedResult}
              settings={settings}
              transactions={transactions}
              paperWidth={paperWidth}
            />
          </div>

          <div className="px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              Selesai
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Cetak Struk Thermal
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div
        className={`bg-white border border-slate-200 rounded-2xl shadow-lg w-full overflow-hidden flex flex-col max-h-[92vh] transition-all ${
          showDraftThermal ? 'max-w-4xl' : 'max-w-lg'
        }`}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900">Tutup Shift & Rekap Laci Kas</h3>
            <p className="text-xs text-slate-500">
              Kasir {shift.cashierName} · Dibuka {formatTanggalJam(shift.openedAt)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDraftThermal((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                showDraftThermal
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              {showDraftThermal ? 'Sembunyikan Struk' : 'Pratinjau Struk Thermal'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto flex-1 grid grid-cols-1 lg:grid-cols-12">
          <form
            onSubmit={handleConfirmClose}
            className={`p-6 space-y-5 ${
              showDraftThermal ? 'lg:col-span-6 lg:border-r border-slate-200' : 'lg:col-span-12'
            }`}
          >
            <div className="grid grid-cols-2 gap-3 text-sm bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div>
                <span className="text-xs text-slate-500 block">Modal Awal</span>
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {formatRupiah(shift.openingCash)}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Penjualan Tunai</span>
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {formatRupiah(shift.cashSales)}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Non-Tunai (QRIS/Transfer)</span>
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {formatRupiah(shift.nonCashSales)}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Uang Seharusnya di Laci</span>
                <span className="font-mono-tabular font-bold text-emerald-700">
                  {formatRupiah(shift.expectedCash)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Input Uang Fisik Aktual di Laci (Rp)
              </label>
              <div className="relative">
                <Calculator className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min={0}
                  step={500}
                  required
                  value={actualCash}
                  onChange={(e) => setActualCash(Math.max(0, Number(e.target.value)))}
                  className="w-full pl-10 pr-4 py-2.5 text-base font-bold font-mono-tabular border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-600 font-medium">Selisih Kas:</span>
                <span
                  className={`font-mono-tabular font-bold ${
                    variance === 0
                      ? 'text-emerald-700'
                      : variance > 0
                      ? 'text-teal-700'
                      : 'text-rose-600'
                  }`}
                >
                  {variance === 0
                    ? 'Rp0 — Sesuai Sistem'
                    : variance > 0
                    ? `+${formatRupiah(variance)} — Lebih`
                    : `${formatRupiah(variance)} — Kurang`}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Catatan Penutupan Shift (Opsional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: Uang setoran dititipkan ke brankas toko..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
              <span className="font-semibold text-slate-700">Lebar Struk Thermal</span>
              <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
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
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Tutup Shift Saja'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void submitCloseShift(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                {saving ? 'Memproses...' : 'Tutup & Cetak Struk Thermal'}
              </button>
            </div>
          </form>

          {showDraftThermal && (
            <div className="lg:col-span-6 p-6 bg-slate-100 flex flex-col items-center justify-start gap-3 overflow-y-auto">
              <div className="w-full flex items-center justify-between max-w-[340px]">
                <span className="text-xs font-semibold text-slate-600">
                  Pratinjau X-Report ({paperWidth})
                </span>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Sementara
                </button>
              </div>
              <ThermalShiftReceipt
                shift={shift}
                settings={settings}
                transactions={transactions}
                paperWidth={paperWidth}
                actualCashOverride={actualCash}
                notesOverride={notes}
                isDraft
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
