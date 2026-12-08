import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { API_BASE, apiGet } from "../api";

interface ReportRow {
  material_code: string;
  material_name: string;
  group: string;
  unit: string;
  opening_stock: number;
  total_in: number;
  total_out: number;
  other_change: number;
  closing_stock: number;
}

function formatDateInput(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export default function ReportPanel() {
  const today = new Date();
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(today.getDate() - 30);

  const [startDate, setStartDate] = useState(formatDateInput(thirtyDaysAgo));
  const [endDate, setEndDate] = useState(formatDateInput(today));
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const fetchReport = async () => {
      if (startDate > endDate) {
        setError("Ngày bắt đầu không được lớn hơn ngày kết thúc.");
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ start_date: startDate, end_date: endDate });
        const data = await apiGet<ReportRow[]>(`/reports/in-out-stock?${params.toString()}`);
        if (active) setRows(data);
      } catch (e: unknown) {
        if (active) setError(e instanceof Error ? e.message : "Không thể tải báo cáo.");
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchReport();
    return () => {
      active = false;
    };
  }, [startDate, endDate]);

  const fmt = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
  const exportUrl = `${API_BASE}/reports/in-out-stock/export?start_date=${startDate}&end_date=${endDate}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="border-l-4 border-amber-500 pl-4">
          <h2 className="text-2xl font-bold text-slate-900">Báo cáo nhập–xuất–tồn</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Đối chiếu biến động và tồn cuối kỳ theo nguyên vật liệu.
          </p>
        </div>

        <a
          href={exportUrl}
          className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white text-xs font-medium rounded-lg hover:bg-emerald-700"
        >
          <Download className="w-4 h-4" /> Xuất Excel (.xlsx)
        </a>
      </div>

      {/* Kỳ báo cáo Date Range Card */}
      <div className="inline-flex flex-wrap items-center gap-6 bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-sm">
        <div>
          <div className="text-sm font-semibold text-slate-900">Kỳ báo cáo</div>
          <div className="text-xs text-slate-500 mt-0.5">Giờ Việt Nam (UTC+7)</div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="w-44">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-800">Từ ngày</label>
              <span className="text-[11px] text-slate-400">00:00</span>
            </div>
            <input
              type="date"
              value={startDate}
              max={endDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div className="w-44">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-800">Đến ngày</label>
              <span className="text-[11px] text-slate-400">23:59</span>
            </div>
            <input
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg text-sm bg-red-50 text-red-700 border border-red-200">
          {error}
        </div>
      )}

      {/* Report Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 text-slate-600 text-xs font-semibold border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5">Nguyên vật liệu</th>
                <th className="px-5 py-3.5">Đơn vị</th>
                <th className="px-5 py-3.5">Tồn đầu kỳ</th>
                <th className="px-5 py-3.5">Nhập trong kỳ</th>
                <th className="px-5 py-3.5">Xuất trong kỳ</th>
                <th className="px-5 py-3.5">Biến động khác</th>
                <th className="px-5 py-3.5">Tồn cuối kỳ</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-slate-200 ${loading ? "opacity-50" : ""}`}>
              {rows.map((r) => (
                <tr key={r.material_code} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <div className="font-semibold text-slate-900">{r.material_name}</div>
                    <div className="text-xs font-mono text-slate-500 mt-0.5">{r.material_code}</div>
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{r.unit}</td>
                  <td className="px-5 py-3.5 text-slate-700">{fmt(r.opening_stock)}</td>

                  {/* Nhập trong kỳ */}
                  <td className="px-5 py-3.5">
                    {r.total_in > 0 ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700">
                        +{fmt(r.total_in)} ↑
                      </span>
                    ) : (
                      <span className="text-slate-500">0</span>
                    )}
                  </td>

                  {/* Xuất trong kỳ */}
                  <td className="px-5 py-3.5">
                    {r.total_out > 0 ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800">
                        −{fmt(r.total_out)} ↓
                      </span>
                    ) : (
                      <span className="text-slate-500">0</span>
                    )}
                  </td>

                  {/* Biến động khác (Trả lại + Điều chỉnh) */}
                  <td className="px-5 py-3.5">
                    {r.other_change > 0 ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700">
                        +{fmt(r.other_change)} ↑
                      </span>
                    ) : r.other_change < 0 ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800">
                        −{fmt(Math.abs(r.other_change))} ↓
                      </span>
                    ) : (
                      <span className="text-slate-500">0</span>
                    )}
                  </td>

                  {/* Tồn cuối kỳ */}
                  <td className="px-5 py-3.5 font-bold text-slate-900">{fmt(r.closing_stock)}</td>
                </tr>
              ))}

              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-400">
                    Chưa có dữ liệu báo cáo trong khoảng thời gian này.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}