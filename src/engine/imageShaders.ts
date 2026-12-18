import * as THREE from "three";

export const IMAGE_VERTEX_SHADER = /* glsl */ `
  attribute vec4 aUvRect;
  attribute vec4 aScatterPosScale;
  attribute vec4 aSketchPosAspect;
  attribute vec4 aSketchRot;
  attribute vec4 aSculptPosLayer;
  attribute vec4 aSculptRot;
  attribute vec4 aColorMeta;
  attribute vec4 aImageUvSeed;
  attribute vec2 aTiming;

  uniform float uTime;
  uniform float uGatherProgress;
  uniform float uSculptProgress;
  uniform vec2 uWorldSize;

  varying vec2 vUv;
  varying vec2 vUvFlip;
  varying vec2 vImageUv;
  varying vec3 vColor;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vAlpha;
  varying float vTier;
  varying float vEdge;
  varying float vGatherFactor;

  float quintic(float t) {
    t = clamp(t, 0.0, 1.0);
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  }

  vec3 rotateByQuat(vec3 v, vec4 q) {
    vec3 t = 2.0 * cross(q.xyz, v);
    return v + q.w * t + cross(q.xyz, t);
  }

  vec4 slerpQuat(vec4 q1, vec4 q2, float t) {
    float dotVal = dot(q1, q2);
    vec4 q2Adj = dotVal < 0.0 ? -q2 : q2;
    dotVal = abs(dotVal);
    if (dotVal > 0.9995) {
      return normalize(mix(q1, q2Adj, t));
    }
    float theta0 = acos(clamp(dotVal, -1.0, 1.0));
    float theta = theta0 * t;
    float sinTheta = sin(theta);
    float sinTheta0 = sin(theta0);
    float s0 = cos(theta) - dotVal * sinTheta / sinTheta0;
    float s1 = sinTheta / sinTheta0;
    return normalize(s0 * q1 + s1 * q2Adj);
  }

  void main() {
    vec3 aScatterPos = aScatterPosScale.xyz;
    float aQuadScale = aScatterPosScale.w;
    vec3 aSketchPos = aSketchPosAspect.xyz;
    float aAspect = aSketchPosAspect.w;
    vec3 aSculptPos = aSculptPosLayer.xyz;
    float aTier = aColorMeta.w;
    vec3 aColor = aColorMeta.rgb;
    vec2 aBaseImgUv = aImageUvSeed.xy;
    float aEdge = aImageUvSeed.z;
    float aSeed = aImageUvSeed.w;
    float aGatherDelay = aTiming.x;
    float aSculptDelay = aTiming.y;

    float vCoord = mix(aUvRect.y, aUvRect.w, uv.y);
    vUv = vec2(mix(aUvRect.x, aUvRect.z, uv.x), vCoord);
    vUvFlip = vec2(mix(aUvRect.z, aUvRect.x, uv.x), vCoord);

    vColor = aColor;
    vTier = aTier;
    vEdge = aEdge;

    // Contour quads (tier 1) arrive earliest; body quads weave in smoothly right after
    float gatherWin = aTier > 0.5 && aTier < 1.5 ? 0.34 : 0.38;
    float gatherT = quintic((uGatherProgress - aGatherDelay * (1.0 - gatherWin)) / gatherWin);
    float sculptT = quintic((uSculptProgress - aSculptDelay * 0.48) / 0.52);

    vGatherFactor = gatherT;

    vec3 targetPos = mix(aSketchPos, aSculptPos, sculptT);
    vec4 targetQuat = slerpQuat(aSketchRot, aSculptRot, sculptT);

    // Subtle cosmic swirl during gather
    float swirlAngle = (1.0 - gatherT) * (0.9 + aSeed * 1.25);
    float cS = cos(swirlAngle);
    float sS = sin(swirlAngle);
    vec3 swirledScatter = vec3(
      aScatterPos.x * cS - aScatterPos.z * sS,
      aScatterPos.y + sin((1.0 - gatherT) * 3.14159) * (aSeed - 0.5) * 0.45,
      aScatterPos.x * sS + aScatterPos.z * cS
    );

    vec3 pos = mix(swirledScatter, targetPos, gatherT);

    vec4 scatterQuat = vec4(0.0, 0.0, sin((aSeed - 0.5) * 0.25), cos((aSeed - 0.5) * 0.25));
    vec4 quat = slerpQuat(scatterQuat, targetQuat, smoothstep(0.15, 0.94, gatherT));

    // Gentle living micro-shimmer along Z depth
    float liveAmp = smoothstep(0.55, 1.0, gatherT);
    float breath = sin(uTime * 1.1 + aSculptPos.x * 1.4 + aSculptPos.y * 1.1 + aSeed * 6.28) * 0.008 * sculptT;
    pos.z += breath * liveAmp;

    // Slight scale pop while flying in, then locks tightly onto image cell
    float scatterBoost = mix(1.32, 1.0, gatherT);
    float qH = aQuadScale * scatterBoost;
    float qW = qH * aAspect;

    vec3 localQuad = vec3(position.x * qW, position.y * qH, 0.0);
    vec3 rotatedQuad = rotateByQuat(localQuad, quat);
    vec3 finalLocalPos = pos + rotatedQuad;

    // Exact sub-pixel image UV for each vertex of the rotated text quad!
    vec2 projectedUv = vec2(
      finalLocalPos.x / max(0.001, uWorldSize.x) + 0.5,
      finalLocalPos.y / max(0.001, uWorldSize.y) + 0.5
    );
    vImageUv = mix(aBaseImgUv, clamp(projectedUv, 0.0, 1.0), smoothstep(0.7, 1.0, gatherT));

    vec3 localNormal = rotateByQuat(vec3(0.0, 0.0, 1.0), quat);
    vec4 worldPos = modelMatrix * vec4(finalLocalPos, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * localNormal);

    vAlpha = smoothstep(0.0, 0.22, gatherT) * mix(0.7, 1.0, gatherT);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const IMAGE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform sampler2D uImageTex;
  uniform float uMacroDim;
  uniform float uColorFidelity;
  uniform float uIsLightTheme;
  uniform float uColorStyle; // 0 = True Photo, 1 = Velvet Rose, 2 = Archival Ink

  varying vec2 vUv;
  varying vec2 vUvFlip;
  varying vec2 vImageUv;
  varying vec3 vColor;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vAlpha;
  varying float vTier;
  varying float vEdge;
  varying float vGatherFactor;

  void main() {
    vec2 sampleUv = gl_FrontFacing ? vUv : vUvFlip;
    float mask = texture2D(uAtlas, sampleUv).a;
    if (mask < 0.18 || vAlpha < 0.02) discard;

    vec3 exactRgb = texture2D(uImageTex, clamp(vImageUv, 0.001, 0.999)).rgb;
    vec3 baseCol = mix(vColor, exactRgb, uColorFidelity);

    float lum = dot(baseCol, vec3(0.2126, 0.7152, 0.0722));
    if (uColorStyle > 0.5 && uColorStyle < 1.5) {
      // Velvet Rose palette: deep crimson -> hot rose -> pastel blush -> white rose
      vec3 cDeep = vec3(0.26, 0.03, 0.11);
      vec3 cMid  = vec3(0.85, 0.27, 0.48);
      vec3 cSoft = vec3(1.00, 0.70, 0.80);
      vec3 cRim  = vec3(1.00, 0.94, 0.96);
      vec3 roseCol = lum < 0.35
        ? mix(cDeep, cMid, lum / 0.35)
        : lum < 0.72
          ? mix(cMid, cSoft, (lum - 0.35) / 0.37)
          : mix(cSoft, cRim, (lum - 0.72) / 0.28);
      baseCol = roseCol;
    } else if (uColorStyle >= 1.5) {
      // Archival Ink: crisp high-contrast editorial monochrome
      float mono = clamp((lum - 0.06) * 1.12, 0.0, 1.0);
      baseCol = vec3(mono * 0.96, mono * 0.95, mono * 0.98);
    }

    // Keep dark features legible on dark canvas; deepen & saturate ink on light canvas
    lum = dot(baseCol, vec3(0.2126, 0.7152, 0.0722));
    if (uIsLightTheme > 0.5) {
      // Rich archival ink contrast on light studio paper (prevents washed-out pastels)
      baseCol = pow(max(baseCol, vec3(0.001)), vec3(1.38));
      float newLum = dot(baseCol, vec3(0.2126, 0.7152, 0.0722));
      baseCol = clamp(mix(vec3(newLum), baseCol, 1.28), 0.0, 0.85);
    } else {
      float darkLift = smoothstep(0.14, 0.0, lum) * 0.055;
      baseCol = baseCol + vec3(darkLift);
    }

    // Subtle 3D Fresnel slope lighting (add glow in dark mode; deepen rim slightly in light mode)
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndotv = abs(dot(normalize(vWorldNormal), viewDir));
    float fresnel = pow(1.0 - ndotv, 2.0);
    float contourLift = vTier > 0.5 && vTier < 1.5 ? 0.06 : 0.0;
    if (uIsLightTheme > 0.5) {
      baseCol *= 1.0 - fresnel * 0.16 - contourLift * 0.5;
    } else {
      baseCol += baseCol * (fresnel * 0.28 + contourLift);
    }

    // Macro focus depth separation during close-up read tour
    float camDist = length(cameraPosition - vWorldPos);
    float depthFalloff = mix(1.0, smoothstep(6.0, 1.15, camDist) * 0.6 + 0.4, uMacroDim);
    float gatherGlow = (1.0 - vGatherFactor) * (uIsLightTheme > 0.5 ? 0.04 : 0.18);

    vec3 finalCol = baseCol * depthFalloff + baseCol * gatherGlow;
    float strokeAlpha = uIsLightTheme > 0.5
      ? smoothstep(0.14, 0.50, mask)
      : smoothstep(0.18, 0.68, mask);
    float outAlpha = strokeAlpha * vAlpha * 0.96;
    if (outAlpha < 0.02) discard;

    gl_FragColor = vec4(finalCol, outAlpha);
  }
`;

export function createImageStructureMaterial(
  atlasTexture: THREE.Texture,
  imageTexture: THREE.Texture,
  worldWidth: number,
  worldHeight: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTexture },
      uImageTex: { value: imageTexture },
      uTime: { value: 0 },
      uGatherProgress: { value: 0 },
      uSculptProgress: { value: 0 },
      uMacroDim: { value: 0 },
      uColorFidelity: { value: 0.92 },
      uIsLightTheme: { value: 0 },
      uColorStyle: { value: 0 },
      uWorldSize: { value: new THREE.Vector2(worldWidth, worldHeight) },
    },
    vertexShader: IMAGE_VERTEX_SHADER,
    fragmentShader: IMAGE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
}
