import { useState, useEffect } from "react";
import { X, Printer } from "lucide-react";
import { getRestockReport, type RestockItem } from "../api";

export function RestockModal({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<RestockItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getRestockReport()
      .then((data) => { setItems(data); setLoading(false); })
      .catch((err) => { console.error(err); setLoading(false); });
  }, []);

  const handlePrint = () => {
    window.print();
  };

  if (loading) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-5 border-b border-slate-200 bg-slate-50 gap-3">
          <div>
            <h3 className="font-bold text-lg text-slate-900">Purchase Order</h3>
            <p className="text-sm text-slate-500">Print or email this to your suppliers.</p>
          </div>
          <div className="flex space-x-3 w-full sm:w-auto justify-end">
            <button onClick={handlePrint} className="flex items-center justify-center bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-800 flex-1 sm:flex-none">
              <Printer size={16} className="mr-2" /> Print
            </button>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-2"><X size={20} /></button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {items.length === 0 ? (
            <p className="text-center text-slate-500 py-8">All stock levels are healthy!</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 text-xs uppercase tracking-wider">
                    <th className="p-3 border-b">Product</th>
                    <th className="p-3 border-b">Order Qty</th>
                    <th className="p-3 border-b">Supplier</th>
                    <th className="p-3 border-b">Contact</th>
                    <th className="p-3 border-b text-right">Total Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="p-3">
                        <p className="font-medium text-slate-900">{item.product_name}</p>
                        <p className="text-xs text-slate-500">{item.sku}</p>
                      </td>
                      <td className="p-3 font-bold text-slate-900">{item.reorder_quantity}</td>
                      <td className="p-3 text-sm text-slate-700">{item.supplier_name}</td>
                      <td className="p-3 text-sm text-slate-500">
                        {item.supplier_email && <a href={`mailto:${item.supplier_email}`} className="block text-blue-600 hover:underline">{item.supplier_email}</a>}
                        {item.supplier_phone && <span className="block">{item.supplier_phone}</span>}
                      </td>
                      <td className="p-3 text-right font-medium text-slate-900">${item.total_cost}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}