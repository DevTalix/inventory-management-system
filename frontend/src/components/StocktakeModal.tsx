import { useState } from "react";
import { X, CheckCircle, AlertCircle } from "lucide-react";
import { adjustStock, type Product } from "../api";

interface Props {
  product: Product;
  onClose: () => void;
  onSaved: () => void;
}

export function StocktakeModal({ product, onClose, onSaved }: Props) {
  const [physicalCount, setPhysicalCount] = useState<number>(product.stock_quantity);
  const [note, setNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const difference = physicalCount - product.stock_quantity;
  const isDiscrepancy = difference !== 0;

  const handleSave = async () => {
    if (isDiscrepancy && !note.trim()) {
      alert("You must provide a reason for the discrepancy.");
      return;
    }
    setIsSaving(true);
    try {
      await adjustStock(product.id, physicalCount, note || "No discrepancy");
      onSaved();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="flex justify-between items-center p-5 border-b border-slate-200">
          <h3 className="font-bold text-lg text-slate-900">Physical Stocktake</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <p className="text-sm text-slate-500">Product</p>
            <p className="font-medium text-slate-900">{product.name} <span className="text-xs text-slate-400">({product.sku})</span></p>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-50 p-3 rounded-lg text-center border border-slate-200">
              <p className="text-xs text-slate-500 uppercase">System Record</p>
              <p className="text-2xl font-bold text-slate-700">{product.stock_quantity}</p>
            </div>
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
              <p className="text-xs text-slate-500 uppercase mb-1">Physical Count</p>
              <input 
                type="number" 
                min="0"
                value={physicalCount}
                onChange={(e) => setPhysicalCount(parseInt(e.target.value) || 0)}
                className="w-full bg-transparent text-2xl font-bold text-slate-900 focus:outline-none"
              />
            </div>
          </div>

          {isDiscrepancy && (
            <div className={`p-3 rounded-lg flex items-center ${difference > 0 ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-800"}`}>
              <AlertCircle size={18} className="mr-2 shrink-0" />
              <p className="text-sm font-medium">
                Discrepancy: <span className="font-bold">{difference > 0 ? `+${difference}` : difference}</span> item(s)
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              {isDiscrepancy ? "Reason for Discrepancy (Required)" : "Note (Optional)"}
            </label>
            <textarea 
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full border border-slate-300 p-2 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:outline-none"
              rows={2}
              placeholder={isDiscrepancy ? "e.g. Broken during transit" : "All good"}
            />
          </div>
        </div>

        <div className="p-5 border-t border-slate-200 flex flex-col sm:flex-row justify-end gap-3 bg-slate-50">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 order-2 sm:order-1">Cancel</button>
          <button 
            onClick={handleSave} 
            disabled={isSaving}
            className="flex items-center justify-center bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-800 disabled:opacity-50 order-1 sm:order-2"
          >
            {isSaving ? "Saving..." : <><CheckCircle size={16} className="mr-2" /> Submit Count</>}
          </button>
        </div>
      </div>
    </div>
  );
}