import { useEffect, useState } from "react";
import {
  BarChart3,
  LayoutGrid,
  Layers,
  Bell,
  ArrowDown,
  ArrowUp,
  Undo2,
  ArrowLeftRight,
  SlidersHorizontal,
  Clock,
  FileSpreadsheet,
  Package,
  FolderTree,
  Scale,
  Grid2X2,
  Search,
  ChevronRight,
  Download,
  RefreshCw,
} from "lucide-react";
import { API_BASE, apiGet } from "./api";
import TransactionPanel, {
  type Balance,
  type Location,
  type Material,
  type Unit,
} from "./components/TransactionPanel";
import CommandPalette from "./components/CommandPalette";

type ScreenId =
  | "dashboard"
  | "tong-quan"
  | "ton-kho"
  | "canh-bao"
  | "nhap-kho"
  | "xuat-kho"
  | "tra-lai"
  | "chuyen-vi-tri"
  | "dieu-chinh"
  | "lich-su"
  | "bao-cao"
  | "vat-lieu"
  | "nhom-vat-lieu"
  | "don-vi-tinh"
  | "vi-tri";

interface Group {
  id: string;
  name: string;
  is_active: boolean;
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

const NAV_GROUPS: { title?: string; items: { id: ScreenId; label: string; icon: typeof Bell }[] }[] = [
  {
    items: [{ id: "dashboard", label: "Dashboard Power BI", icon: BarChart3 }],
  },
  {
    title: "Theo dõi kho",
    items: [
      { id: "tong-quan", label: "Tổng quan", icon: LayoutGrid },
      { id: "ton-kho", label: "Tồn kho", icon: Layers },
      { id: "canh-bao", label: "Cảnh báo tồn kho", icon: Bell },
    ],
  },
  {
    title: "Giao dịch kho",
    items: [
      { id: "nhap-kho", label: "Nhập kho", icon: ArrowDown },
      { id: "xuat-kho", label: "Xuất cho xưởng", icon: ArrowUp },
      { id: "tra-lai", label: "Trả lại kho", icon: Undo2 },
      { id: "chuyen-vi-tri", label: "Chuyển vị trí", icon: ArrowLeftRight },
      { id: "dieu-chinh", label: "Điều chỉnh tồn", icon: SlidersHorizontal },
    ],
  },
  {
    title: "Đối soát và báo cáo",
    items: [
      { id: "lich-su", label: "Lịch sử giao dịch", icon: Clock },
      { id: "bao-cao", label: "Báo cáo nhập–xuất–tồn", icon: FileSpreadsheet },
    ],
  },
  {
    title: "Thiết lập kho",
    items: [
      { id: "vat-lieu", label: "Nguyên vật liệu", icon: Package },
      { id: "nhom-vat-lieu", label: "Nhóm vật liệu", icon: FolderTree },
      { id: "don-vi-tinh", label: "Đơn vị tính", icon: Scale },
      { id: "vi-tri", label: "Vị trí kho", icon: Grid2X2 },
    ],
  },
];

const ALL_SCREENS = NAV_GROUPS.flatMap((g) => g.items.map(({ id, label }) => ({ id, label })));

export default function App() {
  const [screen, setScreen] = useState<ScreenId>("nhap-kho");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [selectedMatForTx, setSelectedMatForTx] = useState<string | undefined>(undefined);

  const [groups, setGroups] = useState<Group[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [overview, setOverview] = useState<OverviewKPI | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [reportRows, setReportRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [grps, uns, mats, locs, bals, txs, ov, alts, rep] = await Promise.all([
        apiGet<Group[]>("/setup/groups"),
        apiGet<Unit[]>("/setup/units"),
        apiGet<Material[]>("/setup/materials"),
        apiGet<Location[]>("/setup/locations"),
        apiGet<Balance[]>("/balances"),
        apiGet<Transaction[]>("/transactions?limit=50"),
        apiGet<OverviewKPI>("/reports/overview"),
        apiGet<AlertItem[]>("/reports/alerts"),
        apiGet<ReportRow[]>("/reports/in-out-stock"),
      ]);
      setGroups(grps);
      setUnits(uns);
      setMaterials(mats);
      setLocations(locs);
      setBalances(bals);
      setTransactions(txs);
      setOverview(ov);
      setAlerts(alts);
      setReportRows(rep);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Không thể kết nối FastAPI (port 8000).");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Global Ctrl + K / Cmd + K listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const matMap = Object.fromEntries(materials.map((m) => [m.id, m]));
  const locMap = Object.fromEntries(locations.map((l) => [l.id, l]));
  const unitMap = Object.fromEntries(units.map((u) => [u.id, u]));
  const groupMap = Object.fromEntries(groups.map((g) => [g.id, g]));

  const stockByMaterial = balances.reduce<Record<string, number>>((acc, b) => {
    acc[b.material_id] = (acc[b.material_id] || 0) + parseFloat(b.quantity);
    return acc;
  }, {});

  const renderSkeleton = () => (
    <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3 animate-pulse">
      <div className="h-4 bg-slate-200 rounded w-3/4" />
      <div className="h-4 bg-slate-200 rounded w-1/2" />
      <div className="h-4 bg-slate-200 rounded w-2/3" />
      <div className="h-4 bg-slate-200 rounded w-5/12" />
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col shrink-0">
        <div className="p-4 border-b border-slate-100">
          <div className="flex items-center gap-3 px-1">
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-amber-400 font-bold flex items-center justify-center text-sm">
              KT
            </div>
            <div>
              <div className="font-bold text-slate-900 leading-tight">Kalotoys</div>
              <div className="text-xs text-slate-500">Quản lý kho</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="mt-4 w-full flex items-center justify-between px-3 py-2 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Search className="w-3.5 h-3.5" /> Tìm nhanh
            </span>
            <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[10px] font-mono">
              Ctrl K
            </kbd>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-5">
          {NAV_GROUPS.map((group, idx) => (
            <div key={idx}>
              {group.title && (
                <h2 className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.title}
                </h2>
              )}
              <ul className="space-y-0.5">
                {group.items.map(({ id, label, icon: Icon }) => {
                  const active = screen === id;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        onClick={() => setScreen(id)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm cursor-pointer transition ${
                          active
                            ? "bg-slate-900 text-white font-medium"
                            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{label}</span>
                        </span>
                        {active && <ChevronRight className="w-3.5 h-3.5 text-amber-400" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-8 overflow-auto">
        <div className="max-w-6xl mx-auto">
          <div className="flex justify-end mb-4">
            <button
              type="button"
              onClick={loadAll}
              className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 text-slate-600 text-xs font-medium rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Làm mới
            </button>
          </div>

          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
              {error}
            </div>
          )}

          {loading && materials.length === 0 ? (
            renderSkeleton()
          ) : (
            <>
              {/* 1. DASHBOARD POWER BI */}
              {screen === "dashboard" && (
                <div className="space-y-6">
                  <div className="border-l-4 border-amber-500 pl-4">
                    <h2 className="text-2xl font-bold">Dashboard Power BI</h2>
                    <p className="text-sm text-slate-500">Báo cáo phân tích tồn kho trực quan.</p>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
                    <BarChart3 className="w-10 h-10 text-slate-400 mx-auto" />
                    <p className="font-semibold text-slate-800">Power BI Report Embed</p>
                    <p className="text-sm text-slate-500 max-w-md mx-auto">
                      Kết nối Power BI Desktop với endpoint{" "}
                      <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs">
                        /api/reports/in-out-stock
                      </code>{" "}
                      và dán iframe nhúng Power BI tại đây sau khi publish.
                    </p>
                  </div>
                </div>
              )}

              {/* 2. TỔNG QUAN */}
              {screen === "tong-quan" && (
                <div className="space-y-6">
                  <div className="border-l-4 border-amber-500 pl-4">
                    <h2 className="text-2xl font-bold">Tổng quan</h2>
                    <p className="text-sm text-slate-500">Tình trạng kho nguyên vật liệu hiện tại.</p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-white p-5 rounded-xl border border-slate-200">
                      <p className="text-sm text-slate-500">Nguyên vật liệu đang dùng</p>
                      <p className="text-3xl font-bold mt-1">{overview?.total_materials ?? 0}</p>
                    </div>
                    <div className="bg-white p-5 rounded-xl border border-slate-200">
                      <p className="text-sm text-slate-500">Cảnh báo tồn thấp</p>
                      <p className="text-3xl font-bold mt-1 text-red-600">{overview?.low_stock_count ?? 0}</p>
                    </div>
                    <div className="bg-white p-5 rounded-xl border border-slate-200">
                      <p className="text-sm text-slate-500">Giao dịch 7 ngày qua</p>
                      <p className="text-3xl font-bold mt-1">{overview?.transactions_last_7_days ?? 0}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. TỒN KHO */}
              {screen === "ton-kho" && (
                <div className="space-y-6">
                  <div className="border-l-4 border-amber-500 pl-4">
                    <h2 className="text-2xl font-bold">Tồn kho</h2>
                    <p className="text-sm text-slate-500">Tổng hợp tồn kho hiện tại theo từng nguyên vật liệu.</p>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                        <tr>
                          <th className="px-6 py-3">Mã</th>
                          <th className="px-6 py-3">Tên nguyên vật liệu</th>
                          <th className="px-6 py-3">Tồn hiện tại</th>
                          <th className="px-6 py-3">Ngưỡng tối thiểu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {materials.map((m) => (
                          <tr key={m.id} className="hover:bg-slate-50">
                            <td className="px-6 py-3 font-mono text-xs font-medium">{m.material_code}</td>
                            <td className="px-6 py-3 font-medium">{m.material_name}</td>
                            <td className="px-6 py-3 font-bold">
                              {stockByMaterial[m.id] || 0} {unitMap[m.unit_id]?.name}
                            </td>
                            <td className="px-6 py-3 text-slate-500">{m.minimum_stock ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 4. CẢNH BÁO TỒN KHO */}
              {screen === "canh-bao" && (
                <div className="space-y-6">
                  <div className="border-l-4 border-amber-500 pl-4">
                    <h2 className="text-2xl font-bold">Cảnh báo tồn kho</h2>
                    <p className="text-sm text-slate-500">Danh sách vật liệu dưới ngưỡng tối thiểu.</p>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                        <tr>
                          <th className="px-6 py-3">Mã</th>
                          <th className="px-6 py-3">Nguyên vật liệu</th>
                          <th className="px-6 py-3">Hiện tại</th>
                          <th className="px-6 py-3">Tối thiểu</th>
                          <th className="px-6 py-3">Thiếu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {alerts.map((a) => (
                          <tr key={a.material_code}>
                            <td className="px-6 py-3 font-mono text-xs">{a.material_code}</td>
                            <td className="px-6 py-3 font-medium">{a.material_name}</td>
                            <td className="px-6 py-3">{a.current_stock} {a.unit}</td>
                            <td className="px-6 py-3 text-slate-500">{a.minimum_stock} {a.unit}</td>
                            <td className="px-6 py-3 text-red-600 font-bold">-{a.shortage} {a.unit}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 5–9. TRANSACTION SCREENS (Reusable TransactionPanel) */}
              {screen === "nhap-kho" && (
                <TransactionPanel groups={groups} operation="IN" materials={materials} units={units} locations={locations} balances={balances} initialMaterialId={selectedMatForTx} onSuccess={loadAll} />
              )}
              {screen === "xuat-kho" && (
                <TransactionPanel groups={groups} operation="OUT" materials={materials} units={units} locations={locations} balances={balances} initialMaterialId={selectedMatForTx} onSuccess={loadAll} />
              )}
              {screen === "tra-lai" && (
                <TransactionPanel groups={groups} operation="RETURN" materials={materials} units={units} locations={locations} balances={balances} initialMaterialId={selectedMatForTx} onSuccess={loadAll} />
              )}
              {screen === "chuyen-vi-tri" && (
                <TransactionPanel groups={groups} operation="TRANSFER" materials={materials} units={units} locations={locations} balances={balances} initialMaterialId={selectedMatForTx} onSuccess={loadAll} />
              )}
              {screen === "dieu-chinh" && (
                <TransactionPanel groups={groups} operation="ADJUST" materials={materials} units={units} locations={locations} balances={balances} initialMaterialId={selectedMatForTx} onSuccess={loadAll} />
              )}

              {/* 10. LỊCH SỬ GIAO DỊCH */}
              {screen === "lich-su" && (
                <div className="space-y-6">
                  <div className="border-l-4 border-amber-500 pl-4">
                    <h2 className="text-2xl font-bold">Lịch sử giao dịch</h2>
                    <p className="text-sm text-slate-500">Sổ cái ghi nhận mọi biến động tồn kho.</p>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                        <tr>
                          <th className="px-5 py-3">Mã phiếu</th>
                          <th className="px-5 py-3">Loại</th>
                          <th className="px-5 py-3">Vật liệu</th>
                          <th className="px-5 py-3">Số lượng</th>
                          <th className="px-5 py-3">Ô kệ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {transactions.map((t) => (
                          <tr key={t.id}>
                            <td className="px-5 py-3 font-mono text-xs">{t.transaction_code}</td>
                            <td className="px-5 py-3 text-xs font-semibold">{t.transaction_type}</td>
                            <td className="px-5 py-3">{matMap[t.material_id]?.material_name ?? "—"}</td>
                            <td className="px-5 py-3 font-bold">{t.quantity}</td>
                            <td className="px-5 py-3 text-xs text-slate-500">
                              {t.from_location_id ? locMap[t.from_location_id]?.location_code : "—"} →{" "}
                              {t.to_location_id ? locMap[t.to_location_id]?.location_code : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 11. BÁO CÁO NHẬP-XUẤT-TỒN */}
              {screen === "bao-cao" && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div className="border-l-4 border-amber-500 pl-4">
                      <h2 className="text-2xl font-bold">Báo cáo nhập–xuất–tồn</h2>
                      <p className="text-sm text-slate-500">Tổng hợp biến động 30 ngày gần nhất.</p>
                    </div>
                    <a
                      href={`${API_BASE}/reports/in-out-stock/export`}
                      className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white text-xs font-medium rounded-lg hover:bg-emerald-700"
                    >
                      <Download className="w-4 h-4" /> Xuất Excel (.xlsx)
                    </a>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                        <tr>
                          <th className="px-5 py-3">Mã</th>
                          <th className="px-5 py-3">Vật liệu</th>
                          <th className="px-5 py-3">Đầu kỳ</th>
                          <th className="px-5 py-3">Nhập</th>
                          <th className="px-5 py-3">Xuất</th>
                          <th className="px-5 py-3">Cuối kỳ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {reportRows.map((r) => (
                          <tr key={r.material_code}>
                            <td className="px-5 py-3 font-mono text-xs">{r.material_code}</td>
                            <td className="px-5 py-3 font-medium">{r.material_name}</td>
                            <td className="px-5 py-3">{r.opening_stock}</td>
                            <td className="px-5 py-3 text-emerald-600">+{r.total_in}</td>
                            <td className="px-5 py-3 text-red-600">-{r.total_out}</td>
                            <td className="px-5 py-3 font-bold">{r.closing_stock} {r.unit}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 12–14. SETUP CATALOGS */}
              {screen === "vat-lieu" && (
                <div className="space-y-4">
                  <div className="border-l-4 border-amber-500 pl-4">
                    <h2 className="text-2xl font-bold">Nguyên vật liệu</h2>
                    <p className="text-sm text-slate-500">Danh mục nguyên vật liệu trong kho.</p>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                        <tr>
                          <th className="px-6 py-3">Mã</th>
                          <th className="px-6 py-3">Tên</th>
                          <th className="px-6 py-3">Nhóm</th>
                          <th className="px-6 py-3">Đơn vị</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {materials.map((m) => (
                          <tr key={m.id}>
                            <td className="px-6 py-3 font-mono text-xs">{m.material_code}</td>
                            <td className="px-6 py-3 font-medium">{m.material_name}</td>
                            <td className="px-6 py-3 text-slate-500">{groupMap[m.group_id]?.name}</td>
                            <td className="px-6 py-3 text-slate-500">{unitMap[m.unit_id]?.name}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {screen === "nhom-vat-lieu" && (
                <div className="space-y-4">
                  <div className="border-l-4 border-amber-500 pl-4">
                    <h2 className="text-2xl font-bold">Nhóm vật liệu</h2>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200">
                    {groups.map((g) => (
                      <div key={g.id} className="px-6 py-3.5 text-sm font-medium">{g.name}</div>
                    ))}
                  </div>
                </div>
              )}

              {screen === "don-vi-tinh" && (
                <div className="space-y-4">
                  <div className="border-l-4 border-amber-500 pl-4">
                    <h2 className="text-2xl font-bold">Đơn vị tính</h2>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200">
                    {units.map((u) => (
                      <div key={u.id} className="px-6 py-3.5 text-sm flex justify-between">
                        <span className="font-medium">{u.name}</span>
                        <span className="text-xs text-slate-500">
                          {u.allow_decimal ? "Cho phép số thập phân" : "Chỉ số nguyên"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 15. VỊ TRÍ KHO (5x6 RACK MAP) */}
              {screen === "vi-tri" && (
                <div className="space-y-6">
                  <div className="border-l-4 border-amber-500 pl-4">
                    <h2 className="text-2xl font-bold">Vị trí kho</h2>
                    <p className="text-sm text-slate-500">Sơ đồ 5 kệ × 6 ô (30 vị trí lưu trữ).</p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                    {locations.map((loc) => {
                      const slotBalances = balances.filter((b) => b.location_id === loc.id);
                      return (
                        <div
                          key={loc.id}
                          className={`p-4 rounded-xl border ${
                            slotBalances.length > 0
                              ? "bg-amber-50/60 border-amber-300"
                              : "bg-white border-slate-200"
                          }`}
                        >
                          <div className="text-xs font-bold text-slate-500 mb-2">Ô {loc.location_code}</div>
                          {slotBalances.length === 0 ? (
                            <div className="text-xs text-slate-400">Trống</div>
                          ) : (
                            <ul className="space-y-1">
                              {slotBalances.map((b) => (
                                <li key={b.id} className="text-xs flex justify-between gap-1">
                                  <span className="font-mono text-slate-800 truncate">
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
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* Ctrl + K Quick Search Dialog */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        screens={ALL_SCREENS}
        materials={materials}
        locations={locations}
        onSelectScreen={(id) => setScreen(id as ScreenId)}
        onSelectMaterial={(matId) => {
          setSelectedMatForTx(matId);
          setScreen("nhap-kho");
        }}
        onSelectLocation={() => setScreen("vi-tri")}
      />
    </div>
  );
}