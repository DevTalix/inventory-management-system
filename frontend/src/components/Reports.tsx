import { useState, useEffect } from "react";
import { Download} from "lucide-react";
import { downloadSalesCSV, getReportsSummary, type ReportsSummary } from "../api";


export function Reports() {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [summary, setSummary] = useState<ReportsSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchSummary = () => {
    setLoading(true);
    getReportsSummary(startDate || undefined, endDate || undefined)
      .then(setSummary)
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  const handleExport = () => {
    downloadSalesCSV(startDate || undefined, endDate || undefined);
  };

  // Quick date setters
  const setDateRange = (type: "today" | "week" | "month") => {
    const today = new Date();
    let start = new Date();
    
    if (type === "today") {
      start = today;
    } else if (type === "week") {
      start.setDate(today.getDate() - 7);
    } else if (type === "month") {
      start.setMonth(today.getMonth() - 1);
    }
    
    setStartDate(start.toISOString().split("T")[0]);
    setEndDate(today.toISOString().split("T")[0]);
  };

  // Re-fetch when dates change
  useEffect(() => {
    if (startDate || endDate) fetchSummary();
  }, [startDate, endDate]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Financial Reports</h1>
          <p className="text-slate-500 text-sm mt-1">Review sales performance and export data for your accountant.</p>
        </div>
        <button
          onClick={handleExport}
          className="flex items-center bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors shadow-sm w-full sm:w-auto justify-center"
        >
          <Download size={16} className="mr-2" /> Export CSV
        </button>
      </div>

      {/* Date Filter */}
      <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 space-y-4">
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setDateRange("today")} className="px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200">Today</button>
          <button onClick={() => setDateRange("week")} className="px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200">Last 7 Days</button>
          <button onClick={() => setDateRange("month")} className="px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200">Last 30 Days</button>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Start Date</label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full border border-slate-300 p-2 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">End Date</label>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full border border-slate-300 p-2 rounded-lg text-sm" />
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      {loading ? (
        <p className="text-slate-500">Calculating...</p>
      ) : summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 border-t-4 border-t-blue-500">
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Total Sales</p>
            <p className="text-2xl font-bold text-slate-900 mt-2">{summary.sales_count}</p>
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 border-t-4 border-t-emerald-500">
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Revenue</p>
            <p className="text-2xl font-bold text-emerald-600 mt-2">UGX {Number(summary.total_revenue).toLocaleString()}</p>
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 border-t-4 border-t-rose-500">
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">COGS</p>
            <p className="text-2xl font-bold text-rose-600 mt-2">UGX {Number(summary.total_cogs).toLocaleString()}</p>
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 border-t-4 border-t-green-600">
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Gross Profit</p>
            <p className="text-2xl font-bold text-green-700 mt-2">UGX {Number(summary.gross_profit).toLocaleString()}</p>
          </div>
        </div>
      )}
    </div>
  );
}
