import { useEffect, useRef } from "react";
import { Renderer, Program, Mesh, Triangle } from "ogl";
import "./GradientWaves.css";

type Props = {
  className?: string;
  speed?: number;
  waveColor?: string;
  horizonColor?: string;
  crestColor?: string;
  mouseInteraction?: boolean;
  opacity?: number;
};

const rgb = (hex: string) => {
  const m = hex.replace("#", "").match(/.{2}/g);
  return m ? m.map(v => parseInt(v, 16) / 255) : [1, 1, 1];
};

const vertex = `#version 300 es\nin vec2 position;\nvoid main(){gl_Position=vec4(position,0.0,1.0);}`;
const fragment = `#version 300 es
precision highp float;
uniform vec2 iResolution; uniform float iTime; uniform vec2 uMouse;
uniform vec3 uWave; uniform vec3 uHorizon; uniform vec3 uCrest; uniform float uOpacity;
out vec4 fragColor;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){
 vec2 uv=gl_FragCoord.xy/iResolution.xy; vec2 p=(uv-.5); p.x*=iResolution.x/iResolution.y;
 float parallax=(uMouse.x-.5)*.18; float t=iTime*.42;
 float horizon=smoothstep(.05,.78,uv.y);
 float waves=0.;
 for(int i=0;i<6;i++){float fi=float(i); float y=.56+fi*.055+sin(p.x*(3.0+fi*.55)+t*(.75+fi*.12)+parallax*fi)*(.018+fi*.004); waves+=smoothstep(.018,.0,abs(uv.y-y))*(1.0-fi*.11);}
 float glow=exp(-length(vec2(p.x*1.1,(uv.y-.48)*1.6))*(2.2+sin(t)*.15));
 vec3 col=mix(uHorizon,uWave,horizon); col=mix(col,uCrest,clamp(waves*.72,0.,1.)); col+=uWave*glow*.22;
 float grain=(hash(gl_FragCoord.xy+mod(iTime,20.)*17.)-.5)*.035;
 float alpha=(.18+horizon*.44+waves*.28+glow*.16)*uOpacity;
 fragColor=vec4(clamp(col+grain,0.,1.),alpha);
}`;

export default function GradientWaves({ className = "", speed = 0.4, waveColor = "#8d7cff", horizonColor = "#11142b", crestColor = "#f3b6ff", mouseInteraction = true, opacity = 1 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const props = useRef({ speed, waveColor, horizonColor, crestColor, mouseInteraction, opacity });
  props.current = { speed, waveColor, horizonColor, crestColor, mouseInteraction, opacity };
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const renderer = new Renderer({ webgl: 2, alpha: true, antialias: true, dpr: Math.min(devicePixelRatio || 1, 2) });
    const gl = renderer.gl; gl.clearColor(0, 0, 0, 0); const canvas = gl.canvas;
    canvas.style.cssText = "display:block;width:100%;height:100%;"; el.appendChild(canvas);
    const program = new Program(gl, { vertex, fragment, uniforms: {
      iResolution: { value: new Float32Array([1, 1]) }, iTime: { value: 0 }, uMouse: { value: new Float32Array([.5, .5]) },
      uWave: { value: new Float32Array(rgb(props.current.waveColor)) }, uHorizon: { value: new Float32Array(rgb(props.current.horizonColor)) },
      uCrest: { value: new Float32Array(rgb(props.current.crestColor)) }, uOpacity: { value: props.current.opacity }
    }});
    const mesh = new Mesh(gl, { geometry: new Triangle(gl), program });
    const mouse = [0.5, 0.5];
    const move = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); mouse[0] = (e.clientX-r.left)/r.width; mouse[1] = 1-(e.clientY-r.top)/r.height; };
    const leave = () => { mouse[0] = .5; mouse[1] = .5; };
    canvas.addEventListener("pointermove", move); canvas.addEventListener("pointerleave", leave);
    const resize = () => { const r = el.getBoundingClientRect(); renderer.setSize(Math.max(1, r.width), Math.max(1, r.height)); const v = program.uniforms.iResolution.value as Float32Array; v[0] = gl.drawingBufferWidth; v[1] = gl.drawingBufferHeight; };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    let raf = 0; const start = performance.now(); const loop = (now: number) => { program.uniforms.iTime.value = (now-start)*.001*props.current.speed/.4; const m=program.uniforms.uMouse.value as Float32Array; m[0]+=(mouse[0]-m[0])*.06; m[1]+=(mouse[1]-m[1])*.06; program.uniforms.uOpacity.value=props.current.opacity; renderer.render({ scene: mesh }); raf=requestAnimationFrame(loop); }; raf=requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerleave", leave); el.removeChild(canvas); gl.getExtension("WEBGL_lose_context")?.loseContext(); };
  }, []);
  return <div ref={ref} className={`gradient-waves-container ${className}`} aria-hidden="true" />;
}
