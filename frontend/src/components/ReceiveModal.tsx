import { useState } from "react";
import { X, CheckCircle } from "lucide-react";
import { receiveStock, type Product } from "../api";

export function ReceiveModal({ product, onClose, onSaved }: { product: Product, onClose: () => void, onSaved: () => void }) {
  const [quantity, setQuantity] = useState(10);
  const [expiry, setExpiry] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await receiveStock(product.id, quantity, expiry || undefined);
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
          <h3 className="font-bold text-lg text-slate-900">Receive Stock</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <p className="text-sm text-slate-500">Product</p>
            <p className="font-medium text-slate-900">{product.name}</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Quantity Received</label>
            <input type="number" min="1" value={quantity} onChange={(e) => setQuantity(parseInt(e.target.value) || 1)} className="w-full border border-slate-300 p-2 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Expiry Date (Optional)</label>
            <input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className="w-full border border-slate-300 p-2 rounded-lg text-sm" />
          </div>
        </div>
        <div className="p-5 border-t border-slate-200 flex flex-col sm:flex-row justify-end gap-3 bg-slate-50">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 order-2 sm:order-1">Cancel</button>
          <button onClick={handleSave} disabled={isSaving} className="flex items-center justify-center bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-800 disabled:opacity-50 order-1 sm:order-2">
            {isSaving ? "Saving..." : <><CheckCircle size={16} className="mr-2" /> Receive</>}
          </button>
        </div>
      </div>
    </div>
  );
}