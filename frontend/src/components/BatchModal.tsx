import { useEffect, useState } from "react";
import { X, AlertTriangle, Clock } from "lucide-react";
import { getProductBatches, type Product, type ProductBatch } from "../api";

export function BatchModal({ product, onClose }: { product: Product, onClose: () => void }) {
  const [batches, setBatches] = useState<ProductBatch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getProductBatches(product.id)
      .then((data) => { setBatches(data); setLoading(false); })
      .catch((err) => { console.error(err); setLoading(false); });
  }, [product.id]);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center p-5 border-b border-slate-200">
          <div>
            <h3 className="font-bold text-lg text-slate-900">Batches for {product.name}</h3>
            <p className="text-sm text-slate-500">FIFO order (oldest/expiring first)</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3">
          {loading ? (
            <p className="text-slate-500 text-center">Loading batches...</p>
          ) : batches.length === 0 ? (
            <p className="text-slate-500 text-center py-4">No active batches. (Received stock without expiry dates won't show up here).</p>
          ) : (
            batches.map((batch, index) => (
              <div 
                key={batch.id} 
                className={`p-4 rounded-xl border flex justify-between items-center ${
                  batch.is_expiring_soon ? "bg-red-50 border-red-200" : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="flex items-center space-x-4">
                  <div className={`p-2 rounded-full ${batch.is_expiring_soon ? "bg-red-100 text-red-600" : "bg-slate-200 text-slate-600"}`}>
                    {batch.is_expiring_soon ? <AlertTriangle size={20} /> : <Clock size={20} />}
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">{batch.quantity_remaining} units remaining</p>
                    <p className={`text-sm ${batch.is_expiring_soon ? "text-red-700 font-medium" : "text-slate-500"}`}>
                      {batch.expiry_date ? `Expires: ${batch.expiry_date}` : "No expiry date"}
                    </p>
                  </div>
                </div>
                {index === 0 && (
                  <span className="text-[10px] sm:text-xs font-bold text-emerald-600 bg-emerald-100 px-2 py-1 rounded whitespace-nowrap ml-2">Next to sell</span>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}