import { useMemo } from "react";
import "./AsciiTiles.css";

const glyphs = "01<>/\\[]{}+=*#@RZ";
function seeded(index: number) { const value = Math.sin(index * 12.9898) * 43758.5453; return value - Math.floor(value); }
export default function AsciiTiles({ columns = 18, rows = 11, className = "" }: { columns?: number; rows?: number; className?: string }) {
  const tiles = useMemo(() => Array.from({ length: columns * rows }, (_, index) => ({ char: glyphs[Math.floor(seeded(index + 4) * glyphs.length)], delay: `${(seeded(index + 22) * 6).toFixed(2)}s`, opacity: (.18 + seeded(index + 31) * .48).toFixed(2) })), [columns, rows]);
  return <div className={`ascii-tiles ${className}`} style={{ "--ascii-columns": columns } as React.CSSProperties} aria-hidden="true">{tiles.map((tile, index) => <span key={index} style={{ "--tile-delay": tile.delay, "--tile-opacity": tile.opacity } as React.CSSProperties}>{tile.char}</span>)}</div>;
}
