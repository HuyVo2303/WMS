import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { apiPost } from "../api";
import QuickAddMaterialModal, { type Group } from "./QuickAddMaterialModal";

export interface Material {
  id: string;
  material_code: string;
  material_name: string;
  group_id: string;
  unit_id: string;
  minimum_stock: string | null;
  is_active?: boolean;
}

export interface Unit {
  id: string;
  name: string;
  allow_decimal: boolean;
}

export interface Location {
  id: string;
  slot_number: number;
  location_code: string;
}

export interface Balance {
  id: string;
  material_id: string;
  location_id: string;
  quantity: string;
}

export type OperationMode = "IN" | "OUT" | "RETURN" | "TRANSFER" | "ADJUST";

interface Props {
  groups: Group[];
  operation: OperationMode;
  materials: Material[];
  units: Unit[];
  locations: Location[];
  balances: Balance[];
  initialMaterialId?: string;
  onSuccess: () => Promise<void>;
}

const TX_CONFIG: Record<string, { title: string; subtitle: string; sign: 1 | -1 | 0 }> = {
  IN: { title: "Nhập kho", subtitle: "Ghi nhận nguyên vật liệu mới đưa vào kho.", sign: 1 },
  OUT: { title: "Xuất cho xưởng", subtitle: "Ghi nhận nguyên vật liệu xuất cho xưởng sản xuất.", sign: -1 },
  RETURN: { title: "Trả lại kho", subtitle: "Ghi nhận nguyên vật liệu dư trả lại từ xưởng.", sign: 1 },
  TRANSFER: { title: "Chuyển vị trí", subtitle: "Di chuyển nguyên vật liệu giữa hai ô kệ.", sign: 0 },
  ADJUST_IN: { title: "Điều chỉnh tồn", subtitle: "Điều chỉnh tăng tồn kho sau kiểm kê.", sign: 1 },
  ADJUST_OUT: { title: "Điều chỉnh tồn", subtitle: "Điều chỉnh giảm do hư hỏng hoặc hao hụt.", sign: -1 },
};

export default function TransactionPanel({
  groups,
  operation,
  materials,
  units,
  locations,
  balances,
  initialMaterialId,
  onSuccess,
}: Props) {
  const [adjustDir, setAdjustDir] = useState<"ADJUST_IN" | "ADJUST_OUT">("ADJUST_IN");
  const [materialId, setMaterialId] = useState(initialMaterialId || materials[0]?.id || "");
  const [fromLocId, setFromLocId] = useState("");
  const [toLocId, setToLocId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  useEffect(() => {
    if (initialMaterialId) setMaterialId(initialMaterialId);
  }, [initialMaterialId]);

  useEffect(() => {
    setFeedback(null);
  }, [operation]);

  const txType = operation === "ADJUST" ? adjustDir : operation;
  const selectedMat = materials.find((m) => m.id === materialId) || materials[0];
  const unit = units.find((u) => u.id === selectedMat?.unit_id);
  const unitName = unit?.name || "";

  const currentTotal = selectedMat
    ? balances
        .filter((b) => b.material_id === selectedMat.id)
        .reduce((sum, b) => sum + parseFloat(b.quantity), 0)
    : 0;

  const qtyNum = parseFloat(quantity) || 0;
  const cfg = TX_CONFIG[txType];
  const projectedTotal = Math.max(0, currentTotal + cfg.sign * qtyNum);
  const minStock = selectedMat?.minimum_stock ? parseFloat(selectedMat.minimum_stock) : null;
  const isLowAfterSave = minStock !== null && projectedTotal < minStock;

  const barMax = Math.max(projectedTotal, minStock ? minStock * 2.5 : 10, 1);
  const fillPct = Math.min(100, (projectedTotal / barMax) * 100);
  const tickPct = minStock !== null ? Math.min(100, (minStock / barMax) * 100) : null;

  const fmt = (n: number) =>
    n.toLocaleString("vi-VN", { maximumFractionDigits: unit?.allow_decimal ? 3 : 0 });

  const needsFrom = ["OUT", "TRANSFER", "ADJUST_OUT"].includes(txType);
  const needsTo = ["IN", "RETURN", "TRANSFER", "ADJUST_IN"].includes(txType);
  const needsCounterparty = ["OUT", "RETURN"].includes(txType);
  const needsReason = ["ADJUST_IN", "ADJUST_OUT"].includes(txType);

  const handleClear = () => {
    setFromLocId("");
    setToLocId("");
    setQuantity("");
    setCounterparty("");
    setReason("");
    setNotes("");
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMat) return;
    setFeedback(null);
    setSubmitting(true);

    try {
      const created = await apiPost<{ transaction_code: string }>("/transactions", {
        transaction_type: txType,
        material_id: selectedMat.id,
        quantity: Number(quantity),
        from_location_id: needsFrom ? fromLocId : null,
        to_location_id: needsTo ? toLocId : null,
        counterparty: counterparty.trim() || null,
        reason: reason.trim() || null,
        notes: notes.trim() || null,
      });
      setFeedback({ type: "ok", text: `Đã lưu giao dịch ${created.transaction_code} thành công!` });
      setQuantity("");
      setNotes("");
      await onSuccess();
    } catch (err: unknown) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể lưu giao dịch.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="border-l-4 border-amber-500 pl-4">
          <h2 className="text-2xl font-bold text-slate-900">{cfg.title}</h2>
          <p className="text-sm text-slate-500 mt-0.5">{cfg.subtitle}</p>
        </div>

        {operation === "ADJUST" && (
          <div className="flex gap-1.5 bg-slate-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setAdjustDir("ADJUST_IN")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                adjustDir === "ADJUST_IN" ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              Điều chỉnh tăng (+)
            </button>
            <button
              type="button"
              onClick={() => setAdjustDir("ADJUST_OUT")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                adjustDir === "ADJUST_OUT" ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              Điều chỉnh giảm (-)
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="font-semibold text-slate-900">Thông tin giao dịch</h3>
            <p className="text-xs text-slate-500 mt-0.5">Các ô có dấu * là bắt buộc.</p>
          </div>

          <div className="p-6 space-y-5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-semibold text-slate-800">
                  Nguyên vật liệu *
                </label>
                {operation === "IN" && (
                  <button
                    type="button"
                    onClick={() => setQuickAddOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm vật liệu mới
                  </button>
                )}
              </div>
              <select
                value={selectedMat?.id || ""}
                onChange={(e) => setMaterialId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.material_name}
                  </option>
                ))}
              </select>
              {selectedMat && (
                <p className="text-xs text-slate-500 font-mono mt-1.5">{selectedMat.material_code}</p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {needsFrom && (
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    {txType === "TRANSFER" ? "Từ ô kệ *" : "Ô kệ *"}
                  </label>
                  <select
                    value={fromLocId}
                    onChange={(e) => setFromLocId(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="">Gõ hoặc chọn mã ô, ví dụ 2-3</option>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        Ô {l.location_code}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {needsTo && (
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    {txType === "TRANSFER" ? "Đến ô kệ *" : "Ô kệ *"}
                  </label>
                  <select
                    value={toLocId}
                    onChange={(e) => setToLocId(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="">Gõ hoặc chọn mã ô, ví dụ 2-3</option>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        Ô {l.location_code}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Số lượng *
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    type="number"
                    step={unit?.allow_decimal ? "any" : "1"}
                    min={unit?.allow_decimal ? "0.001" : "1"}
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="0"
                    className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                  <span className="text-sm text-slate-600 font-medium shrink-0">{unitName}</span>
                </div>
              </div>
            </div>

            {needsCounterparty && (
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Người nhận / Bộ phận *
                </label>
                <input
                  type="text"
                  required
                  value={counterparty}
                  onChange={(e) => setCounterparty(e.target.value)}
                  placeholder="Ví dụ: Xưởng cắt CNC / Tổ lắp ráp"
                  className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            )}

            {needsReason && (
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Lý do điều chỉnh *
                </label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ví dụ: Kiểm kê cuối tháng / Vật liệu hư hỏng"
                  className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Ghi chú (không bắt buộc)
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Thêm thông tin cần lưu cùng giao dịch"
                className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            {feedback && (
              <div
                className={`p-3 rounded-lg text-sm ${
                  feedback.type === "ok"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-red-50 text-red-700 border border-red-200"
                }`}
              >
                {feedback.text}
              </div>
            )}
          </div>

          <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-200 flex items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Đang lưu..." : "Lưu giao dịch"}
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="px-4 py-2.5 bg-white border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Xóa nội dung đã nhập
            </button>
          </div>
        </form>

        {/* Live Stock Preview Card */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="font-semibold text-slate-900">Tồn kho sau khi lưu</h3>
            <p className="text-xs text-slate-500 mt-0.5">Kiểm tra số lượng trước khi ghi giao dịch.</p>
          </div>

          {selectedMat ? (
            <div className="p-6 space-y-5">
              <div>
                <div className="font-bold text-slate-900">{selectedMat.material_name}</div>
                <div className="text-xs text-slate-500 font-mono mt-0.5">
                  {selectedMat.material_code}
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center gap-4">
                <div>
                  <div className="text-xs text-slate-500">Hiện tại</div>
                  <div className="text-lg font-bold text-slate-700 mt-0.5">
                    {fmt(currentTotal)}{" "}
                    <span className="text-xs font-normal text-slate-500">{unitName}</span>
                  </div>
                </div>
                <span className="text-slate-400 text-lg">→</span>
                <div>
                  <div className="text-xs text-slate-500">Sau khi lưu</div>
                  <div
                    className={`text-xl font-bold mt-0.5 ${
                      isLowAfterSave ? "text-red-700" : "text-slate-900"
                    }`}
                  >
                    {fmt(projectedTotal)}{" "}
                    <span className="text-xs font-normal text-slate-500">{unitName}</span>
                  </div>
                </div>
              </div>

              <div>
                <div className="relative h-2 bg-slate-200 rounded-full overflow-visible">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      isLowAfterSave ? "bg-red-700" : "bg-slate-800"
                    }`}
                    style={{ width: `${fillPct}%` }}
                  />
                  {tickPct !== null && (
                    <div
                      className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3.5 bg-slate-700"
                      style={{ left: `${tickPct}%` }}
                    />
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  {minStock !== null
                    ? `Ngưỡng tối thiểu ${fmt(minStock)} ${unitName}`
                    : "Chưa thiết lập ngưỡng tối thiểu"}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-sm">
                <span className="text-slate-600">Tổng tồn hiện tại</span>
                <span className="font-bold text-slate-900">
                  {fmt(currentTotal)} {unitName}
                </span>
              </div>
            </div>
          ) : (
            <div className="p-6 text-sm text-slate-400">Chưa có nguyên vật liệu.</div>
          )}
        </div>
      </div>

      <QuickAddMaterialModal
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        groups={groups}
        units={units}
        onCreated={async (newMat) => {
          await onSuccess();
          setMaterialId(newMat.id);
          setFeedback({
            type: "ok",
            text: `Đã thêm mới ${newMat.material_code} — ${newMat.material_name}.`,
          });
        }}
      />
    </div>
  );
}