import { Matrix4, Vector2, Vector4, type Mesh, type MeshStandardMaterial, type Object3D } from "three";

/** Live values the avatar's materials read; the scene writes them every frame. */
export type AvatarUniforms = {
  uSmile: { value: number };
  /** Head turn on the neck: yaw, pitch (radians). */
  uHead: { value: Vector2 };
  /** Eyeball turn inside the head: right, up (radians). */
  uGaze: { value: Vector2 };
};

export const createUniforms = (): AvatarUniforms => ({
  uSmile: { value: 0 },
  uHead: { value: new Vector2() },
  uGaze: { value: new Vector2() },
});

/** Turns everything above the shirt collar. The collar slopes forward, so the blend line does too. */
const HEAD_VERTEX = /* glsl */ `
uniform vec2 uHead;
uniform vec4 uPlace; // model units = local * w + xyz
const vec3 NECK = vec3(0.0, 0.30, -0.02);
vec3 headTurn(vec3 v, float amount) {
  float a = uHead.x * amount, b = uHead.y * amount;
  v.yz = mat2(cos(b), sin(b), -sin(b), cos(b)) * v.yz;
  v.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * v.xz;
  return v;
}
float headAmount(vec3 local) {
  vec3 p = local * uPlace.w + uPlace.xyz;
  return smoothstep(0.25, 0.34, p.y + 0.5 * p.z);
}
`;

/** Position on the nearer eyeball, in eyeball radii from its centre. */
const EYEBALL = /* glsl */ `
varying vec3 vBall;
vec2 onEyeball(vec2 uv) {
  vec2 px = uv * vec2(576.0, 192.0);
  return (px - (px.x < 288.0 ? vec2(115.0, 104.0) : vec2(442.0, 105.0))) * vec2(1.0, -1.0) / 97.0;
}
`;
const BALL_NORMAL = "\nvBall = normalMatrix * headTurn(vec3(onEyeball(vEmissiveMapUv) * 0.75, 1.0), 1.0);";

const SMILE_FRAGMENT = /* glsl */ `
vec4 smileTexel = texture2D(emissiveMap, vEmissiveMapUv);
diffuseColor.rgb = mix(diffuseColor.rgb, smileTexel.rgb, smileTexel.a * uSmile);
`;

/** The eye texture is the bare white (rgb) and the eye opening (a); the iris is drawn on a ball turned by uGaze. */
const EYES_FRAGMENT = /* glsl */ `
vec4 eyeTexel = texture2D(emissiveMap, vEmissiveMapUv);
vec2 eyeAt = onEyeball(vEmissiveMapUv);
// The mesh has a bump where its own iris was; light the opening as a smooth ball instead.
normal = normalize(mix(normal, normalize(vBall), eyeTexel.a));
roughnessFactor = mix(roughnessFactor, 0.9, eyeTexel.a); // the shine is painted below
vec3 ball = vec3(eyeAt, sqrt(max(0.0, 1.0 - dot(eyeAt, eyeAt))));
ball.xz = vec2(ball.x * cos(uGaze.x) - ball.z * sin(uGaze.x), ball.x * sin(uGaze.x) + ball.z * cos(uGaze.x));
ball.y = ball.y * cos(uGaze.y) - ball.z * sin(uGaze.y);
float iris = length(ball.xy) / 0.415;
float soft = max(fwidth(iris), 0.02);
vec3 irisColor = mix(vec3(0.075, 0.017, 0.006), vec3(0.19, 0.055, 0.016), smoothstep(0.5, -0.9, ball.y / 0.415));
irisColor = mix(irisColor, vec3(0.012, 0.005, 0.004), smoothstep(0.84, 0.98, iris));
irisColor = mix(vec3(0.002), irisColor, smoothstep(0.58 - soft, 0.6 + soft, iris));
vec3 eyeColor = mix(irisColor, eyeTexel.rgb, smoothstep(1.0 - soft, 1.0 + soft, iris));
// The catchlight belongs to the lamp, not the eye, so it travels less than the iris.
float glint = length(eyeAt - 0.62 * sin(uGaze) - vec2(0.13, 0.15)) / 0.062;
eyeColor = mix(vec3(0.95), eyeColor, smoothstep(0.85, 1.15, glint));
diffuseColor.rgb = mix(diffuseColor.rgb, eyeColor, eyeTexel.a);
`;

/** Adds the head turn to every material, and the smile and eyes to the parts that have them. */
export function setUpAvatar(scene: Object3D, uniforms: AvatarUniforms) {
  const meshes: Mesh[] = [];
  scene.updateWorldMatrix(false, true);
  const toModel = new Matrix4().copy(scene.matrixWorld).invert();
  scene.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    meshes.push(mesh);
    const place = new Matrix4().multiplyMatrices(toModel, mesh.matrixWorld).elements;
    const uPlace = { value: new Vector4(place[12], place[13], place[14], place[0]) };
    const material = mesh.material as MeshStandardMaterial;
    // The emissive slot carries extra paint for these two, not light.
    const paint = { face: SMILE_FRAGMENT, eyes: EYES_FRAGMENT }[material.name];

    const isEyes = material.name === "eyes";

    material.customProgramCacheKey = () => `avatar-${material.name}`;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, { uPlace });
      shader.vertexShader =
        (isEyes ? EYEBALL : "") +
        HEAD_VERTEX +
        shader.vertexShader
          .replace(
            "#include <morphnormal_vertex>",
            "#include <morphnormal_vertex>\nobjectNormal = headTurn(objectNormal, headAmount(position));" +
              (isEyes ? BALL_NORMAL : ""),
          )
          .replace(
            "#include <morphtarget_vertex>",
            "#include <morphtarget_vertex>\n" +
              "vec3 neck = (NECK - uPlace.xyz) / uPlace.w;\n" +
              "transformed = neck + headTurn(transformed - neck, headAmount(position));",
          );
      if (paint) {
        shader.fragmentShader =
          "uniform float uSmile;\nuniform vec2 uGaze;\n" +
          (isEyes ? EYEBALL : "") +
          shader.fragmentShader.replace("#include <emissivemap_fragment>", paint);
      }
    };
  });
  return meshes;
}
