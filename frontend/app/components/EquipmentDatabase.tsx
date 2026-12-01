'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Database,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Filter,
  GitBranch,
  History,
  Info,
  Layers3,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  SlidersHorizontal,
  Snowflake,
  Table2,
  Trash2,
  Upload,
  Wind,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  createEquipmentModel,
  deleteEquipmentModel,
  duplicateEquipmentModel,
  fetchEquipmentCatalog,
  updateEquipmentModel,
  updateEquipmentStatus,
  uploadChillerCurve,
  uploadPumpCurve,
} from '../api';
import {
  CoolingTowerGraphic,
  PumpGraphic,
  StrainerGraphic,
  ValveGraphic,
} from './EquipmentGraphics';
import type {
  Branch,
  Chiller,
  CurveXYPoint,
  EquipmentCatalogItem,
  EquipmentCategory,
  EquipmentStatus,
  Plant,
  Pump,
  Tower,
} from '../types';

const fmt = (n: number | undefined | null, digits = 1) =>
  n === undefined || n === null
    ? '—'
    : n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const CATEGORY_META: Record<
  EquipmentCategory,
  {
    label: string;
    shortLabel: string;
    icon: React.ElementType;
    capLabel: string;
    subTypeLabel: string;
    extraFilterLabel: string;
    curveTitles: [string, string, string, string];
    curveKeys: [string, string, string, string];
    curveXLabels: [string, string, string, string];
    curveYLabels: [string, string, string, string];
  }
> = {
  chillers: {
    label: 'Chillers',
    shortLabel: 'Chiller',
    icon: Snowflake,
    capLabel: 'Capacity (RT)',
    subTypeLabel: 'Chiller Type',
    extraFilterLabel: 'Refrigerant',
    curveTitles: [
      'Capacity vs. CHW Temp',
      'COP vs. Part Load',
      'Power vs. Part Load',
      'EIR vs. Part Load',
    ],
    curveKeys: ['capacity_vs_chws', 'cop_vs_plr', 'power_vs_plr', 'eir_vs_plr'],
    curveXLabels: ['CHW Leaving Temp (°C)', 'Part Load Ratio', 'Part Load Ratio', 'Part Load Ratio'],
    curveYLabels: ['Capacity (RT)', 'COP (kW/kW)', 'Power (kW)', 'EIR (kW/kW)'],
  },
  pumps: {
    label: 'Pumps & VSD',
    shortLabel: 'Pump',
    icon: Zap,
    capLabel: 'Flow (m³/h)',
    subTypeLabel: 'Pump Service',
    extraFilterLabel: 'Motor Starter',
    curveTitles: [
      'Head vs. Flow (H-Q)',
      'Efficiency vs. Flow',
      'Shaft Power vs. Flow',
      'NPSHr vs. Flow',
    ],
    curveKeys: ['head_vs_flow', 'eff_vs_flow', 'power_vs_flow', 'npshr_vs_flow'],
    curveXLabels: ['Flow (m³/h)', 'Flow (m³/h)', 'Flow (m³/h)', 'Flow (m³/h)'],
    curveYLabels: ['Head (m)', 'Efficiency (%)', 'Power (kW)', 'NPSHr (m)'],
  },
  towers: {
    label: 'Cooling Towers',
    shortLabel: 'Cooling Tower',
    icon: Wind,
    capLabel: 'Rejection (kW)',
    subTypeLabel: 'Tower Configuration',
    extraFilterLabel: 'Fan Starter',
    curveTitles: [
      'Rejection vs. Wet Bulb',
      'Fan Power vs. Speed',
      'Approach vs. Fan Speed',
      'Rejection vs. CW Flow',
    ],
    curveKeys: ['rej_vs_wb', 'fan_pwr_vs_speed', 'approach_vs_speed', 'rej_vs_flow'],
    curveXLabels: ['Wet Bulb (°C)', 'Fan Speed (%)', 'Fan Speed (%)', 'Flow (% Design)'],
    curveYLabels: ['Rejection (kW)', 'Fan Power (kW)', 'Approach (°C)', 'Rejection (kW)'],
  },
  hydronic: {
    label: 'Hydronic Components',
    shortLabel: 'Hydronic',
    icon: GitBranch,
    capLabel: 'Valve Kvs',
    subTypeLabel: 'Component Type',
    extraFilterLabel: 'Nominal Size',
    curveTitles: [
      'Kv vs. Valve Opening',
      'Pressure Drop vs. Flow',
      'Flow vs. Stroke',
      'Valve Authority',
    ],
    curveKeys: ['kv_vs_stroke', 'dp_vs_flow', 'flow_vs_stroke', 'authority_curve'],
    curveXLabels: ['Opening (%)', 'Flow (m³/h)', 'Opening (%)', 'Authority (a)'],
    curveYLabels: ['Kv (m³/h)', 'ΔP (kPa)', 'Flow (m³/h)', 'Gain (%)'],
  },
  ahu: {
    label: 'AHU/Coils',
    shortLabel: 'AHU/Coil',
    icon: Layers3,
    capLabel: 'Cooling (TR)',
    subTypeLabel: 'Unit Type',
    extraFilterLabel: 'Coil Medium',
    curveTitles: [
      'Capacity vs. CHWS Temp',
      'Fan Power vs. Airflow',
      'Coil ΔP vs. Flow',
      'Leaving Air vs. CHWS',
    ],
    curveKeys: ['cap_vs_chws', 'fan_pwr_vs_airflow', 'coil_dp_vs_flow', 'lat_vs_chws'],
    curveXLabels: ['CHWS Temp (°C)', 'Airflow (%)', 'CHW Flow (%)', 'CHWS Temp (°C)'],
    curveYLabels: ['Capacity (TR)', 'Fan Power (kW)', 'Coil ΔP (kPa)', 'LAT (°C)'],
  },
};

const BRAND_COLORS: Record<string, { bg: string; fg: string; border: string }> = {
  YORK: { bg: '#e8f1ff', fg: '#0952b5', border: '#bfd8ff' },
  Trane: { bg: '#fff1ed', fg: '#c83a14', border: '#fecdc1' },
  Carrier: { bg: '#eaf2ff', fg: '#0c3f8c', border: '#b8d1f7' },
  Daikin: { bg: '#e7f8fe', fg: '#0275a8', border: '#b2e4f8' },
  McQuay: { bg: '#eef2ff', fg: '#3f48ad', border: '#c7d2fe' },
  Grundfos: { bg: '#eaf2ff', fg: '#0d4e9e', border: '#bdd5f7' },
  Ebara: { bg: '#ecfdf5', fg: '#0f766e', border: '#a7f3d0' },
  Wilo: { bg: '#ecfdf5', fg: '#047857', border: '#a7f3d0' },
  KSB: { bg: '#eff6ff', fg: '#1d4ed8', border: '#bfdbfe' },
  BAC: { bg: '#f0f9ff', fg: '#0369a1', border: '#bae6fd' },
  Evapco: { bg: '#eef2ff', fg: '#3730a3', border: '#c7d2fe' },
  Belimo: { bg: '#fff7ed', fg: '#c2410c', border: '#fed7aa' },
  Danfoss: { bg: '#fef2f2', fg: '#b91c1c', border: '#fecaca' },
};

function BrandBadge({ brand, large = false }: { brand: string; large?: boolean }) {
  const tone = BRAND_COLORS[brand] || { bg: '#f1f5f9', fg: '#1e3a5f', border: '#cbd5e1' };
  return (
    <span
      className={`eqBrandBadge ${large ? 'large' : ''}`}
      style={{ background: tone.bg, color: tone.fg, borderColor: tone.border }}
    >
      <span className="eqBrandDot" style={{ background: tone.fg }} />
      {brand.toUpperCase()}
    </span>
  );
}

function StatusPill({ status }: { status: EquipmentStatus }) {
  if (status === 'Approved') {
    return (
      <span className="eqStatusPill approved">
        <CheckCircle2 size={12} /> Approved
      </span>
    );
  }
  if (status === 'Draft') {
    return (
      <span className="eqStatusPill draft">
        <Clock size={12} /> Draft
      </span>
    );
  }
  return (
    <span className="eqStatusPill inactive">
      <AlertTriangle size={12} /> Inactive
    </span>
  );
}

function AirCooledChillerGraphic({ width = 120, height = 74 }: { width?: number; height?: number }) {
  return (
    <svg width={width} height={height} viewBox="0 0 140 86" fill="none" aria-hidden="true">
      <ellipse cx="70" cy="76" rx="56" ry="6" fill="#cbd5e1" opacity="0.4" />
      <rect x="16" y="42" width="108" height="28" rx="4" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.2" />
      <rect x="20" y="18" width="100" height="26" rx="3" fill="#cbd5e1" stroke="#475569" strokeWidth="1.2" />
      {[34, 58, 82, 106].map((cx) => (
        <g key={cx}>
          <ellipse cx={cx} cy="18" rx="9" ry="4" fill="#1e3a5f" stroke="#475569" strokeWidth="1" />
          <line x1={cx - 5} y1="18" x2={cx + 5} y2="18" stroke="#93c5fd" strokeWidth="1.4" />
        </g>
      ))}
      <rect x="22" y="46" width="24" height="20" rx="2" fill="#1d4ed8" opacity="0.88" />
      <rect x="52" y="48" width="64" height="16" rx="2" fill="#94a3b8" opacity="0.55" />
    </svg>
  );
}

function AhuGraphic({ width = 120, height = 74 }: { width?: number; height?: number }) {
  return (
    <svg width={width} height={height} viewBox="0 0 140 86" fill="none" aria-hidden="true">
      <ellipse cx="70" cy="76" rx="56" ry="5.5" fill="#cbd5e1" opacity="0.4" />
      <rect x="14" y="24" width="112" height="44" rx="5" fill="#f1f5f9" stroke="#64748b" strokeWidth="1.3" />
      <rect x="20" y="30" width="24" height="32" rx="2" fill="#dbeafe" stroke="#3b82f6" strokeWidth="1" />
      {[36, 42, 48, 54].map((y) => (
        <line key={y} x1="23" y1={y} x2="41" y2={y} stroke="#2563eb" strokeWidth="1.3" />
      ))}
      <rect x="50" y="30" width="32" height="32" rx="2" fill="#e2e8f0" stroke="#64748b" strokeWidth="1" />
      <circle cx="66" cy="46" r="10" fill="#1e3a5f" stroke="#475569" strokeWidth="1.2" />
      <circle cx="66" cy="46" r="3.5" fill="#93c5fd" />
      <rect x="88" y="30" width="30" height="32" rx="2" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1" />
      <path d="M94 40 H112 M94 46 H112 M94 52 H112" stroke="#0284c7" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function EquipmentThumbnail({ item, size = 'card' }: { item: EquipmentCatalogItem; size?: 'card' | 'hero' }) {
  const isHero = size === 'hero';
  if (item.category === 'chillers') {
    if (item.sub_type.toLowerCase().includes('air')) {
      return <AirCooledChillerGraphic width={isHero ? 168 : 112} height={isHero ? 98 : 66} />;
    }
    return (
      <img
        src="/chiller-on.png"
        alt={item.model}
        className={isHero ? 'eqHeroPhoto' : 'eqCardPhoto'}
      />
    );
  }
  if (item.category === 'pumps') {
    const tone = String(item.specs?.service || 'chw') === 'cw' ? 'orange' : 'blue';
    return <PumpGraphic tone={tone} active={item.status !== 'Inactive'} width={isHero ? 140 : 88} height={isHero ? 96 : 64} />;
  }
  if (item.category === 'towers') {
    return <CoolingTowerGraphic active={item.status !== 'Inactive'} width={isHero ? 156 : 100} height={isHero ? 102 : 68} />;
  }
  if (item.category === 'hydronic') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', transform: isHero ? 'scale(2.1)' : 'scale(1.45)' }}>
        {item.sub_type.toLowerCase().includes('strainer') ? (
          <StrainerGraphic />
        ) : (
          <ValveGraphic open={item.status !== 'Inactive'} control={item.sub_type.toLowerCase().includes('control')} />
        )}
      </div>
    );
  }
  return <AhuGraphic width={isHero ? 162 : 112} height={isHero ? 96 : 66} />;
}

interface EquipmentDatabaseProps {
  plant: Plant;
  onPatchPlant: (p: Partial<Plant>) => void;
  onUpdateChiller: (idx: number, p: Partial<Chiller>) => void;
  onUpdatePump: (idx: number, p: Partial<Pump>) => void;
  onUpdateTower: (idx: number, p: Partial<Tower>) => void;
  onUpdateBranch: (idx: number, p: Partial<Branch>) => void;
  onSavePlant: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function EquipmentDatabase({
  plant,
  onPatchPlant,
  onUpdateChiller,
  onUpdatePump,
  onUpdateTower,
  onUpdateBranch,
  onSavePlant,
  onNotify,
}: EquipmentDatabaseProps) {
  const [catalog, setCatalog] = useState<EquipmentCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewScope, setViewScope] = useState<'library' | 'plant'>('library');

  // Category & filter states
  const [activeCategory, setActiveCategory] = useState<EquipmentCategory>('chillers');
  const [searchQuery, setSearchQuery] = useState('');
  const [brandSearch, setBrandSearch] = useState('');
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [selectedSubTypes, setSelectedSubTypes] = useState<string[]>([]);
  const [capFrom, setCapFrom] = useState<string>('');
  const [capTo, setCapTo] = useState<string>('');
  const [extraFilter, setExtraFilter] = useState<string>('ALL');
  const [selectedStatuses, setSelectedStatuses] = useState<EquipmentStatus[]>([]);

  // Accordion open state
  const [accordions, setAccordions] = useState<Record<string, boolean>>({
    category: true,
    brand: true,
    subtype: true,
    capacity: true,
    extra: true,
    status: true,
  });

  // Catalog display & selection state
  const [catalogView, setCatalogView] = useState<'cards' | 'table'>('cards');
  const [sortBy, setSortBy] = useState<'cap_desc' | 'cap_asc' | 'eff_desc' | 'model_asc'>('cap_desc');
  const [pageSize, setPageSize] = useState<number>(8);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedId, setSelectedId] = useState<string>('');
  const [inspectorTab, setInspectorTab] = useState<'general' | 'performance' | 'curves' | 'documents' | 'lifecycle'>('general');
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  // Modals
  const [modelModal, setModelModal] = useState<{ mode: 'add' | 'edit'; item?: EquipmentCatalogItem } | null>(null);
  const [applyModalItem, setApplyModalItem] = useState<EquipmentCatalogItem | null>(null);
  const [applyMode, setApplyMode] = useState<'add' | 'replace'>('replace');
  const [applyTargetIdx, setApplyTargetIdx] = useState<number>(0);

  // Active plant quick editor state
  const [plantEquipTab, setPlantEquipTab] = useState<'chillers' | 'pumps' | 'towers' | 'branches'>('chillers');
  const [activePlantIdx, setActivePlantIdx] = useState(0);

  const curveFileInputRef = useRef<HTMLInputElement | null>(null);
  const pdfFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadCatalog = async () => {
    setLoading(true);
    try {
      const items = await fetchEquipmentCatalog();
      setCatalog(items);
      if (items.length && !selectedId) {
        const firstInCat = items.find((i) => i.category === activeCategory) || items[0];
        setSelectedId(firstInCat.id);
      }
    } catch (e) {
      onNotify(`Gagal memuat equipment library: ${String(e)}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCatalog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Category & status summary counts
  const kpiStats = useMemo(() => {
    const total = catalog.length;
    const approved = catalog.filter((i) => i.status === 'Approved').length;
    const draft = catalog.filter((i) => i.status === 'Draft').length;
    const inactive = catalog.filter((i) => i.status === 'Inactive').length;
    const pct = (n: number) => (total > 0 ? ((n / total) * 100).toFixed(1) : '0.0');
    return {
      total,
      approved,
      draft,
      inactive,
      approvedPct: pct(approved),
      draftPct: pct(draft),
      inactivePct: pct(inactive),
    };
  }, [catalog]);

  const categoryCounts = useMemo(() => {
    const map: Record<EquipmentCategory, number> = {
      chillers: 0,
      pumps: 0,
      towers: 0,
      hydronic: 0,
      ahu: 0,
    };
    for (const item of catalog) map[item.category] = (map[item.category] || 0) + 1;
    return map;
  }, [catalog]);

  const categoryItems = useMemo(
    () => catalog.filter((i) => i.category === activeCategory),
    [catalog, activeCategory]
  );

  // Facets derived from active category
  const brandFacets = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of categoryItems) {
      counts.set(item.brand, (counts.get(item.brand) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .filter(([b]) => !brandSearch || b.toLowerCase().includes(brandSearch.toLowerCase()));
  }, [categoryItems, brandSearch]);

  const subTypeFacets = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of categoryItems) {
      counts.set(item.sub_type, (counts.get(item.sub_type) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [categoryItems]);

  const extraFilterOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of categoryItems) {
      if (item.refrigerant) set.add(item.refrigerant);
    }
    return Array.from(set).sort();
  }, [categoryItems]);

  const statusFacets = useMemo(() => {
    const counts: Record<EquipmentStatus, number> = { Approved: 0, Draft: 0, Inactive: 0 };
    for (const item of categoryItems) counts[item.status] += 1;
    return counts;
  }, [categoryItems]);

  // Filtered & sorted models
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const minC = capFrom.trim() !== '' ? Number(capFrom) : null;
    const maxC = capTo.trim() !== '' ? Number(capTo) : null;

    const list = categoryItems.filter((item) => {
      if (
        q &&
        !`${item.brand} ${item.model} ${item.equipment_type} ${item.series} ${item.refrigerant || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      if (selectedBrands.length > 0 && !selectedBrands.includes(item.brand)) return false;
      if (selectedSubTypes.length > 0 && !selectedSubTypes.includes(item.sub_type)) return false;
      if (minC !== null && !Number.isNaN(minC) && item.capacity_value < minC) return false;
      if (maxC !== null && !Number.isNaN(maxC) && item.capacity_value > maxC) return false;
      if (extraFilter !== 'ALL' && item.refrigerant !== extraFilter) return false;
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(item.status)) return false;
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'cap_desc') return b.capacity_value - a.capacity_value;
      if (sortBy === 'cap_asc') return a.capacity_value - b.capacity_value;
      if (sortBy === 'eff_desc') return b.efficiency_value - a.efficiency_value;
      return a.model.localeCompare(b.model);
    });
    return list;
  }, [
    categoryItems,
    searchQuery,
    selectedBrands,
    selectedSubTypes,
    capFrom,
    capTo,
    extraFilter,
    selectedStatuses,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pagedItems = useMemo(
    () => filteredItems.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredItems, safePage, pageSize]
  );

  // Selected item defaults to first filtered item if current selection is outside filter
  const selectedItem = useMemo(() => {
    const found = catalog.find((i) => i.id === selectedId);
    if (found && found.category === activeCategory) return found;
    return filteredItems[0] || categoryItems[0] || catalog[0] || null;
  }, [catalog, selectedId, activeCategory, filteredItems, categoryItems]);

  const handleCategorySwitch = (cat: EquipmentCategory) => {
    setActiveCategory(cat);
    setSelectedBrands([]);
    setSelectedSubTypes([]);
    setCapFrom('');
    setCapTo('');
    setExtraFilter('ALL');
    setSelectedStatuses([]);
    setCurrentPage(1);
    const first = catalog.find((i) => i.category === cat);
    if (first) setSelectedId(first.id);
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setBrandSearch('');
    setSelectedBrands([]);
    setSelectedSubTypes([]);
    setCapFrom('');
    setCapTo('');
    setExtraFilter('ALL');
    setSelectedStatuses([]);
    setCurrentPage(1);
  };

  const toggleArr = <T,>(arr: T[], val: T, setArr: (next: T[]) => void) => {
    setArr(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
    setCurrentPage(1);
  };

  // Actions
  const handleDuplicate = async (item: EquipmentCatalogItem) => {
    try {
      const cloned = await duplicateEquipmentModel(item.id);
      setCatalog((prev) => [cloned, ...prev]);
      setSelectedId(cloned.id);
      onNotify(`Model "${item.model}" diduplikasi sebagai Draft (${cloned.model}).`);
    } catch (e) {
      onNotify(String(e));
    }
  };

  const handleStatusChange = async (item: EquipmentCatalogItem, nextStatus: EquipmentStatus) => {
    try {
      const updated = await updateEquipmentStatus(
        item.id,
        nextStatus,
        `Status diubah ke ${nextStatus} dari Equipment Database.`
      );
      setCatalog((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      onNotify(`Model "${updated.model}" status: ${updated.status}.`);
    } catch (e) {
      onNotify(String(e));
    }
  };

  const handleDeleteModel = async (item: EquipmentCatalogItem) => {
    try {
      await deleteEquipmentModel(item.id);
      setCatalog((prev) => prev.filter((x) => x.id !== item.id));
      onNotify(`Model "${item.model}" dihapus dari library.`);
    } catch (e) {
      onNotify(String(e));
    }
  };

  const handleCurveUpload = async (file: File) => {
    if (!selectedItem) return;
    try {
      if (selectedItem.category === 'chillers') {
        const res = await uploadChillerCurve(file);
        const capKw = Number(selectedItem.specs?.capacity_kw || selectedItem.capacity_value * 3.51685);
        const copCurve: CurveXYPoint[] = [];
        const pwrCurve: CurveXYPoint[] = [];
        const eirCurve: CurveXYPoint[] = [];
        for (const pt of res.points) {
          const plr = Number((pt.load_pct / 100).toFixed(2));
          const pwr =
            pt.kw != null
              ? pt.kw
              : pt.kw_per_tr != null
              ? Number((pt.kw_per_tr * selectedItem.capacity_value * plr).toFixed(1))
              : 0;
          const loadKw = capKw * plr;
          const cop = pwr > 0 ? Number((loadKw / pwr).toFixed(2)) : selectedItem.efficiency_value;
          const eir = cop > 0 ? Number((1 / cop).toFixed(3)) : 0.16;
          copCurve.push({ x: plr, y: cop });
          pwrCurve.push({ x: plr, y: pwr });
          eirCurve.push({ x: plr, y: eir });
        }
        const updated: EquipmentCatalogItem = {
          ...selectedItem,
          is_reference_synthetic: false,
          part_load_curve: res.points,
          curves: {
            ...selectedItem.curves,
            cop_vs_plr: copCurve,
            power_vs_plr: pwrCurve,
            eir_vs_plr: eirCurve,
          },
          documents: [
            {
              name: file.name,
              doc_type: 'CSV',
              size: `${Math.max(1, Math.round(file.size / 1024))} KB`,
              uploaded_at: new Date().toISOString().slice(0, 10),
            },
            ...selectedItem.documents,
          ],
          lifecycle: [
            ...selectedItem.lifecycle,
            {
              timestamp: new Date().toISOString(),
              actor: 'Engineer',
              action: 'Curve Imported',
              note: `Uploaded ${file.name} (${res.points.length} part-load points)`,
            },
          ],
        };
        const saved = await updateEquipmentModel(updated);
        setCatalog((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
        onNotify(`Kurva CSV ${file.name} (${res.points.length} titik) tersimpan pada ${saved.model}.`);
      } else if (selectedItem.category === 'pumps') {
        const res = await uploadPumpCurve(file);
        const hq: CurveXYPoint[] = res.points.map((p) => ({ x: p.flow_m3h, y: p.head_m }));
        const eff: CurveXYPoint[] = res.points.map((p) => ({ x: p.flow_m3h, y: p.efficiency_pct }));
        const updated: EquipmentCatalogItem = {
          ...selectedItem,
          is_reference_synthetic: false,
          pump_curve: res.points,
          curves: {
            ...selectedItem.curves,
            head_vs_flow: hq,
            eff_vs_flow: eff,
          },
          documents: [
            {
              name: file.name,
              doc_type: 'CSV',
              size: `${Math.max(1, Math.round(file.size / 1024))} KB`,
              uploaded_at: new Date().toISOString().slice(0, 10),
            },
            ...selectedItem.documents,
          ],
        };
        const saved = await updateEquipmentModel(updated);
        setCatalog((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
        onNotify(`Kurva pompa ${file.name} (${res.points.length} titik) tersimpan pada ${saved.model}.`);
      } else {
        onNotify('CSV curve importer saat ini memvalidasi kategori Chillers dan Pumps & VSD.');
      }
    } catch (e) {
      onNotify(String(e));
    }
  };

  const handleAttachPdfDoc = async (file: File) => {
    if (!selectedItem) return;
    try {
      const sizeStr =
        file.size > 1024 * 1024
          ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
          : `${Math.max(1, Math.round(file.size / 1024))} KB`;
      const updated: EquipmentCatalogItem = {
        ...selectedItem,
        documents: [
          {
            name: file.name,
            doc_type: file.name.toLowerCase().endsWith('.csv') ? 'CSV' : 'PDF',
            size: sizeStr,
            uploaded_at: new Date().toISOString().slice(0, 10),
          },
          ...selectedItem.documents,
        ],
        lifecycle: [
          ...selectedItem.lifecycle,
          {
            timestamp: new Date().toISOString(),
            actor: 'Engineer',
            action: 'Document Attached',
            note: `Attached reference metadata for ${file.name}.`,
          },
        ],
      };
      const saved = await updateEquipmentModel(updated);
      setCatalog((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
      onNotify(`Dokumen "${file.name}" ditambahkan ke ${saved.model}.`);
    } catch (e) {
      onNotify(String(e));
    }
  };

  const handleRemoveDocument = async (docName: string) => {
    if (!selectedItem) return;
    try {
      const updated: EquipmentCatalogItem = {
        ...selectedItem,
        documents: selectedItem.documents.filter((d) => d.name !== docName),
      };
      const saved = await updateEquipmentModel(updated);
      setCatalog((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
    } catch (e) {
      onNotify(String(e));
    }
  };

  const handleDownloadCurveCsv = (item: EquipmentCatalogItem) => {
    let csv = '';
    if (item.category === 'chillers') {
      const pts = item.part_load_curve?.length
        ? item.part_load_curve
        : (item.curves.power_vs_plr || []).map((p) => ({
            load_pct: Math.round(p.x * 100),
            kw: p.y,
          }));
      csv = 'load_pct,kw\n' + pts.map((p) => `${p.load_pct},${p.kw ?? ''}`).join('\n');
    } else if (item.category === 'pumps') {
      const pts = item.pump_curve || [];
      csv = 'flow_m3h,head_m,efficiency_pct\n' + pts.map((p) => `${p.flow_m3h},${p.head_m},${p.efficiency_pct}`).join('\n');
    } else {
      const firstKey = CATEGORY_META[item.category].curveKeys[0];
      const pts = item.curves[firstKey] || [];
      csv = 'x,y\n' + pts.map((p) => `${p.x},${p.y}`).join('\n');
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${item.model.replace(/\s+/g, '_')}_curves.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Apply selected catalog model to the active TIIS Plant for simulation
  const executeApplyToPlant = () => {
    if (!applyModalItem) return;
    const item = applyModalItem;
    const specs = item.specs || {};

    if (item.category === 'chillers') {
      const capTr = item.capacity_value;
      const kwPerTr = Number(specs.kw_per_tr || 3.51685 / item.efficiency_value);
      const newChiller: Chiller = {
        id:
          applyMode === 'add'
            ? `CH-${String(plant.chillers.length + 1).padStart(2, '0')}`
            : plant.chillers[applyTargetIdx]?.id || 'CH-01',
        name: `${item.brand} ${item.model}`,
        capacity_tr: capTr,
        nominal_kw_per_tr: Number(kwPerTr.toFixed(3)),
        min_plr: Number(specs.min_plr ?? 0.2),
        max_plr: Number(specs.max_plr ?? 1.0),
        max_load_limit_pct: 100,
        status: 'auto',
        evap_min_flow_m3h: Number(specs.evap_min_flow_m3h ?? Math.round(capTr * 0.18)),
        evap_max_flow_m3h: Number(specs.evap_max_flow_m3h ?? Math.round(capTr * 0.55)),
        cond_flow_m3h: Number(specs.cond_flow_m3h ?? Math.round(capTr * 0.5)),
        rated_chws_c: Number(specs.rated_chws_c ?? 6.7),
        rated_cwe_c: Number(specs.rated_cwe_c ?? 29.4),
        min_chws_c: Number(specs.min_chws_c ?? 4.0),
        max_chws_c: Number(specs.max_chws_c ?? 11.0),
        part_load_curve: item.part_load_curve?.length
          ? item.part_load_curve.map((p) => ({
              load_pct: Number(p.load_pct ?? 100),
              kw: p.kw ?? undefined,
              kw_per_tr: p.kw_per_tr ?? undefined,
            }))
          : [],
      };
      if (applyMode === 'add') {
        onPatchPlant({ chillers: [...plant.chillers, newChiller] });
      } else {
        onUpdateChiller(applyTargetIdx, newChiller);
      }
      onNotify(`"${item.brand} ${item.model}" diterapkan ke Active Plant (${newChiller.id}). Jalankan simulasi untuk memperbarui hasil.`);
    } else if (item.category === 'pumps') {
      const svc = (specs.service === 'cw' ? 'cw' : 'chw') as 'chw' | 'cw';
      const starter = (specs.starter || 'VSD') as Pump['starter'];
      const newPump: Pump = {
        id:
          applyMode === 'add'
            ? `P-${svc.toUpperCase()}-${String(plant.pumps.length + 1).padStart(2, '0')}`
            : plant.pumps[applyTargetIdx]?.id || 'P-CHW-01',
        service: svc,
        starter,
        rated_flow_m3h: Number(specs.rated_flow_m3h ?? item.capacity_value),
        rated_head_m: Number(specs.rated_head_m ?? 25),
        rated_motor_kw: Number(specs.rated_motor_kw ?? 38),
        pump_efficiency: Number(specs.pump_efficiency ?? item.efficiency_value / 100),
        motor_efficiency: Number(specs.motor_efficiency ?? 0.94),
        vsd_efficiency: Number(specs.vsd_efficiency ?? 0.97),
        min_hz: Number(specs.min_hz ?? 30),
        max_hz: Number(specs.max_hz ?? 50),
        curve: item.pump_curve?.length ? item.pump_curve : [],
      };
      if (applyMode === 'add') {
        onPatchPlant({ pumps: [...plant.pumps, newPump] });
      } else {
        onUpdatePump(applyTargetIdx, newPump);
      }
      onNotify(`"${item.brand} ${item.model}" diterapkan ke Active Plant (${newPump.id}).`);
    } else if (item.category === 'towers') {
      const starter = (specs.fan_starter || 'VSD') as Tower['fan_starter'];
      const newTower: Tower = {
        id:
          applyMode === 'add'
            ? `CT-${String(plant.towers.length + 1).padStart(2, '0')}`
            : plant.towers[applyTargetIdx]?.id || 'CT-01',
        fan_starter: starter,
        rated_rejection_kw: Number(specs.rated_rejection_kw ?? item.capacity_value),
        fan_kw: Number(specs.fan_kw ?? 26),
        min_fan_speed_pct: Number(specs.min_fan_speed_pct ?? 45),
      };
      if (applyMode === 'add') {
        onPatchPlant({ towers: [...plant.towers, newTower] });
      } else {
        onUpdateTower(applyTargetIdx, newTower);
      }
      onNotify(`"${item.brand} ${item.model}" diterapkan ke Active Plant (${newTower.id}).`);
    } else {
      const newBranch: Branch = {
        id:
          applyMode === 'add'
            ? `BR-${String(plant.branches.length + 1).padStart(2, '0')}`
            : plant.branches[applyTargetIdx]?.id || 'AHU-A',
        length_m: Number(specs.length_m ?? 200),
        diameter_mm: Number(specs.diameter_mm ?? 200),
        roughness_mm: Number(specs.roughness_mm ?? 0.045),
        minor_k: Number(specs.minor_k ?? 14),
        equipment_dp_kpa: Number(specs.equipment_dp_kpa ?? specs.coil_dp_kpa ?? 35),
        load_share_pct: Number(specs.load_share_pct ?? 35),
        valve_kvs: Number(specs.valve_kvs ?? item.capacity_value),
      };
      if (applyMode === 'add') {
        onPatchPlant({ branches: [...plant.branches, newBranch] });
      } else {
        onUpdateBranch(applyTargetIdx, newBranch);
      }
      onNotify(`"${item.brand} ${item.model}" diterapkan ke Active Plant Branch (${newBranch.id}).`);
    }
    setApplyModalItem(null);
  };

  const catMeta = CATEGORY_META[activeCategory];
  const CatIcon = catMeta.icon;

  return (
    <div className="eqDbRoot">
      <input
        ref={curveFileInputRef}
        type="file"
        accept=".csv"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleCurveUpload(f);
          e.currentTarget.value = '';
        }}
      />
      <input
        ref={pdfFileInputRef}
        type="file"
        accept=".pdf,.csv"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleAttachPdfDoc(f);
          e.currentTarget.value = '';
        }}
      />

      {/* Page Header with KPI Stat Cards & + Add Model */}
      <div className="eqHeaderBar">
        <div className="eqHeaderTitle">
          <h1>Equipment Database</h1>
          <p>Engineering Equipment Library for Chiller Plant System</p>
        </div>

        <div className="eqHeaderStats">
          <div className="eqStatCard">
            <div className="eqStatIcon blue">
              <Database size={18} />
            </div>
            <div>
              <small>Total Equipment</small>
              <strong>{kpiStats.total} Models</strong>
            </div>
          </div>

          <div className="eqStatCard">
            <div className="eqStatIcon green">
              <CheckCircle2 size={18} />
            </div>
            <div>
              <small>Approved</small>
              <strong>
                {kpiStats.approved} <span>({kpiStats.approvedPct}%)</span>
              </strong>
            </div>
          </div>

          <div className="eqStatCard">
            <div className="eqStatIcon amber">
              <Clock size={18} />
            </div>
            <div>
              <small>Draft</small>
              <strong>
                {kpiStats.draft} <span>({kpiStats.draftPct}%)</span>
              </strong>
            </div>
          </div>

          <div className="eqStatCard">
            <div className="eqStatIcon orange">
              <AlertTriangle size={18} />
            </div>
            <div>
              <small>Inactive</small>
              <strong>
                {kpiStats.inactive} <span>({kpiStats.inactivePct}%)</span>
              </strong>
            </div>
          </div>

          <div className="eqAddWrap">
            <button
              className="primaryButton eqAddBtn"
              onClick={() => setModelModal({ mode: 'add' })}
            >
              <Plus size={15} /> Add Model
            </button>
            <button
              className="primaryButton eqAddCaret"
              aria-label="More equipment database options"
              onClick={() => setAddMenuOpen((v) => !v)}
            >
              <ChevronDown size={14} />
            </button>
            {addMenuOpen && (
              <div className="eqDropdownMenu" onMouseLeave={() => setAddMenuOpen(false)}>
                <button
                  onClick={() => {
                    setAddMenuOpen(false);
                    setModelModal({ mode: 'add' });
                  }}
                >
                  <Plus size={14} /> New Equipment Model
                </button>
                <button
                  onClick={() => {
                    setAddMenuOpen(false);
                    setViewScope(viewScope === 'library' ? 'plant' : 'library');
                  }}
                >
                  <Settings2 size={14} />
                  {viewScope === 'library'
                    ? `Active Plant Units (${plant.chillers.length + plant.pumps.length + plant.towers.length + plant.branches.length})`
                    : 'Back to Equipment Library'}
                </button>
                <button
                  onClick={() => {
                    setAddMenuOpen(false);
                    loadCatalog();
                  }}
                >
                  <RefreshCw size={14} /> Reload Catalog
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Category Navigation Pills + Active Plant Toggle */}
      <div className="eqCatTabsRow">
        {(['chillers', 'pumps', 'towers', 'hydronic', 'ahu'] as EquipmentCategory[]).map((cat) => {
          const meta = CATEGORY_META[cat];
          const Icon = meta.icon;
          const active = viewScope === 'library' && activeCategory === cat;
          return (
            <button
              key={cat}
              className={`eqCatTab ${active ? 'active' : ''}`}
              onClick={() => {
                setViewScope('library');
                handleCategorySwitch(cat);
              }}
            >
              <Icon size={16} />
              <span>{meta.label}</span>
              <em className="num">({categoryCounts[cat]})</em>
            </button>
          );
        })}
        <button
          className={`eqCatTab eqPlantTab ${viewScope === 'plant' ? 'active' : ''}`}
          onClick={() => setViewScope(viewScope === 'plant' ? 'library' : 'plant')}
          title="View & edit equipment instances assigned to the active plant simulation"
        >
          <Wrench size={15} />
          <span>Active Plant Units</span>
          <em className="num">
            ({plant.chillers.length + plant.pumps.length + plant.towers.length + plant.branches.length})
          </em>
        </button>
      </div>

      {viewScope === 'plant' ? (
        <div className="eqPlantView">
          <div className="eqPlantBanner">
            <div>
              <strong>Active Plant Equipment — {plant.name}</strong>
              <p>
                Direct instance parameters used by the simulation solver. You can also assign models from the Engineering Library via &ldquo;Use in Plant&rdquo;.
              </p>
            </div>
            <div className="flex">
              <button className="outlineButton" onClick={() => setViewScope('library')}>
                <Database size={14} /> Browse Library
              </button>
              <button className="primaryButton" onClick={onSavePlant}>
                <CheckCircle2 size={14} /> Save Plant Equipment
              </button>
            </div>
          </div>

          <div className="segTabs">
            {(['chillers', 'pumps', 'towers', 'branches'] as const).map((t) => (
              <button
                key={t}
                className={plantEquipTab === t ? 'selectedSeg' : ''}
                onClick={() => {
                  setPlantEquipTab(t);
                  setActivePlantIdx(0);
                }}
              >
                {
                  {
                    chillers: 'Chillers',
                    pumps: 'Pumps & VSD',
                    towers: 'Cooling Towers',
                    branches: 'Hydronic Branches',
                  }[t]
                }{' '}
                <span>({plant[t].length})</span>
              </button>
            ))}
          </div>

          <div className="databaseLayout">
            <section className="panel">
              <div className="panelHead">
                <Database size={17} color="#1470e9" />
                <h3>Assigned Units</h3>
              </div>
              <div className="panelBody">
                <div className="equipmentList">
                  {(plant[plantEquipTab] as Array<{ id: string }>).map((v, i) => (
                    <button
                      className={activePlantIdx === i ? 'equipmentSelected' : ''}
                      onClick={() => setActivePlantIdx(i)}
                      key={v.id}
                    >
                      <span className="equipSmallIcon">
                        <Database size={16} />
                      </span>
                      <span>{v.id}</span>
                      <ArrowRight size={14} />
                    </button>
                  ))}
                  <button
                    className="outlineButton full"
                    onClick={() => {
                      const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
                      if (plantEquipTab === 'chillers') {
                        const v = clone(plant.chillers[0]);
                        v.id = `CH-${String(plant.chillers.length + 1).padStart(2, '0')}`;
                        onPatchPlant({ chillers: [...plant.chillers, v] });
                      } else if (plantEquipTab === 'pumps') {
                        const v = clone(plant.pumps[0]);
                        v.id = `P-CHW-${String(plant.pumps.length + 1).padStart(2, '0')}`;
                        onPatchPlant({ pumps: [...plant.pumps, v] });
                      } else if (plantEquipTab === 'towers') {
                        const v = clone(plant.towers[0]);
                        v.id = `CT-${String(plant.towers.length + 1).padStart(2, '0')}`;
                        onPatchPlant({ towers: [...plant.towers, v] });
                      } else {
                        const v = clone(plant.branches[0]);
                        v.id = `AHU-${String(plant.branches.length + 1).padStart(2, '0')}`;
                        onPatchPlant({ branches: [...plant.branches, v] });
                      }
                      setActivePlantIdx(plant[plantEquipTab].length);
                    }}
                  >
                    <Plus size={14} /> Duplicate Unit
                  </button>
                  {plant[plantEquipTab].length > 1 && (
                    <button
                      className="dangerOutline full"
                      onClick={() => {
                        const next = (plant[plantEquipTab] as Array<unknown>).filter(
                          (_, i) => i !== activePlantIdx
                        );
                        onPatchPlant({ [plantEquipTab]: next } as Partial<Plant>);
                        setActivePlantIdx(Math.max(0, activePlantIdx - 1));
                      }}
                    >
                      <Trash2 size={14} /> Remove Selected
                    </button>
                  )}
                </div>
              </div>
            </section>

            <section className="panel propertiesPanel">
              <div className="panelHead">
                <SlidersHorizontal size={17} color="#1470e9" />
                <h3>Engineering Properties</h3>
              </div>
              <div className="panelBody">
                {plantEquipTab === 'chillers' &&
                  plant.chillers[activePlantIdx] &&
                  (() => {
                    const c = plant.chillers[activePlantIdx];
                    const ix = activePlantIdx;
                    return (
                      <div className="formGrid">
                        <label className="field">
                          <span>Chiller ID</span>
                          <input value={c.id} onChange={(e) => onUpdateChiller(ix, { id: e.target.value })} />
                        </label>
                        <label className="field">
                          <span>Model / Description</span>
                          <input value={c.name} onChange={(e) => onUpdateChiller(ix, { name: e.target.value })} />
                        </label>
                        <label className="field">
                          <span>Capacity (TR)</span>
                          <input type="number" value={c.capacity_tr} onChange={(e) => onUpdateChiller(ix, { capacity_tr: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Nominal kW/TR</span>
                          <input type="number" step={0.001} value={c.nominal_kw_per_tr} onChange={(e) => onUpdateChiller(ix, { nominal_kw_per_tr: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Minimum PLR (%)</span>
                          <input type="number" value={Math.round(c.min_plr * 100)} onChange={(e) => onUpdateChiller(ix, { min_plr: Number(e.target.value) / 100 })} />
                        </label>
                        <label className="field">
                          <span>Maximum PLR (%)</span>
                          <input type="number" value={Math.round(c.max_plr * 100)} onChange={(e) => onUpdateChiller(ix, { max_plr: Number(e.target.value) / 100 })} />
                        </label>
                        <label className="field">
                          <span>Evap Min Flow (m³/h)</span>
                          <input type="number" value={c.evap_min_flow_m3h} onChange={(e) => onUpdateChiller(ix, { evap_min_flow_m3h: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Evap Max Flow (m³/h)</span>
                          <input type="number" value={c.evap_max_flow_m3h} onChange={(e) => onUpdateChiller(ix, { evap_max_flow_m3h: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>CW Design Flow (m³/h)</span>
                          <input type="number" value={c.cond_flow_m3h} onChange={(e) => onUpdateChiller(ix, { cond_flow_m3h: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Rated CHWS (°C)</span>
                          <input type="number" step={0.1} value={c.rated_chws_c} onChange={(e) => onUpdateChiller(ix, { rated_chws_c: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Rated CWE (°C)</span>
                          <input type="number" step={0.1} value={c.rated_cwe_c} onChange={(e) => onUpdateChiller(ix, { rated_cwe_c: Number(e.target.value) })} />
                        </label>
                        <div className="formSpan uploadBox">
                          <div className="flex">
                            <Upload size={18} />
                            <strong>Chiller Part-Load Curve (CSV)</strong>
                            <span
                              className={`status ${c.part_load_curve?.length ? 'good' : 'bad'}`}
                              style={{ marginLeft: 'auto' }}
                            >
                              {c.part_load_curve?.length
                                ? `Manufacturer Curve (${c.part_load_curve.length} pts)`
                                : 'Estimated Polynomial'}
                            </span>
                          </div>
                          <small>Columns: load_pct,kw or load_pct,kw_per_tr</small>
                          <div className="flex">
                            <input
                              type="file"
                              accept=".csv"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  uploadChillerCurve(f)
                                    .then((r) => {
                                      onUpdateChiller(ix, { part_load_curve: r.points });
                                      onNotify(`Kurva part-load ${c.id}: ${r.points.length} titik dimuat.`);
                                    })
                                    .catch((err) => onNotify(String(err)));
                                }
                              }}
                            />
                            {c.part_load_curve?.length ? (
                              <button
                                className="dangerOutline"
                                style={{ padding: '6px 10px', fontSize: 11 }}
                                onClick={() => onUpdateChiller(ix, { part_load_curve: [] })}
                              >
                                Clear Curve
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                {plantEquipTab === 'pumps' &&
                  plant.pumps[activePlantIdx] &&
                  (() => {
                    const p = plant.pumps[activePlantIdx];
                    const ix = activePlantIdx;
                    return (
                      <div className="formGrid">
                        <label className="field">
                          <span>Pump ID</span>
                          <input value={p.id} onChange={(e) => onUpdatePump(ix, { id: e.target.value })} />
                        </label>
                        <label className="field">
                          <span>Service</span>
                          <select value={p.service} onChange={(e) => onUpdatePump(ix, { service: e.target.value as Pump['service'] })}>
                            <option value="chw">CHW</option>
                            <option value="cw">CW</option>
                          </select>
                        </label>
                        <label className="field">
                          <span>Motor Starter</span>
                          <select value={p.starter} onChange={(e) => onUpdatePump(ix, { starter: e.target.value as Pump['starter'] })}>
                            {['VSD', 'DOL', 'STAR_DELTA', 'SOFT_STARTER'].map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          <span>Rated Flow (m³/h)</span>
                          <input type="number" value={p.rated_flow_m3h} onChange={(e) => onUpdatePump(ix, { rated_flow_m3h: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Rated Head (m)</span>
                          <input type="number" step={0.1} value={p.rated_head_m} onChange={(e) => onUpdatePump(ix, { rated_head_m: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Rated Motor (kW)</span>
                          <input type="number" step={0.1} value={p.rated_motor_kw} onChange={(e) => onUpdatePump(ix, { rated_motor_kw: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Pump Efficiency (%)</span>
                          <input type="number" value={Math.round(p.pump_efficiency * 100)} onChange={(e) => onUpdatePump(ix, { pump_efficiency: Number(e.target.value) / 100 })} />
                        </label>
                        <label className="field">
                          <span>Min VSD Hz</span>
                          <input type="number" value={p.min_hz} onChange={(e) => onUpdatePump(ix, { min_hz: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Max VSD Hz</span>
                          <input type="number" value={p.max_hz} onChange={(e) => onUpdatePump(ix, { max_hz: Number(e.target.value) })} />
                        </label>
                      </div>
                    );
                  })()}

                {plantEquipTab === 'towers' &&
                  plant.towers[activePlantIdx] &&
                  (() => {
                    const t = plant.towers[activePlantIdx];
                    const ix = activePlantIdx;
                    return (
                      <div className="formGrid">
                        <label className="field">
                          <span>Cooling Tower ID</span>
                          <input value={t.id} onChange={(e) => onUpdateTower(ix, { id: e.target.value })} />
                        </label>
                        <label className="field">
                          <span>Fan Motor Starter</span>
                          <select value={t.fan_starter} onChange={(e) => onUpdateTower(ix, { fan_starter: e.target.value as Tower['fan_starter'] })}>
                            {['VSD', 'DOL', 'STAR_DELTA', 'SOFT_STARTER'].map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          <span>Rated Heat Rejection (kW)</span>
                          <input type="number" value={t.rated_rejection_kw} onChange={(e) => onUpdateTower(ix, { rated_rejection_kw: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Fan Rated Power (kW)</span>
                          <input type="number" value={t.fan_kw} onChange={(e) => onUpdateTower(ix, { fan_kw: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Min Speed (%)</span>
                          <input type="number" value={t.min_fan_speed_pct} onChange={(e) => onUpdateTower(ix, { min_fan_speed_pct: Number(e.target.value) })} />
                        </label>
                      </div>
                    );
                  })()}

                {plantEquipTab === 'branches' &&
                  plant.branches[activePlantIdx] &&
                  (() => {
                    const b = plant.branches[activePlantIdx];
                    const ix = activePlantIdx;
                    return (
                      <div className="formGrid">
                        <label className="field">
                          <span>Circuit ID</span>
                          <input value={b.id} onChange={(e) => onUpdateBranch(ix, { id: e.target.value })} />
                        </label>
                        <label className="field">
                          <span>Pipe Length (m)</span>
                          <input type="number" value={b.length_m} onChange={(e) => onUpdateBranch(ix, { length_m: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Internal Diameter (mm)</span>
                          <input type="number" value={b.diameter_mm} onChange={(e) => onUpdateBranch(ix, { diameter_mm: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Minor Loss ΣK</span>
                          <input type="number" step={0.1} value={b.minor_k} onChange={(e) => onUpdateBranch(ix, { minor_k: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Equipment ΔP (kPa)</span>
                          <input type="number" value={b.equipment_dp_kpa} onChange={(e) => onUpdateBranch(ix, { equipment_dp_kpa: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Load Share (%)</span>
                          <input type="number" value={b.load_share_pct} onChange={(e) => onUpdateBranch(ix, { load_share_pct: Number(e.target.value) })} />
                        </label>
                        <label className="field">
                          <span>Control Valve Kvs</span>
                          <input type="number" value={b.valve_kvs || 0} onChange={(e) => onUpdateBranch(ix, { valve_kvs: Number(e.target.value) })} />
                        </label>
                      </div>
                    );
                  })()}
              </div>
            </section>
          </div>
        </div>
      ) : (
        /* 3-Column Library Workspace */
        <div className="eqWorkspaceGrid">
          {/* LEFT: Filter Sidebar */}
          <aside className="eqFilterSidebar">
            <div className="eqFilterHeader">
              <h3>Filter Equipment</h3>
              <button className="eqLinkBtn" onClick={resetAllFilters}>
                Reset All
              </button>
            </div>

            <div className="eqSearchInputWrap">
              <Search size={14} />
              <input
                type="text"
                placeholder="Search equipment, model, brand..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>

            {/* Category Group */}
            <div className="eqFilterGroup">
              <button
                className="eqFilterGroupHead"
                onClick={() => setAccordions((a) => ({ ...a, category: !a.category }))}
              >
                <span>Equipment Category</span>
                {accordions.category ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {accordions.category && (
                <div className="eqCheckList">
                  {(['chillers', 'pumps', 'towers', 'hydronic', 'ahu'] as EquipmentCategory[]).map((cat) => (
                    <label key={cat} className="eqCheckItem">
                      <input
                        type="checkbox"
                        checked={activeCategory === cat}
                        onChange={() => handleCategorySwitch(cat)}
                      />
                      <span>
                        {CATEGORY_META[cat].label} <em>({categoryCounts[cat]})</em>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Brand / Manufacturer */}
            <div className="eqFilterGroup">
              <button
                className="eqFilterGroupHead"
                onClick={() => setAccordions((a) => ({ ...a, brand: !a.brand }))}
              >
                <span>Brand / Manufacturer</span>
                {accordions.brand ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {accordions.brand && (
                <>
                  <div className="eqSearchInputWrap small">
                    <Search size={12} />
                    <input
                      type="text"
                      placeholder="Search brand..."
                      value={brandSearch}
                      onChange={(e) => setBrandSearch(e.target.value)}
                    />
                  </div>
                  <div className="eqCheckList">
                    {brandFacets.map(([brand, count]) => (
                      <label key={brand} className="eqCheckItem">
                        <input
                          type="checkbox"
                          checked={selectedBrands.includes(brand)}
                          onChange={() => toggleArr(selectedBrands, brand, setSelectedBrands)}
                        />
                        <span>
                          {brand} <em>({count})</em>
                        </span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Sub-type */}
            <div className="eqFilterGroup">
              <button
                className="eqFilterGroupHead"
                onClick={() => setAccordions((a) => ({ ...a, subtype: !a.subtype }))}
              >
                <span>{catMeta.subTypeLabel}</span>
                {accordions.subtype ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {accordions.subtype && (
                <div className="eqCheckList">
                  {subTypeFacets.map(([sub, count]) => (
                    <label key={sub} className="eqCheckItem">
                      <input
                        type="checkbox"
                        checked={selectedSubTypes.includes(sub)}
                        onChange={() => toggleArr(selectedSubTypes, sub, setSelectedSubTypes)}
                      />
                      <span>
                        {sub} <em>({count})</em>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Capacity Range */}
            <div className="eqFilterGroup">
              <button
                className="eqFilterGroupHead"
                onClick={() => setAccordions((a) => ({ ...a, capacity: !a.capacity }))}
              >
                <span>{catMeta.capLabel}</span>
                {accordions.capacity ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {accordions.capacity && (
                <div className="eqRangeRow">
                  <label>
                    <small>From</small>
                    <input
                      type="number"
                      placeholder="100"
                      value={capFrom}
                      onChange={(e) => {
                        setCapFrom(e.target.value);
                        setCurrentPage(1);
                      }}
                    />
                  </label>
                  <span className="eqRangeTo">To</span>
                  <label>
                    <small>&nbsp;</small>
                    <input
                      type="number"
                      placeholder="5,000"
                      value={capTo}
                      onChange={(e) => {
                        setCapTo(e.target.value);
                        setCurrentPage(1);
                      }}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Refrigerant / Extra Filter */}
            <div className="eqFilterGroup">
              <button
                className="eqFilterGroupHead"
                onClick={() => setAccordions((a) => ({ ...a, extra: !a.extra }))}
              >
                <span>{catMeta.extraFilterLabel}</span>
                {accordions.extra ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {accordions.extra && (
                <select
                  className="eqFilterSelect"
                  value={extraFilter}
                  onChange={(e) => {
                    setExtraFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="ALL">All {catMeta.extraFilterLabel}s</option>
                  {extraFilterOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Status Filter */}
            <div className="eqFilterGroup">
              <button
                className="eqFilterGroupHead"
                onClick={() => setAccordions((a) => ({ ...a, status: !a.status }))}
              >
                <span>Status</span>
                {accordions.status ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {accordions.status && (
                <div className="eqCheckList">
                  {(['Approved', 'Draft', 'Inactive'] as EquipmentStatus[]).map((st) => (
                    <label key={st} className="eqCheckItem">
                      <input
                        type="checkbox"
                        checked={selectedStatuses.includes(st)}
                        onChange={() => toggleArr(selectedStatuses, st, setSelectedStatuses)}
                      />
                      <span>
                        {st} <em>({statusFacets[st]})</em>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <button
              className="primaryButton full eqApplyFilterBtn"
              onClick={() => setCurrentPage(1)}
            >
              <Filter size={14} /> Apply Filters
            </button>
          </aside>

          {/* CENTER: Cards + Table Catalog */}
          <section className="eqCatalogPanel">
            <div className="eqCatalogToolbar">
              <div className="eqCatalogTitle">
                <span className="eqCatalogIcon">
                  <CatIcon size={16} />
                </span>
                <h2>
                  {catMeta.shortLabel} Models <span>({filteredItems.length})</span>
                </h2>
              </div>

              <div className="eqCatalogControls">
                <div className="eqViewSwitch">
                  <button
                    className={catalogView === 'cards' ? 'active' : ''}
                    onClick={() => setCatalogView('cards')}
                  >
                    <LayoutGrid size={14} /> Cards
                  </button>
                  <button
                    className={catalogView === 'table' ? 'active' : ''}
                    onClick={() => setCatalogView('table')}
                  >
                    <Table2 size={14} /> Table
                  </button>
                </div>

                <label className="eqSortSelect">
                  <span>Sort by</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  >
                    <option value="cap_desc">Capacity (High - Low)</option>
                    <option value="cap_asc">Capacity (Low - High)</option>
                    <option value="eff_desc">Efficiency (High - Low)</option>
                    <option value="model_asc">Model (A - Z)</option>
                  </select>
                </label>
              </div>
            </div>

            {loading ? (
              <div className="eqEmptyState">Loading equipment library...</div>
            ) : filteredItems.length === 0 ? (
              <div className="eqEmptyState">
                <Database size={28} />
                <strong>No equipment models match current filters</strong>
                <p>Try resetting filters or adding a new equipment model.</p>
                <button className="outlineButton" onClick={resetAllFilters}>
                  Reset All Filters
                </button>
              </div>
            ) : (
              <>
                {/* Featured 4-Card Strip (in Cards view, matching the mockup!) */}
                {catalogView === 'cards' && (
                  <div className="eqCardsGrid">
                    {pagedItems.slice(0, 4).map((item) => {
                      const isSelected = selectedItem?.id === item.id;
                      return (
                        <div
                          key={item.id}
                          role="button"
                          tabIndex={0}
                          className={`eqModelCard ${isSelected ? 'selected' : ''}`}
                          onClick={() => setSelectedId(item.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') setSelectedId(item.id);
                          }}
                        >
                          <div className={`eqCardCheck ${isSelected ? 'checked' : ''}`}>
                            {isSelected && <Check size={12} strokeWidth={3} />}
                          </div>
                          <div className="eqCardImageBox">
                            <EquipmentThumbnail item={item} size="card" />
                          </div>
                          <div className="eqCardBrandRow">
                            <BrandBadge brand={item.brand} />
                          </div>
                          <div className="eqCardModel">{item.model}</div>
                          <div className="eqCardSub">{item.sub_type} {catMeta.shortLabel}</div>
                          <div className="eqCardCapPill num">
                            {fmt(item.capacity_value, 0)} {item.capacity_unit}
                          </div>
                          <div className="eqCardEff num">
                            {item.efficiency_label}: <b>{fmt(item.efficiency_value, item.efficiency_value < 10 ? 2 : 1)}</b>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Paginated Specification Table */}
                <div className="eqTableWrap">
                  <table className="eqTable">
                    <thead>
                      <tr>
                        <th style={{ width: 32 }}></th>
                        <th>Brand</th>
                        <th>Model</th>
                        <th>{catMeta.subTypeLabel}</th>
                        <th>{catMeta.capLabel}</th>
                        <th>
                          {activeCategory === 'chillers'
                            ? 'COP (IPLV)'
                            : itemEfficiencyHeader(activeCategory)}
                        </th>
                        <th>{catMeta.extraFilterLabel}</th>
                        <th>Status</th>
                        <th style={{ width: 36 }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedItems.map((item) => {
                        const isSelected = selectedItem?.id === item.id;
                        return (
                          <tr
                            key={item.id}
                            className={isSelected ? 'selected' : ''}
                            onClick={() => setSelectedId(item.id)}
                          >
                            <td>
                              <span className={`eqRowBox ${isSelected ? 'checked' : ''}`}>
                                {isSelected && <Check size={11} strokeWidth={3} />}
                              </span>
                            </td>
                            <td>
                              <BrandBadge brand={item.brand} />
                            </td>
                            <td className="eqCellModel">{item.model}</td>
                            <td>{item.sub_type}</td>
                            <td className="num">
                              <b>{fmt(item.capacity_value, 0)}</b>
                            </td>
                            <td className="num">
                              {fmt(item.efficiency_value, item.efficiency_value < 10 ? 2 : 1)}
                              {item.efficiency_iplv ? (
                                <span className="eqMutedSmall"> ({fmt(item.efficiency_iplv, 2)})</span>
                              ) : null}
                            </td>
                            <td>{item.refrigerant || '—'}</td>
                            <td>
                              <StatusPill status={item.status} />
                            </td>
                            <td
                              className="eqRowActionsCell"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRowMenuId(rowMenuId === item.id ? null : item.id);
                              }}
                            >
                              <button
                                className="eqIconBtn"
                                aria-label={`Actions for ${item.model}`}
                              >
                                <MoreHorizontal size={15} />
                              </button>
                              {rowMenuId === item.id && (
                                <div className="eqRowMenu">
                                  <button
                                    onClick={() => {
                                      setRowMenuId(null);
                                      setSelectedId(item.id);
                                    }}
                                  >
                                    <Info size={13} /> Inspect
                                  </button>
                                  <button
                                    onClick={() => {
                                      setRowMenuId(null);
                                      setModelModal({ mode: 'edit', item });
                                    }}
                                  >
                                    <Edit3 size={13} /> Edit Specs
                                  </button>
                                  <button
                                    onClick={() => {
                                      setRowMenuId(null);
                                      setApplyTargetIdx(0);
                                      setApplyMode('replace');
                                      setApplyModalItem(item);
                                    }}
                                  >
                                    <Wrench size={13} /> Use in Active Plant
                                  </button>
                                  <button
                                    onClick={() => {
                                      setRowMenuId(null);
                                      handleDuplicate(item);
                                    }}
                                  >
                                    <Copy size={13} /> Duplicate
                                  </button>
                                  <button
                                    onClick={() => {
                                      setRowMenuId(null);
                                      handleStatusChange(
                                        item,
                                        item.status === 'Approved' ? 'Draft' : 'Approved'
                                      );
                                    }}
                                  >
                                    <CheckCircle2 size={13} />
                                    {item.status === 'Approved' ? 'Set Draft' : 'Approve'}
                                  </button>
                                  <button
                                    className="danger"
                                    onClick={() => {
                                      setRowMenuId(null);
                                      handleDeleteModel(item);
                                    }}
                                  >
                                    <Trash2 size={13} /> Delete
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Footer */}
                <div className="eqPaginationFooter">
                  <span className="eqShowingText">
                    Showing {(safePage - 1) * pageSize + 1} –{' '}
                    {Math.min(safePage * pageSize, filteredItems.length)} of {filteredItems.length}{' '}
                    models
                  </span>

                  <div className="eqPageButtons">
                    <button
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      aria-label="Previous page"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                      .slice(0, 7)
                      .map((p) => (
                        <button
                          key={p}
                          className={p === safePage ? 'active' : ''}
                          onClick={() => setCurrentPage(p)}
                        >
                          {p}
                        </button>
                      ))}
                    <button
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      aria-label="Next page"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>

                  <label className="eqRowsPerPage">
                    <span>Rows per page</span>
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                    >
                      <option value={8}>8</option>
                      <option value={12}>12</option>
                      <option value={20}>20</option>
                    </select>
                  </label>
                </div>
              </>
            )}
          </section>

          {/* RIGHT: Equipment Detail Inspector */}
          <section className="eqInspectorPanel">
            {!selectedItem ? (
              <div className="eqEmptyState">Select an equipment model to inspect technical specifications.</div>
            ) : (
              <>
                {/* Top Header */}
                <div className="eqInspectorHeader">
                  <div className="eqInspectorBrandTitle">
                    <BrandBadge brand={selectedItem.brand} large />
                    <div>
                      <h2>{selectedItem.model}</h2>
                      <p>{selectedItem.equipment_type}</p>
                    </div>
                  </div>
                  <div className="eqInspectorHeaderActions">
                    <StatusPill status={selectedItem.status} />
                    <button
                      className="subButton"
                      onClick={() => {
                        setApplyTargetIdx(0);
                        setApplyMode('replace');
                        setApplyModalItem(selectedItem);
                      }}
                      title="Assign this equipment model to the active TIIS simulation plant"
                    >
                      <Wrench size={13} /> Use in Plant
                    </button>
                    <button
                      className="subButton"
                      onClick={() => setModelModal({ mode: 'edit', item: selectedItem })}
                      title="Edit engineering specifications"
                    >
                      <Edit3 size={13} /> Edit
                    </button>
                  </div>
                </div>

                {/* Hero Equipment Preview + Quick Identity */}
                <div className="eqHeroStrip">
                  <div className="eqHeroImage">
                    <EquipmentThumbnail item={selectedItem} size="hero" />
                  </div>
                  <div className="eqHeroMeta">
                    <div>
                      <span>Brand</span>
                      <b>: {selectedItem.brand}®</b>
                    </div>
                    <div>
                      <span>Model</span>
                      <b>: {selectedItem.model}</b>
                    </div>
                    <div>
                      <span>Type</span>
                      <b>: {selectedItem.equipment_type}</b>
                    </div>
                    <div>
                      <span>Capacity</span>
                      <b className="num">
                        : {fmt(selectedItem.capacity_value, 0)} {selectedItem.capacity_unit}
                        {selectedItem.secondary_capacity ? ` (${selectedItem.secondary_capacity})` : ''}
                      </b>
                    </div>
                    <div className="eqHeroSplit">
                      <div>
                        <span>Series</span>
                        <b>: {selectedItem.series || 'Standard'}</b>
                      </div>
                      <div>
                        <span>Version</span>
                        <b>: {selectedItem.version || 'Rev. A'}</b>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 5 Sub-Tabs */}
                <div className="eqInspectorTabs">
                  {(
                    [
                      ['general', 'General', Info],
                      ['performance', 'Performance', Activity],
                      ['curves', 'Curves', FileSpreadsheet],
                      ['documents', 'Documents', FileText],
                      ['lifecycle', 'Lifecycle', History],
                    ] as const
                  ).map(([key, label, Icon]) => (
                    <button
                      key={key}
                      className={inspectorTab === key ? 'active' : ''}
                      onClick={() => setInspectorTab(key)}
                    >
                      <Icon size={14} /> {label}
                    </button>
                  ))}
                </div>

                {/* Inspector Tab Content */}
                <div className="eqInspectorBody">
                  {inspectorTab === 'general' && (
                    <div className="eqGeneralGrid">
                      {/* Left Column: Key Technical Data + Operating Limits */}
                      <div className="eqGeneralCol">
                        <div className="eqSubCard">
                          <div className="eqSubCardHead">
                            <Settings2 size={14} color="#126dec" />
                            <h3>Key Technical Data</h3>
                          </div>
                          <div className="eqSpecList">
                            {buildKeyTechnicalRows(selectedItem).map(([label, val]) => (
                              <div key={label} className="eqSpecRow">
                                <span>{label}</span>
                                <b className="num">: {val}</b>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="eqSubCard">
                          <div className="eqSubCardHead">
                            <SlidersHorizontal size={14} color="#126dec" />
                            <h3>Operating Limits</h3>
                          </div>
                          <div className="eqSpecList">
                            {selectedItem.operating_limits.map((lim) => (
                              <div key={lim.label} className="eqSpecRow">
                                <span>{lim.label}</span>
                                <b className="num">: {lim.range}</b>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Right Column: Performance Curves (Thumbnail) + Files */}
                      <div className="eqGeneralCol">
                        <div className="eqSubCard">
                          <div className="eqSubCardHead">
                            <Activity size={14} color="#126dec" />
                            <h3>Performance Curves (Thumbnail)</h3>
                            <span
                              className={`eqDataSourceBadge ${
                                selectedItem.is_reference_synthetic ? 'synthetic' : 'validated'
                              }`}
                            >
                              {selectedItem.is_reference_synthetic ? 'Reference Synthetic' : 'CSV Imported'}
                            </span>
                          </div>
                          <div className="eqCurveThumbGrid">
                            {CATEGORY_META[selectedItem.category].curveKeys.map((ck, idx) => {
                              const pts = selectedItem.curves[ck] || [];
                              const title = CATEGORY_META[selectedItem.category].curveTitles[idx];
                              const xLbl = CATEGORY_META[selectedItem.category].curveXLabels[idx];
                              const yLbl = CATEGORY_META[selectedItem.category].curveYLabels[idx];
                              return (
                                <div
                                  key={ck}
                                  className="eqThumbChartCard"
                                  onClick={() => setInspectorTab('performance')}
                                  title="Click to inspect full-size performance curve"
                                >
                                  <div className="eqThumbTitle">{title}</div>
                                  <div className="eqThumbChartBox">
                                    <ResponsiveContainer width="100%" height={98}>
                                      <LineChart data={pts} margin={{ top: 6, right: 8, left: -22, bottom: 0 }}>
                                        <CartesianGrid strokeDasharray="2 2" stroke="#e2ebf6" />
                                        <XAxis dataKey="x" tick={{ fontSize: 9, fill: '#647792' }} />
                                        <YAxis tick={{ fontSize: 9, fill: '#647792' }} domain={['auto', 'auto']} />
                                        <Tooltip
                                          contentStyle={{ fontSize: 11, borderRadius: 8, padding: '5px 8px' }}
                                          formatter={(v: number) => [v, yLbl]}
                                          labelFormatter={(l) => `${xLbl}: ${l}`}
                                        />
                                        <Line
                                          type="monotone"
                                          dataKey="y"
                                          stroke="#126dec"
                                          strokeWidth={2}
                                          dot={{ r: 2.2, fill: '#126dec' }}
                                          isAnimationActive={false}
                                        />
                                      </LineChart>
                                    </ResponsiveContainer>
                                  </div>
                                  <div className="eqThumbAxis">{xLbl}</div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="eqSubCard">
                          <div className="eqSubCardHead">
                            <FileText size={14} color="#dc2626" />
                            <h3>Performance Curve Files</h3>
                          </div>
                          <div className="eqFileList">
                            {selectedItem.documents.length === 0 ? (
                              <p className="eqMutedEmpty">No curve files attached yet.</p>
                            ) : (
                              selectedItem.documents.map((doc) => (
                                <div key={doc.name} className="eqFileRow">
                                  <span className={`eqDocIcon ${doc.doc_type === 'CSV' ? 'csv' : 'pdf'}`}>
                                    {doc.doc_type}
                                  </span>
                                  <span className="eqFileName">{doc.name}</span>
                                  <small className="eqFileSize num">{doc.size}</small>
                                  <button
                                    className="eqIconBtn"
                                    title="Export curves as CSV"
                                    onClick={() => handleDownloadCurveCsv(selectedItem)}
                                  >
                                    <Download size={14} />
                                  </button>
                                  <button
                                    className="eqIconBtn danger"
                                    title="Remove document"
                                    onClick={() => handleRemoveDocument(doc.name)}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {inspectorTab === 'performance' && (
                    <div className="eqPerfFullGrid">
                      {CATEGORY_META[selectedItem.category].curveKeys.map((ck, idx) => {
                        const pts = selectedItem.curves[ck] || [];
                        const title = CATEGORY_META[selectedItem.category].curveTitles[idx];
                        const xLbl = CATEGORY_META[selectedItem.category].curveXLabels[idx];
                        const yLbl = CATEGORY_META[selectedItem.category].curveYLabels[idx];
                        return (
                          <div key={ck} className="eqSubCard">
                            <div className="eqSubCardHead">
                              <Activity size={14} color="#126dec" />
                              <h3>{title}</h3>
                            </div>
                            <div style={{ width: '100%', height: 185 }}>
                              <ResponsiveContainer>
                                <LineChart data={pts} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                                  <CartesianGrid strokeDasharray="3 3" stroke="#e2ebf6" />
                                  <XAxis
                                    dataKey="x"
                                    tick={{ fontSize: 11, fill: '#475569' }}
                                    label={{ value: xLbl, position: 'insideBottom', offset: -4, fontSize: 10, fill: '#64748b' }}
                                  />
                                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} domain={['auto', 'auto']} />
                                  <Tooltip
                                    contentStyle={{ fontSize: 12, borderRadius: 8 }}
                                    formatter={(v: number) => [v, yLbl]}
                                    labelFormatter={(l) => `${xLbl}: ${l}`}
                                  />
                                  <Line type="monotone" dataKey="y" stroke="#126dec" strokeWidth={2.5} dot={{ r: 3.5, fill: '#126dec' }} />
                                </LineChart>
                              </ResponsiveContainer>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {inspectorTab === 'curves' && (
                    <div className="eqSubCard">
                      <div className="eqSubCardHead">
                        <FileSpreadsheet size={14} color="#126dec" />
                        <h3>Simulation Curve Data</h3>
                        <div className="push flex">
                          <button
                            className="subButton"
                            onClick={() => handleDownloadCurveCsv(selectedItem)}
                          >
                            <Download size={13} /> Export CSV
                          </button>
                          {(selectedItem.category === 'chillers' || selectedItem.category === 'pumps') && (
                            <button
                              className="primaryButton"
                              style={{ padding: '6px 12px', fontSize: 12 }}
                              onClick={() => curveFileInputRef.current?.click()}
                            >
                              <Upload size={13} /> Upload Curve CSV
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="eqMutedEmpty" style={{ marginBottom: 10 }}>
                        {selectedItem.category === 'chillers'
                          ? 'Chiller part-load CSV format: load_pct,kw or load_pct,kw_per_tr'
                          : selectedItem.category === 'pumps'
                          ? 'Pump H-Q CSV format: flow_m3h,head_m,efficiency_pct'
                          : 'Tabular performance series used for equipment inspection.'}
                      </p>
                      <div className="tableScroller">
                        {selectedItem.category === 'chillers' ? (
                          <table className="dataTable" style={{ minWidth: 0 }}>
                            <thead>
                              <tr>
                                <th>Load (%)</th>
                                <th>Power (kW)</th>
                                <th>Efficiency (kW/TR)</th>
                                <th>COP</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(selectedItem.part_load_curve || []).map((pt, i) => (
                                <tr key={i}>
                                  <td className="num">{fmt(pt.load_pct, 1)}%</td>
                                  <td className="num">{fmt(pt.kw, 1)}</td>
                                  <td className="num">{fmt(pt.kw_per_tr, 3)}</td>
                                  <td className="num">
                                    {pt.kw_per_tr ? fmt(3.51685 / pt.kw_per_tr, 2) : '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : selectedItem.category === 'pumps' ? (
                          <table className="dataTable" style={{ minWidth: 0 }}>
                            <thead>
                              <tr>
                                <th>Flow (m³/h)</th>
                                <th>Head (m)</th>
                                <th>Pump Efficiency (%)</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(selectedItem.pump_curve || []).map((pt, i) => (
                                <tr key={i}>
                                  <td className="num">{fmt(pt.flow_m3h, 1)}</td>
                                  <td className="num">{fmt(pt.head_m, 2)}</td>
                                  <td className="num">{fmt(pt.efficiency_pct, 1)}%</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : (
                          <table className="dataTable" style={{ minWidth: 0 }}>
                            <thead>
                              <tr>
                                <th>{catMeta.curveXLabels[0]}</th>
                                <th>{catMeta.curveYLabels[0]}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(selectedItem.curves[catMeta.curveKeys[0]] || []).map((pt, i) => (
                                <tr key={i}>
                                  <td className="num">{pt.x}</td>
                                  <td className="num">{pt.y}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    </div>
                  )}

                  {inspectorTab === 'documents' && (
                    <div className="eqSubCard">
                      <div className="eqSubCardHead">
                        <FileText size={14} color="#dc2626" />
                        <h3>Engineering Submittals &amp; Curve Files</h3>
                        <button
                          className="outlineButton push"
                          style={{ padding: '6px 12px', fontSize: 12 }}
                          onClick={() => pdfFileInputRef.current?.click()}
                        >
                          <Upload size={13} /> Attach Document
                        </button>
                      </div>
                      <div className="eqFileList">
                        {selectedItem.documents.map((doc) => (
                          <div key={doc.name} className="eqFileRow">
                            <span className={`eqDocIcon ${doc.doc_type === 'CSV' ? 'csv' : 'pdf'}`}>
                              {doc.doc_type}
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div className="eqFileName">{doc.name}</div>
                              <small className="eqMutedSmall">Uploaded {doc.uploaded_at}</small>
                            </div>
                            <small className="eqFileSize num">{doc.size}</small>
                            <button
                              className="eqIconBtn"
                              title="Export CSV"
                              onClick={() => handleDownloadCurveCsv(selectedItem)}
                            >
                              <Download size={14} />
                            </button>
                            <button
                              className="eqIconBtn danger"
                              title="Remove"
                              onClick={() => handleRemoveDocument(doc.name)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {inspectorTab === 'lifecycle' && (
                    <div className="eqSubCard">
                      <div className="eqSubCardHead">
                        <History size={14} color="#126dec" />
                        <h3>Approval &amp; Revision History</h3>
                        <div className="push flex">
                          {(['Approved', 'Draft', 'Inactive'] as EquipmentStatus[]).map((st) => (
                            <button
                              key={st}
                              className={`subButton ${selectedItem.status === st ? 'active' : ''}`}
                              style={{ padding: '5px 10px', fontSize: 11 }}
                              onClick={() => handleStatusChange(selectedItem, st)}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="eqLifecycleList">
                        {selectedItem.lifecycle.map((entry, idx) => (
                          <div key={idx} className="eqLifecycleItem">
                            <div className="eqLifecycleDot" />
                            <div>
                              <strong>{entry.action}</strong> · <span>{entry.actor}</span>
                              <small>{entry.timestamp.slice(0, 16).replace('T', ' ')}</small>
                              {entry.note && <p>{entry.note}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom Action Bar (matches mockup footer!) */}
                <div className="eqInspectorFooter">
                  <button
                    className="outlineButton"
                    onClick={() => pdfFileInputRef.current?.click()}
                  >
                    <FileText size={14} /> Import PDF
                  </button>
                  <button
                    className="outlineButton"
                    onClick={() => curveFileInputRef.current?.click()}
                  >
                    <Upload size={14} /> Upload Curve
                  </button>
                  <button
                    className="outlineButton"
                    onClick={() => handleDuplicate(selectedItem)}
                  >
                    <Copy size={14} /> Duplicate
                  </button>
                  <button
                    className={`eqApproveBtn ${selectedItem.status === 'Approved' ? 'isApproved' : ''}`}
                    onClick={() =>
                      handleStatusChange(
                        selectedItem,
                        selectedItem.status === 'Approved' ? 'Draft' : 'Approved'
                      )
                    }
                  >
                    <CheckCircle2 size={15} />
                    {selectedItem.status === 'Approved' ? 'Approved' : 'Approve'}
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* Add / Edit Model Modal */}
      {modelModal && (
        <EquipmentModelModal
          mode={modelModal.mode}
          initialCategory={activeCategory}
          initialItem={modelModal.item}
          onClose={() => setModelModal(null)}
          onSave={async (item) => {
            try {
              const saved =
                modelModal.mode === 'add'
                  ? await createEquipmentModel(item)
                  : await updateEquipmentModel(item);
              setCatalog((prev) =>
                modelModal.mode === 'add'
                  ? [saved, ...prev]
                  : prev.map((x) => (x.id === saved.id ? saved : x))
              );
              setActiveCategory(saved.category);
              setSelectedId(saved.id);
              setModelModal(null);
              onNotify(
                modelModal.mode === 'add'
                  ? `Model "${saved.brand} ${saved.model}" ditambahkan ke library.`
                  : `Model "${saved.brand} ${saved.model}" diperbarui.`
              );
            } catch (e) {
              onNotify(String(e));
            }
          }}
        />
      )}

      {/* Use in Active Plant Modal */}
      {applyModalItem && (
        <div className="eqModalBackdrop" onClick={() => setApplyModalItem(null)}>
          <div className="eqModalCard" onClick={(e) => e.stopPropagation()}>
            <div className="eqModalHead">
              <h3>Assign Equipment to Active Plant</h3>
              <button className="eqIconBtn" onClick={() => setApplyModalItem(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="eqModalBody">
              <p style={{ marginTop: 0, fontSize: 13, color: '#334155' }}>
                Apply <b>{applyModalItem.brand} {applyModalItem.model}</b> ({fmt(applyModalItem.capacity_value, 0)}{' '}
                {applyModalItem.capacity_unit}) to <b>{plant.name}</b>:
              </p>
              <div className="eqRadioRow">
                <label>
                  <input
                    type="radio"
                    checked={applyMode === 'replace'}
                    onChange={() => setApplyMode('replace')}
                  />
                  Replace existing unit in Plant
                </label>
                <label>
                  <input
                    type="radio"
                    checked={applyMode === 'add'}
                    onChange={() => setApplyMode('add')}
                  />
                  Add as new unit in Plant
                </label>
              </div>
              {applyMode === 'replace' && (
                <label className="field" style={{ marginTop: 12 }}>
                  <span>Target Plant Unit</span>
                  <select
                    value={applyTargetIdx}
                    onChange={(e) => setApplyTargetIdx(Number(e.target.value))}
                  >
                    {(applyModalItem.category === 'chillers'
                      ? plant.chillers
                      : applyModalItem.category === 'pumps'
                      ? plant.pumps
                      : applyModalItem.category === 'towers'
                      ? plant.towers
                      : plant.branches
                    ).map((u, idx) => (
                      <option key={u.id} value={idx}>
                        {u.id}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="note" style={{ marginTop: 14 }}>
                <Info size={14} /> Rating, flow limits, and curves will be copied into the active simulation model. Re-run simulation afterwards to inspect updated plant performance.
              </div>
            </div>
            <div className="eqModalFoot">
              <button className="outlineButton" onClick={() => setApplyModalItem(null)}>
                Cancel
              </button>
              <button className="primaryButton" onClick={executeApplyToPlant}>
                <CheckCircle2 size={14} /> Apply to Plant
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function itemEfficiencyHeader(cat: EquipmentCategory): string {
  if (cat === 'pumps') return 'Pump Eff. (%)';
  if (cat === 'towers') return 'kW Rej / kW Fan';
  if (cat === 'hydronic') return 'Design ΔP (kPa)';
  return 'Thermal/Fan';
}

function buildKeyTechnicalRows(item: EquipmentCatalogItem): [string, string][] {
  const s = item.specs || {};
  if (item.category === 'chillers') {
    return [
      ['Capacity (Cooling)', `${fmt(item.capacity_value, 0)} RT (${fmt(Number(s.capacity_kw || item.capacity_value * 3.51685), 0)} kW)`],
      ['COP (Full Load)', `${fmt(Number(s.cop_full_load ?? item.efficiency_value), 2)} (${fmt(Number(s.kw_per_tr ?? 3.51685 / item.efficiency_value), 3)} kW/TR)`],
      ['COP (IPLV)', `${fmt(Number(s.cop_iplv ?? item.efficiency_iplv ?? item.efficiency_value), 2)} (${fmt(Number(s.kw_per_tr_iplv ?? 3.51685 / (item.efficiency_iplv || item.efficiency_value)), 3)} kW/TR)`],
      ['Chilled Water Flow', `${fmt(Number(s.chw_flow_gpm || 0), 0)} gpm (${fmt(Number(s.chw_flow_m3h || 0), 0)} m³/h)`],
      ['Chilled Water ΔP', `${fmt(Number(s.chw_dp_ft || 0), 1)} ft H₂O (${fmt(Number(s.chw_dp_kpa || 0), 1)} kPa)`],
      ['Condenser Water Flow', Number(s.cw_flow_m3h) > 0 ? `${fmt(Number(s.cw_flow_gpm), 0)} gpm (${fmt(Number(s.cw_flow_m3h), 0)} m³/h)` : 'Air-Cooled'],
      ['Condenser Water ΔP', Number(s.cw_dp_kpa) > 0 ? `${fmt(Number(s.cw_dp_ft), 1)} ft H₂O (${fmt(Number(s.cw_dp_kpa), 1)} kPa)` : 'N/A'],
      ['Refrigerant', String(s.refrigerant || item.refrigerant || 'R-134a')],
      ['Compressor Type', String(s.compressor_type || 'Centrifugal')],
      ['No. of Compressors', String(s.compressors_count ?? 1)],
      ['Power Input (FL)', `${fmt(Number(s.power_input_kw || 0), 1)} kW`],
      ['Voltage / Frequency', String(s.voltage_freq || '3Φ, 380–415 V, 50 Hz')],
    ];
  }
  if (item.category === 'pumps') {
    return [
      ['Service Loop', String(s.service || 'chw').toUpperCase()],
      ['Motor Starter', String(s.starter || 'VSD')],
      ['Rated Flow', `${fmt(Number(s.rated_flow_m3h ?? item.capacity_value), 0)} m³/h`],
      ['Rated Head', `${fmt(Number(s.rated_head_m ?? 25), 1)} m`],
      ['Rated Motor Power', `${fmt(Number(s.rated_motor_kw ?? 38), 1)} kW`],
      ['Pump Efficiency', `${fmt(Number(s.pump_efficiency ?? 0.8) * 100, 1)}%`],
      ['Motor Efficiency', `${fmt(Number(s.motor_efficiency ?? 0.94) * 100, 1)}%`],
      ['Frequency Range', `${s.min_hz ?? 30} – ${s.max_hz ?? 50} Hz`],
      ['Flange Size', String(s.flange_dn || 'DN150')],
      ['Voltage / Frequency', String(s.voltage_freq || '3Φ, 380–415 V, 50 Hz')],
    ];
  }
  if (item.category === 'towers') {
    return [
      ['Rated Heat Rejection', `${fmt(Number(s.rated_rejection_kw ?? item.capacity_value), 0)} kW`],
      ['Fan Motor Starter', String(s.fan_starter || 'VSD')],
      ['Fan Rated Power', `${fmt(Number(s.fan_kw ?? 26), 1)} kW`],
      ['Min Fan Speed', `${fmt(Number(s.min_fan_speed_pct ?? 45), 0)}%`],
      ['Design Wet-Bulb', `${fmt(Number(s.design_wet_bulb_c ?? 26.5), 1)} °C`],
      ['Design CWR / CWS', `${fmt(Number(s.design_cwr_c ?? 35), 1)} / ${fmt(Number(s.design_cws_c ?? 29.5), 1)} °C`],
      ['Design Approach', `${fmt(Number(s.design_approach_c ?? 3.0), 1)} °C`],
      ['Design CW Flow', `${fmt(Number(s.design_cw_flow_m3h ?? 560), 0)} m³/h`],
    ];
  }
  if (item.category === 'hydronic') {
    return [
      ['Nominal Diameter', `DN${s.diameter_mm ?? 200}`],
      ['Valve Kvs', `${fmt(Number(s.valve_kvs ?? item.capacity_value), 0)}`],
      ['Equipment Design ΔP', `${fmt(Number(s.equipment_dp_kpa ?? 35), 1)} kPa`],
      ['Pressure Rating', String(s.pressure_rating || 'PN16')],
      ['Actuator / Control', String(s.actuator || 'Modulating 0–10V')],
      ['Body Material', String(s.body_material || 'Ductile Iron')],
    ];
  }
  return [
    ['Cooling Capacity', `${fmt(Number(s.cooling_capacity_tr ?? item.capacity_value), 1)} TR (${fmt(Number(s.cooling_capacity_kw ?? item.capacity_value * 3.51685), 1)} kW)`],
    ['Design Airflow', `${fmt(Number(s.airflow_cfm ?? 35000), 0)} CFM (${fmt(Number(s.airflow_cmh ?? 59000), 0)} m³/h)`],
    ['CHW Flow', `${fmt(Number(s.chw_flow_m3h ?? 45), 1)} m³/h`],
    ['Coil Pressure Drop', `${fmt(Number(s.coil_dp_kpa ?? 38), 1)} kPa`],
    ['Fan Power', `${fmt(Number(s.fan_power_kw ?? 15), 2)} kW`],
    ['External Static Pressure', `${fmt(Number(s.external_static_pa ?? 650), 0)} Pa`],
    ['Max Terminal CHWS', `${fmt(Number(s.max_terminal_chws_c ?? 9.0), 1)} °C`],
  ];
}

function EquipmentModelModal({
  mode,
  initialCategory,
  initialItem,
  onClose,
  onSave,
}: {
  mode: 'add' | 'edit';
  initialCategory: EquipmentCategory;
  initialItem?: EquipmentCatalogItem;
  onClose: () => void;
  onSave: (item: EquipmentCatalogItem) => Promise<void>;
}) {
  const [category, setCategory] = useState<EquipmentCategory>(initialItem?.category || initialCategory);
  const [brand, setBrand] = useState(initialItem?.brand || 'YORK');
  const [model, setModel] = useState(initialItem?.model || '');
  const [series, setSeries] = useState(initialItem?.series || 'YVWA');
  const [version, setVersion] = useState(initialItem?.version || 'Rev. A');
  const [subType, setSubType] = useState(initialItem?.sub_type || 'Water-Cooled');
  const [status, setStatus] = useState<EquipmentStatus>(initialItem?.status || 'Draft');
  const [capacity, setCapacity] = useState<number>(initialItem?.capacity_value || 1000);
  const [efficiency, setEfficiency] = useState<number>(initialItem?.efficiency_value || 6.3);
  const [iplv, setIplv] = useState<number>(initialItem?.efficiency_iplv || 6.75);
  const [refrigerant, setRefrigerant] = useState(initialItem?.refrigerant || 'R-134a');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!model.trim() || !brand.trim()) return;
    setSaving(true);
    const capUnit =
      category === 'chillers'
        ? 'RT'
        : category === 'pumps'
        ? 'm³/h'
        : category === 'towers'
        ? 'kW'
        : category === 'hydronic'
        ? 'Kvs'
        : 'TR';
    const effLabel =
      category === 'chillers'
        ? 'COP'
        : category === 'pumps'
        ? 'Pump Eff. (%)'
        : category === 'towers'
        ? 'kW Rej / kW Fan'
        : category === 'hydronic'
        ? 'Design ΔP (kPa)'
        : 'Thermal/Fan Ratio';

    const baseCurves = initialItem?.curves || {
      [CATEGORY_META[category].curveKeys[0]]: [
        { x: 4, y: Math.round(capacity * 0.9) },
        { x: 6.7, y: capacity },
        { x: 10, y: Math.round(capacity * 1.1) },
      ],
      [CATEGORY_META[category].curveKeys[1]]: [
        { x: 0.25, y: Number((efficiency * 0.85).toFixed(2)) },
        { x: 0.6, y: Number((efficiency * 1.08).toFixed(2)) },
        { x: 1.0, y: efficiency },
      ],
      [CATEGORY_META[category].curveKeys[2]]: [
        { x: 0.25, y: Math.round(capacity * 0.28) },
        { x: 0.6, y: Math.round(capacity * 0.55) },
        { x: 1.0, y: Math.round(capacity * 0.95) },
      ],
      [CATEGORY_META[category].curveKeys[3]]: [
        { x: 0.25, y: 0.19 },
        { x: 0.6, y: 0.145 },
        { x: 1.0, y: 0.156 },
      ],
    };

    const slug =
      initialItem?.id ||
      `${category.slice(0, 3)}-${brand}-${model}-${Date.now() % 10000}`
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-');

    const item: EquipmentCatalogItem = {
      id: slug,
      category,
      brand: brand.trim(),
      model: model.trim(),
      series: series.trim(),
      version: version.trim(),
      equipment_type: initialItem?.equipment_type || `${subType} ${CATEGORY_META[category].shortLabel}`,
      sub_type: subType.trim(),
      status,
      capacity_value: capacity,
      capacity_unit: capUnit,
      secondary_capacity:
        category === 'chillers' ? `${Math.round(capacity * 3.51685).toLocaleString()} kW` : initialItem?.secondary_capacity || '',
      efficiency_value: efficiency,
      efficiency_iplv: category === 'chillers' ? iplv : initialItem?.efficiency_iplv ?? null,
      efficiency_label: effLabel,
      refrigerant: refrigerant.trim(),
      specs: {
        ...(initialItem?.specs || {}),
        capacity_rt: capacity,
        capacity_kw: Math.round(capacity * 3.51685),
        cop_full_load: efficiency,
        cop_iplv: iplv,
        kw_per_tr: Number((3.51685 / Math.max(0.5, efficiency)).toFixed(3)),
        refrigerant: refrigerant.trim(),
      },
      operating_limits: initialItem?.operating_limits || [
        { label: 'Chilled Water Leaving Temp.', range: '4.0 – 12.0 °C' },
        { label: 'Condenser Water Entering Temp.', range: '18.0 – 32.0 °C' },
      ],
      curves: baseCurves,
      part_load_curve: initialItem?.part_load_curve || [],
      pump_curve: initialItem?.pump_curve || [],
      documents: initialItem?.documents || [],
      lifecycle: [
        ...(initialItem?.lifecycle || []),
        {
          timestamp: new Date().toISOString(),
          actor: 'Engineer',
          action: mode === 'add' ? 'Created' : 'Updated',
          note: `${mode === 'add' ? 'Added' : 'Updated'} ${brand} ${model}`,
        },
      ],
      updated_utc: new Date().toISOString(),
      is_reference_synthetic: initialItem?.is_reference_synthetic ?? true,
    };
    await onSave(item);
    setSaving(false);
  };

  return (
    <div className="eqModalBackdrop" onClick={onClose}>
      <div className="eqModalCard wide" onClick={(e) => e.stopPropagation()}>
        <div className="eqModalHead">
          <h3>{mode === 'add' ? 'Add New Equipment Model' : `Edit ${initialItem?.model}`}</h3>
          <button className="eqIconBtn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="eqModalBody">
            <div className="formGrid">
              <label className="field">
                <span>Category</span>
                <select
                  value={category}
                  disabled={mode === 'edit'}
                  onChange={(e) => setCategory(e.target.value as EquipmentCategory)}
                >
                  {(['chillers', 'pumps', 'towers', 'hydronic', 'ahu'] as EquipmentCategory[]).map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_META[c].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Brand / Manufacturer</span>
                <input required value={brand} onChange={(e) => setBrand(e.target.value)} />
              </label>
              <label className="field">
                <span>Model Name</span>
                <input required placeholder="e.g. YVWA-1400" value={model} onChange={(e) => setModel(e.target.value)} />
              </label>
              <label className="field">
                <span>Series</span>
                <input value={series} onChange={(e) => setSeries(e.target.value)} />
              </label>
              <label className="field">
                <span>{CATEGORY_META[category].subTypeLabel}</span>
                <input value={subType} onChange={(e) => setSubType(e.target.value)} />
              </label>
              <label className="field">
                <span>{CATEGORY_META[category].capLabel}</span>
                <input type="number" step="any" required value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
              </label>
              <label className="field">
                <span>{category === 'chillers' ? 'COP (Full Load)' : 'Nominal Efficiency'}</span>
                <input type="number" step="0.01" required value={efficiency} onChange={(e) => setEfficiency(Number(e.target.value))} />
              </label>
              {category === 'chillers' && (
                <label className="field">
                  <span>COP (IPLV)</span>
                  <input type="number" step="0.01" value={iplv} onChange={(e) => setIplv(Number(e.target.value))} />
                </label>
              )}
              <label className="field">
                <span>{CATEGORY_META[category].extraFilterLabel}</span>
                <input value={refrigerant} onChange={(e) => setRefrigerant(e.target.value)} />
              </label>
              <label className="field">
                <span>Version</span>
                <input value={version} onChange={(e) => setVersion(e.target.value)} />
              </label>
              <label className="field">
                <span>Approval Status</span>
                <select value={status} onChange={(e) => setStatus(e.target.value as EquipmentStatus)}>
                  <option value="Approved">Approved</option>
                  <option value="Draft">Draft</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </label>
            </div>
          </div>
          <div className="eqModalFoot">
            <button type="button" className="outlineButton" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primaryButton" disabled={saving}>
              <CheckCircle2 size={14} /> {saving ? 'Saving...' : 'Save Model'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
