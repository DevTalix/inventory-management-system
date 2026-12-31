import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { 
  getProducts, createProduct, sellProduct, getDashboardStats,
  getToken, getUserRole, downloadSalesCSV, getSuppliers,
  deleteProduct,
  type Product, type DashboardStats, type Supplier
} from "./api";
import { Login } from "./components/Login";
import { Sidebar } from "./components/Sidebar";
import { Header } from "./components/Header";
import { Suppliers } from "./components/Suppliers";
import { AuditLogs } from "./components/AuditLogs";
import { StocktakeModal } from "./components/StocktakeModal";
import { RestockModal } from "./components/RestockModal";
import { ReceiveModal } from "./components/ReceiveModal";
import { BatchModal } from "./components/BatchModal";
import { Reports } from "./components/Reports";
import { ProductCatalog } from "./components/ProductCatalog";
import { POS } from "./components/POS";
import { AlertTriangle, Download, SlidersHorizontal, Trash2, ShoppingCart, Layers, PackageCheck, Boxes, TrendingUp, CircleDollarSign } from "lucide-react";

function MetricCard({ label, value, detail, icon, tone }: { label: string; value: string; detail: string; icon: ReactNode; tone: "indigo" | "emerald" | "blue" | "amber" }) {
  const tones = {
    indigo: "bg-indigo-50 text-indigo-600",
    emerald: "bg-emerald-50 text-emerald-600",
    blue: "bg-sky-50 text-sky-600",
    amber: "bg-amber-50 text-amber-600",
  };
  return <article className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.04)] transition duration-200 hover:-translate-y-0.5 hover:shadow-lg">
    <div className="flex items-center justify-between"><p className="text-sm font-semibold text-slate-500">{label}</p><span className={`grid h-10 w-10 place-items-center rounded-xl ${tones[tone]}`}>{icon}</span></div>
    <p className="mt-5 truncate text-2xl font-bold tracking-tight text-slate-950">{value}</p><p className="mt-1 text-xs font-medium text-slate-400">{detail}</p>
  </article>;
}

function StockDonut({ low, healthy }: { low: number; healthy: number }) {
  const total = low + healthy;
  const healthyPct = total ? (healthy / total) * 100 : 0;
  return <div className="relative mx-auto grid h-40 w-40 place-items-center rounded-full" style={{ background: `conic-gradient(#6366f1 0 ${healthyPct}%, #fbbf24 ${healthyPct}% 100%)` }}>
    <div className="grid h-28 w-28 place-content-center rounded-full bg-white text-center shadow-inner"><strong className="text-3xl tracking-tight text-slate-900">{total}</strong><span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Products</span></div>
  </div>;
}

function StockLegend({ color, label, count, total }: { color: string; label: string; count: number; total: number }) {
  return <div className="flex items-center gap-3"><span className={`h-2.5 w-2.5 rounded-full ${color}`} /><span className="flex-1 text-sm text-slate-600">{label}</span><strong className="text-sm text-slate-900">{count}</strong><span className="w-10 text-right text-xs text-slate-400">{total ? `${Math.round(count / total * 100)}%` : "0%"}</span></div>;
}

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(!!getToken());
  const [activeTab, setActiveTab] = useState<"dashboard" | "pos" | "products" | "suppliers" | "audit" | "reports">("dashboard");
  const [products, setProducts] = useState<Product[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Mobile Menu State
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Form State
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [reorderLevel, setReorderLevel] = useState("5");
  const [reorderQuantity, setReorderQuantity] = useState("10");
  const [selectedSupplier, setSelectedSupplier] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal State
  const [stocktakeProduct, setStocktakeProduct] = useState<Product | null>(null);
  const [showRestock, setShowRestock] = useState(false);
  const [receiveProduct, setReceiveProduct] = useState<Product | null>(null);
  const [batchProduct, setBatchProduct] = useState<Product | null>(null);

  // Role Definitions
  const role = getUserRole();
  const isOwner = role === "owner";
  const isManager = role === "manager";
  const isStockkeeper = role === "stockkeeper";
  const isCashier = role === "cashier";
  
  const canSeeAnalytics = isOwner || isManager;
  const canManageStock = isOwner || isManager || isStockkeeper;
  const canSell = isOwner || isManager || isCashier;

  const loadData = async () => {
    try {
      if (canSeeAnalytics) {
        const [productData, statData, supplierData] = await Promise.all([
          getProducts(), 
          getDashboardStats(),
          isOwner ? getSuppliers() : Promise.resolve([])
        ]);
        setProducts(productData);
        setStats(statData);
        setSuppliers(supplierData);
      } else {
        const productData = await getProducts();
        setProducts(productData);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => { 
    if (isAuthenticated) {
      loadData(); 
    }
  }, [isAuthenticated, activeTab]); 

  if (!isAuthenticated) {
    return <Login onLoginSuccess={() => setIsAuthenticated(true)} />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await createProduct({ 
        name, sku, selling_price: price, cost, 
        reorder_level: parseInt(reorderLevel) || 0,
        reorder_quantity: parseInt(reorderQuantity) || 10,
        supplier_id: selectedSupplier ? parseInt(selectedSupplier) : null 
      });
      setName(""); setSku(""); setPrice(""); setCost(""); 
      setReorderLevel("5"); setReorderQuantity("10"); setSelectedSupplier("");
      loadData();
    } catch (err: any) { setError(err.message); } finally { setIsSubmitting(false); }
  };

  const handleSell = async (id: number) => {
    try { await sellProduct(id, 1); loadData(); } catch (err: any) { alert(err.message); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Are you sure you want to delete this product? This cannot be undone.")) return;
    try {
      await deleteProduct(id);
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#f5f7fb] font-sans">
      <Sidebar 
        setTab={setActiveTab} 
        isOpen={isMobileMenuOpen} 
        onClose={() => setIsMobileMenuOpen(false)} 
      />
      
      <div className="flex-1 flex flex-col min-w-0">
        <Header 
          lowStockCount={stats?.low_stock_count || 0} 
          onMenuClick={() => setIsMobileMenuOpen(true)} 
        />
        
        <main className="flex-1 p-4 md:p-8 space-y-5 md:space-y-7 overflow-auto">
          
          {activeTab === "pos" ? (
            <POS />
          ) : activeTab === "suppliers" ? (
            <Suppliers />
          ) : activeTab === "products" ? (
            <ProductCatalog onChanged={loadData} />
          ) : activeTab === "audit" ? (
            <AuditLogs />
          ) : activeTab === "reports" ? (
            <Reports />
          ) : (
            <>
              <div className="flex justify-between items-end">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600 mb-2">Your business at a glance</p>
                  <h1 className="text-3xl font-bold text-slate-950 tracking-tight">
                    {canSeeAnalytics ? "Dashboard Overview" : isStockkeeper ? "Stockroom" : "Cashier Terminal"}
                  </h1>
                  <p className="text-slate-500 text-sm mt-2">
                    {canSeeAnalytics && "Here is what's happening in your store today."}
                    {isStockkeeper && "Receive and adjust inventory items."}
                    {isCashier && "Select a product to process a sale."}
                  </p>
                </div>
                
                {isOwner && (
                  <button
                    onClick={() => downloadSalesCSV()}
                    className="flex items-center bg-white border border-slate-300 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-50 transition-colors shadow-sm"
                  >
                    <Download size={16} className="mr-2" /> <span className="hidden sm:inline">Export CSV</span>
                  </button>
                )}
              </div>

              {error && (
                <div className="rounded-lg bg-red-50 p-4 text-red-600 border border-red-200 flex items-center">
                  <AlertTriangle className="mr-2" size={20} /> {error}
                </div>
              )}

              {canSeeAnalytics && stats && stats.low_stock_count > 0 && (
                <div 
                  onClick={() => setShowRestock(true)}
                  className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between cursor-pointer hover:bg-red-100 transition-colors shadow-sm gap-3"
                >
                  <div className="flex items-center text-red-800">
                    <AlertTriangle className="mr-3" size={24} />
                    <div>
                      <p className="font-bold">Action Required: Low Stock</p>
                      <p className="text-sm">Click here to view your purchase order report.</p>
                    </div>
                  </div>
                  <button className="flex items-center bg-white border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm font-medium shadow-sm w-full sm:w-auto justify-center">
                    <ShoppingCart size={16} className="mr-2" /> Order Stock
                  </button>
                </div>
              )}

              {canSeeAnalytics && stats && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    <MetricCard label="Sales today" value={`UGX ${Number(stats.revenue_today).toLocaleString()}`} detail={`${stats.sales_today_count} completed sales`} icon={<TrendingUp size={19}/>} tone="indigo" />
                    <MetricCard label="Gross profit today" value={`UGX ${Number(stats.gross_profit_today).toLocaleString()}`} detail={`Sales less COGS of UGX ${Number(stats.cogs_today).toLocaleString()}`} icon={<CircleDollarSign size={19}/>} tone="emerald" />
                    <MetricCard label="Inventory value" value={`UGX ${Number(stats.inventory_value).toLocaleString()}`} detail="Current stock at purchase cost" icon={<Boxes size={19}/>} tone="blue" />
                    <MetricCard label="Active products" value={String(stats.total_active_products)} detail={`${products.reduce((n, p) => n + p.stock_quantity, 0).toLocaleString()} units on hand`} icon={<PackageCheck size={19}/>} tone="blue" />
                    <MetricCard label="Needs restocking" value={String(stats.low_stock_count)} detail="At or below reorder level" icon={<AlertTriangle size={19}/>} tone="amber" />
                    <MetricCard label="Supplier balances" value={`UGX ${Number(stats.supplier_balance_due).toLocaleString()}`} detail="Outstanding purchase orders" icon={<CircleDollarSign size={19}/>} tone="indigo" />
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                    <section className="xl:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5 md:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
                      <div className="flex items-start justify-between gap-4">
                        <div><h2 className="text-base font-bold text-slate-900">Stock health</h2><p className="text-sm text-slate-500 mt-1">Current products grouped by reorder status</p></div>
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">Live inventory</span>
                      </div>
                      <div className="mt-7 grid grid-cols-1 sm:grid-cols-[180px_1fr] items-center gap-6">
                        <StockDonut low={products.filter(p => p.stock_quantity <= p.reorder_level).length} healthy={products.filter(p => p.stock_quantity > p.reorder_level).length} />
                        <div className="space-y-4">
                          <StockLegend color="bg-indigo-500" label="Healthy stock" count={products.filter(p => p.stock_quantity > p.reorder_level).length} total={products.length} />
                          <StockLegend color="bg-amber-400" label="Restock soon" count={products.filter(p => p.stock_quantity <= p.reorder_level && p.stock_quantity > 0).length} total={products.length} />
                          <StockLegend color="bg-rose-500" label="Out of stock" count={products.filter(p => p.stock_quantity === 0).length} total={products.length} />
                          <div className="pt-3 border-t border-slate-100 flex items-center gap-3 text-sm text-slate-500"><Boxes size={17} className="text-indigo-500"/> Stock units <strong className="ml-auto text-slate-900">{products.reduce((sum, p) => sum + p.stock_quantity, 0).toLocaleString()}</strong></div>
                        </div>
                      </div>
                    </section>
                    <section className="rounded-2xl bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 p-6 text-white shadow-[0_12px_35px_rgba(79,70,229,0.2)] relative overflow-hidden">
                      <div className="absolute -right-10 -top-12 h-40 w-40 rounded-full border-[24px] border-white/10" />
                      <div className="relative"><p className="text-sm font-semibold text-indigo-100">Sales snapshot</p><p className="text-xs text-indigo-200 mt-1">Today so far</p>
                        <p className="text-3xl font-bold tracking-tight mt-7">UGX {Number(stats.revenue_today).toLocaleString()}</p>
                        <p className="text-sm text-indigo-100 mt-2">{stats.sales_today_count} transactions recorded</p>
                        <div className="mt-7 rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm"><p className="text-xs uppercase tracking-wider text-indigo-100">Top seller</p><p className="font-semibold mt-1 truncate">{stats.best_products[0]?.product_name || "No sales yet"}</p><p className="text-xs text-indigo-100 mt-1">{stats.best_products[0]?.quantity_sold || 0} units sold</p></div>
                        <p className="text-xs text-indigo-200 mt-4">Gross profit today: UGX {Number(stats.gross_profit_today).toLocaleString()}</p>
                      </div>
                    </section>
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
                      <div className="flex items-center justify-between"><div><h2 className="font-bold text-slate-900">Recent transactions</h2><p className="mt-1 text-xs text-slate-400">Latest completed sales</p></div><button onClick={() => setActiveTab("pos")} className="text-xs font-bold text-indigo-600 hover:text-indigo-800">Open POS</button></div>
                      <div className="mt-4 divide-y divide-slate-100">{stats.recent_sales.slice(0, 5).map(sale => <div key={sale.sale_id} className="flex items-center gap-3 py-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><ShoppingCart size={16}/></span><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-800">Sale #{sale.sale_id}</p><p className="truncate text-xs text-slate-400">{sale.items.map(item => item.product_name).join(", ")}</p></div><div className="text-right"><p className="text-xs font-bold text-slate-800">UGX {Number(sale.total_after_returns).toLocaleString()}</p><p className="text-[10px] text-slate-400">{new Date(sale.occurred_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p></div></div>)}{stats.recent_sales.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No transactions yet.</p>}</div>
                    </section>
                    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
                      <h2 className="font-bold text-slate-900">Best-selling products</h2><p className="mt-1 text-xs text-slate-400">Units sold, all time</p>
                      <div className="mt-4 space-y-4">{stats.best_products.map((item, index) => <div key={item.product_name} className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-50 text-xs font-bold text-indigo-600">0{index + 1}</span><span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-700">{item.product_name}</span><strong className="text-sm text-slate-900">{item.quantity_sold}</strong></div>)}{stats.best_products.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No sales recorded yet.</p>}</div>
                    </section>
                    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
                      <div className="flex items-center justify-between"><div><h2 className="font-bold text-slate-900">Low-stock products</h2><p className="mt-1 text-xs text-slate-400">Items at or below minimum</p></div><button onClick={() => setShowRestock(true)} className="text-xs font-bold text-indigo-600 hover:text-indigo-800">Restock</button></div>
                      <div className="mt-4 space-y-3">{stats.low_stock_products.slice(0, 5).map(item => <div key={item.id} className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-lg bg-amber-50 text-amber-600"><AlertTriangle size={15}/></span><span className="min-w-0 flex-1"><strong className="block truncate text-sm text-slate-700">{item.name}</strong><span className="text-[11px] text-slate-400">SKU {item.sku}</span></span><span className="text-right text-xs font-bold text-amber-700">{item.stock_quantity}/{item.reorder_level} {item.unit}</span></div>)}{stats.low_stock_products.length === 0 && <p className="py-8 text-center text-sm text-slate-400">Stock levels look good.</p>}</div>
                    </section>
                  </div>
                </>
              )}

              <div className={`grid grid-cols-1 ${isOwner ? "xl:grid-cols-3" : ""} gap-6`}>
                
                <div className={`${isOwner ? "xl:col-span-2" : ""} bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden`}>
                  <div className="p-5 border-b border-slate-200 bg-white flex justify-between items-center">
                    <h2 className="font-semibold text-slate-800">Inventory</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[700px]">
                      <thead>
                        <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
                          <th className="p-4 font-medium">Product</th>
                          <th className="p-4 font-medium">Price</th>
                          <th className="p-4 font-medium">Stock</th>
                          <th className="p-4 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {products.map((product) => (
                          <tr key={product.id} className="hover:bg-slate-50 transition-colors">
                            <td className="p-4">
                              <div className="flex items-center space-x-2">
                                <p className="font-medium text-slate-900">{product.name}</p>
                                <button 
                                  onClick={() => setBatchProduct(product)}
                                  className="text-[10px] flex items-center text-slate-500 hover:text-indigo-600 bg-slate-100 hover:bg-indigo-50 px-1.5 py-0.5 rounded transition-colors"
                                  title="View Batches"
                                >
                                  <Layers size={10} className="mr-1" /> Batches
                                </button>
                              </div>
                              <p className="text-xs text-slate-500">{product.sku}</p>
                              {product.supplier_id && (
                                <p className="text-[10px] font-medium text-indigo-600 mt-1">
                                  Supplied by: {suppliers.find(s => s.id === product.supplier_id)?.name || "Unknown"}
                                </p>
                              )}
                            </td>
                            <td className="p-4 text-slate-700">UGX {Number(product.selling_price).toLocaleString()}</td>
                            <td className="p-4">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${product.stock_quantity <= product.reorder_level ? "bg-red-100 text-red-800" : "bg-green-100 text-green-800"}`}>
                                {product.stock_quantity} in stock
                              </span>
                              {product.stock_quantity <= product.reorder_level && (
                                <p className="text-[10px] text-red-600 font-bold mt-1">
                                  Order {product.reorder_quantity} more
                                </p>
                              )}
                            </td>
                            <td className="p-4 text-right">
                              <div className="flex justify-end items-center space-x-3">
                                {canManageStock && (
                                  <>
                                    <button onClick={() => setReceiveProduct(product)} className="text-blue-600 hover:text-blue-800 text-sm font-medium">+ Stock</button>
                                    <button onClick={() => setStocktakeProduct(product)} className="flex items-center text-amber-600 hover:text-amber-800 text-sm font-medium">
                                      <SlidersHorizontal size={14} className="mr-1" /> Adjust
                                    </button>
                                  </>
                                )}
                                
                                {canSell && (
                                  <button 
                                    onClick={() => handleSell(product.id)} 
                                    disabled={product.stock_quantity === 0}
                                    className="bg-emerald-600 text-white px-4 py-1.5 rounded-lg text-sm font-bold hover:bg-emerald-700 disabled:opacity-50 transition-colors shadow-sm"
                                  >
                                    Sell 1
                                  </button>
                                )}

                                {isOwner && (
                                  <button onClick={() => handleDelete(product.id)} className="text-red-500 hover:text-red-700 p-1 transition-colors" title="Delete Product">
                                    <Trash2 size={18} />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                        {products.length === 0 && (
                          <tr><td colSpan={4} className="p-8 text-center text-slate-500">No products found.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {isOwner && (
                  <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 h-fit">
                    <h2 className="font-semibold text-slate-800 mb-4">Quick Add Product</h2>
                    <form onSubmit={handleSubmit} className="space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-500 mb-1">Product Name</label>
                        <input required className="w-full border border-slate-300 p-2 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:outline-none" value={name} onChange={(e) => setName(e.target.value)} />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-500 mb-1">SKU</label>
                        <input required className="w-full border border-slate-300 p-2 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:outline-none" value={sku} onChange={(e) => setSku(e.target.value)} />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-500 mb-1">Selling Price</label>
                          <input required type="number" step="0.01" className="w-full border border-slate-300 p-2 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:outline-none" value={price} onChange={(e) => setPrice(e.target.value)} />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-500 mb-1">Cost</label>
                          <input required type="number" step="0.01" className="w-full border border-slate-300 p-2 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:outline-none" value={cost} onChange={(e) => setCost(e.target.value)} />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-500 mb-1">Supplier</label>
                        <select 
                          className="w-full border border-slate-300 p-2 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:outline-none"
                          value={selectedSupplier}
                          onChange={(e) => setSelectedSupplier(e.target.value)}
                        >
                          <option value="">No Supplier (Optional)</option>
                          {suppliers.map(s => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-500 mb-1">Reorder Level</label>
                          <input required type="number" className="w-full border border-slate-300 p-2 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:outline-none" value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-500 mb-1">Reorder Qty</label>
                          <input required type="number" className="w-full border border-slate-300 p-2 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:outline-none" value={reorderQuantity} onChange={(e) => setReorderQuantity(e.target.value)} />
                        </div>
                      </div>
                      <button type="submit" disabled={isSubmitting} className="w-full bg-slate-900 text-white p-2.5 rounded-lg text-sm font-medium hover:bg-slate-800 disabled:opacity-50 mt-2 transition-colors">
                        {isSubmitting ? "Saving..." : "Save Product"}
                      </button>
                    </form>
                  </div>
                )}

              </div>
            </>
          )}
        </main>
      </div>

      {/* Stocktake Modal */}
      {stocktakeProduct && (
        <StocktakeModal 
          product={stocktakeProduct} 
          onClose={() => setStocktakeProduct(null)}
          onSaved={() => {
            setStocktakeProduct(null);
            loadData();
          }}
        />
      )}

      {/* Restock Modal */}
      {showRestock && (
        <RestockModal onClose={() => setShowRestock(false)} />
      )}

      {/* Receive Stock Modal */}
      {receiveProduct && (
        <ReceiveModal 
          product={receiveProduct} 
          onClose={() => setReceiveProduct(null)}
          onSaved={() => {
            setReceiveProduct(null);
            loadData();
          }}
        />
      )}

      {/* Batch Modal */}
      {batchProduct && (
        <BatchModal 
          product={batchProduct} 
          onClose={() => setBatchProduct(null)} 
        />
      )}
    </div>
  );
}
