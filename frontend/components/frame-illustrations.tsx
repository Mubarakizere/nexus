export function YardElevationIllustration() {
  return (
    <div className="rounded-lg border border-[#dfddd6] bg-[#16191c] p-5 sm:p-6 text-zinc-200">
      <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4 text-[11px] font-mono text-zinc-400">
        <span>ELEVATION · H-FRAME TOWER 1700</span>
        <span>22 kN / LEG</span>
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
              stroke="rgba(255,255,255,0.06)"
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
          stroke="rgba(255,255,255,0.35)"
          strokeWidth="1.5"
        />

        {/* Base jacks */}
        {[92, 232, 328, 468].map((x) => (
          <g key={x}>
            <rect
              x={x - 10}
              y="268"
              width="20"
              height="6"
              fill="#d97706"
            />
            <line
              x1={x}
              y1="246"
              x2={x}
              y2="268"
              stroke="#d97706"
              strokeWidth="3"
            />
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
            stroke="#e4e4e7"
            strokeWidth="3"
          />
        ))}

        {/* Guardrails top */}
        <line x1="92" y1="42" x2="232" y2="42" stroke="#a1a1aa" strokeWidth="2" />
        <line x1="328" y1="42" x2="468" y2="42" stroke="#a1a1aa" strokeWidth="2" />
        <line x1="92" y1="42" x2="92" y2="58" stroke="#a1a1aa" strokeWidth="2" />
        <line x1="232" y1="42" x2="232" y2="58" stroke="#a1a1aa" strokeWidth="2" />
        <line x1="328" y1="42" x2="328" y2="58" stroke="#a1a1aa" strokeWidth="2" />
        <line x1="468" y1="42" x2="468" y2="58" stroke="#a1a1aa" strokeWidth="2" />

        {/* Horizontal ledgers & decks */}
        {[82, 164, 246].map((y) => (
          <g key={`lvl-${y}`}>
            <line x1="92" y1={y} x2="232" y2={y} stroke="#f4f4f5" strokeWidth="3" />
            <line x1="328" y1={y} x2="468" y2={y} stroke="#f4f4f5" strokeWidth="3" />
            <line
              x1="232"
              y1={y}
              x2="328"
              y2={y}
              stroke="#71717a"
              strokeWidth="2"
              strokeDasharray="5 4"
            />
          </g>
        ))}

        {/* Timber planks on Level 2 */}
        <rect x="94" y="75" width="136" height="6" fill="#d97706" rx="1" />
        <rect x="330" y="75" width="136" height="6" fill="#d97706" rx="1" />

        {/* Cross braces */}
        <line x1="92" y1="82" x2="232" y2="164" stroke="#a1a1aa" strokeWidth="1.5" />
        <line x1="232" y1="82" x2="92" y2="164" stroke="#a1a1aa" strokeWidth="1.5" />
        <line x1="92" y1="164" x2="232" y2="246" stroke="#a1a1aa" strokeWidth="1.5" />
        <line x1="232" y1="164" x2="92" y2="246" stroke="#a1a1aa" strokeWidth="1.5" />

        <line x1="328" y1="82" x2="468" y2="164" stroke="#a1a1aa" strokeWidth="1.5" />
        <line x1="468" y1="82" x2="328" y2="164" stroke="#a1a1aa" strokeWidth="1.5" />
        <line x1="328" y1="164" x2="468" y2="246" stroke="#a1a1aa" strokeWidth="1.5" />
        <line x1="468" y1="164" x2="328" y2="246" stroke="#a1a1aa" strokeWidth="1.5" />

        {/* Dimension callouts */}
        <line
          x1="92"
          y1="296"
          x2="232"
          y2="296"
          stroke="rgba(217,119,6,0.75)"
          strokeWidth="1"
        />
        <text
          x="162"
          y="292"
          textAnchor="middle"
          fill="#d97706"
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
          stroke="rgba(217,119,6,0.75)"
          strokeWidth="1"
        />
        <text
          x="512"
          y="168"
          fill="#d97706"
          fontSize="10"
          fontFamily="monospace"
        >
          3.4m
        </text>
      </svg>

      <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-zinc-400">
        <span>Galvanized frame assembly</span>
        <span className="font-mono text-zinc-300">Daily · Weekly · Monthly</span>
      </div>
    </div>
  );
}

export function EquipmentAssemblyIllustration() {
  return (
    <div className="rounded-lg border border-[#dfddd6] bg-white p-5 text-[#111315]">
      <div className="flex items-center justify-between border-b border-[#eceae2] pb-2.5 mb-4 text-[11px] font-mono text-zinc-500">
        <span>SHORING &amp; FORMWORK SPEC</span>
        <span>EN 1065 / H20</span>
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
              stroke="rgba(17,19,21,0.05)"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="520" height="240" fill="url(#lightGrid)" />

        {/* Plywood slab */}
        <rect x="44" y="34" width="432" height="12" fill="#111315" />

        {/* H20 beam */}
        <rect x="64" y="46" width="392" height="8" fill="#b45309" />
        <rect x="64" y="54" width="392" height="14" fill="#d97706" opacity="0.85" />
        <rect x="64" y="68" width="392" height="8" fill="#b45309" />

        {/* U-Heads & Steel Props */}
        {[128, 260, 392].map((x) => (
          <g key={x}>
            {/* U-Head */}
            <path
              d={`M ${x - 16} 76 L ${x - 16} 88 L ${x + 16} 88 L ${x + 16} 76`}
              fill="none"
              stroke="#111315"
              strokeWidth="3"
            />
            {/* Inner tube */}
            <rect x={x - 4} y="88" width="8" height="60" fill="#52525b" />
            {/* Collar */}
            <rect x={x - 11} y="140" width="22" height="10" fill="#b45309" rx="1" />
            {/* Outer tube */}
            <rect x={x - 6} y="150" width="12" height="58" fill="#18181b" />
            {/* Base plate */}
            <rect x={x - 18} y="208" width="36" height="5" fill="#111315" />
          </g>
        ))}

        {/* Labels */}
        <text x="44" y="24" fill="#52525b" fontSize="10" fontFamily="monospace">
          18MM PLYWOOD DECK + H20 BEAM
        </text>
        <text x="260" y="230" textAnchor="middle" fill="#52525b" fontSize="10" fontFamily="monospace">
          ADJUSTABLE STEEL PROPS (2.0M – 4.5M)
        </text>
      </svg>
    </div>
  );
}
