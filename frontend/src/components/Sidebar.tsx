import { Package, LayoutDashboard, Users, Monitor, ShieldAlert, X, BarChart3, Boxes, ShoppingCart } from "lucide-react";
import { getUserRole } from "../api";

interface SidebarProps {
  setTab: (t: "dashboard" | "pos" | "products" | "suppliers" | "audit" | "reports") => void;
  isOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ setTab, isOpen, onClose }: SidebarProps) {
  const role = getUserRole();
  const isOwner = role === "owner";
  const isManager = role === "manager";
  const isStockkeeper = role === "stockkeeper";
  const canSeeDashboard = isOwner || isManager;

  const handleTabClick = (tab: "dashboard" | "pos" | "products" | "suppliers" | "audit" | "reports") => {
    setTab(tab);
    onClose(); // Close the mobile menu after clicking
  };

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 md:hidden" 
          onClick={onClose}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed md:sticky top-0 left-0 z-50
        flex flex-col w-64 bg-white text-slate-500 h-screen border-r border-slate-200/80
        transition-transform duration-300 ease-in-out
        ${isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
      `}>
        <div className="h-16 flex items-center justify-between px-6 border-b border-slate-100 text-slate-950 font-bold text-lg">
          <div className="flex items-center"><span className="mr-2 grid h-9 w-9 place-items-center rounded-xl bg-indigo-600 text-white"><Package size={19}/></span> StockLedger</div>
          <button onClick={onClose} className="md:hidden text-slate-400 hover:text-white">
            <X size={24} />
          </button>
        </div>
        
        <nav className="flex-1 px-4 py-6 space-y-2">
          {canSeeDashboard && (
            <button onClick={() => handleTabClick("dashboard")} className="w-full flex items-center px-4 py-3 bg-indigo-50 text-indigo-700 rounded-xl font-semibold">
              <LayoutDashboard size={20} className="mr-3" /> Dashboard
            </button>
          )}

          {!canSeeDashboard && (
             <button onClick={() => handleTabClick("dashboard")} className="w-full flex items-center px-4 py-3 bg-indigo-50 text-indigo-700 rounded-xl font-semibold">
              <Monitor size={20} className="mr-3" /> Terminal
            </button>
          )}

          <button onClick={() => handleTabClick("pos")} className="w-full flex items-center px-4 py-3 hover:bg-slate-50 hover:text-slate-900 rounded-xl transition-colors">
            <ShoppingCart size={20} className="mr-3" /> Point of sale
          </button>
          
          {isOwner && (
            <>
              <button onClick={() => handleTabClick("products")} className="w-full flex items-center px-4 py-3 hover:bg-slate-50 hover:text-slate-900 rounded-xl transition-colors">
                <Boxes size={20} className="mr-3" /> Products
              </button>
              <button onClick={() => handleTabClick("reports")} className="w-full flex items-center px-4 py-3 hover:bg-slate-50 hover:text-slate-900 rounded-xl transition-colors">
                <BarChart3 size={20} className="mr-3" /> Reports
              </button>
              <button onClick={() => handleTabClick("audit")} className="w-full flex items-center px-4 py-3 hover:bg-slate-50 hover:text-slate-900 rounded-xl transition-colors">
                <ShieldAlert size={20} className="mr-3" /> Audit Logs
              </button>
            </>
          )}
          {(isOwner || isManager || isStockkeeper) && (
            <button onClick={() => handleTabClick("suppliers")} className="w-full flex items-center px-4 py-3 hover:bg-slate-50 hover:text-slate-900 rounded-xl transition-colors">
              <Users size={20} className="mr-3" /> Purchasing
            </button>
          )}
        </nav>
      </aside>
    </>
  );
}
