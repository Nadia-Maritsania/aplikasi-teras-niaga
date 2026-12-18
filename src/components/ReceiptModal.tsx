import React, { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { dataService } from '../services/dataService';
import { StoreSettings, Transaction } from '../types/pos';
import { formatRupiah, formatTanggalJam } from '../utils/format';

interface ReceiptModalProps {
  transaction: Transaction | null;
  settings: StoreSettings;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  transaction,
  settings,
  onClose,
}) => {
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>(settings.printerWidth);
  const [hydratedTx, setHydratedTx] = useState<Transaction | null>(transaction);

  useEffect(() => {
    setPaperWidth(settings.printerWidth);
  }, [settings.printerWidth]);

  useEffect(() => {
    setHydratedTx(transaction);
    if (transaction && transaction.items.length === 0) {
      void dataService.getTransactionWithItems(transaction).then(setHydratedTx);
    }
  }, [transaction]);

  if (!hydratedTx) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-lg w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Pratinjau Struk Thermal</h3>
            <p className="text-xs text-slate-500">
              No. Struk {hydratedTx.receiptNo} · {formatTanggalJam(hydratedTx.createdAt)}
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
              onClick={onClose}
              aria-label="Tutup pratinjau struk"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 bg-slate-100 overflow-y-auto flex justify-center">
          <div
            id="thermal-receipt-print"
            className={`bg-white text-slate-900 p-5 border border-slate-200 shadow-xs font-mono-tabular text-xs leading-relaxed ${
              paperWidth === '58mm' ? 'w-[270px]' : 'w-[340px]'
            }`}
          >
            <div className="text-center border-b border-dashed border-slate-300 pb-3 mb-3">
              <p className="font-bold text-sm uppercase tracking-tight">{settings.storeName}</p>
              <p className="text-[11px] text-slate-600">{settings.storeAddress}</p>
              <p className="text-[11px] text-slate-600">Telp: {settings.storePhone}</p>
            </div>

            <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-3 mb-3">
              <div className="flex justify-between">
                <span>No. Struk</span>
                <span className="font-semibold">{hydratedTx.receiptNo}</span>
              </div>
              <div className="flex justify-between">
                <span>Waktu</span>
                <span>{formatTanggalJam(hydratedTx.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span>Kasir</span>
                <span>{hydratedTx.cashierName}</span>
              </div>
              <div className="flex justify-between">
                <span>Tipe</span>
                <span>
                  {hydratedTx.orderType === 'dine_in'
                    ? `Makan di Tempat (Meja ${hydratedTx.tableNumber || '-'})`
                    : hydratedTx.orderType === 'take_away'
                    ? 'Bungkus (Take Away)'
                    : 'Toserba / Eceran'}
                </span>
              </div>
            </div>

            <div className="space-y-2 border-b border-dashed border-slate-300 pb-3 mb-3">
              {hydratedTx.items.length > 0 ? (
                hydratedTx.items.map((item) => (
                  <div key={item.id}>
                    <div className="font-medium text-slate-900">{item.name}</div>
                    <div className="flex justify-between text-[11px] text-slate-600">
                      <span>
                        {item.qty} x {formatRupiah(item.unitPrice)}
                      </span>
                      <span className="text-slate-900 font-medium">
                        {formatRupiah(item.qty * item.unitPrice)}
                      </span>
                    </div>
                    {item.note && (
                      <div className="text-[10px] italic text-slate-500">
                        Catatan: {item.note}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="text-[11px] text-slate-700">{hydratedTx.itemsSummary}</div>
              )}
            </div>

            <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-3 mb-3">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatRupiah(hydratedTx.subtotal)}</span>
              </div>
              {hydratedTx.discount > 0 && (
                <div className="flex justify-between">
                  <span>Diskon</span>
                  <span>-{formatRupiah(hydratedTx.discount)}</span>
                </div>
              )}
              {hydratedTx.taxAmount > 0 && (
                <div className="flex justify-between">
                  <span>Pajak / Layanan</span>
                  <span>{formatRupiah(hydratedTx.taxAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs font-bold text-slate-900 pt-1">
                <span>TOTAL</span>
                <span>{formatRupiah(hydratedTx.total)}</span>
              </div>
            </div>

            <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-3 mb-3">
              <div className="flex justify-between">
                <span>Metode Bayar</span>
                <span className="uppercase font-semibold">{hydratedTx.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span>Dibayar</span>
                <span>{formatRupiah(hydratedTx.amountPaid)}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>Kembalian</span>
                <span>{formatRupiah(hydratedTx.changeAmount)}</span>
              </div>
            </div>

            {hydratedTx.status === 'voided' && (
              <div className="text-center font-bold text-rose-600 border border-rose-300 py-1 mb-3">
                TRANSAKSI DIBATALKAN (VOID)
              </div>
            )}

            <div className="text-center text-[10px] text-slate-500 whitespace-pre-line">
              {settings.receiptFooter}
            </div>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-slate-200 flex items-center justify-end gap-3 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Cetak Struk
          </button>
        </div>
      </div>
    </div>
  );
};
