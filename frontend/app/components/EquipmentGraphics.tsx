'use client';

import React, { useId } from 'react';

export function BuildingGraphic({ width = 62, height = 58 }: { width?: number; height?: number }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={width} height={height} viewBox="0 0 72 68" fill="none" aria-hidden="true">
      <ellipse cx="36" cy="61" rx="26" ry="5" fill="#cbd5e1" opacity="0.55" />
      {/* Rear taller tower */}
      <polygon points="18,16 38,8 38,57 18,52" fill={`url(#bldL-${uid})`} />
      <polygon points="38,8 54,15 54,54 38,57" fill={`url(#bldR-${uid})`} />
      <polygon points="18,16 38,8 54,15 34,23" fill="#64748b" />
      {/* Front wing */}
      <polygon points="11,30 27,24 27,59 11,53" fill={`url(#bldFL-${uid})`} />
      <polygon points="27,24 41,29 41,60 27,59" fill={`url(#bldFR-${uid})`} />
      <polygon points="11,30 27,24 41,29 25,35" fill="#94a3b8" />
      {/* Windows rear tower */}
      {[20, 27, 34, 41, 48].map((y, idx) => (
        <React.Fragment key={idx}>
          <polygon points={`41,${y - 4} 45,${y - 2.5} 45,${y + 1.5} 41,${y}`} fill="#bae6fd" opacity="0.85" />
          <polygon points={`47,${y - 1.5} 51,${y} 51,${y + 4} 47,${y + 2.5}`} fill="#7dd3fc" opacity="0.8" />
        </React.Fragment>
      ))}
      {/* Windows front wing */}
      {[36, 43, 50].map((y, idx) => (
        <React.Fragment key={idx}>
          <polygon points={`14,${y} 18,${y - 1.5} 18,${y + 2.5} 14,${y + 4}`} fill="#7dd3fc" opacity="0.85" />
          <polygon points={`20,${y - 2.2} 24,${y - 3.7} 24,${y + 0.3} 20,${y + 1.8}`} fill="#bae6fd" opacity="0.9" />
          <polygon points={`30,${y - 3} 34,${y - 1.5} 34,${y + 2.5} 30,${y + 1}`} fill="#e0f2fe" opacity="0.9" />
          <polygon points={`36,${y - 1} 39,${y} 39,${y + 4} 36,${y + 3}`} fill="#bae6fd" opacity="0.85" />
        </React.Fragment>
      ))}
      {/* Entrance */}
      <polygon points="29,52 35,52.5 35,59.5 29,59" fill="#0f294a" />
      <defs>
        <linearGradient id={`bldL-${uid}`} x1="18" y1="8" x2="38" y2="57" gradientUnits="userSpaceOnUse">
          <stop stopColor="#475569" />
          <stop offset="1" stopColor="#334155" />
        </linearGradient>
        <linearGradient id={`bldR-${uid}`} x1="38" y1="8" x2="54" y2="57" gradientUnits="userSpaceOnUse">
          <stop stopColor="#94a3b8" />
          <stop offset="1" stopColor="#64748b" />
        </linearGradient>
        <linearGradient id={`bldFL-${uid}`} x1="11" y1="24" x2="27" y2="59" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3b5374" />
          <stop offset="1" stopColor="#1e3554" />
        </linearGradient>
        <linearGradient id={`bldFR-${uid}`} x1="27" y1="24" x2="41" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6483a8" />
          <stop offset="1" stopColor="#476385" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function PumpGraphic({
  tone,
  active,
  width = 46,
  height = 36,
}: {
  tone: 'blue' | 'orange';
  active: boolean;
  width?: number;
  height?: number;
}) {
  const uid = useId().replace(/:/g, '');
  const palette = !active
    ? { hi: '#cbd5e1', mid: '#94a3b8', dark: '#64748b', deep: '#475569', rim: '#e2e8f0' }
    : tone === 'blue'
      ? { hi: '#60a5fa', mid: '#1d75e8', dark: '#0c52b5', deep: '#083882', rim: '#bfdbfe' }
      : { hi: '#fdba74', mid: '#f97316', dark: '#c2410c', deep: '#9a3412', rim: '#ffedd5' };

  return (
    <svg width={width} height={height} viewBox="0 0 64 48" fill="none" aria-hidden="true" className="pumpGraphicSvg">
      <ellipse cx="32" cy="43" rx="25" ry="3.2" fill="#94a3b8" opacity="0.28" />
      <rect x="8" y="38" width="48" height="4.5" rx="1.5" fill={palette.deep} />
      <rect x="10" y="37" width="44" height="2" rx="1" fill={palette.mid} />
      <rect x="18" y="6" width="9" height="8" rx="1" fill={`url(#pBody-${uid})`} />
      <rect x="16" y="4.5" width="13" height="3" rx="1" fill={palette.rim} stroke={palette.dark} strokeWidth="0.8" />
      <circle cx="21" cy="24" r="13" fill={`url(#pVolute-${uid})`} stroke={palette.deep} strokeWidth="0.8" />
      <circle cx="19" cy="24" r="7.5" fill={palette.dark} />
      <circle cx="18.5" cy="24" r="5" fill={`url(#pHub-${uid})`} stroke={palette.rim} strokeWidth="0.8" />
      <circle cx="18.5" cy="24" r="2" fill={palette.deep} />
      <path d="M15 35 L27 35 L29 38 L13 38 Z" fill={palette.dark} />
      <rect x="31" y="21" width="6" height="6" rx="1" fill="#475569" />
      <rect x="32.5" y="20" width="3" height="8" rx="0.8" fill="#cbd5e1" />
      <rect x="36" y="13" width="18" height="21" rx="3" fill={`url(#pBody-${uid})`} stroke={palette.deep} strokeWidth="0.7" />
      {[16, 19.5, 23, 26.5, 30].map((y) => (
        <line key={y} x1="37.5" y1={y} x2="51.5" y2={y} stroke={palette.deep} strokeWidth="1.2" opacity="0.55" />
      ))}
      <rect x="40" y="8" width="8.5" height="5.5" rx="1.2" fill={palette.hi} stroke={palette.dark} strokeWidth="0.8" />
      <path d="M53 14 C57 14 58 17 58 23.5 C58 30 57 33 53 33 Z" fill={palette.dark} />
      <rect x="38" y="34" width="4" height="4" fill={palette.deep} />
      <rect x="49" y="34" width="4" height="4" fill={palette.deep} />
      <defs>
        <linearGradient id={`pBody-${uid}`} x1="36" y1="13" x2="36" y2="34" gradientUnits="userSpaceOnUse">
          <stop stopColor={palette.hi} />
          <stop offset="0.45" stopColor={palette.mid} />
          <stop offset="1" stopColor={palette.dark} />
        </linearGradient>
        <radialGradient id={`pVolute-${uid}`} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(18 20) rotate(50) scale(16)">
          <stop stopColor={palette.hi} />
          <stop offset="0.55" stopColor={palette.mid} />
          <stop offset="1" stopColor={palette.dark} />
        </radialGradient>
        <linearGradient id={`pHub-${uid}`} x1="14" y1="19" x2="23" y2="29" gradientUnits="userSpaceOnUse">
          <stop stopColor={palette.rim} />
          <stop offset="1" stopColor={palette.mid} />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function CoolingTowerGraphic({
  active,
  width = 92,
  height = 66,
}: {
  active: boolean;
  width?: number;
  height?: number;
}) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 112 80"
      fill="none"
      aria-hidden="true"
      style={!active ? { filter: 'grayscale(100%) opacity(0.68)' } : undefined}
    >
      <polygon points="10,58 54,75 104,55 60,40" fill="#94a3b8" opacity="0.28" />
      <polygon points="14,22 58,9 100,22 56,36" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.9" />
      <polygon points="14,22 56,36 56,69 14,53" fill={`url(#ctLeft-${uid})`} stroke="#64748b" strokeWidth="0.9" />
      <polygon points="56,36 100,22 100,53 56,69" fill={`url(#ctRight-${uid})`} stroke="#64748b" strokeWidth="0.9" />
      <ellipse cx="67" cy="18" rx="13" ry="6" fill="#94a3b8" stroke="#475569" strokeWidth="0.9" />
      <path d="M54 18 L54 11 C54 14.5 60 17 67 17 C74 17 80 14.5 80 11 L80 18 Z" fill="#cbd5e1" stroke="#64748b" strokeWidth="0.8" />
      <ellipse cx="67" cy="11" rx="13" ry="5.5" fill="#e2e8f0" stroke="#64748b" strokeWidth="0.9" />
      <ellipse cx="67" cy="11.2" rx="9.8" ry="3.8" fill={active ? '#1e3a5f' : '#475569'} />
      <path d="M59 11 L75 11.4 M64 8.2 L70 14.2" stroke="#94a3b8" strokeWidth="1.4" strokeLinecap="round" />
      <ellipse cx="43" cy="25" rx="13" ry="6" fill="#94a3b8" stroke="#475569" strokeWidth="0.9" />
      <path d="M30 25 L30 18 C30 21.5 36 24 43 24 C50 24 56 21.5 56 18 L56 25 Z" fill="#cbd5e1" stroke="#64748b" strokeWidth="0.8" />
      <ellipse cx="43" cy="18" rx="13" ry="5.5" fill="#f1f5f9" stroke="#64748b" strokeWidth="0.9" />
      <ellipse cx="43" cy="18.2" rx="9.8" ry="3.8" fill={active ? '#1e3a5f' : '#475569'} />
      <path d="M35 18 L51 18.4 M40 15.2 L46 21.2" stroke="#cbd5e1" strokeWidth="1.4" strokeLinecap="round" />
      {[42, 46, 50, 54].map((y, idx) => (
        <line key={idx} x1="18" y1={y - 10} x2="51" y2={y + 2} stroke="#475569" strokeWidth="1.5" opacity="0.72" />
      ))}
      {[42, 46, 50, 54].map((y, idx) => (
        <line key={idx} x1="61" y1={y + 2} x2="96" y2={y - 10} stroke="#334155" strokeWidth="1.6" opacity="0.78" />
      ))}
      <line x1="56" y1="36" x2="56" y2="69" stroke="#475569" strokeWidth="1.8" />
      <line x1="34" y1="29" x2="34" y2="61" stroke="#64748b" strokeWidth="1.1" />
      <line x1="78" y1="29" x2="78" y2="61" stroke="#475569" strokeWidth="1.1" />
      <polygon points="14,51 56,66 56,69 14,53" fill={active ? '#38bdf8' : '#94a3b8'} opacity="0.35" />
      <defs>
        <linearGradient id={`ctLeft-${uid}`} x1="14" y1="22" x2="56" y2="69" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f1f5f9" />
          <stop offset="1" stopColor="#cbd5e1" />
        </linearGradient>
        <linearGradient id={`ctRight-${uid}`} x1="56" y1="22" x2="100" y2="69" gradientUnits="userSpaceOnUse">
          <stop stopColor="#cbd5e1" />
          <stop offset="1" stopColor="#94a3b8" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function ValveGraphic({ open = true, control = false }: { open?: boolean; control?: boolean }) {
  const color = open ? '#1e3a5f' : '#dc2626';
  const fill = open ? '#dbeafe' : '#fee2e2';
  return (
    <svg width="36" height="28" viewBox="0 0 40 32" fill="none" aria-hidden="true">
      <line x1="2" y1="18" x2="10" y2="18" stroke="#475569" strokeWidth="2.4" />
      <line x1="30" y1="18" x2="38" y2="18" stroke="#475569" strokeWidth="2.4" />
      <polygon points="10,11 20,18 10,25" fill={fill} stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
      <polygon points="30,11 20,18 30,25" fill={fill} stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
      <line x1="20" y1="18" x2="20" y2="7" stroke={color} strokeWidth="2" />
      {control ? (
        <path d="M13 8 C13 3 27 3 27 8 Z" fill="#bfdbfe" stroke={color} strokeWidth="1.6" />
      ) : (
        <line x1="14" y1="7" x2="26" y2="7" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function StrainerGraphic() {
  return (
    <svg width="36" height="28" viewBox="0 0 40 32" fill="none" aria-hidden="true">
      <line x1="2" y1="13" x2="38" y2="13" stroke="#475569" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M14 13 L23 26 L28 22 L20 13 Z" fill="#e2e8f0" stroke="#334155" strokeWidth="1.6" strokeLinejoin="round" />
      <line x1="21" y1="27" x2="29" y2="21" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function StorageTankGraphic() {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width="36" height="36" viewBox="0 0 40 42" fill="none" aria-hidden="true">
      <ellipse cx="20" cy="36" rx="13" ry="3.5" fill="#94a3b8" opacity="0.3" />
      <path d="M9 11 L9 32 C9 34.5 14 36.5 20 36.5 C26 36.5 31 34.5 31 32 L31 11 Z" fill={`url(#tk-${uid})`} stroke="#475569" strokeWidth="1.2" />
      <ellipse cx="20" cy="11" rx="11" ry="4" fill="#e2e8f0" stroke="#475569" strokeWidth="1.2" />
      <rect x="13" y="18" width="14" height="10" rx="2" fill="#38bdf8" opacity="0.35" />
      <defs>
        <linearGradient id={`tk-${uid}`} x1="9" y1="11" x2="31" y2="11" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f1f5f9" />
          <stop offset="0.5" stopColor="#cbd5e1" />
          <stop offset="1" stopColor="#94a3b8" />
        </linearGradient>
      </defs>
    </svg>
  );
}
