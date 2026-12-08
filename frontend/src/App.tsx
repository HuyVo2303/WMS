import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  ArrowLeftRight,
  MapPin,
  FileSpreadsheet,
  AlertTriangle,
  RefreshCw,
  Download,
} from "lucide-react";
import { API_BASE, apiGet, apiPost } from "./api";

type Tab = "overview" | "transactions" | "racks" | "reports";

interface Material {
  id: string;
  material_code: string;
  material_name: string;
  minimum_stock: string | null;
}

interface Location {
  id: string;
  slot_number: number;
  location_code: string;
}

interface Balance {
  id: string;
  material_id: string;
  location_id: string;
  quantity: string;
}

interface Transaction {
  id: string;
  transaction_code: string;
  transaction_type: string;
  transaction_time: string;
  material_id: string;
  from_location_id: string | null;
  to_location_id: string | null;
  quantity: string;
  counterparty: string | null;
  reason: string | null;
}

interface OverviewKPI {
  total_materials: number;
  low_stock_count: number;
  transactions_last_7_days: number;
}

interface AlertItem {
  material_code: string;
  material_name: string;
  unit: string;
  current_stock: number;
  minimum_stock: number;
  shortage: number;
}

interface ReportRow {
  material_code: string;
  material_name: string;
  group: string;
  unit: string;
  opening_stock: number;
  total_in: number;
  total_out: number;
  closing_stock: number;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [materials, setMaterials] = useState<Material[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [overview, setOverview] = useState<OverviewKPI | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [reportRows, setReportRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Transaction Form State
  const [txType, setTxType] = useState("IN");
  const [materialId, setMaterialId] = useState("");
  const [fromLocId, setFromLocId] = useState("");
  const [toLocId, setToLocId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [reason, setReason] = useState("");
  const [txMessage, setTxMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [mats, locs, bals, txs, ov, alts, rep] = await Promise.all([
        apiGet<Material[]>("/setup/materials"),
        apiGet<Location[]>("/setup/locations"),
        apiGet<Balance[]>("/balances"),
        apiGet<Transaction[]>("/transactions?limit=30"),
        apiGet<OverviewKPI>("/reports/overview"),
        apiGet<AlertItem[]>("/reports/alerts"),
        apiGet<ReportRow[]>("/reports/in-out-stock"),
      ]);
      setMaterials(mats);
      setLocations(locs);
      setBalances(bals);
      setTransactions(txs);
      setOverview(ov);
      setAlerts(alts);
      setReportRows(rep);
      if (!materialId && mats.length > 0) setMaterialId(mats[0].id);
      if (!toLocId && locs.length > 0) setToLocId(locs[0].id);
      if (!fromLocId && locs.length > 0) setFromLocId(locs[0].id);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to connect to FastAPI on port 8000.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const matMap = Object.fromEntries(materials.map((m) => [m.id, m]));
  const locMap = Object.fromEntries(locations.map((l) => [l.id, l]));

  const handleTransactionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTxMessage(null);
    const needsFrom = ["OUT", "TRANSFER", "ADJUST_OUT"].includes(txType);
    const needsTo = ["IN", "RETURN", "TRANSFER", "ADJUST_IN"].includes(txType);

    try {
      const created = await apiPost<Transaction>("/transactions", {
        transaction_type: txType,
        material_id: materialId,
        quantity: Number(quantity),
        from_location_id: needsFrom ? fromLocId : null,
        to_location_id: needsTo ? toLocId : null,
        counterparty: counterparty.trim() || null,
        reason: reason.trim() || null,
      });
      setTxMessage({ type: "ok", text: `Saved ${created.transaction_code} successfully!` });
      setQuantity("");
      setCounterparty("");
      setReason("");
      await loadAll();
    } catch (err: unknown) {
      setTxMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Transaction failed",
      });
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-white p-6 flex flex-col gap-6 shrink-0">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Kalotoys WMS</h1>
          <p className="text-xs text-slate-400 mt-1">Raw Material Inventory</p>
        </div>
        <nav className="flex flex-col gap-1.5 text-sm">
          {[
            { id: "overview", label: "Overview & Alerts", icon: LayoutDashboard },
            { id: "transactions", label: "Stock Transactions", icon: ArrowLeftRight },
            { id: "racks", label: "Rack Map (5×6)", icon: MapPin },
            { id: "reports", label: "In–Out–Stock Report", icon: FileSpreadsheet },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id as Tab)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-left cursor-pointer transition ${
                activeTab === id
                  ? "bg-indigo-600 text-white font-medium"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-8 overflow-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold capitalize">{activeTab.replace("-", " ")}</h2>
            <p className="text-sm text-slate-500">PostgreSQL + FastAPI Live Workspace</p>
          </div>
          <button
            onClick={loadAll}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
            {error}
          </div>
        )}

        {/* TAB 1: OVERVIEW & ALERTS */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-sm text-slate-500">Active Materials</p>
                <p className="text-3xl font-bold mt-1">{overview?.total_materials ?? "—"}</p>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-sm text-slate-500">Low-Stock Alerts</p>
                <p className="text-3xl font-bold mt-1 text-amber-600">{overview?.low_stock_count ?? "—"}</p>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-sm text-slate-500">Transactions (Last 7 Days)</p>
                <p className="text-3xl font-bold mt-1 text-indigo-600">
                  {overview?.transactions_last_7_days ?? "—"}
                </p>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" /> Low-Stock Alerts (Cảnh báo tồn kho)
              </div>
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500 uppercase text-xs">
                  <tr>
                    <th className="px-6 py-3">Code</th>
                    <th className="px-6 py-3">Material</th>
                    <th className="px-6 py-3">Current</th>
                    <th className="px-6 py-3">Min Stock</th>
                    <th className="px-6 py-3">Shortage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {alerts.map((a) => (
                    <tr key={a.material_code} className="hover:bg-slate-50">
                      <td className="px-6 py-3 font-mono text-indigo-600 font-medium">{a.material_code}</td>
                      <td className="px-6 py-3">{a.material_name}</td>
                      <td className="px-6 py-3 font-semibold">{a.current_stock} {a.unit}</td>
                      <td className="px-6 py-3 text-slate-500">{a.minimum_stock} {a.unit}</td>
                      <td className="px-6 py-3 text-red-600 font-semibold">-{a.shortage} {a.unit}</td>
                    </tr>
                  ))}
                  {alerts.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-slate-400">
                        All materials are above minimum stock.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: TRANSACTIONS */}
        {activeTab === "transactions" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleTransactionSubmit}
              className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4 h-fit"
            >
              <h3 className="font-semibold text-base">New Stock Movement</h3>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Type</label>
                <select
                  value={txType}
                  onChange={(e) => setTxType(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="IN">IN (Nhập kho)</option>
                  <option value="OUT">OUT (Xuất cho xưởng)</option>
                  <option value="RETURN">RETURN (Trả lại kho)</option>
                  <option value="TRANSFER">TRANSFER (Chuyển vị trí)</option>
                  <option value="ADJUST_IN">ADJUST_IN (Điều chỉnh tăng)</option>
                  <option value="ADJUST_OUT">ADJUST_OUT (Điều chỉnh giảm)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Material</label>
                <select
                  value={materialId}
                  onChange={(e) => setMaterialId(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.material_code} — {m.material_name}
                    </option>
                  ))}
                </select>
              </div>

              {["OUT", "TRANSFER", "ADJUST_OUT"].includes(txType) && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">From Slot</label>
                  <select
                    value={fromLocId}
                    onChange={(e) => setFromLocId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>Slot {l.location_code}</option>
                    ))}
                  </select>
                </div>
              )}

              {["IN", "RETURN", "TRANSFER", "ADJUST_IN"].includes(txType) && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">To Slot</label>
                  <select
                    value={toLocId}
                    onChange={(e) => setToLocId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>Slot {l.location_code}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Quantity</label>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="e.g. 10"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              {["OUT", "RETURN", "IN"].includes(txType) && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Counterparty {["OUT", "RETURN"].includes(txType) ? "(Required)" : "(Optional)"}
                  </label>
                  <input
                    type="text"
                    required={["OUT", "RETURN"].includes(txType)}
                    value={counterparty}
                    onChange={(e) => setCounterparty(e.target.value)}
                    placeholder="Supplier or Workshop Dept"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              )}

              {["ADJUST_IN", "ADJUST_OUT"].includes(txType) && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Reason (Required)</label>
                  <input
                    type="text"
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Stock count variance / damaged"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              )}

              {txMessage && (
                <div
                  className={`p-3 rounded-lg text-xs ${
                    txMessage.type === "ok"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-red-50 text-red-700 border border-red-200"
                  }`}
                >
                  {txMessage.text}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 cursor-pointer"
              >
                Submit Transaction
              </button>
            </form>

            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 font-semibold">Recent Ledger History</div>
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500 uppercase text-xs">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Material</th>
                    <th className="px-4 py-3">Qty</th>
                    <th className="px-4 py-3">Slot(s)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-medium">{t.transaction_code}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-xs font-medium">
                          {t.transaction_type}
                        </span>
                      </td>
                      <td className="px-4 py-3">{matMap[t.material_id]?.material_code ?? "—"}</td>
                      <td className="px-4 py-3 font-semibold">{t.quantity}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {t.from_location_id ? locMap[t.from_location_id]?.location_code : "—"} →{" "}
                        {t.to_location_id ? locMap[t.to_location_id]?.location_code : "—"}
                      </td>
                    </tr>
                  ))}
                  {transactions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        No transactions recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: RACK MAP (5x6) */}
        {activeTab === "racks" && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {locations.map((loc) => {
              const slotBalances = balances.filter((b) => b.location_id === loc.id);
              return (
                <div
                  key={loc.id}
                  className={`p-4 rounded-xl border ${
                    slotBalances.length > 0
                      ? "bg-indigo-50/60 border-indigo-200"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="text-xs font-bold text-slate-500 mb-2">Slot {loc.location_code}</div>
                  {slotBalances.length === 0 ? (
                    <div className="text-xs text-slate-400">Empty</div>
                  ) : (
                    <ul className="space-y-1">
                      {slotBalances.map((b) => (
                        <li key={b.id} className="text-xs flex justify-between gap-1">
                          <span className="font-mono text-indigo-700 truncate">
                            {matMap[b.material_id]?.material_code}
                          </span>
                          <span className="font-bold">{b.quantity}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 4: IN-OUT-STOCK REPORT */}
        {activeTab === "reports" && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-semibold">In–Out–Stock Summary (Last 30 Days)</span>
              <a
                href={`${API_BASE}/reports/in-out-stock/export`}
                className="flex items-center gap-2 px-3.5 py-2 bg-emerald-600 text-white text-xs font-medium rounded-lg hover:bg-emerald-700"
              >
                <Download className="w-4 h-4" /> Export Excel (.xlsx)
              </a>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 uppercase text-xs">
                <tr>
                  <th className="px-6 py-3">Code</th>
                  <th className="px-6 py-3">Material</th>
                  <th className="px-6 py-3">Group</th>
                  <th className="px-6 py-3">Opening</th>
                  <th className="px-6 py-3">In</th>
                  <th className="px-6 py-3">Out</th>
                  <th className="px-6 py-3">Closing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {reportRows.map((r) => (
                  <tr key={r.material_code} className="hover:bg-slate-50">
                    <td className="px-6 py-3 font-mono text-indigo-600 font-medium">{r.material_code}</td>
                    <td className="px-6 py-3">{r.material_name}</td>
                    <td className="px-6 py-3 text-slate-500">{r.group}</td>
                    <td className="px-6 py-3">{r.opening_stock}</td>
                    <td className="px-6 py-3 text-emerald-600 font-medium">+{r.total_in}</td>
                    <td className="px-6 py-3 text-red-600 font-medium">-{r.total_out}</td>
                    <td className="px-6 py-3 font-bold">{r.closing_stock} {r.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}