// The two 3D shots (React Three Fiber via @remotion/three; animation is driven by the frame number, so renders are
// deterministic). Pothi3D: a bundle of palm leaves that fans open, its top leaf incised with Gītā 1.1's first pāda.
// Mountain3D: the meru as a mountain of leaf-coloured blocks, each as tall as the log of its count.
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import { useEffect, useMemo, useState } from "react";
import { continueRender, delayRender, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { ease } from "./components";
import { C, VERSE } from "./theme";

const W = 6.4;
const H = 1.0;

function leafShape() {
  const r = H / 2;
  const s = new THREE.Shape();
  s.moveTo(-W / 2 + r, -r);
  s.lineTo(W / 2 - r, -r);
  s.absarc(W / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(-W / 2 + r, r);
  s.absarc(-W / 2 + r, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  for (const x of [-W / 2 + 0.55, W / 2 - 0.55]) {
    const hole = new THREE.Path();
    hole.absarc(x, 0, 0.07, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  return s;
}

function drawIncised(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("2d")!;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.textAlign = "center";
  g.textBaseline = "middle";
  const syllables = ["dhar", "ma", "kṣe", "tre", "ku", "ruk", "ṣe", "tre"];
  const weights = ["G", "G", "G", "G", "L", "G", "G", "G"];
  syllables.forEach((syl, i) => {
    const x = 1280 + (i - 3.5) * 270;
    g.font = `128px ${VERSE}`;
    g.fillStyle = "rgba(255,255,255,0.4)";
    g.fillText(syl, x, 266);
    g.fillStyle = C.kajal;
    g.fillText(syl, x, 262);
    g.fillStyle = C.laksha;
    g.font = `96px ${VERSE}`;
    g.fillText(weights[i] === "G" ? "ऽ" : "।", x, 100);
  });
}

/** The front leaf's incised pāda. Drawn at once, redrawn when the font is ready; the frame waits for that. */
function useIncisedTexture() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2560;
    canvas.height = 400;
    drawIncised(canvas);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, []);
  const [handle] = useState(() => delayRender("Leaf font"));
  useEffect(() => {
    document.fonts.load(`128px ${VERSE}`, "dharmakṣetre ऽ।").finally(() => {
      drawIncised(texture.image as HTMLCanvasElement);
      texture.needsUpdate = true;
      requestAnimationFrame(() => requestAnimationFrame(() => continueRender(handle)));
    });
  }, [handle, texture]);
  return texture;
}

function Pothi() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shape = useMemo(leafShape, []);
  const geometry = useMemo(
    () => new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 48 }),
    [shape],
  );
  const text = useIncisedTexture();
  const count = 7;
  const hinge = -W / 2 + 0.55; // the left string hole: leaves fan around the cord like a hand of cards
  return (
    <group rotation={[-0.32, 0.18, 0]}>
      {Array.from({ length: count }, (_, i) => {
        const k = count - 1 - i; // 0 = front leaf
        const open = spring({ frame: frame - 30 - (count - k) * 5, fps, config: { damping: 15, mass: 1.2, stiffness: 55 } });
        return (
          <group key={i} position={[hinge, 0, -k * 0.07]} rotation={[0, 0, open * k * 0.105]}>
            <mesh geometry={geometry} position={[-hinge, 0, 0]}>
              <meshStandardMaterial color={k % 2 ? "#DCC488" : C.tala} roughness={0.82} metalness={0} />
            </mesh>
            {k === 0 && text ? (
              <mesh position={[-hinge, 0.02, 0.06]}>
                <planeGeometry args={[W - 1.5, (W - 1.5) * (400 / 2560)]} />
                <meshBasicMaterial map={text} transparent depthWrite={false} toneMapped={false} />
              </mesh>
            ) : null}
          </group>
        );
      })}
      {/* The cord through the left holes. */}
      <mesh position={[hinge, 0, -0.2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.035, 0.035, 0.75, 12]} />
        <meshStandardMaterial color={C.laksha} roughness={0.6} />
      </mesh>
    </group>
  );
}

export function Pothi3D() {
  const frame = useCurrentFrame();
  const { width, height, durationInFrames } = useVideoConfig();
  const t = interpolate(frame, [0, durationInFrames], [0, 1], { easing: ease });
  // One sealed move: a slow arc and rise from a low three-quarter view to high above the fanned leaves, framed right
  // of centre so the title has the left third.
  const cam: [number, number, number] = [interpolate(t, [0, 1], [0.6, 2.2]), interpolate(t, [0, 1], [0.2, 1.1]), interpolate(t, [0, 1], [10.5, 8.2])];
  return (
    <ThreeCanvas width={width} height={height} camera={{ position: cam, fov: 38 }}>
      <Rig target={[3.2, 0.6, 0]} position={cam} />
      <color attach="background" args={[C.nila]} />
      <ambientLight intensity={0.35} color={"#9AA3D6"} />
      <directionalLight position={[3, 6, 4]} intensity={2.6} color={"#FFE2B0"} />
      <pointLight position={[-3, 2, 2]} intensity={6} distance={12} color={C.haritala} />
      <group position={[5.4, -0.3, 0]}>
        <Pothi />
      </group>
    </ThreeCanvas>
  );
}

/** Places the default camera and aims it, every frame. */
function Rig({ target, position }: { target: [number, number, number]; position: [number, number, number] }) {
  const camera = useThree((state) => state.camera);
  camera.position.set(...position);
  camera.lookAt(...target);
  camera.updateProjectionMatrix();
  return null;
}

// ---------- The meru as a mountain ----------

function binomialRow(n: number) {
  let row = [1];
  for (let r = 1; r <= n; r++) row = Array.from({ length: r + 1 }, (_, k) => (row[k - 1] ?? 0) + (row[k] ?? 0));
  return row;
}

function Blocks({ rows }: { rows: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cells = useMemo(() => {
    const out: { n: number; k: number; count: number; order: number }[] = [];
    let order = 0;
    for (let n = 0; n < rows; n++) binomialRow(n).forEach((count, k) => out.push({ n, k, count, order: order++ }));
    return out;
  }, [rows]);
  return (
    <>
      {cells.map(({ n, k, count, order }) => {
        const rise = spring({ frame: frame - order * 0.9, fps, config: { damping: 14, stiffness: 120 } });
        const h = 0.18 + Math.log2(count + 1) * 0.36;
        const centre = k === n / 2;
        return (
          <mesh key={`${n}-${k}`} position={[(k - n / 2) * 1.02, (h * rise) / 2, n * 0.92 - 4]} scale={[1, Math.max(0.001, rise), 1]}>
            <boxGeometry args={[0.86, h, 0.78]} />
            <meshStandardMaterial color={centre ? C.haritala : C.tala} roughness={0.7} />
          </mesh>
        );
      })}
    </>
  );
}

export function Mountain3D() {
  const frame = useCurrentFrame();
  const { width, height, durationInFrames } = useVideoConfig();
  const a = interpolate(frame, [0, durationInFrames], [-0.3, 0.2], { easing: ease });
  const r = 13;
  const position: [number, number, number] = [Math.sin(a) * r, 7.5, Math.cos(a) * r + 1];
  return (
    <ThreeCanvas width={width} height={height} camera={{ position, fov: 40 }}>
      <Rig target={[0, 0, 0]} position={position} />
      <color attach="background" args={[C.nila]} />
      <ambientLight intensity={0.4} color={"#9AA3D6"} />
      <directionalLight position={[5, 10, 6]} intensity={2.4} color={"#FFE2B0"} />
      <pointLight position={[-6, 4, 2]} intensity={10} distance={20} color={C.haritala} />
      <Blocks rows={10} />
    </ThreeCanvas>
  );
}
