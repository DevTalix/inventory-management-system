import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Archive, Barcode, Check, FileUp, ImagePlus, PackagePlus, Pencil, RotateCcw, Search, X } from "lucide-react";
import { createProduct, getProducts, importProductsCSV, receiveStock, updateProduct, type Product } from "../api";

type ProductForm = {
  name: string; sku: string; barcode: string; category: string; unit: string;
  selling_price: string; cost: string; reorder_level: string; reorder_quantity: string;
  description: string; image_data: string; initial_stock: string;
};

const emptyForm: ProductForm = {
  name: "", sku: "", barcode: "", category: "", unit: "piece", selling_price: "", cost: "",
  reorder_level: "5", reorder_quantity: "10", description: "", image_data: "", initial_stock: "0",
};

const units = ["piece", "box", "pack", "kg", "g", "litre", "ml", "bottle", "bag", "dozen"];

export function ProductCatalog({ onChanged }: { onChanged: () => void }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    try { setProducts(await getProducts(true)); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not load products"); }
  };
  useEffect(() => { void load(); }, []);

  const categories = useMemo(() => [...new Set(products.map(p => p.category).filter((v): v is string => !!v))].sort(), [products]);
  const visible = useMemo(() => products.filter(p => {
    const matchesStatus = showArchived ? !!p.archived_at : !p.archived_at;
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || [p.name, p.sku, p.barcode || "", p.category || ""].some(v => v.toLowerCase().includes(term));
    return matchesStatus && matchesSearch && (category === "all" || p.category === category);
  }), [products, search, category, showArchived]);

  const beginCreate = () => { setEditing(null); setForm(emptyForm); setError(""); setNotice(""); setIsFormOpen(true); };
  const beginEdit = (p: Product) => {
    setEditing(p);
    setForm({ name: p.name, sku: p.sku, barcode: p.barcode || "", category: p.category || "", unit: p.unit,
      selling_price: p.selling_price, cost: p.cost, reorder_level: String(p.reorder_level), reorder_quantity: String(p.reorder_quantity),
      description: p.description || "", image_data: p.image_data || "", initial_stock: "0" });
    setError(""); setNotice("");
    setIsFormOpen(true);
  };
  const patch = (key: keyof ProductForm, value: string) => setForm(prev => ({ ...prev, [key]: value }));

  const chooseImage = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("Choose an image file."); return; }
    if (file.size > 1_000_000) { setError("Product images must be 1 MB or smaller."); return; }
    const reader = new FileReader();
    reader.onload = () => patch("image_data", String(reader.result));
    reader.readAsDataURL(file);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const data = { name: form.name.trim(), sku: form.sku.trim(), barcode: form.barcode.trim() || null,
        category: form.category.trim() || null, unit: form.unit, selling_price: form.selling_price, cost: form.cost,
        reorder_level: Number(form.reorder_level), reorder_quantity: Number(form.reorder_quantity), description: form.description.trim() || null,
        image_data: form.image_data || null };
      if (editing) {
        await updateProduct(editing.id, data);
      } else {
        const created = await createProduct(data);
        const initial = Number(form.initial_stock) || 0;
        if (initial > 0) await receiveStock(created.id, initial);
      }
      setNotice(editing ? "Product details saved." : "Product added to your catalog.");
      setEditing(null); setForm(emptyForm); setIsFormOpen(false); await load(); onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save product"); }
    finally { setSaving(false); }
  };

  const setActive = async (p: Product, active: boolean) => {
    setError("");
    try { await updateProduct(p.id, { active }); await load(); onChanged(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not update product status"); }
  };

  const importFile = async (file?: File) => {
    if (!file) return;
    setError(""); setNotice("");
    try {
      const result = await importProductsCSV(file);
      setNotice(`Imported ${result.imported} product${result.imported === 1 ? "" : "s"}${result.failed ? `; ${result.failed} row(s) need attention` : "."}`);
      if (result.errors.length) setError(result.errors.slice(0, 5).map(e => `Line ${e.line}: ${e.detail}`).join(" · "));
      await load(); onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not import CSV"); }
    finally { if (importRef.current) importRef.current.value = ""; }
  };

  const downloadTemplate = () => {
    const csv = "name,sku,barcode,category,unit,selling_price,cost,reorder_level,reorder_quantity,description\n";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "stockledger-products-template.csv"; anchor.click(); URL.revokeObjectURL(url);
  };

  return <div className="space-y-5">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600 mb-2">Catalog</p><h1 className="text-3xl font-bold tracking-tight text-slate-950">Products</h1><p className="mt-2 text-sm text-slate-500">Organize items, prices, units, and reorder levels in one place.</p></div>
      <div className="flex flex-wrap gap-2">
        <input ref={importRef} type="file" accept=".csv,text/csv" className="hidden" onChange={e => void importFile(e.target.files?.[0])}/>
        <button onClick={downloadTemplate} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">CSV template</button>
        <button onClick={() => importRef.current?.click()} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><FileUp size={16}/> Import CSV</button>
        <button onClick={beginCreate} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"><PackagePlus size={16}/> Add product</button>
      </div>
    </div>

    {(notice || error) && <div className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>{error || notice}</div>}

    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <SmallStat label="Active products" value={String(products.filter(p => !p.archived_at).length)}/>
      <SmallStat label="Categories" value={String(categories.length)}/>
      <SmallStat label="Low stock" value={String(products.filter(p => !p.archived_at && p.stock_quantity <= p.reorder_level).length)}/>
      <SmallStat label="Archived" value={String(products.filter(p => !!p.archived_at).length)}/>
    </div>

    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <label className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, SKU, barcode" className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-400 sm:w-72"/></label>
          <select value={category} onChange={e => setCategory(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-600"><option value="all">All categories</option>{categories.map(c => <option key={c}>{c}</option>)}</select>
        </div>
        <button onClick={() => setShowArchived(v => !v)} className="self-start rounded-xl bg-slate-100 px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-200">{showArchived ? "View active products" : "View archived"}</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] text-left">
          <thead><tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-400"><th className="px-4 py-3">Product</th><th className="px-4 py-3">SKU / Barcode</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Selling price</th><th className="px-4 py-3">Stock</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{visible.map(p => <tr key={p.id} className="hover:bg-slate-50/70">
            <td className="px-4 py-3"><div className="flex items-center gap-3">{p.image_data ? <img src={p.image_data} alt="" className="h-10 w-10 rounded-xl object-cover"/> : <div className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-500"><PackagePlus size={17}/></div>}<div><p className="font-semibold text-slate-900">{p.name}</p><p className="text-xs text-slate-400">{p.unit} · cost UGX {Number(p.cost).toLocaleString()}</p></div></div></td>
            <td className="px-4 py-3 text-sm text-slate-600"><div>{p.sku}</div>{p.barcode && <div className="mt-1 flex items-center gap-1 text-xs text-slate-400"><Barcode size={12}/>{p.barcode}</div>}</td>
            <td className="px-4 py-3">{p.category ? <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{p.category}</span> : <span className="text-xs text-slate-400">Uncategorized</span>}</td>
            <td className="px-4 py-3 text-sm font-semibold text-slate-800">UGX {Number(p.selling_price).toLocaleString()}</td>
            <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${p.stock_quantity <= p.reorder_level ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{p.stock_quantity} {p.unit}</span><p className="mt-1 text-[11px] text-slate-400">Min {p.reorder_level} {p.unit}</p></td>
            <td className="px-4 py-3"><div className="flex justify-end gap-1"><button onClick={() => beginEdit(p)} className="rounded-lg p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600" title="Edit product"><Pencil size={16}/></button>{p.archived_at ? <button onClick={() => void setActive(p, true)} className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50" title="Reactivate"><RotateCcw size={16}/></button> : <button onClick={() => void setActive(p, false)} className="rounded-lg p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-700" title="Deactivate"><Archive size={16}/></button>}</div></td>
          </tr>)}{visible.length === 0 && <tr><td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-400">No matching products. Add one or change your filters.</td></tr>}</tbody>
        </table>
      </div>
    </section>

    {isFormOpen && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px]" onMouseDown={e => { if (e.target === e.currentTarget) { setEditing(null); setForm(emptyForm); setIsFormOpen(false); } }}>
      <form onSubmit={save} className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4"><div><h2 className="text-lg font-bold text-slate-950">{editing ? "Edit product" : "Add product"}</h2><p className="text-xs text-slate-500 mt-0.5">Keep catalog details accurate and easy to scan.</p></div><button type="button" onClick={() => { setEditing(null); setForm(emptyForm); setIsFormOpen(false); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={19}/></button></div>
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="Product name"><input required maxLength={200} value={form.name} onChange={e => patch("name", e.target.value)} className={inputClass}/></Field>
          <Field label="SKU"><input required maxLength={64} value={form.sku} onChange={e => patch("sku", e.target.value)} className={inputClass}/></Field>
          <Field label="Barcode (optional)"><input value={form.barcode} onChange={e => patch("barcode", e.target.value)} className={inputClass} placeholder="Scan or type barcode"/></Field>
          <Field label="Category"><input list="product-categories" value={form.category} onChange={e => patch("category", e.target.value)} className={inputClass} placeholder="e.g. Beverages"/><datalist id="product-categories">{categories.map(c => <option key={c} value={c}/>)}</datalist></Field>
          <Field label="Selling price (UGX)"><input required min="0" step="1" type="number" value={form.selling_price} onChange={e => patch("selling_price", e.target.value)} className={inputClass}/></Field>
          <Field label="Purchase price (UGX)"><input required min="0" step="1" type="number" value={form.cost} onChange={e => patch("cost", e.target.value)} className={inputClass}/></Field>
          <Field label="Unit"><select value={form.unit} onChange={e => patch("unit", e.target.value)} className={inputClass}>{units.map(u => <option key={u}>{u}</option>)}</select></Field>
          <Field label="Minimum stock"><input required min="0" step="1" type="number" value={form.reorder_level} onChange={e => patch("reorder_level", e.target.value)} className={inputClass}/></Field>
          <Field label="Restock quantity"><input required min="1" step="1" type="number" value={form.reorder_quantity} onChange={e => patch("reorder_quantity", e.target.value)} className={inputClass}/></Field>
          {!editing && <Field label={`Opening stock (${form.unit})`}><input min="0" step="1" type="number" value={form.initial_stock} onChange={e => patch("initial_stock", e.target.value)} className={inputClass}/></Field>}
          <Field label="Description" wide><textarea rows={2} value={form.description} onChange={e => patch("description", e.target.value)} className={inputClass}/></Field>
          <Field label="Product image (optional)" wide><div className="flex items-center gap-3"><input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => chooseImage(e.target.files?.[0])}/>{form.image_data && <img src={form.image_data} alt="Product preview" className="h-14 w-14 rounded-xl object-cover"/>}<button type="button" onClick={() => fileRef.current?.click()} className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 hover:border-indigo-400 hover:text-indigo-600"><ImagePlus size={16}/> {form.image_data ? "Replace image" : "Choose image"}</button>{form.image_data && <button type="button" onClick={() => patch("image_data", "")} className="text-xs text-rose-600">Remove</button>}</div><p className="mt-1 text-[11px] text-slate-400">PNG, JPG, or WebP up to 1 MB.</p></Field>
        </div>
        {error && <p className="mx-5 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-100 bg-white px-5 py-4"><button type="button" onClick={() => { setEditing(null); setForm(emptyForm); setIsFormOpen(false); }} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</button><button disabled={saving} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">{saving ? "Saving…" : <><Check size={16}/> {editing ? "Save changes" : "Add product"}</>}</button></div>
      </form>
    </div>}
  </div>;
}

const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100";
function Field({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) { return <label className={`block ${wide ? "sm:col-span-2" : ""}`}><span className="mb-1.5 block text-xs font-semibold text-slate-500">{label}</span>{children}</label>; }
function SmallStat({ label, value }: { label: string; value: string }) { return <div className="rounded-2xl border border-slate-200/80 bg-white p-4"><p className="text-xs font-semibold text-slate-400">{label}</p><p className="mt-2 text-2xl font-bold text-slate-900">{value}</p></div>; }
