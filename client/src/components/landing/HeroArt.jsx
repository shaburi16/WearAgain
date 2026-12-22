/** Original editorial hero illustration — no stock photography, pure SVG. */
export default function HeroArt() {
  return (
    <svg viewBox="0 0 460 590" role="img" aria-label="Illustration of clothes hanging in an arched wardrobe, waiting for a second life" style={{ width: '100%', height: '100%' }}>
      <defs>
        <linearGradient id="archBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E7EBDD" />
          <stop offset="0.55" stopColor="#EDE5D3" />
          <stop offset="1" stopColor="#E9D8C3" />
        </linearGradient>
        <linearGradient id="dressGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#EE7A55" />
          <stop offset="1" stopColor="#D9532F" />
        </linearGradient>
        <pattern id="scarfStitch" width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M0 6h7M9 6h3" stroke="#14201B" strokeWidth="1.6" strokeLinecap="round" opacity="0.35" />
        </pattern>
      </defs>

      {/* Back wall details */}
      <circle cx="92" cy="118" r="52" fill="#F5EFE4" opacity="0.55" />
      <circle cx="384" cy="210" r="34" fill="#E9A93B" opacity="0.28" />
      <path d="M60 420 C 120 380, 160 410, 230 380 S 360 350, 410 390" fill="none" stroke="#14201B" strokeWidth="1.5" strokeDasharray="2 8" strokeLinecap="round" opacity="0.28" />

      {/* Wardrobe rail */}
      <circle cx="62" cy="150" r="7" fill="#14201B" />
      <circle cx="398" cy="150" r="7" fill="#14201B" />
      <line x1="62" y1="150" x2="398" y2="150" stroke="#14201B" strokeWidth="4" strokeLinecap="round" />

      {/* ── Terracotta dress (left) ── */}
      <g transform="translate(150 150)">
        <path d="M0 0 C 0 12, 0 22, 0 30" stroke="#14201B" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M-16 30 C -8 38, 8 38, 16 30" stroke="#14201B" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path
          d="M0 34 C -12 34 -22 40 -30 50 L -48 88 C -52 96 -44 102 -38 96 L -28 80 L -34 128 C -44 180 -58 242 -62 296 C -40 308 -18 310 0 310 C 18 310 40 308 62 296 C 58 242 44 180 34 128 L 28 80 L 38 96 C 44 102 52 96 48 88 L 30 50 C 22 40 12 34 0 34 Z"
          fill="url(#dressGrad)"
        />
        <path d="M-8 36 C -6 52, 6 52, 8 36" fill="#F5EFE4" opacity="0.85" />
        <path d="M-16 210 H 16 V 252 C 16 262 8 268 0 268 C -8 268 -16 262 -16 252 Z" fill="#F5EFE4" opacity="0.22" />
        <path d="M-56 282 C -34 294 -12 296 0 296 C 12 296 34 294 56 282" fill="none" stroke="#F5EFE4" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" opacity="0.85" />
        <path d="M0 120 V 200" stroke="#F5EFE4" strokeWidth="1.8" strokeDasharray="2 7" strokeLinecap="round" opacity="0.6" />
      </g>

      {/* ── Marigold scarf draped over the rail ── */}
      <g>
        <path d="M228 146 C 236 148, 244 158, 240 176 C 235 204, 214 222, 216 268 C 217 296, 230 318, 226 348 L 206 342 C 206 312, 194 290, 196 262 C 198 214, 220 196, 224 170 C 226 158, 222 152, 222 146 Z" fill="#E9A93B" />
        <path d="M232 146 C 250 150, 262 166, 268 190 C 276 222, 300 250, 300 292 L 282 300 C 280 264, 258 236, 250 204 C 244 180, 236 166, 228 158 Z" fill="#F0B552" />
        <path d="M234 146 C 236 150, 236 156, 232 164 C 228 180, 238 188, 250 196" stroke="#14201B" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" fill="none" opacity="0.45" />
        <path d="M214 300 L 228 304 M 208 316 L 224 320 M 284 262 L 300 258 M 286 278 L 300 274" stroke="#14201B" strokeWidth="2" strokeLinecap="round" opacity="0.3" />
      </g>

      {/* ── Sage overshirt (right) ── */}
      <g transform="translate(326 150)">
        <path d="M0 0 V 28" stroke="#14201B" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M-14 28 C -6 36, 6 36, 14 28" stroke="#14201B" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path
          d="M-5 32 L -40 44 L -64 138 C -60 142 -52 143 -48 138 L -36 88 L -38 258 C -20 264 20 264 38 258 L 36 88 L 48 138 C 52 143 60 142 64 138 L 40 44 L 5 32 Z"
          fill="#7E9480"
        />
        <path d="M-5 32 L 0 62 L -20 50 L -40 44 L -12 31 Z" fill="#64796A" />
        <path d="M5 32 L 0 62 L 20 50 L 40 44 L 12 31 Z" fill="#64796A" />
        <line x1="0" y1="62" x2="0" y2="256" stroke="#14201B" strokeWidth="2" opacity="0.4" />
        {[92, 122, 152, 182, 212, 240].map((y) => (
          <circle key={y} cx="9" cy={y} r="3.4" fill="#F5EFE4" />
        ))}
        <path d="M-28 150 H -8 V 186 H -28 Z" fill="#14201B" opacity="0.14" />
        <path d="M-30 250 C -10 255 10 255 30 250" fill="none" stroke="#F5EFE4" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" opacity="0.8" />
      </g>

      {/* ── Folded stack at the bottom ── */}
      <g>
        <rect x="142" y="500" width="176" height="34" rx="12" fill="#14201B" />
        <rect x="154" y="470" width="152" height="34" rx="12" fill="#E8613C" />
        <rect x="166" y="442" width="126" height="32" rx="12" fill="#F5EFE4" />
        <path d="M160 486 H 300" stroke="#14201B" strokeWidth="1.8" strokeDasharray="2 7" opacity="0.28" />
        <path d="M176 456 H 282" stroke="#14201B" strokeWidth="1.8" strokeDasharray="2 7" opacity="0.3" />
        <path d="M154 517 H 306" stroke="#F5EFE4" strokeWidth="1.8" strokeDasharray="2 7" opacity="0.45" />
      </g>

      {/* Stitched floor line */}
      <path d="M40 556 H 420" stroke="#14201B" strokeWidth="2" strokeDasharray="1 10" strokeLinecap="round" opacity="0.5" />
    </svg>
  );
}

/** Rotating "second life" stamp badge. */
export function StampBadge({ size = 128 }) {
  return (
    <div className="stamp" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 140 140" className="stamp__ring">
        <defs>
          <path id="stampCircle" d="M 70,70 m -52,0 a 52,52 0 1,1 104,0 a 52,52 0 1,1 -104,0" />
        </defs>
        <circle cx="70" cy="70" r="68" fill="#14201B" />
        <circle cx="70" cy="70" r="69" fill="none" stroke="#F5EFE4" strokeWidth="1" strokeDasharray="2 4" opacity="0.55" />
        <text fill="#F5EFE4" fontSize="9.4" fontWeight="750" letterSpacing="2.6" fontFamily="Manrope Variable, sans-serif">
          <textPath href="#stampCircle" startOffset="0%">
            SECOND LIFE · WEAR AGAIN · RE-WEAR · REPEAT ·
          </textPath>
        </text>
      </svg>
      <svg viewBox="0 0 60 60" className="stamp__icon">
        <path d="M30 12c-4.4 0-7.6 3.2-7.6 7.2 0 3 1.8 5 4.3 6" fill="none" stroke="#E8613C" strokeWidth="3.6" strokeLinecap="round" />
        <path d="M9 38 27.4 24.4c1.6-1.2 3.6-1.2 5.2 0L51 38c2.4 1.8 1.2 6-1.8 6H10.8c-3 0-4.2-4.2-1.8-6Z" fill="none" stroke="#F5EFE4" strokeWidth="3.6" strokeLinejoin="round" />
        <path d="M21 44h18" stroke="#E8613C" strokeWidth="3.6" strokeLinecap="round" strokeDasharray="2 6" />
      </svg>
    </div>
  );
}
