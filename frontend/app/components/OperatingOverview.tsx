'use client';

import React, { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Clock, Snowflake, Zap } from 'lucide-react';
import { BuildingGraphic, CoolingTowerGraphic, PumpGraphic } from './EquipmentGraphics';
import type { Plant, Point } from '../types';

const fmt = (n: number | undefined | null, digits = 1) =>
  n === undefined || n === null
    ? '—'
    : n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function OverviewHeaderIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 6.5L6.5 16.5M12 6.5L17.5 16.5M7.5 17H16.5"
        stroke="#1565d8"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="5.5" r="2.6" fill="#eaf2ff" stroke="#1565d8" strokeWidth="1.9" />
      <circle cx="6" cy="17.5" r="2.6" fill="#eaf2ff" stroke="#1565d8" strokeWidth="1.9" />
      <circle cx="18" cy="17.5" r="2.6" fill="#eaf2ff" stroke="#1565d8" strokeWidth="1.9" />
    </svg>
  );
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
  midX: number;
  midY: number;
}

interface PipeSegment {
  d: string;
  arrow?: boolean;
}

interface PipeLayout {
  w: number;
  h: number;
  supplyTopArrow: { x1: number; y1: number; x2: number; y2: number };
  returnBotArrow: { x1: number; y1: number; x2: number; y2: number };
  supplyToPumps: PipeSegment[];
  pumpsToChillers: PipeSegment[];
  chillersToCwPumps: PipeSegment[];
  cwPumpsToTowers: PipeSegment[];
  chwReturnLoop: string;
  chwToCwLoop: string;
  cwToTowerLoop: string;
}

function getRelativeBox(el: HTMLElement | null, root: DOMRect): Box | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return {
    left: r.left - root.left,
    right: r.right - root.left,
    top: r.top - root.top,
    bottom: r.bottom - root.top,
    midX: (r.left + r.right) / 2 - root.left,
    midY: (r.top + r.bottom) / 2 - root.top,
  };
}

export function OperatingOverview({
  plant,
  point,
}: {
  plant: Plant;
  point?: Point;
}) {
  const [viewMode, setViewMode] = useState<'schematic' | 'summary'>('schematic');
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const supplyRef = useRef<HTMLDivElement | null>(null);
  const buildingRef = useRef<HTMLDivElement | null>(null);
  const returnRef = useRef<HTMLDivElement | null>(null);
  const chwColRef = useRef<HTMLDivElement | null>(null);
  const cwColRef = useRef<HTMLDivElement | null>(null);
  const towerColRef = useRef<HTMLDivElement | null>(null);
  const chwBannerRef = useRef<HTMLDivElement | null>(null);
  const cwBannerRef = useRef<HTMLDivElement | null>(null);

  const chwPumpRefs = useRef<(HTMLDivElement | null)[]>([]);
  const chillerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cwPumpRefs = useRef<(HTMLDivElement | null)[]>([]);
  const towerRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [pipes, setPipes] = useState<PipeLayout | null>(null);

  const activeChillers = new Set(point?.chillers?.map((c) => c.id) || []);
  const activeChwPumps = new Set(point?.chw_pumps?.map((p) => p.id) || []);
  const activeCwPumps = new Set(point?.cw_pumps?.map((p) => p.id) || []);
  const activeTowers = new Set(point?.towers?.map((t) => t.id) || []);

  const chillers = plant.chillers;
  const chwPumps = useMemo(() => plant.pumps.filter((p) => p.service === 'chw'), [plant.pumps]);
  const cwPumps = useMemo(() => plant.pumps.filter((p) => p.service === 'cw'), [plant.pumps]);
  const towers = plant.towers;

  const chws = point?.chws_setpoint_c ?? 6.5;
  const chwDeltaT = plant.design_delta_t_c;
  const chwr = chws + chwDeltaT;
  const cwe = point?.cw_entering_c ?? 29.0;
  const cwDeltaT = 5.5;
  const cwr = cwe + cwDeltaT;

  const loadTr = point?.load_tr ?? 0;
  const loadPct = Math.round((loadTr / Math.max(1, plant.design_load_tr)) * 100);

  const operatingCount =
    activeChillers.size + activeChwPumps.size + activeCwPumps.size + activeTowers.size;
  const totalEquipment = chillers.length + chwPumps.length + cwPumps.length + towers.length;
  const standbyCount = Math.max(0, totalEquipment - operatingCount);
  const totalCapacityTr = chillers.reduce((sum, c) => sum + c.capacity_tr, 0);

  const measurePipes = useCallback(() => {
    const rootEl = canvasRef.current;
    if (!rootEl) return;
    const root = rootEl.getBoundingClientRect();
    if (root.width === 0 || root.height === 0) return;

    const sup = getRelativeBox(supplyRef.current, root);
    const bld = getRelativeBox(buildingRef.current, root);
    const ret = getRelativeBox(returnRef.current, root);
    const chwCol = getRelativeBox(chwColRef.current, root);
    const cwCol = getRelativeBox(cwColRef.current, root);
    const twrCol = getRelativeBox(towerColRef.current, root);
    const chwBan = getRelativeBox(chwBannerRef.current, root);
    const cwBan = getRelativeBox(cwBannerRef.current, root);

    const chwBoxes = chwPumps
      .map((_, i) => getRelativeBox(chwPumpRefs.current[i], root))
      .filter((b): b is Box => b !== null);
    const chBoxes = chillers
      .map((_, i) => getRelativeBox(chillerRefs.current[i], root))
      .filter((b): b is Box => b !== null);
    const cwBoxes = cwPumps
      .map((_, i) => getRelativeBox(cwPumpRefs.current[i], root))
      .filter((b): b is Box => b !== null);
    const twBoxes = towers
      .map((_, i) => getRelativeBox(towerRefs.current[i], root))
      .filter((b): b is Box => b !== null);

    if (!sup || !bld || !ret || !chwCol || !cwCol || !twrCol || !chwBan || !cwBan) return;

    // 1. Supply & Return vertical arrows around Building Load
    const supplyTopArrow = {
      x1: bld.midX,
      y1: bld.top - 2,
      x2: bld.midX,
      y2: sup.bottom + 4,
    };
    const returnBotArrow = {
      x1: bld.midX,
      y1: bld.bottom + 2,
      x2: bld.midX,
      y2: ret.top - 4,
    };

    // 2. CHW Supply -> CHW Pumps bus
    const supplyToPumps: PipeSegment[] = [];
    if (chwBoxes.length) {
      const busX1 = (sup.right + chwCol.left) / 2;
      const minY = Math.min(sup.midY, chwBoxes[0].midY);
      const maxY = Math.max(sup.midY, chwBoxes[chwBoxes.length - 1].midY);
      supplyToPumps.push({ d: `M ${sup.right} ${sup.midY} L ${busX1} ${sup.midY}` });
      supplyToPumps.push({ d: `M ${busX1} ${minY} L ${busX1} ${maxY}` });
      chwBoxes.forEach((b) => {
        supplyToPumps.push({ d: `M ${busX1} ${b.midY} L ${chwCol.left + 8} ${b.midY}` });
      });
    }

    // 3. CHW Pumps -> Chillers bus
    const pumpsToChillers: PipeSegment[] = [];
    if (chwBoxes.length && chBoxes.length) {
      const busX2 = (chwCol.right + chBoxes[0].left) / 2;
      const minY = Math.min(chwBoxes[0].midY, chBoxes[0].midY);
      const maxY = Math.max(chwBoxes[chwBoxes.length - 1].midY, chBoxes[chBoxes.length - 1].midY);
      chwBoxes.forEach((b) => {
        pumpsToChillers.push({ d: `M ${chwCol.right - 2} ${b.midY} L ${busX2} ${b.midY}` });
      });
      pumpsToChillers.push({ d: `M ${busX2} ${minY} L ${busX2} ${maxY}` });
      chBoxes.forEach((b) => {
        pumpsToChillers.push({ d: `M ${busX2} ${b.midY} L ${b.left - 5} ${b.midY}`, arrow: true });
      });
    }

    // 4. Chillers -> CW Pumps bus
    const chillersToCwPumps: PipeSegment[] = [];
    if (chBoxes.length && cwBoxes.length) {
      const busX3 = (chBoxes[0].right + cwCol.left) / 2;
      const minY = Math.min(chBoxes[0].midY, cwBoxes[0].midY);
      const maxY = Math.max(chBoxes[chBoxes.length - 1].midY, cwBoxes[cwBoxes.length - 1].midY);
      chBoxes.forEach((b) => {
        chillersToCwPumps.push({ d: `M ${b.right + 2} ${b.midY} L ${busX3} ${b.midY}` });
      });
      chillersToCwPumps.push({ d: `M ${busX3} ${minY} L ${busX3} ${maxY}` });
      cwBoxes.forEach((b) => {
        chillersToCwPumps.push({ d: `M ${busX3} ${b.midY} L ${cwCol.left + 8} ${b.midY}` });
      });
    }

    // 5. CW Pumps -> Cooling Towers bus
    const cwPumpsToTowers: PipeSegment[] = [];
    if (cwBoxes.length && twBoxes.length) {
      const busX4 = (cwCol.right + twrCol.left) / 2;
      const topEntryY = twBoxes[0].midY - 8;
      const botEntryY = twBoxes[twBoxes.length - 1].midY + 8;
      const minY = Math.min(topEntryY, cwBoxes[0].midY);
      const maxY = Math.max(botEntryY, cwBoxes[cwBoxes.length - 1].midY);
      cwBoxes.forEach((b) => {
        cwPumpsToTowers.push({ d: `M ${cwCol.right - 2} ${b.midY} L ${busX4} ${b.midY}` });
      });
      cwPumpsToTowers.push({ d: `M ${busX4} ${minY} L ${busX4} ${maxY}` });
      cwPumpsToTowers.push({
        d: `M ${busX4} ${topEntryY} L ${twrCol.left - 5} ${topEntryY}`,
        arrow: true,
      });
      if (Math.abs(botEntryY - topEntryY) > 16) {
        cwPumpsToTowers.push({
          d: `M ${busX4} ${botEntryY} L ${twrCol.left - 5} ${botEntryY}`,
          arrow: true,
        });
      }
    }

    // 6. Bottom Loop Pipes
    const retTurnX = Math.min(ret.right + 10, (ret.right + chwCol.left) / 2);
    const chwReturnLoop = `M ${ret.right} ${ret.midY} L ${retTurnX - 5} ${ret.midY} Q ${retTurnX} ${ret.midY} ${retTurnX} ${ret.midY + 5} L ${retTurnX} ${chwBan.midY - 6} Q ${retTurnX} ${chwBan.midY} ${retTurnX + 6} ${chwBan.midY} L ${chwBan.left - 5} ${chwBan.midY}`;
    const chwToCwLoop = `M ${chwBan.right + 2} ${chwBan.midY} L ${cwBan.left - 5} ${cwBan.midY}`;
    const cwTurnX = twrCol.midX;
    const cwToTowerLoop = `M ${cwBan.right + 2} ${cwBan.midY} L ${cwTurnX - 8} ${cwBan.midY} Q ${cwTurnX} ${cwBan.midY} ${cwTurnX} ${cwBan.midY - 8} L ${cwTurnX} ${twrCol.bottom + 5}`;

    const nextLayout: PipeLayout = {
      w: root.width,
      h: root.height,
      supplyTopArrow,
      returnBotArrow,
      supplyToPumps,
      pumpsToChillers,
      chillersToCwPumps,
      cwPumpsToTowers,
      chwReturnLoop,
      chwToCwLoop,
      cwToTowerLoop,
    };

    setPipes((prev) => (prev && JSON.stringify(prev) === JSON.stringify(nextLayout) ? prev : nextLayout));
  }, [chillers, chwPumps, cwPumps, towers]);

  useLayoutEffect(() => {
    if (viewMode !== 'schematic') return;
    measurePipes();
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measurePipes());
    ro.observe(el);
    return () => ro.disconnect();
  }, [measurePipes, viewMode, point]);

  const uid = useId().replace(/:/g, '');

  return (
    <section className="panel schematicPanel overviewShell">
      <div className="panelHead overviewHeader">
        <OverviewHeaderIcon />
        <h3>Chiller Plant Operating Overview</h3>
        <span className="push" />
        <div className="overviewTabs" role="tablist" aria-label="Overview display mode">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'schematic'}
            className={viewMode === 'schematic' ? 'active' : ''}
            onClick={() => setViewMode('schematic')}
          >
            Schematic
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'summary'}
            className={viewMode === 'summary' ? 'active' : ''}
            onClick={() => setViewMode('summary')}
          >
            Summary
          </button>
        </div>
      </div>

      {viewMode === 'schematic' ? (
        <div className="overviewBody">
          <div className="schematicScroll">
            <div className="schematicCanvas" ref={canvasRef}>
              {/* Dynamic SVG piping layer */}
              {pipes && (
                <svg
                  className="schematicPipesSvg"
                  width={pipes.w}
                  height={pipes.h}
                  viewBox={`0 0 ${pipes.w} ${pipes.h}`}
                  aria-hidden="true"
                >
                  <defs>
                    <marker
                      id={`arrowBlue-${uid}`}
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="5.5"
                      markerHeight="5.5"
                      orient="auto-start-reverse"
                    >
                      <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#1976eb" />
                    </marker>
                    <marker
                      id={`arrowOrange-${uid}`}
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="5.5"
                      markerHeight="5.5"
                      orient="auto-start-reverse"
                    >
                      <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#ee7b18" />
                    </marker>
                  </defs>

                  {/* Building vertical supply/return arrows */}
                  <line
                    x1={pipes.supplyTopArrow.x1}
                    y1={pipes.supplyTopArrow.y1}
                    x2={pipes.supplyTopArrow.x2}
                    y2={pipes.supplyTopArrow.y2}
                    stroke="#1976eb"
                    strokeWidth="2.8"
                    markerEnd={`url(#arrowBlue-${uid})`}
                  />
                  <line
                    x1={pipes.returnBotArrow.x1}
                    y1={pipes.returnBotArrow.y1}
                    x2={pipes.returnBotArrow.x2}
                    y2={pipes.returnBotArrow.y2}
                    stroke="#1976eb"
                    strokeWidth="2.8"
                    markerEnd={`url(#arrowBlue-${uid})`}
                  />

                  {/* CHW Supply -> CHW Pumps */}
                  {pipes.supplyToPumps.map((seg, idx) => (
                    <path
                      key={`sp-${idx}`}
                      d={seg.d}
                      fill="none"
                      stroke="#1976eb"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                  ))}

                  {/* CHW Pumps -> Chillers */}
                  {pipes.pumpsToChillers.map((seg, idx) => (
                    <path
                      key={`pc-${idx}`}
                      d={seg.d}
                      fill="none"
                      stroke="#1976eb"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      markerEnd={seg.arrow ? `url(#arrowBlue-${uid})` : undefined}
                    />
                  ))}

                  {/* Chillers -> CW Pumps */}
                  {pipes.chillersToCwPumps.map((seg, idx) => (
                    <path
                      key={`ccw-${idx}`}
                      d={seg.d}
                      fill="none"
                      stroke="#ee7b18"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                  ))}

                  {/* CW Pumps -> Cooling Towers */}
                  {pipes.cwPumpsToTowers.map((seg, idx) => (
                    <path
                      key={`ctw-${idx}`}
                      d={seg.d}
                      fill="none"
                      stroke="#ee7b18"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      markerEnd={seg.arrow ? `url(#arrowOrange-${uid})` : undefined}
                    />
                  ))}

                  {/* Bottom CHW Return -> CHW Banner */}
                  <path
                    d={pipes.chwReturnLoop}
                    fill="none"
                    stroke="#1976eb"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    markerEnd={`url(#arrowBlue-${uid})`}
                  />

                  {/* Bottom CHW Banner -> CW Banner */}
                  <path
                    d={pipes.chwToCwLoop}
                    fill="none"
                    stroke="#ee7b18"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    markerEnd={`url(#arrowOrange-${uid})`}
                  />

                  {/* Bottom CW Banner -> Cooling Towers */}
                  <path
                    d={pipes.cwToTowerLoop}
                    fill="none"
                    stroke="#ee7b18"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    markerEnd={`url(#arrowOrange-${uid})`}
                  />
                </svg>
              )}

              {/* 5-Column Plant Row */}
              <div className="schematicMainRow">
                {/* Col 1: Building & CHW Supply/Return */}
                <div className="ovColBuilding">
                  <div className="ovTempPill blue" ref={supplyRef}>
                    <span>CHW Supply</span>
                    <strong>{fmt(chws, 1)} °C</strong>
                  </div>

                  <div className="ovBuildingCard" ref={buildingRef}>
                    <BuildingGraphic />
                    <span className="ovBldLabel">Building Load</span>
                    <strong className="ovBldValue">{fmt(loadTr, 0)} RT</strong>
                    <span className="ovBldPct">({loadPct}%)</span>
                  </div>

                  <div className="ovTempPill blue" ref={returnRef}>
                    <span>CHW Return</span>
                    <strong>{fmt(chwr, 1)} °C</strong>
                  </div>
                </div>

                {/* Col 2: CHW Pumps (Primary) */}
                <div className="ovGroupCol" ref={chwColRef}>
                  <div className="ovGroupHead">
                    <strong>CHW Pumps</strong>
                    <span>(Primary)</span>
                  </div>
                  <div className="ovPumpList">
                    {chwPumps.map((p, i) => {
                      const isOn = activeChwPumps.has(p.id);
                      const pr = point?.chw_pumps?.find((x) => x.id === p.id);
                      return (
                        <div
                          key={p.id}
                          ref={(el) => {
                            chwPumpRefs.current[i] = el;
                          }}
                          className={`ovPumpItem ${isOn ? 'on' : 'off'}`}
                          title={`${p.id} · ${p.starter}${pr?.frequency_hz ? ` · ${pr.frequency_hz} Hz` : ''}`}
                        >
                          <PumpGraphic tone="blue" active={isOn} />
                          <div className="ovPumpMeta">
                            <strong>{p.id}</strong>
                            <span className={`ovStatusBadge ${isOn ? 'on' : 'off'}`}>
                              {isOn ? 'ON' : 'OFF'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Col 3: Chillers (Water-Cooled) */}
                <div className="ovChillersCol">
                  <div className="ovGroupHead">
                    <strong>Chillers (Water-Cooled)</strong>
                  </div>
                  <div className="ovChillerList">
                    {chillers.map((c, i) => {
                      const pr = point?.chillers?.find((x) => x.id === c.id);
                      const isOn = activeChillers.has(c.id);
                      return (
                        <div
                          key={c.id}
                          ref={(el) => {
                            chillerRefs.current[i] = el;
                          }}
                          className={`ovChillerCard ${isOn ? 'on' : 'off'}`}
                          title={`${c.id} · ${fmt(c.capacity_tr, 0)} RT${pr ? ` · ${fmt(pr.load_tr, 0)} RT (${fmt(pr.power_kw, 0)} kW)` : ''}`}
                        >
                          <img
                            src={isOn ? '/chiller-on.png' : '/chiller-off.png'}
                            alt={isOn ? `${c.id} operating` : `${c.id} standby`}
                            className="ovChillerImg"
                          />
                          <div className="ovChillerInfo">
                            <div className="ovChillerTop">
                              <strong>{c.id}</strong>
                              <span className={`ovStatusBadge ${isOn ? 'on' : 'off'}`}>
                                {isOn ? 'ON' : 'OFF'}
                              </span>
                            </div>
                            <div className="ovChillerCap">{fmt(c.capacity_tr, 0)} RT</div>
                            <div className="ovChillerLoad">
                              {isOn && pr ? `Load: ${fmt(pr.plr_pct, 0)}%` : 'Standby'}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Col 4: CW Pumps (Condenser) */}
                <div className="ovGroupCol" ref={cwColRef}>
                  <div className="ovGroupHead">
                    <strong>CW Pumps</strong>
                    <span>(Condenser)</span>
                  </div>
                  <div className="ovPumpList">
                    {cwPumps.map((p, i) => {
                      const isOn = activeCwPumps.has(p.id);
                      const pr = point?.cw_pumps?.find((x) => x.id === p.id);
                      return (
                        <div
                          key={p.id}
                          ref={(el) => {
                            cwPumpRefs.current[i] = el;
                          }}
                          className={`ovPumpItem ${isOn ? 'on' : 'off'}`}
                          title={`${p.id} · ${p.starter}${pr?.frequency_hz ? ` · ${pr.frequency_hz} Hz` : ''}`}
                        >
                          <PumpGraphic tone="orange" active={isOn} />
                          <div className="ovPumpMeta">
                            <strong>{p.id}</strong>
                            <span className={`ovStatusBadge ${isOn ? 'on' : 'off'}`}>
                              {isOn ? 'ON' : 'OFF'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Col 5: Cooling Towers */}
                <div className="ovGroupCol ovTowerCol" ref={towerColRef}>
                  <div className="ovGroupHead">
                    <strong>Cooling Towers</strong>
                  </div>
                  <div className="ovTowerList">
                    {towers.map((t, i) => {
                      const isOn = activeTowers.has(t.id);
                      const tr = point?.towers?.find((x) => x.id === t.id);
                      return (
                        <div
                          key={t.id}
                          ref={(el) => {
                            towerRefs.current[i] = el;
                          }}
                          className={`ovTowerItem ${isOn ? 'on' : 'off'}`}
                          title={`${t.id} · ${t.fan_starter}${tr?.fan_speed_pct ? ` · ${tr.fan_speed_pct}% fan` : ''}`}
                        >
                          <CoolingTowerGraphic active={isOn} />
                          <div className="ovTowerMeta">
                            <strong>{t.id}</strong>
                            <span className={`ovStatusBadge ${isOn ? 'on' : 'off'}`}>
                              {isOn ? 'ON' : 'OFF'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Bottom Water Loop Banners */}
              <div className="schematicLoopRow">
                <div className="ovLoopBanner blue" ref={chwBannerRef}>
                  <strong>Chilled Water (CHW)</strong>
                  <span>
                    {fmt(chws, 1)} °C → {fmt(chwr, 1)} °C &nbsp;&nbsp; ΔT = {fmt(chwDeltaT, 1)} °C
                  </span>
                </div>
                <div className="ovLoopBanner orange" ref={cwBannerRef}>
                  <strong>Condenser Water (CW)</strong>
                  <span>
                    {fmt(cwe, 1)} °C → {fmt(cwr, 1)} °C &nbsp;&nbsp; ΔT = {fmt(cwDeltaT, 1)} °C
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="overviewSummaryView">
          <div className="ovSumLoops">
            <div className="ovLoopBanner blue">
              <strong>Chilled Water Loop (CHW)</strong>
              <span>
                Supply {fmt(chws, 1)} °C → Return {fmt(chwr, 1)} °C · ΔT = {fmt(chwDeltaT, 1)} °C
                {point?.hydronic?.flow_m3h ? ` · ${fmt(point.hydronic.flow_m3h, 0)} m³/h` : ''}
              </span>
            </div>
            <div className="ovLoopBanner orange">
              <strong>Condenser Water Loop (CW)</strong>
              <span>
                Entering {fmt(cwe, 1)} °C → Leaving {fmt(cwr, 1)} °C · ΔT = {fmt(cwDeltaT, 1)} °C
              </span>
            </div>
          </div>

          <div className="ovSumGrid">
            <div className="ovSumCard">
              <h4>Chillers ({activeChillers.size}/{chillers.length} ON)</h4>
              {chillers.map((c) => {
                const pr = point?.chillers?.find((x) => x.id === c.id);
                const isOn = activeChillers.has(c.id);
                return (
                  <div className="ovSumRow" key={c.id}>
                    <span>
                      <b>{c.id}</b> · {fmt(c.capacity_tr, 0)} RT
                    </span>
                    <span>
                      {isOn && pr ? `${fmt(pr.plr_pct, 0)}% (${fmt(pr.power_kw, 0)} kW)` : 'Standby'}
                    </span>
                    <span className={`ovStatusBadge ${isOn ? 'on' : 'off'}`}>
                      {isOn ? 'ON' : 'OFF'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="ovSumCard">
              <h4>CHW &amp; CW Pumps ({activeChwPumps.size + activeCwPumps.size}/{chwPumps.length + cwPumps.length} ON)</h4>
              {[...chwPumps, ...cwPumps].map((p) => {
                const isChw = p.service === 'chw';
                const isOn = isChw ? activeChwPumps.has(p.id) : activeCwPumps.has(p.id);
                const pr = (isChw ? point?.chw_pumps : point?.cw_pumps)?.find((x) => x.id === p.id);
                return (
                  <div className="ovSumRow" key={p.id}>
                    <span>
                      <b>{p.id}</b> · {p.starter}
                    </span>
                    <span>
                      {isOn && pr ? `${fmt(pr.frequency_hz, 0)} Hz · ${fmt(pr.power_kw, 1)} kW` : 'Standby'}
                    </span>
                    <span className={`ovStatusBadge ${isOn ? 'on' : 'off'}`}>
                      {isOn ? 'ON' : 'OFF'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="ovSumCard">
              <h4>Cooling Towers ({activeTowers.size}/{towers.length} ON)</h4>
              {towers.map((t) => {
                const isOn = activeTowers.has(t.id);
                const tr = point?.towers?.find((x) => x.id === t.id);
                return (
                  <div className="ovSumRow" key={t.id}>
                    <span>
                      <b>{t.id}</b> · {t.fan_starter}
                    </span>
                    <span>
                      {isOn && tr ? `${fmt(tr.fan_speed_pct, 0)}% fan · ${fmt(tr.fan_power_kw, 1)} kW` : 'Standby'}
                    </span>
                    <span className={`ovStatusBadge ${isOn ? 'on' : 'off'}`}>
                      {isOn ? 'ON' : 'OFF'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Footer Summary Bar */}
      <div className="ovFooterBar">
        <span>
          <CheckCircle2 size={15} color="#18a957" />
          Operating: <strong className="ovGreenText">{operatingCount}</strong>
        </span>
        <span>
          <Clock size={15} color="#7b8a9d" />
          Standby: <strong>{standbyCount}</strong>
        </span>
        <span>
          <Zap size={15} color="#64748b" />
          Plant Power: <strong>{fmt(point?.total_kw, 0)} kW</strong>
        </span>
        <span>
          <Snowflake size={15} color="#1976eb" />
          Total Capacity: <strong>{fmt(totalCapacityTr, 0)} RT</strong>
        </span>
      </div>
    </section>
  );
}
