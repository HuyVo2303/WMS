import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { Location, Material } from "./TransactionPanel";

export interface PaletteScreen {
  id: string;
  label: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  screens: PaletteScreen[];
  materials: Material[];
  locations: Location[];
  onSelectScreen: (screenId: string) => void;
  onSelectMaterial: (materialId: string) => void;
  onSelectLocation: () => void;
}

interface SearchItem {
  key: string;
  group: "Màn hình" | "Nguyên vật liệu" | "Ô kệ";
  title: string;
  subtitle?: string;
  action: () => void;
}

export default function CommandPalette({
  open,
  onClose,
  screens,
  materials,
  locations,
  onSelectScreen,
  onSelectMaterial,
  onSelectLocation,
}: Props) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const items = useMemo<SearchItem[]>(() => {
    const q = query.trim().toLowerCase();
    const screenItems: SearchItem[] = screens.map((s) => ({
      key: `screen-${s.id}`,
      group: "Màn hình",
      title: s.label,
      action: () => onSelectScreen(s.id),
    }));

    const matItems: SearchItem[] = materials.map((m) => ({
      key: `mat-${m.id}`,
      group: "Nguyên vật liệu",
      title: m.material_name,
      subtitle: m.material_code,
      action: () => onSelectMaterial(m.id),
    }));

    const locItems: SearchItem[] = locations.map((l) => ({
      key: `loc-${l.id}`,
      group: "Ô kệ",
      title: `Ô kệ ${l.location_code}`,
      action: onSelectLocation,
    }));

    const all = q ? [...screenItems, ...matItems, ...locItems] : screenItems;
    if (!q) return all;
    return all.filter(
      (i) => i.title.toLowerCase().includes(q) || (i.subtitle?.toLowerCase().includes(q) ?? false)
    );
  }, [query, screens, materials, locations, onSelectScreen, onSelectMaterial, onSelectLocation]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
      } else if (e.key === "Enter" && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].action();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, items, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-start justify-center pt-20 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm màn hình, vật liệu hoặc ô kệ…"
            className="w-full text-sm focus:outline-none text-slate-900 placeholder:text-slate-400"
          />
          <kbd className="px-1.5 py-0.5 text-[11px] bg-slate-100 border border-slate-200 rounded text-slate-500">
            Esc
          </kbd>
        </div>

        <ul className="max-h-80 overflow-y-auto py-2">
          {items.map((item, idx) => {
            const showGroup = idx === 0 || items[idx - 1].group !== item.group;
            return (
              <li key={item.key}>
                {showGroup && (
                  <div className="px-4 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {item.group}
                  </div>
                )}
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  className={`w-full px-4 py-2 text-left text-sm flex items-center justify-between cursor-pointer ${
                    idx === activeIndex ? "bg-slate-900 text-white" : "text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  <span className="font-medium">{item.title}</span>
                  {item.subtitle && (
                    <span
                      className={`text-xs font-mono ${
                        idx === activeIndex ? "text-slate-300" : "text-slate-400"
                      }`}
                    >
                      {item.subtitle}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
          {items.length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-slate-400">
              Không tìm thấy kết quả phù hợp.
            </li>
          )}
        </ul>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex items-center gap-2">
          <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded">↑</kbd>
          <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded">↓</kbd>
          <span>chọn ·</span>
          <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded">Enter</kbd>
          <span>mở</span>
        </div>
      </div>
    </div>
  );
}