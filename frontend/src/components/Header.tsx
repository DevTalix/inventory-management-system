import { useState } from "react";
import { Menu, UserCircle, Bell } from "lucide-react";
import { getUserDetails } from "../api";

export function Header({ lowStockCount = 0, onMenuClick }: { lowStockCount?: number, onMenuClick: () => void }) {
  const [showDropdown, setShowDropdown] = useState(false);
  const user = getUserDetails();
  const isOwner = user?.role === "owner";

  return (
    <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 md:px-6 sticky top-0 z-30">
      <div className="flex items-center">
        <button onClick={onMenuClick} className="mr-4 text-slate-600 md:hidden p-2 -ml-2 rounded-lg hover:bg-slate-100">
          <Menu size={24} />
        </button>
        <h2 className="text-lg font-bold md:font-semibold text-slate-900 md:text-slate-700">Demo Store</h2>
      </div>
      
      <div className="flex items-center space-x-2 md:space-x-4">
        {isOwner && (
          <div className="relative">
            <button 
              onClick={() => setShowDropdown(!showDropdown)}
              className="p-2 text-slate-400 hover:text-slate-600 relative transition-colors"
            >
              <Bell size={24} />
              {lowStockCount > 0 && (
                <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                  {lowStockCount}
                </span>
              )}
            </button>

            {showDropdown && lowStockCount > 0 && (
              <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden z-50">
                <div className="bg-red-50 p-3 border-b border-red-100">
                  <p className="text-sm font-bold text-red-800">Low Stock Alert!</p>
                </div>
                <div className="p-4">
                  <p className="text-sm text-slate-600">
                    You have <span className="font-bold text-red-600">{lowStockCount}</span> product(s) at or below the reorder level.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="text-right hidden sm:block">
          <p className="text-sm font-medium text-slate-900">{user?.name}</p>
          <p className="text-xs text-slate-500">{user?.email}</p>
        </div>
        <UserCircle size={36} className="text-slate-400" />
        <button
          onClick={() => {
            localStorage.removeItem("token");
            window.location.reload();
          }}
          className="text-sm font-medium text-red-600 hover:text-red-800 border border-red-200 hover:border-red-400 px-3 py-1.5 rounded-lg transition-colors"
        >
          Logout
        </button>
      </div>
    </header>
  );
}