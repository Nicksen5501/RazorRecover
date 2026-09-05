import React from "react";

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      {/* Brand Icon */}
      <div className={`flex items-center justify-center w-[36px] h-[36px] rounded-xl ${light ? "" : "bg-[#101223]"}`}>
        <svg
          width="28"
          height="28"
          viewBox="0 0 100 100"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Heart/Handshake base */}
          <path
            d="M 50 85 C 50 85, 15 55, 15 35 C 15 15, 35 10, 50 25 C 65 10, 85 15, 85 35 C 85 55, 50 85, 50 85 Z"
            stroke="#9f83f2"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          {/* Inner hands clasping effect */}
          <path
            d="M 30 65 L 50 82 L 70 65"
            stroke="#9f83f2"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 40 73 L 55 58"
            stroke="#9f83f2"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M 46 79 L 61 64"
            stroke="#9f83f2"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M 35 60 L 45 70"
            stroke="#9f83f2"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {/* Central Coin with Rupee */}
          <circle cx="50" cy="42" r="16" fill="#9f83f2" />
          <text
            x="50"
            y="47"
            fill="#101223"
            fontSize="18"
            fontWeight="bold"
            fontFamily="sans-serif"
            textAnchor="middle"
          >
            ₹
          </text>
        </svg>
      </div>

      {/* Brand Text */}
      <div
        className={`text-[22px] font-normal tracking-wide ${light ? "text-[#141526]" : "text-white"}`}
        style={{ fontFamily: "'Cormorant Garamond', serif" }}
      >
        Razor<span style={{ color: "#9f83f2" }}>Recover</span>
      </div>
    </div>
  );
}
