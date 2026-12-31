const API_BASE = (import.meta.env.VITE_API_BASE || "http://localhost:8000").replace(/\/$/, "");

export function getUserRole() {
  const token = getToken();
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload.role;
  } catch {
    return null;
  }
}

export function getUserDetails() {
  const token = getToken();
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return {
      email: payload.sub,
      role: payload.role,
      name: payload.name || "User",
    };
  } catch {
    return null;
  }
}

export function getToken() {
  return localStorage.getItem("token");
}

function getHeaders() {
  const token = getToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

// --- INTERFACES ---

export interface Product {
  id: number;
  business_id: number;
  supplier_id: number | null;
  name: string;
  sku: string;
  barcode: string | null;
  category: string | null;
  unit: string;
  image_data: string | null;
  description: string | null;
  selling_price: string;
  cost: string;
  reorder_level: number;
  reorder_quantity: number;
  stock_quantity: number;
  archived_at: string | null;
}

export interface DashboardStats {
  total_active_products: number;
  low_stock_count: number;
  low_stock_products: { id: number; name: string; sku: string; stock_quantity: number; reorder_level: number; unit: string }[];
  sales_today_count: number;
  revenue_today: string;
  cogs_today: string;
  gross_profit_today: string;
  inventory_value: string;
  supplier_balance_due: string;
  best_products: { product_name: string; quantity_sold: number }[];
  recent_sales: SaleRecord[];
  slow_moving_name: string;
  slow_mover_count: number;
}

export interface Supplier {
  id: number;
  name: string;
  contact_email: string | null;
  phone: string | null;
  lead_time_days: number;
}

export interface PurchaseOrder {
  id: number; supplier_id: number; supplier_name: string; status: "ordered" | "partial" | "received";
  note: string | null; ordered_at: string; total: string; paid: string; balance_due: string;
  items: { id: number; product_id: number; product_name: string; unit: string; quantity_ordered: number; quantity_received: number; unit_cost: string; line_total: string }[];
  payments: { id: number; amount: string; method: string; reference: string | null; occurred_at: string }[];
}

export async function getPurchaseOrders(): Promise<PurchaseOrder[]> {
  const response = await fetch(`${API_BASE}/purchase-orders`, { headers: getHeaders() });
  if (!response.ok) throw new Error("Failed to fetch purchase orders");
  return response.json();
}

export async function createPurchaseOrder(data: { supplier_id: number; items: { product_id: number; quantity: number; unit_cost: number }[]; note?: string }): Promise<PurchaseOrder> {
  const response = await fetch(`${API_BASE}/purchase-orders`, { method: "POST", headers: getHeaders(), body: JSON.stringify(data) });
  if (!response.ok) { const err = await response.json(); throw new Error(err.detail || "Failed to create purchase order"); }
  return response.json();
}

export async function receivePurchaseOrder(orderId: number, items: { item_id: number; quantity: number }[]): Promise<PurchaseOrder> {
  const response = await fetch(`${API_BASE}/purchase-orders/${orderId}/receive`, { method: "POST", headers: getHeaders(), body: JSON.stringify({ items }) });
  if (!response.ok) { const err = await response.json(); throw new Error(err.detail || "Failed to receive order"); }
  return response.json();
}

export async function payPurchaseOrder(orderId: number, amount: number, method: string, reference?: string): Promise<PurchaseOrder> {
  const response = await fetch(`${API_BASE}/purchase-orders/${orderId}/payments`, { method: "POST", headers: getHeaders(), body: JSON.stringify({ amount, method, reference }) });
  if (!response.ok) { const err = await response.json(); throw new Error(err.detail || "Failed to record supplier payment"); }
  return response.json();
}

export interface AuditLog {
  id: number;
  date: string;
  user_email: string;
  product_name: string;
  movement_type: string;
  quantity_change: number;
  note: string | null;
}

export interface RestockItem {
  product_name: string;
  sku: string;
  current_stock: number;
  reorder_quantity: number;
  unit_cost: string;
  total_cost: string;
  supplier_name: string;
  supplier_email: string | null;
  supplier_phone: string | null;
}

export interface ProductBatch {
  id: number;
  quantity_remaining: number;
  expiry_date: string | null;
  is_expiring_soon: boolean;
}

export interface ReportsSummary {
  sales_count: number;
  total_revenue: string;
  total_cogs: string;
  gross_profit: string;
}

// --- AUTHENTICATION ---

export async function login(username: string, password: string): Promise<string> {
  const formData = new URLSearchParams();
  formData.append("username", username);
  formData.append("password", password);

  const response = await fetch(`${API_BASE}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: formData,
  });

  if (!response.ok) throw new Error("Invalid email or password");
  
  const data = await response.json();
  localStorage.setItem("token", data.access_token);
  return data.access_token;
}

// --- PRODUCTS ---

export async function getProducts(includeArchived = false): Promise<Product[]> {
  const response = await fetch(`${API_BASE}/products${includeArchived ? "?include_archived=true" : ""}`, { headers: getHeaders() });
  if (!response.ok) throw new Error("Failed to fetch products");
  return response.json();
}

export async function updateProduct(productId: number, changes: Partial<Omit<Product, "id" | "business_id" | "stock_quantity" | "archived_at">> & { active?: boolean }): Promise<Product> {
  const response = await fetch(`${API_BASE}/products/${productId}`, {
    method: "PATCH",
    headers: getHeaders(),
    body: JSON.stringify(changes),
  });
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.detail || "Failed to update product");
  }
  return response.json();
}

export interface ProductImportResult {
  imported: number;
  failed: number;
  errors: { line: number; detail: string }[];
}

export interface SaleRecord {
  sale_id: number;
  occurred_at: string;
  status: "completed" | "partially_returned" | "returned" | "cancelled";
  subtotal: string;
  discount_amount: string;
  total: string;
  total_after_returns: string;
  amount_paid: string;
  balance_due: string;
  payment_status: "paid" | "partial" | "unpaid" | "refunded" | "refund_due" | "cancelled";
  items: { sale_item_id: number; product_id: number; product_name: string; quantity: number; quantity_returned: number; unit: string; unit_price: string; line_total: string }[];
  payments: { id: number; kind: string; method: string; amount: string; reference: string | null; occurred_at: string }[];
}

export async function createSale(data: { items: { product_id: number; quantity: number }[]; discount_amount: number; amount_paid: number; payment_method: string; payment_reference?: string }): Promise<SaleRecord> {
  const response = await fetch(`${API_BASE}/sales`, { method: "POST", headers: getHeaders(), body: JSON.stringify(data) });
  if (!response.ok) { const err = await response.json(); throw new Error(err.detail || "Could not complete sale"); }
  return response.json();
}

export async function getSales(): Promise<SaleRecord[]> {
  const response = await fetch(`${API_BASE}/sales?limit=100`, { headers: getHeaders() });
  if (!response.ok) throw new Error("Could not load sales");
  return response.json();
}

export async function addSalePayment(saleId: number, amount: number, method: string, reference?: string): Promise<SaleRecord> {
  const response = await fetch(`${API_BASE}/sales/${saleId}/payments`, { method: "POST", headers: getHeaders(), body: JSON.stringify({ amount, method, reference }) });
  if (!response.ok) { const err = await response.json(); throw new Error(err.detail || "Could not record payment"); }
  return response.json();
}

export async function returnSale(saleId: number, items: { sale_item_id: number; quantity: number }[], reason: string, refundMethod: string): Promise<SaleRecord> {
  const response = await fetch(`${API_BASE}/sales/${saleId}/returns`, { method: "POST", headers: getHeaders(), body: JSON.stringify({ items, reason, refund_method: refundMethod }) });
  if (!response.ok) { const err = await response.json(); throw new Error(err.detail || "Could not process return"); }
  return response.json();
}

export async function cancelSale(saleId: number, reason: string, refundMethod: string): Promise<SaleRecord> {
  const response = await fetch(`${API_BASE}/sales/${saleId}/cancel`, { method: "POST", headers: getHeaders(), body: JSON.stringify({ reason, refund_method: refundMethod }) });
  if (!response.ok) { const err = await response.json(); throw new Error(err.detail || "Could not cancel sale"); }
  return response.json();
}

export async function importProductsCSV(file: File): Promise<ProductImportResult> {
  const response = await fetch(`${API_BASE}/products/import`, {
    method: "POST",
    headers: { ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}), "Content-Type": "text/csv" },
    body: await file.text(),
  });
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.detail || "Failed to import products");
  }
  return response.json();
}

export async function createProduct(product: any): Promise<Product> {
  const response = await fetch(`${API_BASE}/products`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(product),
  });
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.detail || "Failed to create product");
  }
  return response.json();
}

export async function deleteProduct(productId: number): Promise<void> {
  const response = await fetch(`${API_BASE}/products/${productId}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.detail || "Failed to delete product");
  }
}

export async function receiveStock(productId: number, quantity: number, expiryDate?: string): Promise<Product> {
  const response = await fetch(`${API_BASE}/products/${productId}/receive`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ 
      quantity, 
      note: "UI restock", 
      expiry_date: expiryDate || null 
    }),
  });
  if (!response.ok) throw new Error("Failed to receive stock");
  return response.json();
}

export async function adjustStock(productId: number, newQuantity: number, note: string): Promise<Product> {
  const response = await fetch(`${API_BASE}/products/${productId}/adjust`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ new_quantity: newQuantity, note }),
  });
  if (!response.ok) throw new Error("Failed to adjust stock");
  return response.json();
}

export async function sellProduct(productId: number, quantity: number): Promise<void> {
  const response = await fetch(`${API_BASE}/sales`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ items: [{ product_id: productId, quantity }] }),
  });
  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.detail || "Failed to sell");
  }
}

export async function getProductBatches(productId: number): Promise<ProductBatch[]> {
  const response = await fetch(`${API_BASE}/products/${productId}/batches`, { headers: getHeaders() });
  if (!response.ok) throw new Error("Failed to fetch batches");
  return response.json();
}

// --- DASHBOARD & REPORTS ---

export async function getDashboardStats(): Promise<DashboardStats> {
  const response = await fetch(`${API_BASE}/dashboard`, { headers: getHeaders() });
  if (!response.ok) throw new Error("Failed to fetch stats");
  return response.json();
}

export async function getReportsSummary(startDate?: string, endDate?: string): Promise<ReportsSummary> {
  const params = new URLSearchParams();
  if (startDate) params.append("start_date", startDate);
  if (endDate) params.append("end_date", endDate);
  
  const response = await fetch(`${API_BASE}/reports/summary?${params.toString()}`, { headers: getHeaders() });
  if (!response.ok) throw new Error("Failed to fetch reports");
  return response.json();
}

export async function downloadSalesCSV(startDate?: string, endDate?: string): Promise<void> {
  const params = new URLSearchParams();
  if (startDate) params.append("start_date", startDate);
  if (endDate) params.append("end_date", endDate);
  
  const response = await fetch(`${API_BASE}/sales/export?${params.toString()}`, {
    headers: getHeaders(),
  });
  
  if (!response.ok) throw new Error("Failed to export");
  
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "stockledger_sales.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

// --- SUPPLIERS & RESTOCK ---

export async function getSuppliers(): Promise<Supplier[]> {
  const response = await fetch(`${API_BASE}/suppliers`, { headers: getHeaders() });
  if (!response.ok) throw new Error("Failed to fetch suppliers");
  return response.json();
}

export async function createSupplier(data: Omit<Supplier, "id">): Promise<Supplier> {
  const response = await fetch(`${API_BASE}/suppliers`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to create supplier");
  return response.json();
}

export async function deleteSupplier(supplierId: number): Promise<void> {
  const response = await fetch(`${API_BASE}/suppliers/${supplierId}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error("Failed to delete supplier");
}

export async function getRestockReport(): Promise<RestockItem[]> {
  const response = await fetch(`${API_BASE}/restock-report`, { headers: getHeaders() });
  if (!response.ok) throw new Error("Failed to fetch restock report");
  return response.json();
}

// --- AUDIT LOGS ---

export async function getAuditLogs(): Promise<AuditLog[]> {
  const response = await fetch(`${API_BASE}/audit-logs`, { headers: getHeaders() });
  if (!response.ok) throw new Error("Failed to fetch audit logs");
  return response.json();
}
