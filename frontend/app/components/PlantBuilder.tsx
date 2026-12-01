'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  AlertTriangle,
  AlignHorizontalSpaceAround,
  Cable,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  GitBranch,
  Layers3,
  Maximize2,
  Plus,
  Redo2,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Undo2,
  Wrench,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BuildingGraphic,
  CoolingTowerGraphic,
  PumpGraphic,
  StorageTankGraphic,
  StrainerGraphic,
  ValveGraphic,
} from './EquipmentGraphics';
import type { Chiller, Plant, Point, Pump, Scenario, Tower } from '../types';

const fmt = (n: number | undefined | null, digits = 1) =>
  n === undefined || n === null
    ? '—'
    : n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export type BuilderItemKind =
  | 'chiller'
  | 'chw_pump'
  | 'cw_pump'
  | 'tower'
  | 'header_chw'
  | 'header_cw'
  | 'valve'
  | 'control_valve'
  | 'strainer'
  | 'sensor_t'
  | 'sensor_p'
  | 'sensor_f'
  | 'sensor_dp'
  | 'building'
  | 'tank';

export interface BuilderNodeData extends Record<string, unknown> {
  kind: BuilderItemKind;
  equipId: string;
  label: string;
  loop?: 'chw' | 'cw';
  orientation?: 'vertical' | 'horizontal';
  isOn?: boolean;
  capacityTr?: number;
  loadPct?: number;
  cop?: number;
  reading?: string;
  unit?: string;
  valveOpen?: boolean;
}

type BuilderNode = Node<BuilderNodeData>;

/* ── Custom React Flow Node Components ───────────────────────────────────────── */

function BuildingNode({ data, selected }: NodeProps<BuilderNode>) {
  return (
    <div className={`pbNode pbBuildingNode ${selected ? 'selected' : ''}`}>
      <Handle id="top-chw" type="source" position={Position.Top} className="pbHandle blue" />
      <Handle id="right-chw" type="source" position={Position.Right} className="pbHandle blue" />
      <Handle id="bottom-chw" type="target" position={Position.Bottom} className="pbHandle blue" />
      <BuildingGraphic width={48} height={44} />
      <div className="pbNodeTitle">{data.label || 'Building Load'}</div>
      <strong className="pbBuildingRt">{fmt(data.capacityTr ?? 0, 0)} RT</strong>
      <span className="pbSubtle">({fmt(data.loadPct ?? 0, 0)}%)</span>
    </div>
  );
}

function HeaderNode({ data, selected }: NodeProps<BuilderNode>) {
  const isCw = data.loop === 'cw';
  const isHoriz = data.orientation === 'horizontal';
  const toneClass = isCw ? 'orange' : 'blue';
  return (
    <div
      className={`pbNode pbHeaderNode ${toneClass} ${isHoriz ? 'horiz' : 'vert'} ${
        selected ? 'selected' : ''
      }`}
    >
      <Handle id="in-a" type="target" position={isHoriz ? Position.Left : Position.Top} className={`pbHandle ${toneClass}`} />
      <Handle id="in-b" type="target" position={isHoriz ? Position.Top : Position.Left} className={`pbHandle ${toneClass}`} />
      <Handle id="out-a" type="source" position={isHoriz ? Position.Right : Position.Right} className={`pbHandle ${toneClass}`} />
      <Handle id="out-b" type="source" position={isHoriz ? Position.Bottom : Position.Bottom} className={`pbHandle ${toneClass}`} />
      <span>{data.label}</span>
    </div>
  );
}

function PumpNode({ data, selected }: NodeProps<BuilderNode>) {
  const isCw = data.kind === 'cw_pump' || data.loop === 'cw';
  const isOn = data.isOn !== false;
  const tone = isCw ? 'orange' : 'blue';
  return (
    <div className={`pbNode pbPumpNode ${selected ? 'selected' : ''}`}>
      <Handle id="in" type="target" position={Position.Left} className={`pbHandle ${tone}`} />
      <Handle id="out" type="source" position={Position.Right} className={`pbHandle ${tone}`} />
      <PumpGraphic tone={tone} active={isOn} width={38} height={30} />
      <div className="pbPumpInfo">
        <strong>{data.equipId}</strong>
        <span className={`ovStatusBadge ${isOn ? 'on' : 'off'}`}>{isOn ? 'ON' : 'OFF'}</span>
      </div>
    </div>
  );
}

function ChillerNode({ data, selected }: NodeProps<BuilderNode>) {
  const isOn = data.isOn !== false;
  return (
    <div className={`pbNode pbChillerNode ${isOn ? 'on' : 'off'} ${selected ? 'selected' : ''}`}>
      <Handle id="chw-in" type="target" position={Position.Left} style={{ top: '34%' }} className="pbHandle blue" />
      <Handle id="chw-out" type="source" position={Position.Left} style={{ top: '68%' }} className="pbHandle blue" />
      <Handle id="cw-out" type="source" position={Position.Right} style={{ top: '34%' }} className="pbHandle orange" />
      <Handle id="cw-in" type="target" position={Position.Right} style={{ top: '68%' }} className="pbHandle orange" />
      <img
        src={isOn ? '/chiller-on.png' : '/chiller-off.png'}
        alt={data.equipId}
        className="pbChillerImg"
        draggable={false}
      />
      <div className="pbChillerMeta">
        <div className="pbChillerTop">
          <strong>{data.equipId}</strong>
          <span className={`ovStatusBadge ${isOn ? 'on' : 'off'}`}>{isOn ? 'ON' : 'OFF'}</span>
        </div>
        <div className="pbChillerCap">{fmt(data.capacityTr ?? 0, 0)} RT</div>
        <div className="pbChillerSub">
          {isOn ? (
            <>
              <span>Load: {fmt(data.loadPct ?? 0, 0)}%</span>
              {data.cop ? <span>COP: {fmt(data.cop, 2)}</span> : null}
            </>
          ) : (
            <span>Standby</span>
          )}
        </div>
      </div>
    </div>
  );
}

function TowerNode({ data, selected }: NodeProps<BuilderNode>) {
  const isOn = data.isOn !== false;
  return (
    <div className={`pbNode pbTowerNode ${selected ? 'selected' : ''}`}>
      <Handle id="cw-in" type="target" position={Position.Left} className="pbHandle orange" />
      <Handle id="cw-out" type="source" position={Position.Bottom} className="pbHandle orange" />
      <CoolingTowerGraphic active={isOn} width={76} height={54} />
      <div className="pbTowerFoot">
        <strong>{data.equipId}</strong>
        <span className={`ovStatusBadge ${isOn ? 'on' : 'off'}`}>{isOn ? 'ON' : 'OFF'}</span>
      </div>
    </div>
  );
}

function ComponentNode({ data, selected }: NodeProps<BuilderNode>) {
  const isCw = data.loop === 'cw';
  const tone = isCw ? 'orange' : 'blue';
  return (
    <div className={`pbNode pbCompNode ${selected ? 'selected' : ''}`}>
      <Handle id="in" type="target" position={Position.Left} className={`pbHandle ${tone}`} />
      <Handle id="out" type="source" position={Position.Right} className={`pbHandle ${tone}`} />
      {data.kind === 'tank' ? (
        <StorageTankGraphic />
      ) : data.kind === 'strainer' ? (
        <StrainerGraphic />
      ) : (
        <ValveGraphic open={data.valveOpen !== false} control={data.kind === 'control_valve'} />
      )}
      <div className="pbCompLabel">
        <strong>{data.equipId}</strong>
        <span>{data.label}</span>
      </div>
    </div>
  );
}

function SensorNode({ data, selected }: NodeProps<BuilderNode>) {
  const isCw = data.loop === 'cw';
  const tone = isCw ? 'orange' : 'blue';
  const badge =
    data.kind === 'sensor_t'
      ? 'T'
      : data.kind === 'sensor_p'
        ? 'P'
        : data.kind === 'sensor_f'
          ? 'F'
          : 'ΔP';
  return (
    <div className={`pbNode pbSensorNode ${tone} ${selected ? 'selected' : ''}`}>
      <Handle id="in" type="target" position={Position.Left} className={`pbHandle ${tone}`} />
      <Handle id="out" type="source" position={Position.Right} className={`pbHandle ${tone}`} />
      <div className="pbSensorCircle">{badge}</div>
      <div className="pbSensorVal">
        <strong>{data.reading || data.equipId}</strong>
        {data.unit ? <span>{data.unit}</span> : null}
      </div>
    </div>
  );
}

const nodeTypes = {
  buildingNode: BuildingNode,
  headerNode: HeaderNode,
  pumpNode: PumpNode,
  chillerNode: ChillerNode,
  towerNode: TowerNode,
  componentNode: ComponentNode,
  sensorNode: SensorNode,
};

/* ── Palette Catalog ─────────────────────────────────────────────────────────── */

interface PaletteItem {
  kind: BuilderItemKind;
  category: string;
  label: string;
  shortDesc?: string;
}

const PALETTE_ITEMS: PaletteItem[] = [
  { kind: 'chiller', category: 'Chillers', label: 'Chiller', shortDesc: '(Water-Cooled)' },
  { kind: 'chw_pump', category: 'Pumps', label: 'CHW Pump' },
  { kind: 'cw_pump', category: 'Pumps', label: 'CW Pump' },
  { kind: 'tower', category: 'Cooling & Heat Rejection', label: 'Cooling Tower', shortDesc: '(Induced Draft)' },
  { kind: 'header_chw', category: 'Hydronic Components', label: 'CHW Header', shortDesc: '(Supply/Return)' },
  { kind: 'header_cw', category: 'Hydronic Components', label: 'CW Header', shortDesc: '(Condenser)' },
  { kind: 'valve', category: 'Hydronic Components', label: 'Valve', shortDesc: '(2-Way/3-Way)' },
  { kind: 'control_valve', category: 'Hydronic Components', label: 'Control Valve', shortDesc: '(2-Way/3-Way)' },
  { kind: 'strainer', category: 'Hydronic Components', label: 'Strainer' },
  { kind: 'sensor_t', category: 'Instrumentation', label: 'Temperature Sensor', shortDesc: '(T)' },
  { kind: 'sensor_p', category: 'Instrumentation', label: 'Pressure Sensor', shortDesc: '(P)' },
  { kind: 'sensor_f', category: 'Instrumentation', label: 'Flow Sensor', shortDesc: '(F)' },
  { kind: 'sensor_dp', category: 'Instrumentation', label: 'Diff. Pressure', shortDesc: '(ΔP)' },
  { kind: 'building', category: 'System & Loads', label: 'Building Load', shortDesc: '(AHU/FCU/Process)' },
  { kind: 'tank', category: 'System & Loads', label: 'Storage Tank', shortDesc: '(CHW/CW)' },
];

const PALETTE_CATEGORIES = [
  'Chillers',
  'Pumps',
  'Cooling & Heat Rejection',
  'Hydronic Components',
  'Instrumentation',
  'System & Loads',
];

function PalettePreview({ kind }: { kind: BuilderItemKind }) {
  switch (kind) {
    case 'chiller':
      return <img src="/chiller-on.png" alt="Chiller" className="pbPalChillerImg" />;
    case 'chw_pump':
      return <PumpGraphic tone="blue" active width={34} height={26} />;
    case 'cw_pump':
      return <PumpGraphic tone="orange" active width={34} height={26} />;
    case 'tower':
      return <CoolingTowerGraphic active width={44} height={32} />;
    case 'header_chw':
      return <div className="pbPalHeader blue" />;
    case 'header_cw':
      return <div className="pbPalHeader orange" />;
    case 'valve':
      return <ValveGraphic open control={false} />;
    case 'control_valve':
      return <ValveGraphic open control />;
    case 'strainer':
      return <StrainerGraphic />;
    case 'sensor_t':
      return <span className="pbPalSensor">T</span>;
    case 'sensor_p':
      return <span className="pbPalSensor">P</span>;
    case 'sensor_f':
      return <span className="pbPalSensor">F</span>;
    case 'sensor_dp':
      return <span className="pbPalSensor">ΔP</span>;
    case 'building':
      return <BuildingGraphic width={32} height={30} />;
    case 'tank':
      return <StorageTankGraphic />;
  }
}

/* ── Auto Layout & Initial Schematic Generator ───────────────────────────────── */

function makePipeEdge(
  id: string,
  source: string,
  target: string,
  loop: 'chw' | 'cw',
  sourceHandle?: string,
  targetHandle?: string
): Edge {
  const color = loop === 'cw' ? '#ee7b18' : '#1976eb';
  return {
    id,
    source,
    target,
    sourceHandle,
    targetHandle,
    type: 'smoothstep',
    animated: true,
    style: { stroke: color, strokeWidth: 2.3 },
    markerEnd: { type: MarkerType.ArrowClosed, color, width: 15, height: 15 },
    data: { loop },
  };
}

function buildDefaultSchematic(
  plant: Plant,
  scenario: Scenario,
  point?: Point
): { nodes: BuilderNode[]; edges: Edge[] } {
  const activeCh = new Set(point?.chillers?.map((c) => c.id) || []);
  const activeChw = new Set(point?.chw_pumps?.map((p) => p.id) || []);
  const activeCw = new Set(point?.cw_pumps?.map((p) => p.id) || []);
  const activeTw = new Set(point?.towers?.map((t) => t.id) || []);

  const chwPumps = plant.pumps.filter((p) => p.service === 'chw');
  const cwPumps = plant.pumps.filter((p) => p.service === 'cw');

  const chws = point?.chws_setpoint_c ?? scenario.chws_setpoint_c ?? 6.5;
  const chwr = chws + plant.design_delta_t_c;
  const cwe = point?.cw_entering_c ?? 29.0;
  const cwr = cwe + 5.5;
  const loadTr = point?.load_tr ?? scenario.cooling_load_tr;
  const loadPct = Math.round((loadTr / Math.max(1, plant.design_load_tr)) * 100);

  const nodes: BuilderNode[] = [];
  const edges: Edge[] = [];

  // Building & CHW Supply/Return Sensors
  nodes.push({
    id: 'BLD-01',
    type: 'buildingNode',
    position: { x: 24, y: 145 },
    data: {
      kind: 'building',
      equipId: 'BLD-01',
      label: 'Building Load',
      loop: 'chw',
      capacityTr: loadTr,
      loadPct,
    },
  });

  nodes.push({
    id: 'T-CHWS',
    type: 'sensorNode',
    position: { x: 26, y: 44 },
    data: {
      kind: 'sensor_t',
      equipId: 'T-CHWS',
      label: 'CHW Supply Temp',
      loop: 'chw',
      reading: `${fmt(chws, 1)} °C`,
      unit: 'CHWS',
    },
  });

  nodes.push({
    id: 'T-CHWR',
    type: 'sensorNode',
    position: { x: 26, y: 316 },
    data: {
      kind: 'sensor_t',
      equipId: 'T-CHWR',
      label: 'CHW Return Temp',
      loop: 'chw',
      reading: `${fmt(chwr, 1)} °C`,
      unit: 'CHWR',
    },
  });

  // CHW Supply Header (vertical) & CHW Return Header (horizontal)
  nodes.push({
    id: 'HDR-CHW-SUP',
    type: 'headerNode',
    position: { x: 164, y: 66 },
    data: {
      kind: 'header_chw',
      equipId: 'HDR-CHW-SUP',
      label: 'CHW Supply Header',
      loop: 'chw',
      orientation: 'vertical',
    },
  });

  nodes.push({
    id: 'HDR-CHW-RET',
    type: 'headerNode',
    position: { x: 205, y: 392 },
    data: {
      kind: 'header_chw',
      equipId: 'HDR-CHW-RET',
      label: 'CHW Return Header',
      loop: 'chw',
      orientation: 'horizontal',
    },
  });

  edges.push(makePipeEdge('e-bld-sup', 'BLD-01', 'T-CHWS', 'chw', 'top-chw', 'in'));
  edges.push(makePipeEdge('e-sup-hdr', 'T-CHWS', 'HDR-CHW-SUP', 'chw', 'out', 'in-a'));
  edges.push(makePipeEdge('e-bld-ret', 'T-CHWR', 'BLD-01', 'chw', 'out', 'bottom-chw'));
  edges.push(makePipeEdge('e-ret-hdr', 'T-CHWR', 'HDR-CHW-RET', 'chw', 'out', 'in-a'));

  // CHW Pumps
  chwPumps.forEach((p, idx) => {
    const y = 42 + idx * 106;
    const isOn = point ? activeChw.has(p.id) : idx < 2;
    nodes.push({
      id: p.id,
      type: 'pumpNode',
      position: { x: 248, y },
      data: {
        kind: 'chw_pump',
        equipId: p.id,
        label: 'CHW Pump (Primary)',
        loop: 'chw',
        isOn,
      },
    });
    edges.push(makePipeEdge(`e-hdr-${p.id}`, 'HDR-CHW-SUP', p.id, 'chw', 'out-a', 'in'));
  });

  // Chillers
  plant.chillers.forEach((c, idx) => {
    const y = 32 + idx * 110;
    const pr = point?.chillers?.find((x) => x.id === c.id);
    const isOn = point ? activeCh.has(c.id) : idx < 2;
    const cop = pr?.power_kw && pr.load_tr ? (pr.load_tr * 3.517) / pr.power_kw : 3.517 / Math.max(0.1, c.nominal_kw_per_tr);
    nodes.push({
      id: c.id,
      type: 'chillerNode',
      position: { x: 422, y },
      data: {
        kind: 'chiller',
        equipId: c.id,
        label: c.name,
        loop: 'chw',
        isOn,
        capacityTr: c.capacity_tr,
        loadPct: pr?.plr_pct ?? (isOn ? 75 : 0),
        cop,
      },
    });
    const pump = chwPumps[idx] || chwPumps[0];
    if (pump) {
      edges.push(makePipeEdge(`e-${pump.id}-${c.id}`, pump.id, c.id, 'chw', 'out', 'chw-in'));
    }
    edges.push(makePipeEdge(`e-${c.id}-ret`, c.id, 'HDR-CHW-RET', 'chw', 'chw-out', 'in-b'));
  });

  // CW Pumps
  cwPumps.forEach((p, idx) => {
    const y = 42 + idx * 106;
    const isOn = point ? activeCw.has(p.id) : idx < 2;
    nodes.push({
      id: p.id,
      type: 'pumpNode',
      position: { x: 670, y },
      data: {
        kind: 'cw_pump',
        equipId: p.id,
        label: 'CW Pump (Condenser)',
        loop: 'cw',
        isOn,
      },
    });
    const ch = plant.chillers[idx] || plant.chillers[0];
    if (ch) {
      edges.push(makePipeEdge(`e-${ch.id}-${p.id}`, ch.id, p.id, 'cw', 'cw-out', 'in'));
    }
  });

  // CW Supply & Return Headers
  nodes.push({
    id: 'HDR-CW-SUP',
    type: 'headerNode',
    position: { x: 834, y: 66 },
    data: {
      kind: 'header_cw',
      equipId: 'HDR-CW-SUP',
      label: 'CW Supply Header',
      loop: 'cw',
      orientation: 'vertical',
    },
  });

  nodes.push({
    id: 'HDR-CW-RET',
    type: 'headerNode',
    position: { x: 690, y: 392 },
    data: {
      kind: 'header_cw',
      equipId: 'HDR-CW-RET',
      label: 'CW Return Header',
      loop: 'cw',
      orientation: 'horizontal',
    },
  });

  cwPumps.forEach((p) => {
    edges.push(makePipeEdge(`e-${p.id}-cwhdr`, p.id, 'HDR-CW-SUP', 'cw', 'out', 'in-b'));
  });

  nodes.push({
    id: 'T-CWE',
    type: 'sensorNode',
    position: { x: 806, y: 20 },
    data: {
      kind: 'sensor_t',
      equipId: 'T-CWE',
      label: 'CW Entering Temp',
      loop: 'cw',
      reading: `${fmt(cwe, 1)} °C`,
      unit: 'CWE',
    },
  });

  nodes.push({
    id: 'T-CWR',
    type: 'sensorNode',
    position: { x: 734, y: 332 },
    data: {
      kind: 'sensor_t',
      equipId: 'T-CWR',
      label: 'CW Leaving Temp',
      loop: 'cw',
      reading: `${fmt(cwr, 1)} °C`,
      unit: 'CWR',
    },
  });

  // Cooling Towers
  plant.towers.forEach((t, idx) => {
    const y = 48 + idx * 145;
    const isOn = point ? activeTw.has(t.id) : true;
    nodes.push({
      id: t.id,
      type: 'towerNode',
      position: { x: 912, y },
      data: {
        kind: 'tower',
        equipId: t.id,
        label: `Cooling Tower (${t.fan_starter})`,
        loop: 'cw',
        isOn,
      },
    });
    edges.push(makePipeEdge(`e-cwhdr-${t.id}`, 'HDR-CW-SUP', t.id, 'cw', 'out-a', 'cw-in'));
    edges.push(makePipeEdge(`e-${t.id}-cwret`, t.id, 'HDR-CW-RET', 'cw', 'cw-out', 'out-a'));
  });

  if (plant.chillers[0]) {
    edges.push(makePipeEdge('e-cwret-ch', 'HDR-CW-RET', plant.chillers[0].id, 'cw', 'out-b', 'cw-in'));
  }

  return { nodes, edges };
}

/* ── Inner Builder Component (uses ReactFlow hooks) ──────────────────────────── */

function PlantBuilderInner({
  plant,
  scenario,
  point,
  onPatchPlant,
  onUpdateChiller,
  onUpdatePump,
  onUpdateTower,
  onSavePlant,
}: {
  plant: Plant;
  scenario: Scenario;
  point?: Point;
  onPatchPlant: (p: Partial<Plant>) => void;
  onUpdateChiller: (idx: number, p: Partial<Chiller>) => void;
  onUpdatePump: (idx: number, p: Partial<Pump>) => void;
  onUpdateTower: (idx: number, p: Partial<Tower>) => void;
  onSavePlant: () => Promise<void>;
}) {
  const { screenToFlowPosition, fitView, zoomIn, zoomOut, zoomTo } = useReactFlow();
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const initialGraph = useMemo(() => buildDefaultSchematic(plant, scenario, point), [plant.id]);

  const [nodes, setNodes, onNodesChange] = useNodesState<BuilderNode>(initialGraph.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialGraph.edges);

  const [history, setHistory] = useState<Array<{ nodes: BuilderNode[]; edges: Edge[] }>>([]);
  const [future, setFuture] = useState<Array<{ nodes: BuilderNode[]; edges: Edge[] }>>([]);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(plant.chillers[0]?.id ?? null);
  const [propTab, setPropTab] = useState<'basic' | 'performance' | 'control'>('basic');
  const [centerTab, setCenterTab] = useState<'schematic' | 'network'>('schematic');
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [alignMenuOpen, setAlignMenuOpen] = useState(false);
  const [connectMode, setConnectMode] = useState(false);
  const [connectLoop, setConnectLoop] = useState<'chw' | 'cw'>('chw');
  const [pendingSourceId, setPendingSourceId] = useState<string | null>(null);
  const [zoomPct, setZoomPct] = useState(100);
  const [showValidationModal, setShowValidationModal] = useState(false);
  const [builderNotice, setBuilderNotice] = useState<string>('');
  const counterRef = useRef(1);

  const pushHistory = useCallback(() => {
    setHistory((h) => [...h.slice(-19), { nodes: structuredClone(nodes), edges: structuredClone(edges) }]);
    setFuture([]);
  }, [nodes, edges]);

  const handleUndo = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setFuture((f) => [{ nodes: structuredClone(nodes), edges: structuredClone(edges) }, ...f]);
    setNodes(prev.nodes);
    setEdges(prev.edges);
    setHistory((h) => h.slice(0, -1));
  };

  const handleRedo = () => {
    if (!future.length) return;
    const next = future[0];
    setHistory((h) => [...h, { nodes: structuredClone(nodes), edges: structuredClone(edges) }]);
    setNodes(next.nodes);
    setEdges(next.edges);
    setFuture((f) => f.slice(1));
  };

  // Load saved layout per project if available, otherwise regenerate clean schematic
  useEffect(() => {
    const key = `tiis_plant_builder_${plant.id}`;
    const saved = localStorage.getItem(key);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.nodes) && parsed.nodes.length) {
          setNodes(parsed.nodes);
          setEdges(parsed.edges || []);
          setSelectedNodeId(parsed.nodes.find((n: BuilderNode) => n.type === 'chillerNode')?.id ?? parsed.nodes[0].id);
          return;
        }
      } catch {
        // Fallback to generated default
      }
    }
    const fresh = buildDefaultSchematic(plant, scenario, point);
    setNodes(fresh.nodes);
    setEdges(fresh.edges);
    setSelectedNodeId(plant.chillers[0]?.id ?? null);
  }, [plant.id]);

  // Sync live simulation status & capacity changes from `plant` / `point` into existing nodes
  useEffect(() => {
    const activeCh = new Set(point?.chillers?.map((c) => c.id) || []);
    const activeChw = new Set(point?.chw_pumps?.map((p) => p.id) || []);
    const activeCw = new Set(point?.cw_pumps?.map((p) => p.id) || []);
    const activeTw = new Set(point?.towers?.map((t) => t.id) || []);
    const chws = point?.chws_setpoint_c ?? scenario.chws_setpoint_c ?? 6.5;
    const chwr = chws + plant.design_delta_t_c;
    const cwe = point?.cw_entering_c ?? 29.0;
    const cwr = cwe + 5.5;

    setNodes((nds) =>
      nds.map((n) => {
        if (n.type === 'chillerNode') {
          const c = plant.chillers.find((x) => x.id === n.data.equipId);
          if (!c) return n;
          const pr = point?.chillers?.find((x) => x.id === c.id);
          const isOn = point ? activeCh.has(c.id) : n.data.isOn;
          const cop = pr?.power_kw && pr.load_tr ? (pr.load_tr * 3.517) / pr.power_kw : 3.517 / Math.max(0.1, c.nominal_kw_per_tr);
          return {
            ...n,
            data: { ...n.data, label: c.name, capacityTr: c.capacity_tr, isOn, loadPct: pr?.plr_pct ?? (isOn ? 75 : 0), cop },
          };
        }
        if (n.type === 'pumpNode') {
          const p = plant.pumps.find((x) => x.id === n.data.equipId);
          if (!p) return n;
          const isOn = point ? (p.service === 'chw' ? activeChw.has(p.id) : activeCw.has(p.id)) : n.data.isOn;
          return { ...n, data: { ...n.data, loop: p.service, kind: p.service === 'chw' ? 'chw_pump' : 'cw_pump', isOn } };
        }
        if (n.type === 'towerNode') {
          const t = plant.towers.find((x) => x.id === n.data.equipId);
          if (!t) return n;
          const isOn = point ? activeTw.has(t.id) : n.data.isOn;
          return { ...n, data: { ...n.data, isOn } };
        }
        if (n.id === 'BLD-01') {
          const loadTr = point?.load_tr ?? scenario.cooling_load_tr;
          const loadPct = Math.round((loadTr / Math.max(1, plant.design_load_tr)) * 100);
          return { ...n, data: { ...n.data, capacityTr: loadTr, loadPct } };
        }
        if (n.id === 'T-CHWS') return { ...n, data: { ...n.data, reading: `${fmt(chws, 1)} °C` } };
        if (n.id === 'T-CHWR') return { ...n, data: { ...n.data, reading: `${fmt(chwr, 1)} °C` } };
        if (n.id === 'T-CWE') return { ...n, data: { ...n.data, reading: `${fmt(cwe, 1)} °C` } };
        if (n.id === 'T-CWR') return { ...n, data: { ...n.data, reading: `${fmt(cwr, 1)} °C` } };
        return n;
      })
    );
  }, [plant, point, scenario.cooling_load_tr, scenario.chws_setpoint_c, setNodes]);

  const onConnect = useCallback(
    (conn: Connection) => {
      pushHistory();
      const sourceNode = nodes.find((n) => n.id === conn.source);
      const isCw =
        conn.sourceHandle?.includes('cw') ||
        conn.targetHandle?.includes('cw') ||
        sourceNode?.data.loop === 'cw' ||
        sourceNode?.data.kind === 'cw_pump' ||
        sourceNode?.data.kind === 'tower';
      const loop: 'chw' | 'cw' = isCw ? 'cw' : 'chw';
      setEdges((eds) =>
        addEdge(
          {
            ...conn,
            type: 'smoothstep',
            animated: true,
            style: { stroke: loop === 'cw' ? '#ee7b18' : '#1976eb', strokeWidth: 2.3 },
            markerEnd: {
              type: MarkerType.ArrowClosed,
              color: loop === 'cw' ? '#ee7b18' : '#1976eb',
              width: 15,
              height: 15,
            },
            data: { loop },
          },
          eds
        )
      );
      setBuilderNotice(`Pipa ${loop.toUpperCase()} terhubung: ${conn.source} → ${conn.target}`);
    },
    [nodes, pushHistory, setEdges]
  );

  // Add equipment helper (syncs Chillers/Pumps/Towers into `plant` model + adds canvas node)
  const spawnEquipment = useCallback(
    (kind: BuilderItemKind, position?: { x: number; y: number }) => {
      pushHistory();
      const pos = position || {
        x: 320 + ((counterRef.current * 36) % 240),
        y: 120 + ((counterRef.current * 32) % 200),
      };
      counterRef.current += 1;

      let nodeType: BuilderNode['type'] = 'componentNode';
      let equipId = `COMP-${counterRef.current}`;
      let data: BuilderNodeData = { kind, equipId, label: kind, loop: 'chw' };

      if (kind === 'chiller') {
        const nextNum = plant.chillers.length + 1;
        equipId = `CH-${String(nextNum).padStart(2, '0')}`;
        const tmpl = plant.chillers[0];
        const nextCh: Chiller = tmpl
          ? { ...structuredClone(tmpl), id: equipId, name: `Water Cooled Chiller ${nextNum}` }
          : {
              id: equipId,
              name: `Water Cooled Chiller ${nextNum}`,
              capacity_tr: 500,
              nominal_kw_per_tr: 0.62,
              min_plr: 0.1,
              max_plr: 1.0,
              max_load_limit_pct: 100,
              status: 'auto',
              evap_min_flow_m3h: 92,
              evap_max_flow_m3h: 340,
              cond_flow_m3h: 360,
              rated_chws_c: 6.5,
              rated_cwe_c: 29.0,
              min_chws_c: 4.5,
              max_chws_c: 12.0,
            };
        onPatchPlant({ chillers: [...plant.chillers, nextCh] });
        nodeType = 'chillerNode';
        data = {
          kind,
          equipId,
          label: nextCh.name,
          loop: 'chw',
          isOn: false,
          capacityTr: nextCh.capacity_tr,
          loadPct: 0,
          cop: 3.517 / Math.max(0.1, nextCh.nominal_kw_per_tr),
        };
      } else if (kind === 'chw_pump' || kind === 'cw_pump') {
        const svc = kind === 'chw_pump' ? 'chw' : 'cw';
        const svcCount = plant.pumps.filter((p) => p.service === svc).length + 1;
        equipId = `P-${svc.toUpperCase()}-${String(svcCount).padStart(2, '0')}`;
        const tmpl = plant.pumps.find((p) => p.service === svc) || plant.pumps[0];
        const nextPump: Pump = tmpl
          ? { ...structuredClone(tmpl), id: equipId, service: svc }
          : {
              id: equipId,
              service: svc,
              starter: svc === 'chw' ? 'VSD' : 'DOL',
              rated_flow_m3h: svc === 'chw' ? 325 : 360,
              rated_head_m: 25,
              rated_motor_kw: 35,
              pump_efficiency: 0.78,
              motor_efficiency: 0.94,
              vsd_efficiency: 0.97,
              min_hz: 30,
              max_hz: 50,
              curve: [],
            };
        onPatchPlant({ pumps: [...plant.pumps, nextPump] });
        nodeType = 'pumpNode';
        data = {
          kind,
          equipId,
          label: svc === 'chw' ? 'CHW Pump (Primary)' : 'CW Pump (Condenser)',
          loop: svc,
          isOn: false,
        };
      } else if (kind === 'tower') {
        const nextNum = plant.towers.length + 1;
        equipId = `CT-${String(nextNum).padStart(2, '0')}`;
        const tmpl = plant.towers[0];
        const nextTower: Tower = tmpl
          ? { ...structuredClone(tmpl), id: equipId }
          : { id: equipId, fan_starter: 'VSD', rated_rejection_kw: 3600, fan_kw: 26, min_fan_speed_pct: 25 };
        onPatchPlant({ towers: [...plant.towers, nextTower] });
        nodeType = 'towerNode';
        data = { kind, equipId, label: `Cooling Tower (${nextTower.fan_starter})`, loop: 'cw', isOn: false };
      } else if (kind === 'header_chw' || kind === 'header_cw') {
        const isCw = kind === 'header_cw';
        equipId = `HDR-${isCw ? 'CW' : 'CHW'}-${counterRef.current}`;
        nodeType = 'headerNode';
        data = {
          kind,
          equipId,
          label: isCw ? 'CW Header' : 'CHW Header',
          loop: isCw ? 'cw' : 'chw',
          orientation: 'vertical',
        };
      } else if (kind === 'building') {
        equipId = `BLD-${counterRef.current}`;
        nodeType = 'buildingNode';
        data = {
          kind,
          equipId,
          label: 'Building Load',
          loop: 'chw',
          capacityTr: scenario.cooling_load_tr,
          loadPct: Math.round((scenario.cooling_load_tr / Math.max(1, plant.design_load_tr)) * 100),
        };
      } else if (kind.startsWith('sensor_')) {
        const prefix =
          kind === 'sensor_t' ? 'T' : kind === 'sensor_p' ? 'P' : kind === 'sensor_f' ? 'F' : 'DP';
        equipId = `${prefix}-${counterRef.current}`;
        nodeType = 'sensorNode';
        data = {
          kind,
          equipId,
          label: `${prefix} Sensor`,
          loop: 'chw',
          reading: kind === 'sensor_t' ? '6.5 °C' : kind === 'sensor_p' ? '320 kPa' : kind === 'sensor_f' ? '320 m³/h' : '45 kPa',
        };
      } else {
        const prefix = kind === 'tank' ? 'TK' : kind === 'strainer' ? 'STR' : 'VLV';
        equipId = `${prefix}-${counterRef.current}`;
        nodeType = 'componentNode';
        data = {
          kind,
          equipId,
          label: kind === 'tank' ? 'Storage Tank' : kind === 'strainer' ? 'Y-Strainer' : kind === 'control_valve' ? 'Control Valve' : 'Isolation Valve',
          loop: 'chw',
          valveOpen: true,
        };
      }

      const newNode: BuilderNode = {
        id: equipId,
        type: nodeType,
        position: pos,
        data,
      };
      setNodes((nds) => [...nds, newNode]);
      setSelectedNodeId(newNode.id);
      setAddMenuOpen(false);
      setBuilderNotice(`Ditambahkan: ${equipId}`);
    },
    [onPatchPlant, plant.chillers, plant.design_load_tr, plant.pumps, plant.towers, pushHistory, scenario.cooling_load_tr, setNodes]
  );

  // Drag-and-drop handlers from Equipment Palette -> Canvas
  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const raw = event.dataTransfer.getData('application/tiis-equipment') as BuilderItemKind;
      if (!raw) return;
      const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      spawnEquipment(raw, position);
    },
    [screenToFlowPosition, spawnEquipment]
  );

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: BuilderNode) => {
      if (connectMode) {
        if (!pendingSourceId) {
          setPendingSourceId(node.id);
          setBuilderNotice(`Pilih peralatan tujuan untuk dihubungkan dari ${node.id}...`);
          return;
        }
        if (pendingSourceId !== node.id) {
          pushHistory();
          setEdges((eds) =>
            addEdge(
              {
                id: `e-${pendingSourceId}-${node.id}-${Date.now()}`,
                source: pendingSourceId,
                target: node.id,
                type: 'smoothstep',
                animated: true,
                style: { stroke: connectLoop === 'cw' ? '#ee7b18' : '#1976eb', strokeWidth: 2.3 },
                markerEnd: {
                  type: MarkerType.ArrowClosed,
                  color: connectLoop === 'cw' ? '#ee7b18' : '#1976eb',
                  width: 15,
                  height: 15,
                },
                data: { loop: connectLoop },
              },
              eds
            )
          );
          setBuilderNotice(`Pipa ${connectLoop.toUpperCase()} terhubung: ${pendingSourceId} → ${node.id}`);
          setPendingSourceId(null);
          return;
        }
        setPendingSourceId(null);
      }
      setSelectedNodeId(node.id);
    },
    [connectLoop, connectMode, pendingSourceId, pushHistory, setEdges]
  );

  const handleAutoLayout = () => {
    pushHistory();
    const fresh = buildDefaultSchematic(plant, scenario, point);
    setNodes(fresh.nodes);
    setEdges(fresh.edges);
    setTimeout(() => fitView({ padding: 0.14, duration: 280 }), 30);
    setBuilderNotice('Auto Layout selesai: seluruh komponen disusun rapi dan terhubung.');
  };

  const handleAlign = (mode: 'row' | 'snap') => {
    pushHistory();
    setNodes((nds) =>
      nds.map((n) => {
        if (mode === 'snap') {
          return { ...n, position: { x: Math.round(n.position.x / 20) * 20, y: Math.round(n.position.y / 20) * 20 } };
        }
        return n.selected ? { ...n, position: { ...n.position, y: 180 } } : n;
      })
    );
    setAlignMenuOpen(false);
    setBuilderNotice(mode === 'snap' ? 'Posisi node dirapikan ke grid 20px.' : 'Node terpilih disejajarkan horizontal.');
  };

  const handleSaveAll = async () => {
    localStorage.setItem(`tiis_plant_builder_${plant.id}`, JSON.stringify({ nodes, edges }));
    await onSavePlant();
    setBuilderNotice('Tata letak Plant Builder & data peralatan berhasil disimpan.');
  };

  const deleteSelectedNode = () => {
    if (!selectedNodeId) return;
    const node = nodes.find((n) => n.id === selectedNodeId);
    if (!node) return;
    pushHistory();
    setNodes((nds) => nds.filter((n) => n.id !== selectedNodeId));
    setEdges((eds) => eds.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId));
    if (node.type === 'chillerNode' && plant.chillers.length > 1) {
      onPatchPlant({ chillers: plant.chillers.filter((c) => c.id !== node.data.equipId) });
    } else if (node.type === 'pumpNode' && plant.pumps.length > 2) {
      onPatchPlant({ pumps: plant.pumps.filter((p) => p.id !== node.data.equipId) });
    } else if (node.type === 'towerNode' && plant.towers.length > 1) {
      onPatchPlant({ towers: plant.towers.filter((t) => t.id !== node.data.equipId) });
    }
    setSelectedNodeId(null);
    setBuilderNotice(`Komponen ${node.id} dihapus dari kanvas.`);
  };

  // Validation analysis
  const validation = useMemo(() => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const chillerNodes = nodes.filter((n) => n.type === 'chillerNode');
    const pumpNodes = nodes.filter((n) => n.type === 'pumpNode');
    const towerNodes = nodes.filter((n) => n.type === 'towerNode');

    if (chillerNodes.length === 0) errors.push('Minimal harus ada 1 Chiller di kanvas.');
    if (pumpNodes.length === 0) errors.push('Minimal harus ada 1 Pompa CHW/CW di kanvas.');
    if (towerNodes.length === 0) warnings.push('Tidak ada Cooling Tower pada konfigurasi.');

    const connectedIds = new Set<string>();
    edges.forEach((e) => {
      connectedIds.add(e.source);
      connectedIds.add(e.target);
    });
    const isolated = nodes.filter((n) => n.type !== 'sensorNode' && !connectedIds.has(n.id));
    if (isolated.length > 0) {
      warnings.push(`${isolated.length} peralatan belum terhubung pipa (${isolated.map((x) => x.id).slice(0, 3).join(', ')}).`);
    }
    const totalChCap = plant.chillers.reduce((s, c) => s + c.capacity_tr, 0);
    if (totalChCap < plant.design_load_tr) {
      warnings.push(`Kapasitas total chiller (${fmt(totalChCap, 0)} RT) lebih kecil dari Design Load (${fmt(plant.design_load_tr, 0)} RT).`);
    }

    return { valid: errors.length === 0, errors, warnings };
  }, [edges, nodes, plant.chillers, plant.design_load_tr]);

  const totalCap = plant.chillers.reduce((s, c) => s + c.capacity_tr, 0);
  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || null;
  const selectedChillerIdx = selectedNode?.type === 'chillerNode' ? plant.chillers.findIndex((c) => c.id === selectedNode.data.equipId) : -1;
  const selectedPumpIdx = selectedNode?.type === 'pumpNode' ? plant.pumps.findIndex((p) => p.id === selectedNode.data.equipId) : -1;
  const selectedTowerIdx = selectedNode?.type === 'towerNode' ? plant.towers.findIndex((t) => t.id === selectedNode.data.equipId) : -1;

  const filteredCategories = PALETTE_CATEGORIES.map((cat) => ({
    cat,
    items: PALETTE_ITEMS.filter(
      (i) =>
        i.category === cat &&
        (paletteQuery.trim() === '' ||
          i.label.toLowerCase().includes(paletteQuery.toLowerCase()) ||
          (i.shortDesc || '').toLowerCase().includes(paletteQuery.toLowerCase()))
    ),
  })).filter((g) => g.items.length > 0);

  const chws = point?.chws_setpoint_c ?? scenario.chws_setpoint_c ?? 6.5;
  const chwr = chws + plant.design_delta_t_c;
  const cwe = point?.cw_entering_c ?? 29.0;
  const cwr = cwe + 5.5;

  return (
    <div className="pbRoot">
      {/* Header Row */}
      <div className="pbHeader">
        <div>
          <h1>Plant Builder</h1>
          <p>Build and configure your chiller plant for simulation</p>
        </div>
        <div className="pbCanvasBadge">
          <GitBranch size={15} color="#1565d8" />
          <span>Canvas: Water-Cooled Chiller Plant</span>
        </div>
      </div>

      {/* Top 4 KPI Cards */}
      <div className="pbKpiGrid">
        <div className="pbKpiCard">
          <div className="pbKpiIcon blue">
            <FolderOpen size={20} />
          </div>
          <div className="pbKpiText">
            <small>Project</small>
            <strong>{plant.name}</strong>
            <span>
              {plant.chillers.length} Chillers · {plant.pumps.length} Pumps · {plant.towers.length} Towers
            </span>
          </div>
        </div>

        <div className="pbKpiCard">
          <div className="pbKpiIcon orange">
            <Zap size={20} />
          </div>
          <div className="pbKpiText">
            <small>Design Capacity</small>
            <strong>{fmt(totalCap, 0)} RT</strong>
            <span>≈ {fmt(totalCap * 3.517, 0)} kW Cooling</span>
          </div>
        </div>

        <div className="pbKpiCard">
          <div className="pbKpiIcon indigo">
            <Layers3 size={20} />
          </div>
          <div className="pbKpiText">
            <small>Plant Type</small>
            <strong>Water-Cooled Chiller Plant</strong>
            <span>(Chiller – CW – Cooling Tower)</span>
          </div>
        </div>

        <div className={`pbKpiCard ${validation.valid ? 'validCard' : 'warnCard'}`}>
          <div className={`pbKpiIcon ${validation.valid ? 'green' : 'orange'}`}>
            {validation.valid ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
          </div>
          <div className="pbKpiText">
            <small>Model Validation</small>
            <strong className={validation.valid ? 'pbValidTxt' : 'pbWarnTxt'}>
              {validation.valid ? 'Valid' : 'Needs Check'}
            </strong>
            <span>
              {validation.errors.length} Errors · {validation.warnings.length} Warnings
            </span>
          </div>
          <button
            type="button"
            className="pbDetailsBtn"
            onClick={() => setShowValidationModal((v) => !v)}
          >
            View Details <ChevronRight size={13} />
          </button>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="pbToolbar">
        <div className="pbDropdownWrap">
          <button
            type="button"
            className="primaryButton"
            onClick={() => {
              setAddMenuOpen((v) => !v);
              setAlignMenuOpen(false);
            }}
          >
            <Plus size={15} /> Add Equipment <ChevronDown size={14} />
          </button>
          {addMenuOpen && (
            <div className="pbDropdownMenu">
              {PALETTE_ITEMS.map((item) => (
                <button
                  type="button"
                  key={item.kind}
                  onClick={() => spawnEquipment(item.kind)}
                >
                  <span>{item.label}</span>
                  {item.shortDesc ? <small>{item.shortDesc}</small> : null}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className={`subButton ${connectMode ? 'pbBtnActive' : ''}`}
          onClick={() => {
            setConnectMode((v) => !v);
            setPendingSourceId(null);
          }}
        >
          <Cable size={15} /> Connect Pipe
        </button>

        {connectMode && (
          <div className="pbLoopSwitch">
            <button
              type="button"
              className={connectLoop === 'chw' ? 'activeBlue' : ''}
              onClick={() => setConnectLoop('chw')}
            >
              CHW
            </button>
            <button
              type="button"
              className={connectLoop === 'cw' ? 'activeOrange' : ''}
              onClick={() => setConnectLoop('cw')}
            >
              CW
            </button>
          </div>
        )}

        <div className="pbDropdownWrap">
          <button
            type="button"
            className="subButton"
            onClick={() => {
              setAlignMenuOpen((v) => !v);
              setAddMenuOpen(false);
            }}
          >
            <AlignHorizontalSpaceAround size={15} /> Align <ChevronDown size={13} />
          </button>
          {alignMenuOpen && (
            <div className="pbDropdownMenu">
              <button type="button" onClick={() => handleAlign('snap')}>
                Snap All to 20px Grid
              </button>
              <button type="button" onClick={() => handleAlign('row')}>
                Align Selected Horizontally
              </button>
            </div>
          )}
        </div>

        <button type="button" className="subButton" onClick={handleAutoLayout}>
          <Wrench size={14} /> Auto Layout
        </button>

        <div className="pbIconBtnGroup">
          <button
            type="button"
            className="subButton"
            onClick={handleUndo}
            disabled={history.length === 0}
            title="Undo"
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            className="subButton"
            onClick={handleRedo}
            disabled={future.length === 0}
            title="Redo"
          >
            <Redo2 size={15} />
          </button>
        </div>

        <button type="button" className="subButton" onClick={handleSaveAll}>
          <Save size={14} /> Save Plant
        </button>

        <button
          type="button"
          className="pbGreenBtn"
          onClick={() => setShowValidationModal(true)}
        >
          <ShieldCheck size={15} /> Validate Model
        </button>

        <span className="push" />

        <div className="pbZoomGroup">
          <button
            type="button"
            className="subButton"
            title="Fit to screen"
            onClick={() => fitView({ padding: 0.14, duration: 250 })}
          >
            <Maximize2 size={14} />
          </button>
          <select
            aria-label="Canvas Zoom"
            value={zoomPct}
            onChange={(e) => {
              const next = Number(e.target.value);
              setZoomPct(next);
              zoomTo(next / 100, { duration: 200 });
            }}
          >
            <option value={75}>75%</option>
            <option value={100}>100%</option>
            <option value={125}>125%</option>
            <option value={150}>150%</option>
          </select>
          <button
            type="button"
            className="subButton"
            title="Zoom In"
            onClick={() => zoomIn({ duration: 200 })}
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            className="subButton"
            title="Zoom Out"
            onClick={() => zoomOut({ duration: 200 })}
          >
            <ZoomOut size={14} />
          </button>
        </div>
      </div>

      {builderNotice && (
        <div className="pbNoticeBar">
          <span>{builderNotice}</span>
          <button type="button" onClick={() => setBuilderNotice('')} aria-label="Close notice">
            <X size={14} />
          </button>
        </div>
      )}

      {showValidationModal && (
        <div className="pbValidationDrawer">
          <div>
            <strong>Model Validation Report</strong>
            {validation.errors.length === 0 && validation.warnings.length === 0 ? (
              <p className="pbOkLine">
                <CheckCircle2 size={15} color="#16a34a" /> Seluruh peralatan & koneksi pipa valid untuk simulasi.
              </p>
            ) : (
              <ul>
                {validation.errors.map((err, i) => (
                  <li key={`err-${i}`} className="err">
                    <AlertTriangle size={14} /> {err}
                  </li>
                ))}
                {validation.warnings.map((w, i) => (
                  <li key={`wrn-${i}`} className="wrn">
                    <AlertTriangle size={14} /> {w}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button type="button" className="subButton" onClick={() => setShowValidationModal(false)}>
            Close
          </button>
        </div>
      )}

      {/* 3-Column Builder Workspace */}
      <div className={`pbWorkspace ${selectedNode ? 'withProps' : 'noProps'}`}>
        {/* Left: Equipment Palette */}
        <aside className={`pbPalette ${paletteOpen ? 'open' : 'collapsed'}`}>
          <div className="pbPaletteHead">
            <strong>Equipment Palette</strong>
            <button
              type="button"
              onClick={() => setPaletteOpen((v) => !v)}
              title={paletteOpen ? 'Collapse Palette' : 'Expand Palette'}
            >
              <ChevronDown size={15} />
            </button>
          </div>
          {paletteOpen && (
            <>
              <div className="pbSearchBox">
                <Search size={14} />
                <input
                  type="text"
                  placeholder="Search equipment..."
                  value={paletteQuery}
                  onChange={(e) => setPaletteQuery(e.target.value)}
                />
              </div>
              <div className="pbPaletteScroll">
                {filteredCategories.map(({ cat, items }) => (
                  <div key={cat} className="pbPalGroup">
                    <div className="pbPalGroupTitle">
                      <ChevronDown size={13} /> {cat}
                    </div>
                    <div className={`pbPalGrid ${items.length === 1 ? 'single' : ''}`}>
                      {items.map((item) => (
                        <div
                          key={item.kind}
                          className="pbPalCard"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('application/tiis-equipment', item.kind);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDoubleClick={() => spawnEquipment(item.kind)}
                          title="Drag ke kanvas atau double-click untuk menambahkan"
                        >
                          <PalettePreview kind={item.kind} />
                          <div>
                            <strong>{item.label}</strong>
                            {item.shortDesc ? <small>{item.shortDesc}</small> : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </aside>

        {/* Center: Schematic Canvas / Network View */}
        <div className="pbCenterPanel" ref={wrapperRef}>
          <div className="pbCanvasTabs">
            <button
              type="button"
              className={centerTab === 'schematic' ? 'active' : ''}
              onClick={() => setCenterTab('schematic')}
            >
              Plant Schematic
            </button>
            <button
              type="button"
              className={centerTab === 'network' ? 'active' : ''}
              onClick={() => setCenterTab('network')}
            >
              Network View
            </button>
            <span className="push" />
            <span className="pbCanvasHint">
              {connectMode
                ? pendingSourceId
                  ? `Klik node tujuan dari ${pendingSourceId}`
                  : 'Mode Connect: Klik atau drag antar port untuk menghubungkan pipa'
                : 'Drag equipment dari Palette ke kanvas · Drag port biru/oranye untuk menghubungkan pipa'}
            </span>
          </div>

          {centerTab === 'schematic' ? (
            <div className="pbFlowWrap">
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onNodeClick={handleNodeClick}
                onPaneClick={() => {
                  setPendingSourceId(null);
                }}
                onDragOver={onDragOver}
                onDrop={onDrop}
                connectionMode={ConnectionMode.Loose}
                deleteKeyCode={['Delete', 'Backspace']}
                fitView
                fitViewOptions={{ padding: 0.14 }}
                onMoveEnd={(_, vp) => setZoomPct(Math.round(vp.zoom * 100))}
              >
                <Background variant={BackgroundVariant.Dots} color="#cbd8ea" gap={18} size={1.2} />
              </ReactFlow>
            </div>
          ) : (
            <div className="pbNetworkView">
              <div className="pbNetGrid">
                <div className="pbNetCard">
                  <h4>Pipe Connections ({edges.length})</h4>
                  <div className="tableScroller">
                    <table className="dataTable" style={{ minWidth: 0 }}>
                      <thead>
                        <tr>
                          <th>Loop</th>
                          <th>From</th>
                          <th>To</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {edges.map((e) => {
                          const loop = (e.data as { loop?: string } | undefined)?.loop || 'chw';
                          return (
                            <tr key={e.id}>
                              <td>
                                <span className={`pbLoopTag ${loop}`}>{loop.toUpperCase()}</span>
                              </td>
                              <td>
                                <b>{e.source}</b>
                              </td>
                              <td>
                                <b>{e.target}</b>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="dangerOutline"
                                  style={{ padding: '3px 8px', fontSize: 11 }}
                                  onClick={() => {
                                    pushHistory();
                                    setEdges((eds) => eds.filter((x) => x.id !== e.id));
                                  }}
                                >
                                  Disconnect
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="pbNetCard">
                  <h4>Hydronic Branches ({plant.branches.length})</h4>
                  <div className="tableScroller">
                    <table className="dataTable" style={{ minWidth: 0 }}>
                      <thead>
                        <tr>
                          <th>Branch</th>
                          <th>Length</th>
                          <th>Diameter</th>
                          <th>Load Share</th>
                        </tr>
                      </thead>
                      <tbody>
                        {plant.branches.map((b) => (
                          <tr key={b.id}>
                            <td>
                              <b>{b.id}</b>
                            </td>
                            <td>{b.length_m} m</td>
                            <td>{b.diameter_mm} mm</td>
                            <td>{b.load_share_pct}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Legend Footer */}
          <div className="pbLegendBar">
            <span>
              <i className="pbLine blue" /> CHW (Chilled Water) {fmt(chws, 1)} → {fmt(chwr, 1)} °C
            </span>
            <span>
              <i className="pbLine orange" /> CW (Condenser Water) {fmt(cwe, 1)} → {fmt(cwr, 1)} °C
            </span>
            <span>
              <ValveGraphic open /> Valve (Open)
            </span>
            <span>
              <ValveGraphic open={false} /> Valve (Closed)
            </span>
            <span>
              <b className="pbLegendCircle">T</b> Temperature
            </span>
            <span>
              <b className="pbLegendCircle">P</b> Pressure
            </span>
            <span>
              <b className="pbLegendCircle">F</b> Flow
            </span>
          </div>
        </div>

        {/* Right: Properties Inspector */}
        {selectedNode && (
          <aside className="pbPropsPanel">
            <div className="pbPropsHead">
              <div>
                <strong>
                  Properties — {selectedNode.data.equipId}
                </strong>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                aria-label="Close properties"
              >
                <X size={16} />
              </button>
            </div>

            <div className="pbPropsHero">
              <div className="pbPropsThumb">
                {selectedNode.type === 'chillerNode' ? (
                  <img
                    src={selectedNode.data.isOn !== false ? '/chiller-on.png' : '/chiller-off.png'}
                    alt={selectedNode.data.equipId}
                  />
                ) : (
                  <PalettePreview kind={selectedNode.data.kind} />
                )}
              </div>
              <div className="pbPropsTitle">
                <strong>{selectedNode.data.equipId}</strong>
                <span>{selectedNode.data.label}</span>
              </div>
              {typeof selectedNode.data.isOn === 'boolean' && (
                <span className={`ovStatusBadge ${selectedNode.data.isOn ? 'on' : 'off'}`}>
                  {selectedNode.data.isOn ? 'ON' : 'OFF'}
                </span>
              )}
            </div>

            <div className="pbPropsTabs">
              <button
                type="button"
                className={propTab === 'basic' ? 'active' : ''}
                onClick={() => setPropTab('basic')}
              >
                Basic
              </button>
              <button
                type="button"
                className={propTab === 'performance' ? 'active' : ''}
                onClick={() => setPropTab('performance')}
              >
                Performance
              </button>
              <button
                type="button"
                className={propTab === 'control' ? 'active' : ''}
                onClick={() => setPropTab('control')}
              >
                Control
              </button>
            </div>

            <div className="pbPropsBody">
              {/* Chiller Inspector */}
              {selectedChillerIdx >= 0 && plant.chillers[selectedChillerIdx] && (() => {
                const c = plant.chillers[selectedChillerIdx];
                const cop = 3.517 / Math.max(0.1, c.nominal_kw_per_tr);
                return (
                  <>
                    {propTab === 'basic' && (
                      <>
                        <div className="pbPropGroup">
                          <div className="pbPropGroupTitle">General Information</div>
                          <label className="pbPropRow">
                            <span>Equipment ID</span>
                            <input
                              value={c.id}
                              onChange={(e) => {
                                const nextId = e.target.value;
                                onUpdateChiller(selectedChillerIdx, { id: nextId });
                                setNodes((nds) =>
                                  nds.map((n) =>
                                    n.id === selectedNode.id
                                      ? { ...n, data: { ...n.data, equipId: nextId } }
                                      : n
                                  )
                                );
                              }}
                            />
                          </label>
                          <label className="pbPropRow">
                            <span>Name / Description</span>
                            <input
                              value={c.name}
                              onChange={(e) => onUpdateChiller(selectedChillerIdx, { name: e.target.value })}
                            />
                          </label>
                          <label className="pbPropRow">
                            <span>Operating Permission</span>
                            <select
                              value={c.status}
                              onChange={(e) =>
                                onUpdateChiller(selectedChillerIdx, {
                                  status: e.target.value as Chiller['status'],
                                })
                              }
                            >
                              <option value="auto">Auto Sequencing</option>
                              <option value="force_on">Force ON</option>
                              <option value="force_off">Force OFF</option>
                            </select>
                          </label>
                        </div>

                        <div className="pbPropGroup">
                          <div className="pbPropGroupTitle">Capacity &amp; Design Conditions</div>
                          <label className="pbPropRow">
                            <span>Design Capacity (RT)</span>
                            <input
                              type="number"
                              value={c.capacity_tr}
                              onChange={(e) =>
                                onUpdateChiller(selectedChillerIdx, { capacity_tr: Number(e.target.value) })
                              }
                            />
                          </label>
                          <label className="pbPropRow">
                            <span>Design COP</span>
                            <input type="text" value={fmt(cop, 2)} readOnly className="readonly" />
                          </label>
                          <label className="pbPropRow">
                            <span>Evap. Outlet CHWS (°C)</span>
                            <input
                              type="number"
                              step={0.1}
                              value={c.rated_chws_c}
                              onChange={(e) =>
                                onUpdateChiller(selectedChillerIdx, { rated_chws_c: Number(e.target.value) })
                              }
                            />
                          </label>
                          <label className="pbPropRow">
                            <span>Condenser Inlet CWE (°C)</span>
                            <input
                              type="number"
                              step={0.1}
                              value={c.rated_cwe_c}
                              onChange={(e) =>
                                onUpdateChiller(selectedChillerIdx, { rated_cwe_c: Number(e.target.value) })
                              }
                            />
                          </label>
                          <label className="pbPropRow">
                            <span>Design Flow — CW (m³/h)</span>
                            <input
                              type="number"
                              value={c.cond_flow_m3h}
                              onChange={(e) =>
                                onUpdateChiller(selectedChillerIdx, { cond_flow_m3h: Number(e.target.value) })
                              }
                            />
                          </label>
                        </div>
                      </>
                    )}

                    {propTab === 'performance' && (
                      <div className="pbPropGroup">
                        <div className="pbPropGroupTitle">Efficiency &amp; Flow Envelope</div>
                        <label className="pbPropRow">
                          <span>Nominal kW/TR</span>
                          <input
                            type="number"
                            step={0.005}
                            value={c.nominal_kw_per_tr}
                            onChange={(e) =>
                              onUpdateChiller(selectedChillerIdx, {
                                nominal_kw_per_tr: Number(e.target.value),
                              })
                            }
                          />
                        </label>
                        <label className="pbPropRow">
                          <span>Evap. Min Flow (m³/h)</span>
                          <input
                            type="number"
                            value={c.evap_min_flow_m3h}
                            onChange={(e) =>
                              onUpdateChiller(selectedChillerIdx, {
                                evap_min_flow_m3h: Number(e.target.value),
                              })
                            }
                          />
                        </label>
                        <label className="pbPropRow">
                          <span>Evap. Max Flow (m³/h)</span>
                          <input
                            type="number"
                            value={c.evap_max_flow_m3h}
                            onChange={(e) =>
                              onUpdateChiller(selectedChillerIdx, {
                                evap_max_flow_m3h: Number(e.target.value),
                              })
                            }
                          />
                        </label>
                      </div>
                    )}

                    {propTab === 'control' && (
                      <div className="pbPropGroup">
                        <div className="pbPropGroupTitle">Operating Limits</div>
                        <label className="pbPropRow">
                          <span>Min. Load (%)</span>
                          <input
                            type="number"
                            value={Math.round(c.min_plr * 100)}
                            onChange={(e) =>
                              onUpdateChiller(selectedChillerIdx, { min_plr: Number(e.target.value) / 100 })
                            }
                          />
                        </label>
                        <label className="pbPropRow">
                          <span>Max. Load (%)</span>
                          <input
                            type="number"
                            value={Math.round(c.max_plr * 100)}
                            onChange={(e) =>
                              onUpdateChiller(selectedChillerIdx, { max_plr: Number(e.target.value) / 100 })
                            }
                          />
                        </label>
                        <label className="pbPropRow">
                          <span>Min. Leaving CHW (°C)</span>
                          <input
                            type="number"
                            step={0.1}
                            value={c.min_chws_c}
                            onChange={(e) =>
                              onUpdateChiller(selectedChillerIdx, { min_chws_c: Number(e.target.value) })
                            }
                          />
                        </label>
                        <label className="pbPropRow">
                          <span>Max. Leaving CHW (°C)</span>
                          <input
                            type="number"
                            step={0.1}
                            value={c.max_chws_c}
                            onChange={(e) =>
                              onUpdateChiller(selectedChillerIdx, { max_chws_c: Number(e.target.value) })
                            }
                          />
                        </label>
                      </div>
                    )}
                  </>
                );
              })()}

              {/* Pump Inspector */}
              {selectedPumpIdx >= 0 && plant.pumps[selectedPumpIdx] && (() => {
                const p = plant.pumps[selectedPumpIdx];
                return (
                  <div className="pbPropGroup">
                    <div className="pbPropGroupTitle">Pump Specifications</div>
                    <label className="pbPropRow">
                      <span>Pump ID</span>
                      <input
                        value={p.id}
                        onChange={(e) => onUpdatePump(selectedPumpIdx, { id: e.target.value })}
                      />
                    </label>
                    <label className="pbPropRow">
                      <span>Service Loop</span>
                      <select
                        value={p.service}
                        onChange={(e) =>
                          onUpdatePump(selectedPumpIdx, { service: e.target.value as Pump['service'] })
                        }
                      >
                        <option value="chw">CHW (Chilled Water)</option>
                        <option value="cw">CW (Condenser Water)</option>
                      </select>
                    </label>
                    <label className="pbPropRow">
                      <span>Motor Starter</span>
                      <select
                        value={p.starter}
                        onChange={(e) =>
                          onUpdatePump(selectedPumpIdx, { starter: e.target.value as Pump['starter'] })
                        }
                      >
                        <option value="VSD">VSD</option>
                        <option value="DOL">DOL</option>
                        <option value="STAR_DELTA">Star-Delta</option>
                        <option value="SOFT_STARTER">Soft Starter</option>
                      </select>
                    </label>
                    <label className="pbPropRow">
                      <span>Rated Flow (m³/h)</span>
                      <input
                        type="number"
                        value={p.rated_flow_m3h}
                        onChange={(e) =>
                          onUpdatePump(selectedPumpIdx, { rated_flow_m3h: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label className="pbPropRow">
                      <span>Rated Head (m)</span>
                      <input
                        type="number"
                        step={0.1}
                        value={p.rated_head_m}
                        onChange={(e) =>
                          onUpdatePump(selectedPumpIdx, { rated_head_m: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label className="pbPropRow">
                      <span>Rated Motor (kW)</span>
                      <input
                        type="number"
                        step={0.5}
                        value={p.rated_motor_kw}
                        onChange={(e) =>
                          onUpdatePump(selectedPumpIdx, { rated_motor_kw: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label className="pbPropRow">
                      <span>VSD Range (Hz)</span>
                      <input type="text" value={`${p.min_hz} – ${p.max_hz} Hz`} readOnly className="readonly" />
                    </label>
                  </div>
                );
              })()}

              {/* Tower Inspector */}
              {selectedTowerIdx >= 0 && plant.towers[selectedTowerIdx] && (() => {
                const t = plant.towers[selectedTowerIdx];
                return (
                  <div className="pbPropGroup">
                    <div className="pbPropGroupTitle">Cooling Tower Specifications</div>
                    <label className="pbPropRow">
                      <span>Tower ID</span>
                      <input
                        value={t.id}
                        onChange={(e) => onUpdateTower(selectedTowerIdx, { id: e.target.value })}
                      />
                    </label>
                    <label className="pbPropRow">
                      <span>Fan Starter</span>
                      <select
                        value={t.fan_starter}
                        onChange={(e) =>
                          onUpdateTower(selectedTowerIdx, { fan_starter: e.target.value as Tower['fan_starter'] })
                        }
                      >
                        <option value="VSD">VSD</option>
                        <option value="DOL">DOL</option>
                        <option value="STAR_DELTA">Star-Delta</option>
                        <option value="SOFT_STARTER">Soft Starter</option>
                      </select>
                    </label>
                    <label className="pbPropRow">
                      <span>Rated Rejection (kW)</span>
                      <input
                        type="number"
                        value={t.rated_rejection_kw}
                        onChange={(e) =>
                          onUpdateTower(selectedTowerIdx, { rated_rejection_kw: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label className="pbPropRow">
                      <span>Fan Motor (kW)</span>
                      <input
                        type="number"
                        step={0.5}
                        value={t.fan_kw}
                        onChange={(e) =>
                          onUpdateTower(selectedTowerIdx, { fan_kw: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label className="pbPropRow">
                      <span>Min. Fan Speed (%)</span>
                      <input
                        type="number"
                        value={t.min_fan_speed_pct}
                        onChange={(e) =>
                          onUpdateTower(selectedTowerIdx, { min_fan_speed_pct: Number(e.target.value) })
                        }
                      />
                    </label>
                  </div>
                );
              })()}

              {/* Generic Node Inspector (Headers, Valves, Sensors, Building, Tank) */}
              {selectedChillerIdx < 0 && selectedPumpIdx < 0 && selectedTowerIdx < 0 && (
                <div className="pbPropGroup">
                  <div className="pbPropGroupTitle">Component Properties</div>
                  <label className="pbPropRow">
                    <span>Tag / ID</span>
                    <input
                      value={selectedNode.data.equipId}
                      onChange={(e) =>
                        setNodes((nds) =>
                          nds.map((n) =>
                            n.id === selectedNode.id
                              ? { ...n, data: { ...n.data, equipId: e.target.value } }
                              : n
                          )
                        )
                      }
                    />
                  </label>
                  <label className="pbPropRow">
                    <span>Label</span>
                    <input
                      value={selectedNode.data.label}
                      onChange={(e) =>
                        setNodes((nds) =>
                          nds.map((n) =>
                            n.id === selectedNode.id
                              ? { ...n, data: { ...n.data, label: e.target.value } }
                              : n
                          )
                        )
                      }
                    />
                  </label>
                  <label className="pbPropRow">
                    <span>Water Loop</span>
                    <select
                      value={selectedNode.data.loop || 'chw'}
                      onChange={(e) =>
                        setNodes((nds) =>
                          nds.map((n) =>
                            n.id === selectedNode.id
                              ? { ...n, data: { ...n.data, loop: e.target.value as 'chw' | 'cw' } }
                              : n
                          )
                        )
                      }
                    >
                      <option value="chw">CHW (Chilled Water)</option>
                      <option value="cw">CW (Condenser Water)</option>
                    </select>
                  </label>
                  {(selectedNode.data.kind === 'valve' || selectedNode.data.kind === 'control_valve') && (
                    <label className="pbPropRow">
                      <span>Valve State</span>
                      <select
                        value={selectedNode.data.valveOpen !== false ? 'open' : 'closed'}
                        onChange={(e) =>
                          setNodes((nds) =>
                            nds.map((n) =>
                              n.id === selectedNode.id
                                ? { ...n, data: { ...n.data, valveOpen: e.target.value === 'open' } }
                                : n
                            )
                          )
                        }
                      >
                        <option value="open">Open</option>
                        <option value="closed">Closed</option>
                      </select>
                    </label>
                  )}
                  {selectedNode.type === 'headerNode' && (
                    <label className="pbPropRow">
                      <span>Orientation</span>
                      <select
                        value={selectedNode.data.orientation || 'vertical'}
                        onChange={(e) =>
                          setNodes((nds) =>
                            nds.map((n) =>
                              n.id === selectedNode.id
                                ? { ...n, data: { ...n.data, orientation: e.target.value as 'vertical' | 'horizontal' } }
                                : n
                            )
                          )
                        }
                      >
                        <option value="vertical">Vertical</option>
                        <option value="horizontal">Horizontal</option>
                      </select>
                    </label>
                  )}
                </div>
              )}

              <button type="button" className="dangerOutline full" onClick={deleteSelectedNode}>
                <Trash2 size={14} /> Remove from Canvas
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

export function PlantBuilder(props: {
  plant: Plant;
  scenario: Scenario;
  point?: Point;
  onPatchPlant: (p: Partial<Plant>) => void;
  onUpdateChiller: (idx: number, p: Partial<Chiller>) => void;
  onUpdatePump: (idx: number, p: Partial<Pump>) => void;
  onUpdateTower: (idx: number, p: Partial<Tower>) => void;
  onSavePlant: () => Promise<void>;
}) {
  return (
    <ReactFlowProvider>
      <PlantBuilderInner {...props} />
    </ReactFlowProvider>
  );
}
