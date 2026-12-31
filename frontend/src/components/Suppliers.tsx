import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDownToLine, Check, Plus, Trash2, Truck, Wallet } from "lucide-react";
import { createPurchaseOrder, createSupplier, deleteSupplier, getProducts, getPurchaseOrders, getSuppliers, getUserRole, payPurchaseOrder, receivePurchaseOrder, type Product, type PurchaseOrder, type Supplier } from "../api";

const cash = (value: number | string) => `UGX ${Number(value).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
type Line = { product_id: string; quantity: string; unit_cost: string };

export function Suppliers() {
  const role = getUserRole();
  const canOrder = role === "owner" || role === "manager";
  const canReceive = canOrder || role === "stockkeeper";
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [lines, setLines] = useState<Line[]>([{ product_id: "", quantity: "1", unit_cost: "" }]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [supplierData, productData, orderData] = await Promise.all([getSuppliers(), getProducts(), getPurchaseOrders()]);
    setSuppliers(supplierData); setProducts(productData); setOrders(orderData);
    if (!supplierId && supplierData.length) setSupplierId(String(supplierData[0].id));
  };
  useEffect(() => { void load().catch(e => setError(e.message)); }, []);
  const outstanding = useMemo(() => orders.reduce((sum, order) => sum + Number(order.balance_due), 0), [orders]);

  const handleSupplier = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await createSupplier({ name, contact_email: email || null, phone: phone || null, lead_time_days: 7 });
      setName(""); setEmail(""); setPhone(""); setNotice("Supplier saved."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to save supplier"); }
    finally { setBusy(false); }
  };

  const submitOrder = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await createPurchaseOrder({ supplier_id: Number(supplierId), items: lines.map(line => ({ product_id: Number(line.product_id), quantity: Number(line.quantity), unit_cost: Number(line.unit_cost) })) });
      setLines([{ product_id: "", quantity: "1", unit_cost: "" }]); setNotice("Purchase order created."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create order"); }
    finally { setBusy(false); }
  };

  const receive = async (order: PurchaseOrder) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const items = order.items.filter(item => item.quantity_ordered > item.quantity_received).map(item => ({ item_id: item.id, quantity: item.quantity_ordered - item.quantity_received }));
      await receivePurchaseOrder(order.id, items); setNotice(`Order #${order.id} received; stock updated.`); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not receive order"); }
    finally { setBusy(false); }
  };

  const pay = async (order: PurchaseOrder) => {
    const amount = window.prompt(`Amount to pay. Balance due: ${cash(order.balance_due)}`, order.balance_due);
    if (amount === null) return;
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) { setError("Enter a payment greater than zero."); return; }
    const method = window.prompt("Payment method: cash, mobile_money, or bank", "cash") || "cash";
    const reference = method === "mobile_money" || method === "bank" ? window.prompt("Payment reference (optional)") || undefined : undefined;
    setBusy(true); setError(""); setNotice("");
    try { await payPurchaseOrder(order.id, numeric, method, reference); setNotice("Supplier payment recorded."); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not record payment"); }
    finally { setBusy(false); }
  };

  const removeSupplier = async (supplier: Supplier) => {
    if (!window.confirm(`Delete supplier ${supplier.name}? Existing purchase orders are retained.`)) return;
    try { await deleteSupplier(supplier.id); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not delete supplier"); }
  };

  const updateLine = (index: number, key: keyof Line, value: string) => setLines(current => current.map((line, i) => i === index ? { ...line, [key]: value } : line));
  const selectProduct = (index: number, value: string) => {
    const product = products.find(p => p.id === Number(value));
    setLines(current => current.map((line, i) => i === index ? { ...line, product_id: value, unit_cost: product?.cost || "" } : line));
  };

  return <div className="space-y-5">
    <div><p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Purchasing</p><h1 className="text-3xl font-bold tracking-tight text-slate-950">Suppliers & purchases</h1><p className="mt-2 text-sm text-slate-500">Create orders, receive stock, and track supplier balances.</p></div>
    {(error || notice) && <div className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>{error || notice}</div>}
    <div className="grid gap-3 sm:grid-cols-3">
      <Stat label="Suppliers" value={String(suppliers.length)} icon={<Truck size={17}/>}/>
      <Stat label="Purchase orders" value={String(orders.length)} icon={<ArrowDownToLine size={17}/>}/>
      <Stat label="Supplier balance due" value={cash(outstanding)} icon={<Wallet size={17}/>}/>
    </div>

    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
      <h2 className="mb-4 font-bold text-slate-900">Create purchase order</h2>
      {!canOrder ? <p className="text-sm text-slate-500">You can receive purchase orders here. Ask an owner or manager to create new orders.</p> : suppliers.length === 0 ? <p className="text-sm text-slate-500">Add a supplier below before creating an order.</p> : <form onSubmit={submitOrder} className="space-y-3">
        <label className="block text-xs font-semibold text-slate-500">Supplier<select required value={supplierId} onChange={e => setSupplierId(e.target.value)} className={input}><option value="" disabled>Select supplier</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        {lines.map((line, index) => <div key={index} className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-[minmax(0,1fr)_100px_150px_40px] sm:items-end">
          <label className="text-xs font-semibold text-slate-500">Product<select required value={line.product_id} onChange={e => selectProduct(index, e.target.value)} className={input}><option value="">Choose product</option>{products.map(p => <option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}</select></label>
          <label className="text-xs font-semibold text-slate-500">Quantity<input required type="number" min="1" value={line.quantity} onChange={e => updateLine(index, "quantity", e.target.value)} className={input}/></label>
          <label className="text-xs font-semibold text-slate-500">Unit cost (UGX)<input required type="number" min="0" value={line.unit_cost} onChange={e => updateLine(index, "unit_cost", e.target.value)} className={input}/></label>
          <button type="button" disabled={lines.length === 1} onClick={() => setLines(current => current.filter((_, i) => i !== index))} className="grid h-10 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"><Trash2 size={16}/></button>
        </div>)}
        <div className="flex flex-wrap items-center justify-between gap-2"><button type="button" onClick={() => setLines(current => [...current, { product_id: "", quantity: "1", unit_cost: "" }])} className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"><Plus size={15}/> Add product</button><button disabled={busy || !suppliers.length || !products.length} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"><Check size={16}/> Create order</button></div>
      </form>}
    </section>

    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-4"><h2 className="font-bold text-slate-900">Purchase history</h2><p className="mt-1 text-xs text-slate-400">Receive an order to increase stock, then record payments as you make them.</p></div>
      <div className="divide-y divide-slate-100">{orders.map(order => <article key={order.id} className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-slate-900">Order #{order.id} · {order.supplier_name}</h3><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${order.status === "received" ? "bg-emerald-50 text-emerald-700" : order.status === "partial" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"}`}>{order.status}</span></div><p className="mt-1 text-xs text-slate-400">{new Date(order.ordered_at).toLocaleDateString()} · {order.items.map(i => `${i.product_name}: ${i.quantity_received}/${i.quantity_ordered} received`).join(" · ")}</p></div><div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs"><span><span className="text-slate-400">Total</span><strong className="ml-1.5 text-slate-800">{cash(order.total)}</strong></span><span><span className="text-slate-400">Paid</span><strong className="ml-1.5 text-slate-800">{cash(order.paid)}</strong></span><span><span className="text-slate-400">Due</span><strong className="ml-1.5 text-rose-700">{cash(order.balance_due)}</strong></span></div><div className="flex gap-2">{canReceive && order.status !== "received" && <button disabled={busy} onClick={() => void receive(order)} className="rounded-lg border border-indigo-100 px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50">Receive stock</button>}{canOrder && Number(order.balance_due) > 0 && <button disabled={busy} onClick={() => void pay(order)} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-50">Record payment</button>}</div></div>
      </article>)}{orders.length === 0 && <p className="p-8 text-center text-sm text-slate-400">No purchase orders yet.</p>}</div>
    </section>

    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5"><h2 className="mb-4 font-bold text-slate-900">Supplier contacts</h2><div className="grid gap-3 md:grid-cols-2">{suppliers.map(supplier => <div key={supplier.id} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Truck size={17}/></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-800">{supplier.name}</p><p className="truncate text-xs text-slate-400">{supplier.phone || supplier.contact_email || "No contact details"}</p></div>{role === "owner" && <button onClick={() => void removeSupplier(supplier)} className="rounded-lg p-2 text-slate-300 hover:bg-rose-50 hover:text-rose-600" title="Delete supplier"><Trash2 size={15}/></button>}</div>)}</div>
      {role === "owner" && <form onSubmit={handleSupplier} className="mt-4 grid gap-2 border-t border-slate-100 pt-4 sm:grid-cols-[1fr_1fr_1fr_auto]"><input required placeholder="Supplier name" value={name} onChange={e => setName(e.target.value)} className={input}/><input type="email" placeholder="Email (optional)" value={email} onChange={e => setEmail(e.target.value)} className={input}/><input placeholder="Phone (optional)" value={phone} onChange={e => setPhone(e.target.value)} className={input}/><button disabled={busy} className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Plus size={15}/> Supplier</button></form>}
    </section>
  </div>;
}

const input = "mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-700 outline-none focus:border-indigo-400";
function Stat({ label, value, icon }: { label: string; value: string; icon: ReactNode }) { return <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center justify-between text-slate-400"><span className="text-xs font-semibold">{label}</span><span className="text-indigo-500">{icon}</span></div><p className="mt-2 text-xl font-bold text-slate-900">{value}</p></div>; }
