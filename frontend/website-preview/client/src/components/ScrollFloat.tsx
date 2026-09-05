import { useEffect, useMemo, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

type ScrollFloatProps = {
  children: string;
  containerClassName?: string;
  textClassName?: string;
  animationDuration?: number;
  ease?: string;
  scrollStart?: string;
  scrollEnd?: string;
  stagger?: number;
};

export default function ScrollFloat({
  children,
  containerClassName = "",
  textClassName = "",
  animationDuration = 1,
  ease = "back.inOut(2)",
  scrollStart = "center bottom+=50%",
  scrollEnd = "bottom bottom-=40%",
  stagger = 0.03,
}: ScrollFloatProps) {
  const containerRef = useRef<HTMLHeadingElement>(null);
  const splitText = useMemo(() => children.split(""), [children]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const chars = element.querySelectorAll<HTMLElement>(".scroll-float-char");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      gsap.set(chars, { opacity: 1, yPercent: 0, scaleY: 1, scaleX: 1 });
      return;
    }
    const context = gsap.context(() => {
      gsap.fromTo(chars, { opacity: 0, yPercent: 120, scaleY: 2.3, scaleX: 0.7, transformOrigin: "50% 0%" }, {
        opacity: 1,
        yPercent: 0,
        scaleY: 1,
        scaleX: 1,
        duration: animationDuration,
        ease,
        stagger,
        scrollTrigger: { trigger: element, start: scrollStart, end: scrollEnd, scrub: true },
      });
    }, element);
    return () => context.revert();
  }, [animationDuration, ease, scrollEnd, scrollStart, stagger]);

  return <h2 ref={containerRef} className={`scroll-float ${containerClassName}`} aria-label={children}><span className={`scroll-float-text ${textClassName}`}>{splitText.map((char, index) => <span className="scroll-float-char" key={`${char}-${index}`}>{char === " " ? "\u00a0" : char}</span>)}</span></h2>;
}
