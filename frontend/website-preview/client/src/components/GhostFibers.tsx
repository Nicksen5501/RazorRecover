import { useEffect, useRef } from "react";
import { Mesh, Program, Renderer, Triangle } from "ogl";
import "./GhostFibers.css";

type GhostFibersProps = {
  lineColor?: string;
  glowColor?: string;
  speed?: number;
  scale?: number;
  rotationSpeed?: number;
  layers?: number;
  className?: string;
};

const hex = (value: string) => {
  const raw = value.replace("#", "");
  const full = raw.length === 3 ? raw.split("").map(char => char + char).join("") : raw;
  return [0, 2, 4].map(index => parseInt(full.slice(index, index + 2), 16) / 255);
};

const vertex = `#version 300 es
in vec2 position;
void main(){gl_Position=vec4(position,0.0,1.0);}`;

const fragment = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uTime;
uniform float uSpeed;
uniform float uScale;
uniform float uRotationSpeed;
uniform float uLayers;
uniform vec3 uLineColor;
uniform vec3 uGlowColor;
out vec4 fragColor;
#define PI 3.14159265359
mat2 rot(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
float hash(vec2 p){return fract(sin(dot(floor(p),vec2(17.13,91.71)))*43758.5453);}
void main(){
 vec2 uv=(2.0*gl_FragCoord.xy-uResolution)/uResolution.y;
 float t=uTime*uSpeed;
 uv=rot(t*uRotationSpeed*.25)*uv;
 vec2 p=uv/max(uScale,.1);
 vec3 color=vec3(0.0);
 float fibers=0.0;
 for(int i=0;i<10;i++){
  float layer=float(i)+1.0;
  if(layer>uLayers) break;
  p+=.016*sin(p.yx*layer*3.0+t*(.18+layer*.08));
  float radius=length(p);
  float angle=atan(p.y,p.x)+sin(radius*5.0-t*1.2+layer)*.1;
  p=vec2(cos(angle),sin(angle))*radius;
  float line=abs(sin(p.x*(5.0+layer*2.0)+sin(p.y*3.0+t)));
  line=pow(max(0.0,1.0-line),16.0);
  float glow=exp(-10.0*abs(sin(p.x*3.0+t+layer)));
  fibers+=line/layer;
  color+=uLineColor*line/layer+uGlowColor*glow*1.6/(layer*2.0);
 }
 float cloud=exp(-1.5*length(uv+vec2(sin(t*.3)*.25,cos(t*.25)*.18)));
 color+=uGlowColor*.23*cloud;
 float vignette=1.0-smoothstep(.35,1.45,length(uv));
 color*=mix(.22,1.0,vignette);
 color=1.0-exp(-color*2.0);
 color.b*=1.25;
 float grain=(hash(gl_FragCoord.xy+uTime*30.0)-.5)*.04;
 fragColor=vec4(clamp(color+grain,0.0,1.0),1.0);
}`;

export default function GhostFibers({ lineColor = "#140E35", glowColor = "#3437A0", speed = .2, scale = 2, rotationSpeed = .25, layers = 4, className = "" }: GhostFibersProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;
    const renderer = new Renderer({ webgl: 2, dpr: Math.min(window.devicePixelRatio, 2), alpha: false, antialias: false });
    const gl = renderer.gl;
    gl.canvas.setAttribute("aria-hidden", "true");
    gl.canvas.style.width = "100%";
    gl.canvas.style.height = "100%";
    gl.canvas.style.display = "block";
    container.appendChild(gl.canvas);
    const program = new Program(gl, { vertex, fragment, uniforms: { uResolution: { value: new Float32Array([1, 1]) }, uTime: { value: 0 }, uSpeed: { value: speed }, uScale: { value: scale }, uRotationSpeed: { value: rotationSpeed }, uLayers: { value: layers }, uLineColor: { value: new Float32Array(hex(lineColor)) }, uGlowColor: { value: new Float32Array(hex(glowColor)) } } });
    const mesh = new Mesh(gl, { geometry: new Triangle(gl), program });
    const resize = () => { const rect = container.getBoundingClientRect(); renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height)); program.uniforms.uResolution.value[0] = gl.drawingBufferWidth; program.uniforms.uResolution.value[1] = gl.drawingBufferHeight; };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();
    let frame = 0;
    let start = performance.now();
    const render = (now: number) => { program.uniforms.uTime.value = (now - start) / 1000; renderer.render({ scene: mesh }); frame = requestAnimationFrame(render); };
    frame = requestAnimationFrame(render);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); if (gl.canvas.parentNode === container) container.removeChild(gl.canvas); gl.getExtension("WEBGL_lose_context")?.loseContext(); };
  }, [glowColor, layers, lineColor, rotationSpeed, scale, speed]);

  return <div ref={ref} className={`ghost-fibers ${className}`} aria-hidden="true" />;
}
