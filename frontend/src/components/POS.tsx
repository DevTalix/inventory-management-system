import { useEffect, useMemo, useState } from "react";
import { Barcode, Check, CircleDollarSign, Minus, Plus, Printer, RotateCcw, Search, ShoppingBag, Trash2, X } from "lucide-react";
import { addSalePayment, cancelSale, createSale, getProducts, getSales, getUserRole, returnSale, type Product, type SaleRecord } from "../api";

const money = (amount: number | string) => `UGX ${Number(amount).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
const dateLabel = (value: string) => new Date(value).toLocaleString();

export function POS() {
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState("cash");
  const [amountPaid, setAmountPaid] = useState("");
  const [discount, setDiscount] = useState("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [latestSale, setLatestSale] = useState<SaleRecord | null>(null);
  const [expandedSale, setExpandedSale] = useState<number | null>(null);
  const [payingSale, setPayingSale] = useState<SaleRecord | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paymentReference, setPaymentReference] = useState("");
  const role = getUserRole();
  const canDiscount = role === "owner" || role === "manager";
  const canReturn = canDiscount;

  const refresh = async () => {
    const [productData, saleData] = await Promise.all([getProducts(), getSales()]);
    setProducts(productData); setSales(saleData);
  };
  useEffect(() => { void refresh().catch(e => setError(e.message)); }, []);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return products.filter(p => p.stock_quantity > 0 && (!term || [p.name, p.sku, p.barcode || ""].some(v => v.toLowerCase().includes(term))));
  }, [products, query]);
  const cartLines = Object.entries(cart).map(([id, quantity]) => ({ product: products.find(p => p.id === Number(id)), quantity })).filter((line): line is { product: Product; quantity: number } => !!line.product);
  const subtotal = cartLines.reduce((sum, line) => sum + Number(line.product.selling_price) * line.quantity, 0);
  const discountValue = canDiscount ? Math.min(subtotal, Math.max(0, Number(discount) || 0)) : 0;
  const total = Math.max(0, subtotal - discountValue);

  const changeQty = (product: Product, delta: number) => setCart(current => {
    const nextQty = Math.max(0, Math.min(product.stock_quantity, (current[product.id] || 0) + delta));
    const next = { ...current };
    if (nextQty) next[product.id] = nextQty; else delete next[product.id];
    return next;
  });

  const checkout = async () => {
    if (!cartLines.length) return;
    const paid = amountPaid === "" ? total : Number(amountPaid);
    if (!Number.isFinite(paid) || paid < 0 || paid > total) { setError("Enter an amount from zero up to the sale total."); return; }
    setBusy(true); setError("");
    try {
      const sale = await createSale({ items: cartLines.map(line => ({ product_id: line.product.id, quantity: line.quantity })),
        discount_amount: discountValue, amount_paid: paid, payment_method: method, payment_reference: reference || undefined });
      setLatestSale(sale); setCart({}); setDiscount(""); setAmountPaid(""); setReference("");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not complete sale"); }
    finally { setBusy(false); }
  };

  const recordPayment = async () => {
    if (!payingSale) return;
    setBusy(true); setError("");
    try {
      await addSalePayment(payingSale.sale_id, Number(paymentAmount), paymentMethod, paymentReference || undefined);
      setPayingSale(null); setPaymentAmount(""); setPaymentReference(""); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not record payment"); }
    finally { setBusy(false); }
  };

  const printReceipt = () => {
    document.body.classList.add("printing-receipt");
    window.print();
    window.setTimeout(() => document.body.classList.remove("printing-receipt"), 800);
  };

  const doReturn = async (sale: SaleRecord, item: SaleRecord["items"][number]) => {
    const remaining = item.quantity - item.quantity_returned;
    if (remaining <= 0) return;
    const entered = window.prompt(`How many ${item.unit} of ${item.product_name} are being returned? (up to ${remaining})`, "1");
    if (entered === null) return;
    const qty = Number(entered);
    if (!Number.isInteger(qty) || qty < 1 || qty > remaining) { setError(`Enter a whole number from 1 to ${remaining}.`); return; }
    const reason = window.prompt("Return reason", "Customer return");
    if (!reason?.trim()) return;
    setBusy(true); setError("");
    try { await returnSale(sale.sale_id, [{ sale_item_id: item.sale_item_id, quantity: qty }], reason, "cash"); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not record return"); }
    finally { setBusy(false); }
  };

  const doCancel = async (sale: SaleRecord) => {
    if (!window.confirm(`Cancel sale #${sale.sale_id}? Remaining items return to stock. Any paid amount will be recorded as a cash refund.`)) return;
    const reason = window.prompt("Cancellation reason", "Sale cancelled");
    if (!reason?.trim()) return;
    setBusy(true); setError("");
    try { await cancelSale(sale.sale_id, reason, "cash"); await refresh(); if (latestSale?.sale_id === sale.sale_id) setLatestSale(null); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not cancel sale"); }
    finally { setBusy(false); }
  };

  return <div className="space-y-5">
    <div><p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Checkout</p><h1 className="text-3xl font-bold tracking-tight text-slate-950">Point of sale</h1><p className="mt-2 text-sm text-slate-500">Scan or search a product, build the basket, and record payment.</p></div>
    {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}<button onClick={() => setError("")} className="float-right"><X size={16}/></button></div>}

    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_390px]">
      <section className="rounded-2xl border border-slate-200/80 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
        <div className="border-b border-slate-100 p-4"><label className="relative block"><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="Search product name, SKU, or scan barcode" className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-4 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"/></label></div>
        <div className="grid gap-3 p-4 sm:grid-cols-2 2xl:grid-cols-3">{filtered.map(product => <button key={product.id} onClick={() => changeQty(product, 1)} className="group flex min-h-28 items-center gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40">
          {product.image_data ? <img src={product.image_data} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover"/> : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><ShoppingBag size={20}/></span>}
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-slate-900">{product.name}</span><span className="mt-1 block truncate text-xs text-slate-400">{product.barcode ? <><Barcode size={12} className="mr-1 inline"/>{product.barcode}</> : product.sku}</span><span className="mt-2 block text-sm font-bold text-indigo-700">{money(product.selling_price)}</span></span>
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-500 group-hover:bg-indigo-600 group-hover:text-white"><Plus size={17}/></span>
        </button>)}{filtered.length === 0 && <div className="col-span-full py-12 text-center text-sm text-slate-400">No available products match that search.</div>}</div>
      </section>

      <section className="h-fit overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between border-b border-slate-100 p-4"><div><h2 className="font-bold text-slate-900">Current sale</h2><p className="mt-1 text-xs text-slate-400">{cartLines.length} product line(s)</p></div><button disabled={!cartLines.length} onClick={() => setCart({})} className="text-xs font-semibold text-slate-400 hover:text-rose-600 disabled:opacity-40">Clear basket</button></div>
        <div className="max-h-[330px] divide-y divide-slate-100 overflow-y-auto">{cartLines.map(({ product, quantity }) => <div key={product.id} className="flex items-center gap-3 p-4"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">{product.name}</p><p className="mt-1 text-xs text-slate-400">{money(product.selling_price)} each · {product.stock_quantity} available</p></div><div className="flex items-center gap-1"><button onClick={() => changeQty(product, -1)} className="grid h-7 w-7 place-items-center rounded-lg bg-slate-100 text-slate-600"><Minus size={13}/></button><span className="w-7 text-center text-sm font-bold">{quantity}</span><button onClick={() => changeQty(product, 1)} disabled={quantity >= product.stock_quantity} className="grid h-7 w-7 place-items-center rounded-lg bg-slate-100 text-slate-600 disabled:opacity-30"><Plus size={13}/></button></div><button onClick={() => changeQty(product, -quantity)} className="p-1 text-slate-300 hover:text-rose-500"><Trash2 size={15}/></button></div>)}{!cartLines.length && <div className="py-10 text-center text-sm text-slate-400">Add products to start a sale.</div>}</div>
        <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 p-4">
          {canDiscount && <label className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-500">Discount (UGX)<input type="number" min="0" max={subtotal} value={discount} onChange={e => setDiscount(e.target.value)} className="w-32 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-right text-sm text-slate-800"/></label>}
          <div className="flex justify-between text-sm text-slate-500"><span>Subtotal</span><span>{money(subtotal)}</span></div>
          {canDiscount && <div className="flex justify-between text-sm text-slate-500"><span>Discount</span><span>− {money(discountValue)}</span></div>}
          <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-bold text-slate-950"><span>Total</span><span>{money(total)}</span></div>
          <label className="block text-xs font-semibold text-slate-500">Payment method<select value={method} onChange={e => setMethod(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700"><option value="cash">Cash</option><option value="mobile_money">Mobile money</option><option value="other">Other</option></select></label>
          {method === "mobile_money" && <label className="block text-xs font-semibold text-slate-500">Transaction reference<input value={reference} onChange={e => setReference(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" placeholder="Optional mobile money ID"/></label>}
          <label className="block text-xs font-semibold text-slate-500">Amount paid now<input type="number" min="0" max={total} value={amountPaid} onChange={e => setAmountPaid(e.target.value)} placeholder={String(total)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"/></label>
          <div className="flex justify-between text-sm font-semibold text-slate-600"><span>Balance due</span><span>{money(Math.max(0, total - (amountPaid === "" ? total : Number(amountPaid) || 0)))}</span></div>
          <button disabled={busy || !cartLines.length} onClick={() => void checkout()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"><Check size={17}/>{busy ? "Saving sale…" : "Complete sale"}</button>
        </div>
      </section>
    </div>

    {latestSale && <Receipt sale={latestSale} onPrint={printReceipt} onClose={() => setLatestSale(null)}/>}

    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
      <div className="border-b border-slate-100 p-4"><h2 className="font-bold text-slate-900">Recent sales</h2><p className="mt-1 text-xs text-slate-400">Payment balances, receipts, returns, and cancellations</p></div>
      <div className="divide-y divide-slate-100">{sales.slice(0, 20).map(sale => <div key={sale.sale_id} className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button onClick={() => setExpandedSale(expandedSale === sale.sale_id ? null : sale.sale_id)} className="flex min-w-0 flex-1 items-center gap-3 text-left"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><CircleDollarSign size={18}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">Sale #{sale.sale_id} <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${sale.payment_status === "paid" ? "bg-emerald-50 text-emerald-700" : sale.payment_status === "partial" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"}`}>{sale.payment_status.replace("_", " ")}</span></span><span className="mt-1 block text-xs text-slate-400">{dateLabel(sale.occurred_at)} · {sale.items.length} item line(s)</span></span><strong className="text-sm text-slate-900">{money(sale.total_after_returns)}</strong></button>
          {sale.balance_due !== "0.00" && sale.status !== "cancelled" && <button onClick={() => { setPayingSale(sale); setPaymentAmount(sale.balance_due); }} className="rounded-lg border border-indigo-100 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50">Add payment</button>}
          <button onClick={() => setExpandedSale(expandedSale === sale.sale_id ? null : sale.sale_id)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-50"><RotateCcw size={15}/></button>
        </div>
        {expandedSale === sale.sale_id && <div className="ml-0 mt-4 rounded-xl bg-slate-50 p-3 sm:ml-13"><div className="space-y-2">{sale.items.map(item => <div key={item.sale_item_id} className="flex flex-wrap items-center gap-2 text-xs"><span className="flex-1 font-medium text-slate-700">{item.product_name} · {item.quantity} {item.unit}{item.quantity_returned ? ` (${item.quantity_returned} returned)` : ""}</span><span className="text-slate-500">{money(Number(item.unit_price) * item.quantity)}</span>{canReturn && sale.status !== "cancelled" && item.quantity_returned < item.quantity && <button onClick={() => void doReturn(sale, item)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-600 hover:text-indigo-700">Return</button>}</div>)}</div><div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-500"><span>Paid {money(sale.amount_paid)} · Due {money(sale.balance_due)}</span><span>{sale.payments.map(p => `${p.kind === "refund" ? "Refund" : p.method.replace("_", " ")} ${money(p.amount)}`).join(" · ")}</span></div><div className="mt-3 flex flex-wrap gap-2"><button onClick={() => { setLatestSale(sale); window.setTimeout(printReceipt, 30); }} className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600"><Printer size={14}/> Receipt</button>{canReturn && sale.status !== "cancelled" && <button onClick={() => void doCancel(sale)} className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-600">Cancel sale</button>}</div></div>}
      </div>)}{sales.length === 0 && <div className="py-10 text-center text-sm text-slate-400">No sales recorded yet.</div>}</div>
    </section>

    {payingSale && <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/45 p-4"><div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"><div className="flex items-center justify-between"><h2 className="text-lg font-bold">Record payment · #{payingSale.sale_id}</h2><button onClick={() => setPayingSale(null)}><X size={18}/></button></div><p className="mt-1 text-sm text-slate-500">Balance due: {money(payingSale.balance_due)}</p><label className="mt-4 block text-xs font-semibold text-slate-500">Amount<input type="number" min="0.01" max={Number(payingSale.balance_due)} value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"/></label><label className="mt-3 block text-xs font-semibold text-slate-500">Payment method<select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><option value="cash">Cash</option><option value="mobile_money">Mobile money</option><option value="other">Other</option></select></label>{paymentMethod === "mobile_money" && <label className="mt-3 block text-xs font-semibold text-slate-500">Transaction reference<input value={paymentReference} onChange={e => setPaymentReference(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"/></label>}<button disabled={busy} onClick={() => void recordPayment()} className="mt-5 w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">Record payment</button></div></div>}
  </div>;
}

function Receipt({ sale, onPrint, onClose }: { sale: SaleRecord; onPrint: () => void; onClose: () => void }) {
  return <div className="receipt-print rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-bold text-emerald-900">Sale #{sale.sale_id} recorded</p><p className="mt-1 text-xs text-emerald-700">{sale.payment_status === "paid" ? "Paid in full" : `${money(sale.balance_due)} balance due`}</p></div><div className="flex gap-2"><button onClick={onPrint} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-emerald-800"><Printer size={15}/> Print receipt</button><button onClick={onClose} className="rounded-xl p-2 text-emerald-700 hover:bg-white"><X size={17}/></button></div></div><div className="mt-4 border-t border-emerald-200 pt-3"><div className="mb-2 flex justify-between text-xs text-emerald-800"><span>StockLedger · Sale #{sale.sale_id}</span><span>{dateLabel(sale.occurred_at)}</span></div>{sale.items.map(item => <div key={item.sale_item_id} className="flex justify-between py-1 text-xs text-slate-700"><span>{item.product_name} × {item.quantity} {item.unit}</span><span>{money(item.line_total)}</span></div>)}<div className="mt-2 flex justify-between border-t border-emerald-200 pt-2 text-sm font-bold text-slate-900"><span>Total</span><span>{money(sale.total)}</span></div><div className="mt-1 flex justify-between text-xs text-slate-600"><span>Paid</span><span>{money(sale.amount_paid)}</span></div><div className="flex justify-between text-xs text-slate-600"><span>Balance</span><span>{money(sale.balance_due)}</span></div></div></div>;
}
