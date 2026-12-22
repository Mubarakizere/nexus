export function YardElevationIllustration() {
  return (
    <div className="rounded-lg border border-[#0e4d73] bg-[#0a3654] p-5 sm:p-6 text-[#e1f0f8]">
      <div className="flex items-center justify-between border-b border-white/15 pb-3 mb-4 text-[11px] font-mono text-[#9ec6dc]">
        <span>ELEVATION · H-FRAME TOWER 1700</span>
        <span className="text-[#2dd4bf]">22 kN / LEG</span>
      </div>

      <svg
        viewBox="0 0 560 320"
        className="w-full h-auto"
        role="img"
        aria-label="H-Frame scaffolding elevation schematic"
      >
        <defs>
          <pattern id="cadGrid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path
              d="M 28 0 L 0 0 0 28"
              fill="none"
              stroke="rgba(238,247,252,0.08)"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="560" height="320" fill="url(#cadGrid)" />

        {/* Ground datum */}
        <line
          x1="36"
          y1="274"
          x2="524"
          y2="274"
          stroke="rgba(225,240,248,0.4)"
          strokeWidth="1.5"
        />

        {/* Base jacks (Aqua Green accent) */}
        {[92, 232, 328, 468].map((x) => (
          <g key={x}>
            <rect x={x - 10} y="268" width="20" height="6" fill="#2dd4bf" />
            <line x1={x} y1="246" x2={x} y2="268" stroke="#2dd4bf" strokeWidth="3" />
          </g>
        ))}

        {/* Two scaffold bays, two levels */}
        {[92, 232, 328, 468].map((x) => (
          <line
            key={`vert-${x}`}
            x1={x}
            y1="58"
            x2={x}
            y2="246"
            stroke="#eef7fc"
            strokeWidth="3"
          />
        ))}

        {/* Guardrails top */}
        <line x1="92" y1="42" x2="232" y2="42" stroke="#9ec6dc" strokeWidth="2" />
        <line x1="328" y1="42" x2="468" y2="42" stroke="#9ec6dc" strokeWidth="2" />
        <line x1="92" y1="42" x2="92" y2="58" stroke="#9ec6dc" strokeWidth="2" />
        <line x1="232" y1="42" x2="232" y2="58" stroke="#9ec6dc" strokeWidth="2" />
        <line x1="328" y1="42" x2="328" y2="58" stroke="#9ec6dc" strokeWidth="2" />
        <line x1="468" y1="42" x2="468" y2="58" stroke="#9ec6dc" strokeWidth="2" />

        {/* Horizontal ledgers & decks */}
        {[82, 164, 246].map((y) => (
          <g key={`lvl-${y}`}>
            <line x1="92" y1={y} x2="232" y2={y} stroke="#ffffff" strokeWidth="3" />
            <line x1="328" y1={y} x2="468" y2={y} stroke="#ffffff" strokeWidth="3" />
            <line
              x1="232"
              y1={y}
              x2="328"
              y2={y}
              stroke="#6ca2c0"
              strokeWidth="2"
              strokeDasharray="5 4"
            />
          </g>
        ))}

        {/* Working planks on Level 2 */}
        <rect x="94" y="75" width="136" height="6" fill="#14b8a6" rx="1" />
        <rect x="330" y="75" width="136" height="6" fill="#14b8a6" rx="1" />

        {/* Cross braces */}
        <line x1="92" y1="82" x2="232" y2="164" stroke="#9ec6dc" strokeWidth="1.5" />
        <line x1="232" y1="82" x2="92" y2="164" stroke="#9ec6dc" strokeWidth="1.5" />
        <line x1="92" y1="164" x2="232" y2="246" stroke="#9ec6dc" strokeWidth="1.5" />
        <line x1="232" y1="164" x2="92" y2="246" stroke="#9ec6dc" strokeWidth="1.5" />

        <line x1="328" y1="82" x2="468" y2="164" stroke="#9ec6dc" strokeWidth="1.5" />
        <line x1="468" y1="82" x2="328" y2="164" stroke="#9ec6dc" strokeWidth="1.5" />
        <line x1="328" y1="164" x2="468" y2="246" stroke="#9ec6dc" strokeWidth="1.5" />
        <line x1="468" y1="164" x2="328" y2="246" stroke="#9ec6dc" strokeWidth="1.5" />

        {/* Dimension callouts */}
        <line
          x1="92"
          y1="296"
          x2="232"
          y2="296"
          stroke="rgba(45,212,191,0.85)"
          strokeWidth="1"
        />
        <text
          x="162"
          y="292"
          textAnchor="middle"
          fill="#2dd4bf"
          fontSize="10"
          fontFamily="monospace"
        >
          1700 mm
        </text>

        <line
          x1="504"
          y1="82"
          x2="504"
          y2="246"
          stroke="rgba(45,212,191,0.85)"
          strokeWidth="1"
        />
        <text x="512" y="168" fill="#2dd4bf" fontSize="10" fontFamily="monospace">
          3.4m
        </text>
      </svg>

      <div className="mt-4 pt-3 border-t border-white/15 flex items-center justify-between text-xs text-[#b8d7e8]">
        <span>Galvanized frame assembly</span>
        <span className="font-mono text-[#eef7fc]">Daily · Weekly · Monthly</span>
      </div>
    </div>
  );
}

export function EquipmentAssemblyIllustration() {
  return (
    <div className="rounded-lg border border-[#cbe2ee] bg-white p-5 text-[#082e49]">
      <div className="flex items-center justify-between border-b border-[#e1f0f8] pb-2.5 mb-4 text-[11px] font-mono text-[#557a90]">
        <span>SHORING &amp; FORMWORK SPEC</span>
        <span className="text-[#0d9488]">EN 1065 / H20</span>
      </div>
      <svg
        viewBox="0 0 520 240"
        className="w-full h-auto"
        role="img"
        aria-label="Adjustable steel prop and H20 formwork beam assembly"
      >
        <defs>
          <pattern id="lightGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              stroke="rgba(10,54,84,0.06)"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="520" height="240" fill="url(#lightGrid)" />

        {/* Plywood slab */}
        <rect x="44" y="34" width="432" height="12" fill="#0a3654" />

        {/* H20 beam (Aqua Green accent) */}
        <rect x="64" y="46" width="392" height="8" fill="#0f766e" />
        <rect x="64" y="54" width="392" height="14" fill="#14b8a6" opacity="0.85" />
        <rect x="64" y="68" width="392" height="8" fill="#0f766e" />

        {/* U-Heads & Steel Props */}
        {[128, 260, 392].map((x) => (
          <g key={x}>
            <path
              d={`M ${x - 16} 76 L ${x - 16} 88 L ${x + 16} 88 L ${x + 16} 76`}
              fill="none"
              stroke="#0a3654"
              strokeWidth="3"
            />
            <rect x={x - 4} y="88" width="8" height="60" fill="#557a90" />
            <rect x={x - 11} y="140" width="22" height="10" fill="#0d9488" rx="1" />
            <rect x={x - 6} y="150" width="12" height="58" fill="#0a3654" />
            <rect x={x - 18} y="208" width="36" height="5" fill="#082e49" />
          </g>
        ))}

        <text x="44" y="24" fill="#3d637a" fontSize="10" fontFamily="monospace">
          18MM PLYWOOD DECK + H20 BEAM
        </text>
        <text
          x="260"
          y="230"
          textAnchor="middle"
          fill="#3d637a"
          fontSize="10"
          fontFamily="monospace"
        >
          ADJUSTABLE STEEL PROPS (2.0M – 4.5M)
        </text>
      </svg>
    </div>
  );
}
