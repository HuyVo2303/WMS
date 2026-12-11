import {
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Clock,
  Layers,
  LayoutGrid,
} from "lucide-react";
import type { Balance, Location, Material, Unit } from "./TransactionPanel";
import type { Group } from "./QuickAddMaterialModal";

export interface OverviewTransaction {
  id: string;
  transaction_code: string;
  transaction_type: string;
  transaction_time: string;
  material_id: string;
  from_location_id: string | null;
  to_location_id: string | null;
  quantity: string;
}

export interface OverviewAlert {
  material_code: string;
  material_name: string;
  unit: string;
  current_stock: number;
  minimum_stock: number;
  shortage: number;
}

type NavTarget =
  | "dashboard"
  | "bao-cao"
  | "vat-lieu"
  | "vi-tri"
  | "canh-bao"
  | "lich-su"
  | "nhap-kho"
  | "xuat-kho"
  | "ton-kho";

interface Props {
  materials: Material[];
  groups: Group[];
  units: Unit[];
  locations: Location[];
  balances: Balance[];
  transactions: OverviewTransaction[];
  alerts: OverviewAlert[];
  onNavigate: (target: NavTarget) => void;
}

const TX_LABELS: Record<string, string> = {
  IN: "Nhập kho",
  OUT: "Xuất cho xưởng",
  RETURN: "Trả lại kho",
  TRANSFER: "Chuyển vị trí",
  ADJUST_IN: "Điều chỉnh tăng",
  ADJUST_OUT: "Điều chỉnh giảm",
};

const DAY_NAMES = ["CN", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];

function toVnDateKey(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${day}`;
}

function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const time = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  const date = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
  })
    .format(d)
    .replace("/", "-");
  return `${time} ${date}`;
}

function formatQty(val: string | number): string {
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  return num.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
}

export default function OverviewPanel({
  materials,
  groups,
  units,
  locations,
  balances,
  transactions,
  alerts,
  onNavigate,
}: Props) {
  const matMap = Object.fromEntries(materials.map((m) => [m.id, m]));
  const unitMap = Object.fromEntries(units.map((u) => [u.id, u]));

  // 1. Occupied rack slots
  const occupiedLocationIds = new Set(
    balances.filter((b) => Number(b.quantity) > 0).map((b) => b.location_id)
  );
  const usedSlots = occupiedLocationIds.size;
  const totalSlots = locations.length;
  const usedPct = totalSlots > 0 ? Math.round((usedSlots / totalSlots) * 100) : 0;

  // 2. Alert breakdown
  const outOfStockCount = alerts.filter((a) => a.current_stock <= 0).length;
  const lowOnlyCount = Math.max(0, alerts.length - outOfStockCount);

  // 3. Build 7-day series (Vietnam timezone); fall back to latest active week if last 7 days are empty
  const now = new Date();
  const build7Days = (anchor: Date) =>
    Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(anchor);
      d.setDate(anchor.getDate() - (6 - idx));
      const key = toVnDateKey(d);
      const [, mm, dd] = key.split("-");
      const weekday = DAY_NAMES[new Date(`${key}T12:00:00+07:00`).getDay()];
      return {
        key,
        weekday,
        shortDate: `${dd}-${mm}`,
        isToday: key === toVnDateKey(now),
        inCount: 0,
        outCount: 0,
        totalCount: 0,
      };
    });

  const fillDays = (list: ReturnType<typeof build7Days>) => {
    const idxMap = Object.fromEntries(list.map((d, i) => [d.key, i]));
    for (const tx of transactions) {
      const dt = new Date(tx.transaction_time);
      if (Number.isNaN(dt.getTime())) continue;
      const idx = idxMap[toVnDateKey(dt)];
      if (idx === undefined) continue;
      list[idx].totalCount += 1;
      if (tx.transaction_type === "IN") list[idx].inCount += 1;
      if (tx.transaction_type === "OUT") list[idx].outCount += 1;
    }
    return list;
  };

  let days = fillDays(build7Days(now));
  const todayCount = days[6].totalCount;
  const yesterdayCount = days[5].totalCount;
  const dayDelta = todayCount - yesterdayCount;

  let usingLatestWindow = false;
  const hasRecentFlow = days.some((d) => d.inCount > 0 || d.outCount > 0);
  if (!hasRecentFlow && transactions.length > 0) {
    const latestValid = transactions
      .map((t) => new Date(t.transaction_time))
      .filter((d) => !Number.isNaN(d.getTime()))
      .sort((a, b) => b.getTime() - a.getTime())[0];
    if (latestValid) {
      days = fillDays(build7Days(latestValid));
      usingLatestWindow = true;
    }
  }

  const maxFlow = Math.max(
    1,
    ...days.map((d) => Math.max(d.inCount, d.outCount))
  );
  const maxSpark = Math.max(1, ...days.map((d) => d.totalCount));
  const sparkPoints = days
    .map((d, i) => {
      const x = ((i / 6) * 100).toFixed(1);
      const y = (26 - (d.totalCount / maxSpark) * 22).toFixed(1);
      return `${x},${y}`;
    })
    .join(" ");
  const lastSparkY = (26 - (days[6].totalCount / maxSpark) * 22).toFixed(1);

  const recentTxs = transactions.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* HERO BANNER WITH 3D ISOMETRIC SHELF */}
      <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white p-6 md:p-8 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
              Kho nguyên vật liệu
            </p>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
              Tổng quan kho
            </h1>
            <p className="text-sm md:text-base text-slate-300 max-w-xl">
              Đối chiếu số liệu nhập, xuất và tồn kho theo kỳ hoặc theo dõi xu
              hướng trên Power BI.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate("bao-cao")}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition cursor-pointer"
              >
                <BarChart3 className="w-4 h-4" />
                Xem bảng nhập–xuất–tồn
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate("dashboard")}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white font-medium text-sm transition cursor-pointer"
              >
                <LayoutGrid className="w-4 h-4" />
                Xem Dashboard Power BI
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 3D Isometric Warehouse Rack Illustration */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <svg
              className="w-full max-w-[380px] h-auto drop-shadow-2xl"
              viewBox="0 0 448 318"
              fill="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id="warehouse-platform"
                  x1="0"
                  y1="0"
                  x2="1"
                  y2="1"
                >
                  <stop stopColor="#28465e" />
                  <stop offset="1" stopColor="#152a40" />
                </linearGradient>
                <g id="warehouse-shelf">
                  <path
                    d="M0 0 65-36 267 20 202 56Z"
                    fill="#46657a"
                    stroke="#658296"
                  />
                  <path d="M0 0 202 56V64L0 8Z" fill="#354d62" />
                  <path d="M202 56 267 20V28L202 64Z" fill="#22384f" />
                </g>
                <g id="warehouse-carton">
                  <path d="M0 0 49 14 73 1 24-13Z" fill="#f2ce94" />
                  <path d="M0 0 49 14V47L0 33Z" fill="#cc9b5e" />
                  <path d="M49 14 73 1V34L49 47Z" fill="#94683d" />
                  <path
                    d="M15 4 39-9 48-6 24 7V16L15 13Z"
                    fill="#ffe4b0"
                    opacity=".72"
                  />
                  <path
                    d="M7 24 17 27M7 28 14 30"
                    stroke="#735137"
                    strokeWidth="1.4"
                  />
                </g>
              </defs>

              {/* Base Platform */}
              <path
                d="M29 231 180 148 419 214 268 297Z"
                fill="url(#warehouse-platform)"
                stroke="#52748b"
              />
              <path d="M29 231 268 297V305L29 239Z" fill="#233e55" />
              <path d="M268 297 419 214V222L268 305Z" fill="#102337" />
              <path
                d="M43 229 272 292M71 214 300 277M99 198 328 261M127 183 356 246M155 167 384 230M83 246 230 165M130 259 277 178M177 272 324 191M224 285 371 204"
                stroke="#83a1b2"
                opacity=".22"
              />
              <path
                d="M93 215 295 271 372 229 170 173Z"
                fill="#0e2135"
                opacity=".65"
              />

              {/* Back Uprights */}
              <path
                d="M161 46V193M363 102V249"
                stroke="#658296"
                strokeWidth="5"
              />

              {/* Tier 1 (Bottom) */}
              <use href="#warehouse-shelf" x="96" y="213" />
              <g transform="translate(111 180)">
                <g className="transition-transform duration-300 hover:-translate-y-1.5">
                  <use href="#warehouse-carton" />
                </g>
              </g>
              <g transform="translate(219 210)">
                <g className="transition-transform duration-300 hover:-translate-y-1.5">
                  <use href="#warehouse-carton" />
                </g>
              </g>

              {/* Tier 2 (Middle) */}
              <use href="#warehouse-shelf" x="96" y="154" />
              <g transform="translate(130 120)">
                <g className="transition-transform duration-300 hover:-translate-y-1.5">
                  <use href="#warehouse-carton" />
                </g>
              </g>
              <g transform="translate(246 152)">
                <g className="transition-transform duration-300 hover:-translate-y-1.5">
                  <use href="#warehouse-carton" />
                </g>
              </g>

              {/* Tier 3 (Top) */}
              <use href="#warehouse-shelf" x="96" y="95" />
              <g transform="translate(136 61)">
                <g className="transition-transform duration-300 hover:-translate-y-1.5">
                  <use href="#warehouse-carton" />
                </g>
              </g>
              <g transform="translate(215 83)">
                <g className="transition-transform duration-300 hover:-translate-y-1.5">
                  <use href="#warehouse-carton" />
                </g>
              </g>

              {/* Front Uprights & Bracing */}
              <path
                d="M96 89V222M197 117V250M298 145V278"
                stroke="#91afbf"
                strokeWidth="5"
              />
              <path
                d="M298 145 363 109M298 207 363 171M298 266 363 230"
                stroke="#7897ac"
                strokeWidth="3"
              />
              <path
                d="M101 100 114 104M202 128 215 132M101 159 114 163M202 187 215 191M101 218 114 222M202 246 215 250"
                stroke="#e4b577"
                strokeWidth="2.5"
              />
            </svg>
          </div>
        </div>
      </header>

      {/* 4 KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate("vat-lieu")}
          className="text-left bg-white rounded-xl border border-slate-200 p-5 hover:border-slate-300 hover:shadow-sm transition cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">
            Mã nguyên vật liệu
          </span>
          <div className="text-3xl font-bold text-slate-900 mt-2">
            {materials.length}
          </div>
          <p className="text-xs text-slate-500 mt-2">
            {groups.length} nhóm vật liệu
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("vi-tri")}
          className="text-left bg-white rounded-xl border border-slate-200 p-5 hover:border-slate-300 hover:shadow-sm transition cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">
            Ô kệ đang có hàng
          </span>
          <div className="text-3xl font-bold text-slate-900 mt-2">
            {usedSlots}
            <span className="text-base font-normal text-slate-400">
              {" "}
              / {totalSlots}
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-3">
            <div
              className="h-full bg-amber-500 rounded-full transition-all"
              style={{ width: `${usedPct}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            {usedPct}% số ô đang dùng
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("canh-bao")}
          className={`text-left rounded-xl border p-5 hover:shadow-sm transition cursor-pointer ${
            alerts.length > 0
              ? "bg-red-50/60 border-red-200 hover:border-red-300"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <span className="text-xs font-medium text-slate-600">
            Cảnh báo tồn kho
          </span>
          <div
            className={`text-3xl font-bold mt-2 ${
              alerts.length > 0 ? "text-red-600" : "text-emerald-600"
            }`}
          >
            {alerts.length}
          </div>
          <p className="text-xs text-slate-600 mt-2">
            {outOfStockCount} hết hàng · {lowOnlyCount} chạm hoặc dưới ngưỡng
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("lich-su")}
          className="text-left bg-white rounded-xl border border-slate-200 p-5 hover:border-slate-300 hover:shadow-sm transition cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">
            Giao dịch hôm nay
          </span>
          <div className="flex items-center justify-between gap-3 mt-2">
            <span className="text-3xl font-bold text-slate-900">
              {todayCount}
            </span>
            <svg
              className="w-24 h-8 text-amber-500"
              viewBox="0 0 100 30"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <polyline
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                points={sparkPoints}
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx="100"
                cy={lastSparkY}
                r="2.8"
                fill="currentColor"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            <span
              className={
                dayDelta > 0
                  ? "text-emerald-600 font-semibold"
                  : dayDelta < 0
                    ? "text-red-600 font-semibold"
                    : "text-slate-600 font-medium"
              }
            >
              {dayDelta > 0 ? `+${dayDelta}` : dayDelta}
            </span>{" "}
            so với hôm qua
          </p>
        </button>
      </div>

      {/* 7-DAY FLOW CHART + RECENT TRANSACTIONS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 7-Day In/Out Bar Chart */}
        <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <h2 className="font-bold text-slate-900">
              Số lượt nhập kho và xuất cho xưởng 7 ngày gần nhất
            </h2>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                Nhập kho
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                Xuất cho xưởng
              </span>
            </div>
            <div>
            <h2 className="font-bold text-slate-900">
                Số lượt nhập kho và xuất cho xưởng 7 ngày gần nhất
            </h2>
            {usingLatestWindow && (
                <p className="text-xs text-slate-500 mt-0.5">
                Hiển thị 7 ngày gần nhất có dữ liệu ({days[0].shortDate} → {days[6].shortDate})
                </p>
            )}
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 items-center pt-4">
            {days.map((d) => {
              const inPct = Math.round((d.inCount / maxFlow) * 100);
              const outPct = Math.round((d.outCount / maxFlow) * 100);
              return (
                <div
                  key={d.key}
                  className="group relative flex flex-col items-center"
                >
                  {/* Hover Tooltip */}
                  <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition absolute -top-14 z-10 whitespace-nowrap rounded-lg bg-slate-900 text-white text-[11px] px-2.5 py-1.5 shadow-lg">
                    <div className="font-semibold">
                      {d.weekday} {d.shortDate}
                    </div>
                    <div className="text-emerald-300">
                      Nhập: {d.inCount} lượt
                    </div>
                    <div className="text-amber-300">
                      Xuất: {d.outCount} lượt
                    </div>
                  </div>

                  {/* Upper Half (IN) */}
                    <div className="h-24 w-full flex items-end justify-center pb-1 border-b border-slate-200">
                    <div
                        className="w-6 rounded-t bg-emerald-500 transition-all"
                        style={{
                        height:
                            d.inCount > 0
                            ? `${Math.max(10, Math.round((d.inCount / maxFlow) * 84))}px`
                            : "0px",
                        }}
                    />
                    </div>

                    {/* Lower Half (OUT) */}
                    <div className="h-20 w-full flex items-start justify-center pt-1">
                    <div
                        className="w-6 rounded-b bg-amber-500 transition-all"
                        style={{
                        height:
                            d.outCount > 0
                            ? `${Math.max(10, Math.round((d.outCount / maxFlow) * 68))}px`
                            : "0px",
                        }}
                    />
                    </div>

                  {/* Day Label */}
                  <div
                    className={`mt-2 text-center leading-tight ${
                      d.isToday
                        ? "text-slate-900 font-bold"
                        : "text-slate-500"
                    }`}
                  >
                    <div className="text-[11px]">{d.weekday}</div>
                    <div className="text-xs">{d.shortDate}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Recent Transactions */}
        <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-slate-900">Giao dịch gần đây</h2>
            <button
              type="button"
              onClick={() => onNavigate("lich-su")}
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 cursor-pointer"
            >
              Xem tất cả <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTxs.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Chưa có giao dịch nào.
            </p>
          ) : (
            <ol className="divide-y divide-slate-100">
              {recentTxs.map((tx) => {
                const mat = matMap[tx.material_id];
                const unitName = mat ? unitMap[mat.unit_id]?.name ?? "" : "";
                const isUp =
                  tx.transaction_type === "IN" ||
                  tx.transaction_type === "RETURN" ||
                  tx.transaction_type === "ADJUST_IN";
                const isDown =
                  tx.transaction_type === "OUT" ||
                  tx.transaction_type === "ADJUST_OUT";

                return (
                  <li
                    key={tx.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {mat?.material_name ?? "—"}
                      </div>
                      <div className="text-xs text-slate-500">
                        {TX_LABELS[tx.transaction_type] ?? tx.transaction_type}{" "}
                        · {formatTimeShort(tx.transaction_time)}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-md shrink-0 ${
                        isUp
                          ? "bg-emerald-50 text-emerald-700"
                          : isDown
                            ? "bg-amber-50 text-amber-700"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {isUp ? "+" : isDown ? "-" : ""}
                      {formatQty(tx.quantity)} {unitName}
                      {isUp ? (
                        <ArrowUp className="w-3 h-3" />
                      ) : isDown ? (
                        <ArrowDown className="w-3 h-3" />
                      ) : (
                        <ArrowLeftRight className="w-3 h-3" />
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      {/* QUICK ACCESS SHORTCUTS */}
      <nav className="space-y-3" aria-label="Truy cập nhanh">
        <h2 className="text-sm font-bold text-slate-900">Truy cập nhanh</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            {
              id: "nhap-kho" as const,
              title: "Nhập kho",
              desc: "Ghi nhận nguyên vật liệu mới đưa vào kho.",
              icon: ArrowDown,
            },
            {
              id: "xuat-kho" as const,
              title: "Xuất cho xưởng",
              desc: "Ghi nhận nguyên vật liệu đã giao cho xưởng.",
              icon: ArrowUp,
            },
            {
              id: "ton-kho" as const,
              title: "Tồn kho",
              desc: "Xem số lượng hiện có theo nhóm vật liệu và ô kệ.",
              icon: Layers,
            },
            {
              id: "lich-su" as const,
              title: "Lịch sử giao dịch",
              desc: "Tra lại các giao dịch đã ghi nhận trong kho.",
              icon: Clock,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="group text-left bg-white rounded-xl border border-slate-200 p-4 hover:border-amber-400 hover:shadow-sm transition flex items-start gap-3 cursor-pointer"
              >
                <span className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-amber-100 text-slate-700 group-hover:text-amber-700 flex items-center justify-center shrink-0 transition">
                  <Icon className="w-4 h-4" />
                </span>
                <span className="flex-1 min-w-0">
                  <strong className="block text-sm font-semibold text-slate-900">
                    {item.title}
                  </strong>
                  <small className="block text-xs text-slate-500 mt-0.5 leading-snug">
                    {item.desc}
                  </small>
                </span>
                <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-amber-600 shrink-0 mt-1 transition" />
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}