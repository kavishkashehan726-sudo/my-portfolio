"use client";

import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, type RefObject } from "react";
import { MathUtils, NeutralToneMapping, PMREMGenerator, type Group, type Mesh, type MeshStandardMaterial } from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { asset } from "@/lib/asset";

const MODEL = asset("/models/hero-avatar.glb");
/** Seconds without input before the avatar turns back to face the visitor. */
const REST_AFTER = 4;
const FOV = 22;
const HALF_HEIGHT = 0.5;
const EYE_LINE = 0.49;
/** The avatar starts half turned away and swings round once the intro hands over. */
const ENTRY_YAW = -0.55;

/** Shared with the wrapper, which writes the input; the scene reads it every frame. */
export type AvatarControls = {
  yaw: number;
  pitch: number;
  dragging: boolean;
  smiling: boolean;
  /** False while the intro still covers the page. */
  entered: boolean;
  /** Restarts the on-demand render loop after an input change. */
  wake: () => void;
};

type SceneProps = { controls: RefObject<AvatarControls>; onReady: () => void };

function Avatar({ controls, onReady }: SceneProps) {
  const { scene } = useLoader(GLTFLoader, MODEL, (loader) => loader.setMeshoptDecoder(MeshoptDecoder));
  const invalidate = useThree((s) => s.invalidate);
  const group = useRef<Group>(null);
  const smile = useRef(0);
  const idle = useRef(0);
  const shown = useRef(false);
  const calm = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);

  const uSmile = useRef({ value: 0 });

  const meshes = useMemo(() => {
    const paint = uSmile.current;
    const meshes: Mesh[] = [];
    scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      meshes.push(mesh);
      const material = mesh.material as MeshStandardMaterial;
      if (!material.emissiveMap) return;
      // The mouth's emissive slot carries the open smile; paint it over the skin instead of adding light.
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uSmile = paint;
        shader.fragmentShader =
          "uniform float uSmile;\n" +
          shader.fragmentShader.replace(
            "#include <emissivemap_fragment>",
            "vec4 smileTexel = texture2D(emissiveMap, vEmissiveMapUv);\n" +
              "diffuseColor.rgb = mix(diffuseColor.rgb, smileTexel.rgb, smileTexel.a * uSmile);",
          );
      };
    });
    return meshes;
  }, [scene]);

  useEffect(() => {
    const c = controls.current;
    c.wake = () => {
      idle.current = 0;
      invalidate();
    };
    invalidate();
    return () => {
      c.wake = () => {};
    };
  }, [controls, invalidate]);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    const c = controls.current;
    const dt = Math.min(delta, 0.05); // the first frame after a pause reports the whole pause

    idle.current += dt;
    if (!c.dragging && idle.current > REST_AFTER) {
      c.yaw = Math.round(c.yaw / (Math.PI * 2)) * Math.PI * 2;
      c.pitch = 0;
    }

    const yaw = c.entered || calm ? c.yaw : ENTRY_YAW;
    const turn = calm ? 1000 : c.dragging ? 18 : 5;
    g.rotation.y = MathUtils.damp(g.rotation.y, yaw, turn, dt);
    g.rotation.x = MathUtils.damp(g.rotation.x, c.pitch, turn, dt);

    const target = c.smiling ? 1 : 0;
    smile.current = MathUtils.damp(smile.current, target, calm ? 1000 : 11, dt);
    if (Math.abs(smile.current - target) < 0.002) smile.current = target;
    uSmile.current.value = MathUtils.smoothstep(smile.current, 0.2, 0.7);
    for (const m of meshes) if (m.morphTargetInfluences) m.morphTargetInfluences[0] = smile.current;
    g.rotation.z = calm ? 0 : smile.current * -0.035;

    if (!shown.current) {
      shown.current = true;
      // Reveal one frame later, once this one is on screen.
      requestAnimationFrame(onReady);
    }

    const turned = Math.abs(c.yaw) > 0.001 || Math.abs(c.pitch) > 0.001;
    const moving = Math.abs(g.rotation.y - yaw) + Math.abs(g.rotation.x - c.pitch) > 0.0005;
    if (moving || smile.current !== target || (turned && !c.dragging)) invalidate();
  });

  return (
    <group ref={group} rotation={[0, calm ? 0 : ENTRY_YAW, 0]}>
      <primitive object={scene} />
    </group>
  );
}

/** Soft studio light, plus a red rim that ties the avatar to the glow behind it. */
function Lights() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    scene.environment = target.texture;
    scene.environmentIntensity = 0.42;
    room.dispose();
    pmrem.dispose();
    return () => {
      scene.environment = null;
      target.dispose();
    };
  }, [gl, scene]);
  return (
    <>
      <directionalLight position={[-1.4, 1.8, 3]} intensity={1.7} color="#ffe6d2" />
      <directionalLight position={[2.4, 0.9, -1.6]} intensity={2.1} color="#ff3b3f" />
      <directionalLight position={[-2.6, 1.2, -1.4]} intensity={1.6} color="#8ea2ff" />
    </>
  );
}

export default function AvatarScene({ controls, onReady, onFail }: SceneProps & { onFail: () => void }) {
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 2]}
      resize={{ offsetSize: true, scroll: false }}
      camera={{
        fov: FOV,
        near: 0.1,
        far: 10,
        position: [0, EYE_LINE, HALF_HEIGHT / Math.tan(MathUtils.degToRad(FOV / 2))],
        rotation: [0, 0, 0], // without this the camera aims at the origin, below the chest
      }}
      onCreated={({ gl }) => {
        gl.toneMapping = NeutralToneMapping; // keeps the skin and tie colours true
        gl.domElement.addEventListener("webglcontextlost", onFail, { once: true });
      }}
    >
      <Lights />
      <Suspense fallback={null}>
        <Avatar controls={controls} onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}
