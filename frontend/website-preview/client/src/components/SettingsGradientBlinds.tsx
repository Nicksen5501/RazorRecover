import { useEffect, useRef } from "react";
import "./SettingsGradientBlinds.css";

const colors = ["#ff9ffc", "#7b6cff", "#211e5d"];
export default function SettingsGradientBlinds({ className = "", blindCount = 14 }: { className?: string; blindCount?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let frame = 0;
    let targetX = 50;
    let targetY = 42;
    let x = targetX;
    let y = targetY;
    const onMove = (event: PointerEvent) => { targetX = (event.clientX / window.innerWidth) * 100; targetY = (event.clientY / window.innerHeight) * 100; };
    const loop = () => { x += (targetX - x) * .09; y += (targetY - y) * .09; node.style.setProperty("--spot-x", `${x}%`); node.style.setProperty("--spot-y", `${y}%`); frame = requestAnimationFrame(loop); };
    window.addEventListener("pointermove", onMove, { passive: true });
    frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("pointermove", onMove); };
  }, []);
  return <div ref={ref} className={`settings-blinds ${className}`} aria-hidden="true"><div className="settings-blinds-track">{Array.from({ length: blindCount }, (_, index) => <span key={index} className="settings-blind" style={{ "--blind-index": index, "--blind-count": blindCount } as React.CSSProperties}><i style={{ background: `linear-gradient(180deg, ${colors[index % colors.length]}aa, ${colors[(index + 1) % colors.length]}33 45%, ${colors[(index + 2) % colors.length]}88)` }} /></span>)}</div><div className="settings-blinds-noise" /></div>;
}
