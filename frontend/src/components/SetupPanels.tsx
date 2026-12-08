import { useState } from "react";
import { Plus, Trash2, Pencil, Check, X } from "lucide-react";
import { apiDelete, apiPatch, apiPost } from "../api";
import type { Balance, Location, Material, Unit } from "./TransactionPanel";
import QuickAddMaterialModal, { type Group } from "./QuickAddMaterialModal";

interface Props {
  screen: "vat-lieu" | "nhom-vat-lieu" | "don-vi-tinh" | "vi-tri";
  materials: Material[];
  groups: Group[];
  units: Unit[];
  locations: Location[];
  balances: Balance[];
  onRefresh: () => Promise<void>;
}

export default function SetupPanels({
  screen,
  materials,
  groups,
  units,
  locations,
  balances,
  onRefresh,
}: Props) {
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [addMatOpen, setAddMatOpen] = useState(false);

  // Group form state
  const [newGroup, setNewGroup] = useState("");
  const [editGroupId, setEditGroupId] = useState<string | null>(null);
  const [editGroupName, setEditGroupName] = useState("");

  // Unit form state
  const [newUnit, setNewUnit] = useState("");
  const [newUnitDecimal, setNewUnitDecimal] = useState(false);

  // Material inline min-stock edit state
  const [editMatId, setEditMatId] = useState<string | null>(null);
  const [editMatMin, setEditMatMin] = useState("");

  // Rack form state
  const [rackNum, setRackNum] = useState("6");
  const [slotCount, setSlotCount] = useState("6");

  const matMap = Object.fromEntries(materials.map((m) => [m.id, m]));
  const unitMap = Object.fromEntries(units.map((u) => [u.id, u]));
  const groupMap = Object.fromEntries(groups.map((g) => [g.id, g]));

  const runAction = async (fn: () => Promise<void>, okText: string) => {
    setMsg(null);
    try {
      await fn();
      await onRefresh();
      setMsg({ type: "ok", text: okText });
    } catch (e: unknown) {
      setMsg({ type: "err", text: e instanceof Error ? e.message : "Thao tác thất bại." });
    }
  };

  return (
    <div className="space-y-5">
      {msg && (
        <div
          className={`p-3 rounded-lg text-sm ${
            msg.type === "ok"
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
              : "bg-red-50 text-red-700 border border-red-200"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* 1. NGUYÊN VẬT LIỆU */}
      {screen === "vat-lieu" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="border-l-4 border-amber-500 pl-4">
              <h2 className="text-2xl font-bold">Nguyên vật liệu</h2>
              <p className="text-sm text-slate-500">
                Thêm mới, chỉnh sửa ngưỡng tồn tối thiểu hoặc xóa vật liệu chưa phát sinh giao dịch.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAddMatOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Thêm vật liệu mới
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3">Mã</th>
                  <th className="px-5 py-3">Tên</th>
                  <th className="px-5 py-3">Nhóm</th>
                  <th className="px-5 py-3">Đơn vị</th>
                  <th className="px-5 py-3">Tồn tối thiểu</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {materials.map((m) => (
                  <tr key={m.id}>
                    <td className="px-5 py-3 font-mono text-xs">{m.material_code}</td>
                    <td className="px-5 py-3 font-medium">{m.material_name}</td>
                    <td className="px-5 py-3 text-slate-500">{groupMap[m.group_id]?.name}</td>
                    <td className="px-5 py-3 text-slate-500">{unitMap[m.unit_id]?.name}</td>
                    <td className="px-5 py-3">
                      {editMatId === m.id ? (
                        <input
                          type="number"
                          step="any"
                          value={editMatMin}
                          onChange={(e) => setEditMatMin(e.target.value)}
                          className="w-24 border border-slate-300 rounded px-2 py-1 text-xs"
                        />
                      ) : (
                        m.minimum_stock ?? "—"
                      )}
                    </td>
                    <td className="px-5 py-3 text-right space-x-2">
                      {editMatId === m.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(async () => {
                                await apiPatch(`/setup/materials/${m.id}`, {
                                  minimum_stock: editMatMin === "" ? null : Number(editMatMin),
                                });
                                setEditMatId(null);
                              }, `Đã cập nhật ngưỡng tối thiểu cho ${m.material_code}.`)
                            }
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditMatId(null)}
                            className="p-1.5 text-slate-400 hover:bg-slate-100 rounded cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditMatId(m.id);
                              setEditMatMin(m.minimum_stock ?? "");
                            }}
                            className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                            title="Sửa ngưỡng tối thiểu"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Xóa vật liệu ${m.material_code}?`)) {
                                runAction(
                                  () => apiDelete(`/setup/materials/${m.id}`),
                                  `Đã xóa ${m.material_code}.`
                                );
                              }
                            }}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                            title="Xóa"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. NHÓM VẬT LIỆU */}
      {screen === "nhom-vat-lieu" && (
        <div className="space-y-4">
          <div className="border-l-4 border-amber-500 pl-4">
            <h2 className="text-2xl font-bold">Nhóm vật liệu</h2>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newGroup.trim()) return;
              runAction(async () => {
                await apiPost("/setup/groups", { name: newGroup.trim() });
                setNewGroup("");
              }, "Đã thêm nhóm vật liệu mới.");
            }}
            className="flex gap-2"
          >
            <input
              value={newGroup}
              onChange={(e) => setNewGroup(e.target.value)}
              placeholder="Tên nhóm mới (ví dụ: Bao bì & Hộp)"
              className="flex-1 bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Thêm nhóm
            </button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200">
            {groups.map((g) => (
              <div key={g.id} className="px-6 py-3.5 text-sm flex items-center justify-between gap-3">
                {editGroupId === g.id ? (
                  <input
                    value={editGroupName}
                    onChange={(e) => setEditGroupName(e.target.value)}
                    className="border border-slate-300 rounded px-2.5 py-1 text-sm flex-1"
                  />
                ) : (
                  <span className="font-medium">{g.name}</span>
                )}
                <div className="flex items-center gap-1">
                  {editGroupId === g.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(async () => {
                            await apiPatch(`/setup/groups/${g.id}`, { name: editGroupName.trim() });
                            setEditGroupId(null);
                          }, "Đã cập nhật tên nhóm.")
                        }
                        className="p-1.5 text-emerald-600 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditGroupId(null)}
                        className="p-1.5 text-slate-400 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditGroupId(g.id);
                          setEditGroupName(g.name);
                        }}
                        className="p-1.5 text-slate-400 hover:text-slate-900 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Xóa nhóm "${g.name}"?`)) {
                            runAction(() => apiDelete(`/setup/groups/${g.id}`), "Đã xóa nhóm.");
                          }
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. ĐƠN VỊ TÍNH */}
      {screen === "don-vi-tinh" && (
        <div className="space-y-4">
          <div className="border-l-4 border-amber-500 pl-4">
            <h2 className="text-2xl font-bold">Đơn vị tính</h2>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newUnit.trim()) return;
              runAction(async () => {
                await apiPost("/setup/units", { name: newUnit.trim(), allow_decimal: newUnitDecimal });
                setNewUnit("");
                setNewUnitDecimal(false);
              }, "Đã thêm đơn vị tính mới.");
            }}
            className="flex flex-wrap items-center gap-3"
          >
            <input
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              placeholder="Tên đơn vị (ví dụ: Cuộn, Kg)"
              className="flex-1 bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-sm"
            />
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={newUnitDecimal}
                onChange={(e) => setNewUnitDecimal(e.target.checked)}
              />
              Cho phép số thập phân
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Thêm đơn vị
            </button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200">
            {units.map((u) => (
              <div key={u.id} className="px-6 py-3.5 text-sm flex items-center justify-between">
                <div>
                  <span className="font-medium">{u.name}</span>
                  <span className="ml-3 text-xs text-slate-500">
                    {u.allow_decimal ? "Cho phép số thập phân" : "Chỉ số nguyên"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Xóa đơn vị "${u.name}"?`)) {
                      runAction(() => apiDelete(`/setup/units/${u.id}`), "Đã xóa đơn vị tính.");
                    }
                  }}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. VỊ TRÍ KHO (RACK MAP + ADD NEW RACK) */}
      {screen === "vi-tri" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="border-l-4 border-amber-500 pl-4">
              <h2 className="text-2xl font-bold">Vị trí kho</h2>
              <p className="text-sm text-slate-500">Tổng cộng {locations.length} ô kệ đang hoạt động.</p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  await apiPost("/setup/shelves", {
                    rack_number: Number(rackNum),
                    slot_count: Number(slotCount),
                  });
                  setRackNum(String(Number(rackNum) + 1));
                }, `Đã thêm Kệ ${rackNum} (${slotCount} ô).`);
              }}
              className="flex items-center gap-2 bg-white p-2 rounded-xl border border-slate-200"
            >
              <input
                type="number"
                min="1"
                value={rackNum}
                onChange={(e) => setRackNum(e.target.value)}
                className="w-16 border border-slate-300 rounded px-2 py-1 text-xs"
                title="Số kệ"
              />
              <span className="text-xs text-slate-500">×</span>
              <input
                type="number"
                min="1"
                max="20"
                value={slotCount}
                onChange={(e) => setSlotCount(e.target.value)}
                className="w-16 border border-slate-300 rounded px-2 py-1 text-xs"
                title="Số ô"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm kệ mới
              </button>
            </form>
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

      <QuickAddMaterialModal
        open={addMatOpen}
        onClose={() => setAddMatOpen(false)}
        groups={groups}
        units={units}
        onCreated={async (newMat) => {
          await onRefresh();
          setMsg({
            type: "ok",
            text: `Đã thêm mới ${newMat.material_code} — ${newMat.material_name}.`,
          });
        }}
      />
    </div>
  );
}