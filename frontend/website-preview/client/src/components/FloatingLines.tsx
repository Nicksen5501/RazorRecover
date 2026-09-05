import { useEffect, useRef } from "react";
import * as THREE from "three";
import "./FloatingLines.css";

type Wave = "top" | "middle" | "bottom";
type Position = { x?: number; y?: number; rotate?: number };
type FloatingLinesProps = { linesGradient?: string[]; enabledWaves?: Wave[]; lineCount?: number | number[]; lineDistance?: number | number[]; topWavePosition?: Position; middleWavePosition?: Position; bottomWavePosition?: Position; animationSpeed?: number; interactive?: boolean; bendRadius?: number; bendStrength?: number; mouseDamping?: number; parallax?: boolean; parallaxStrength?: number; className?: string };

const vertexShader = `precision highp float; void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const fragmentShader = `precision highp float;
uniform float iTime; uniform vec3 iResolution; uniform float animationSpeed;
uniform bool enableTop; uniform bool enableMiddle; uniform bool enableBottom;
uniform int topLineCount; uniform int middleLineCount; uniform int bottomLineCount;
uniform float topLineDistance; uniform float middleLineDistance; uniform float bottomLineDistance;
uniform vec3 topWavePosition; uniform vec3 middleWavePosition; uniform vec3 bottomWavePosition;
uniform vec2 iMouse; uniform bool interactive; uniform float bendRadius; uniform float bendStrength; uniform float bendInfluence;
uniform bool parallax; uniform float parallaxStrength; uniform vec2 parallaxOffset;
uniform vec3 lineGradient[8]; uniform int lineGradientCount; uniform vec3 backgroundColor;
mat2 rotate(float r){return mat2(cos(r),sin(r),-sin(r),cos(r));}
vec3 lineColor(float t){if(lineGradientCount<1)return vec3(.28,.25,.7);float scaled=clamp(t,0.,.9999)*float(lineGradientCount-1);int idx=int(floor(scaled));float f=fract(scaled);return mix(lineGradient[idx],lineGradient[min(idx+1,lineGradientCount-1)],f);}
float wave(vec2 uv,float offset,vec2 screenUv,vec2 mouseUv,bool bend){float time=iTime*animationSpeed;float y=sin(uv.x+offset+time*.1)*sin(offset+time*.2)*.3;if(bend){vec2 d=screenUv-mouseUv;float influence=exp(-dot(d,d)*bendRadius);y+=(mouseUv.y-screenUv.y)*influence*bendStrength*bendInfluence;}float m=uv.y-y;return .0175/max(abs(m)+.01,.001)+.01;}
void drawWave(inout vec3 col,vec2 baseUv,vec2 mouseUv,bool enabled,int count,float dist,vec3 pos,float phase,float opacity){if(!enabled)return;for(int i=0;i<40;i++){if(i>=count)break;float fi=float(i);float t=fi/max(float(count-1),1.);vec2 ruv=baseUv*rotate(pos.z*log(length(baseUv)+1.));col+=lineColor(t)*wave(ruv+vec2(dist*fi+pos.x,pos.y),phase+.18*fi,baseUv,mouseUv,interactive)*opacity;}}
void main(){vec2 baseUv=(2.*gl_FragCoord.xy-iResolution.xy)/iResolution.y;baseUv.y*=-1.;if(parallax)baseUv+=parallaxOffset;vec2 mouseUv=interactive?(2.*iMouse-iResolution.xy)/iResolution.y:vec2(0.);mouseUv.y*=-1.;vec3 col=backgroundColor*.16;drawWave(col,baseUv,mouseUv,enableBottom,bottomLineCount,bottomLineDistance,bottomWavePosition,1.5,.20);drawWave(col,baseUv,mouseUv,enableMiddle,middleLineCount,middleLineDistance,middleWavePosition,2.,.75);drawWave(col,baseUv,mouseUv,enableTop,topLineCount,topLineDistance,topWavePosition,1.,.12);float vignette=1.-smoothstep(.55,1.55,length(baseUv));col*=mix(.42,1.,vignette);gl_FragColor=vec4(clamp(col,0.,1.),1.);}`;

const colorVector = (value: string) => { const hex = value.replace("#", ""); const full = hex.length === 3 ? hex.split("").map(char => char + char).join("") : hex; return new THREE.Vector3(parseInt(full.slice(0, 2), 16) / 255, parseInt(full.slice(2, 4), 16) / 255, parseInt(full.slice(4, 6), 16) / 255); };

export default function FloatingLines({ linesGradient = ["#8a7cff", "#c8bfff", "#ffb58f"], enabledWaves = ["top", "middle", "bottom"], lineCount = [10, 15, 20], lineDistance = [8, 6, 4], topWavePosition, middleWavePosition, bottomWavePosition = { x: 2, y: -.7, rotate: -.4 }, animationSpeed = 1, interactive = true, bendRadius = 5, bendStrength = -.5, mouseDamping = .05, parallax = true, parallaxStrength = .2, className = "" }: FloatingLinesProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = containerRef.current; if (!container) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); renderer.setClearColor(0x090916, 1); container.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); camera.position.z = 1;
    const countFor = (wave: Wave) => typeof lineCount === "number" ? lineCount : lineCount[enabledWaves.indexOf(wave)] ?? 6;
    const distanceFor = (wave: Wave) => (typeof lineDistance === "number" ? lineDistance : lineDistance[enabledWaves.indexOf(wave)] ?? 5) * .01;
    const gradients = Array.from({ length: 8 }, (_, index) => colorVector(linesGradient[index] ?? linesGradient[linesGradient.length - 1] ?? "#8a7cff"));
    const uniforms = { iTime: { value: 0 }, iResolution: { value: new THREE.Vector3(1, 1, 1) }, animationSpeed: { value: animationSpeed }, enableTop: { value: enabledWaves.includes("top") }, enableMiddle: { value: enabledWaves.includes("middle") }, enableBottom: { value: enabledWaves.includes("bottom") }, topLineCount: { value: countFor("top") }, middleLineCount: { value: countFor("middle") }, bottomLineCount: { value: countFor("bottom") }, topLineDistance: { value: distanceFor("top") }, middleLineDistance: { value: distanceFor("middle") }, bottomLineDistance: { value: distanceFor("bottom") }, topWavePosition: { value: new THREE.Vector3(topWavePosition?.x ?? 10, topWavePosition?.y ?? .5, topWavePosition?.rotate ?? -.4) }, middleWavePosition: { value: new THREE.Vector3(middleWavePosition?.x ?? 5, middleWavePosition?.y ?? 0, middleWavePosition?.rotate ?? .2) }, bottomWavePosition: { value: new THREE.Vector3(bottomWavePosition?.x ?? 2, bottomWavePosition?.y ?? -.7, bottomWavePosition?.rotate ?? .4) }, iMouse: { value: new THREE.Vector2(-1000, -1000) }, interactive: { value: interactive }, bendRadius: { value: bendRadius }, bendStrength: { value: bendStrength }, bendInfluence: { value: 0 }, parallax: { value: parallax }, parallaxStrength: { value: parallaxStrength }, parallaxOffset: { value: new THREE.Vector2(0, 0) }, lineGradient: { value: gradients }, lineGradientCount: { value: Math.min(linesGradient.length, 8) }, backgroundColor: { value: colorVector("#090916") } };
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader }); const geometry = new THREE.PlaneGeometry(2, 2); const mesh = new THREE.Mesh(geometry, material); scene.add(mesh);
    const targetMouse = new THREE.Vector2(-1000, -1000); const currentMouse = new THREE.Vector2(-1000, -1000); const targetParallax = new THREE.Vector2(); const currentParallax = new THREE.Vector2(); const onPointer = (event: PointerEvent) => { if (!interactive && !parallax) return; const rect = renderer.domElement.getBoundingClientRect(); const x = (event.clientX - rect.left) / rect.width; const y = 1 - (event.clientY - rect.top) / rect.height; if (interactive) targetMouse.set(x * renderer.domElement.width, y * renderer.domElement.height); if (parallax) targetParallax.set((x - .5) * parallaxStrength * .18, (y - .5) * parallaxStrength * .18); }; container.addEventListener("pointermove", onPointer, { passive: true });
    const resize = () => { const rect = container.getBoundingClientRect(); renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height), false); uniforms.iResolution.value.set(renderer.domElement.width, renderer.domElement.height, 1); }; const observer = new ResizeObserver(resize); observer.observe(container); resize();
    let frame = 0; const clock = new THREE.Clock(); const render = () => { const dt = Math.min(clock.getDelta(), .1); currentMouse.lerp(targetMouse, Math.min(1, dt / Math.max(mouseDamping, .001))); currentParallax.lerp(targetParallax, .06); uniforms.iTime.value += dt; uniforms.iMouse.value.copy(currentMouse); uniforms.bendInfluence.value = interactive ? Math.min(1, currentMouse.x > -900 ? .9 : 0) : 0; uniforms.parallaxOffset.value.copy(currentParallax); renderer.render(scene, camera); frame = requestAnimationFrame(render); }; frame = requestAnimationFrame(render);
    return () => { cancelAnimationFrame(frame); container.removeEventListener("pointermove", onPointer); observer.disconnect(); geometry.dispose(); material.dispose(); renderer.dispose(); renderer.forceContextLoss(); if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement); };
  }, [animationSpeed, bendRadius, bendStrength, bottomWavePosition, enabledWaves, interactive, lineCount, lineDistance, linesGradient, middleWavePosition, mouseDamping, parallax, parallaxStrength, topWavePosition]);
  return <div ref={containerRef} className={`floating-lines ${className}`} aria-hidden="true" />;
}
