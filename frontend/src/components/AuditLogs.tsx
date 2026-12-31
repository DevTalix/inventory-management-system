import { useEffect, useState } from "react";
import { getAuditLogs, type AuditLog } from "../api";
import { ShieldAlert, TrendingDown, TrendingUp } from "lucide-react";

export function AuditLogs() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAuditLogs()
      .then((data) => { setLogs(data); setLoading(false); })
      .catch((err) => { console.error(err); setLoading(false); });
  }, []);

  const getTypeStyle = (type: string) => {
    switch (type) {
      case "received": return "bg-blue-100 text-blue-800";
      case "sale": return "bg-emerald-100 text-emerald-800";
      case "adjusted": return "bg-amber-100 text-amber-800";
      default: return "bg-slate-100 text-slate-800";
    }
  };

  if (loading) return <div className="p-8 text-slate-500">Loading audit trails...</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Audit Logs</h1>
          <p className="text-slate-500 text-sm mt-1">Track every inventory movement and discrepancy across your team.</p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
                <th className="p-4 font-medium">Date</th>
                <th className="p-4 font-medium">User</th>
                <th className="p-4 font-medium">Action</th>
                <th className="p-4 font-medium">Product</th>
                <th className="p-4 font-medium">Change</th>
                <th className="p-4 font-medium">Reason / Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="p-4 text-sm text-slate-600 whitespace-nowrap">{log.date}</td>
                  <td className="p-4 text-sm text-slate-900 font-medium">{log.user_email}</td>
                  <td className="p-4">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold capitalize ${getTypeStyle(log.movement_type)}`}>
                      {log.movement_type}
                    </span>
                  </td>
                  <td className="p-4 text-sm text-slate-700">{log.product_name}</td>
                  <td className={`p-4 text-sm font-bold ${log.quantity_change > 0 ? "text-green-600" : "text-red-600"}`}>
                    {log.quantity_change > 0 ? `+${log.quantity_change}` : log.quantity_change}
                  </td>
                  <td className="p-4 text-sm text-slate-500 italic">
                    {log.note?.includes("SHORTAGE") && <TrendingDown size={14} className="inline mr-1 text-red-500" />}
                    {log.note?.includes("SURPLUS") && <TrendingUp size={14} className="inline mr-1 text-green-500" />}
                    {log.note || "-"}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    <ShieldAlert className="mx-auto mb-2 text-slate-300" size={32} />
                    No audit logs found yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}