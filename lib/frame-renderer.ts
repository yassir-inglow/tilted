import * as THREE from "three";

import { CAMERA_FOV_DEGREES, deriveSceneMetrics, EditorState, SceneMetrics } from "@/lib/editor";

const FRAME_RADIUS = 12;
const PREVIEW_RENDERERS = new WeakMap<HTMLCanvasElement, ThreeFrameRenderer>();
const TEXTURE_CACHE = new Map<string, Promise<THREE.Texture>>();

type RendererQuality = "full" | "interactive";

type RenderFrameOptions = {
  canvas: HTMLCanvasElement;
  editorState: EditorState;
  overflowPadding?: number;
  pixelRatio?: number;
  quality?: RendererQuality;
  scene: SceneMetrics;
};

type RendererParams = Omit<RenderFrameOptions, "canvas">;

type BlurLayer = SceneMetrics["progressiveBlur"]["layers"][number];

export async function renderFrameToCanvas({
  canvas,
  editorState,
  overflowPadding = 0,
  pixelRatio = window.devicePixelRatio || 1,
  quality = "full",
  scene,
}: RenderFrameOptions) {
  let renderer = PREVIEW_RENDERERS.get(canvas);
  if (!renderer) {
    renderer = new ThreeFrameRenderer(canvas, false);
    PREVIEW_RENDERERS.set(canvas, renderer);
  }

  await renderer.render({
    editorState,
    overflowPadding,
    pixelRatio,
    quality,
    scene,
  });
}

export function disposeFrameCanvas(canvas: HTMLCanvasElement | null) {
  if (!canvas) {
    return;
  }

  const renderer = PREVIEW_RENDERERS.get(canvas);
  if (!renderer) {
    return;
  }

  renderer.dispose();
  PREVIEW_RENDERERS.delete(canvas);
}

export async function exportFrameToPng(editorState: EditorState) {
  if (!editorState.imageUrl) {
    return;
  }

  const exportScene = deriveSceneMetrics(editorState, {
    width: editorState.frameWidth + 140,
    height: editorState.frameHeight + 140,
  });
  const overflowPadding = getPreviewOverflow(exportScene);

  const canvas = document.createElement("canvas");
  const renderer = new ThreeFrameRenderer(canvas, true);

  try {
    await renderer.render({
      editorState,
      overflowPadding,
      pixelRatio: 1,
      quality: "full",
      scene: exportScene,
    });

    const blob = await buildExportBlob(canvas, exportScene);
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "tilted-shot.png";
    document.body.appendChild(link);
    link.click();
    link.remove();

    requestAnimationFrame(() => {
      URL.revokeObjectURL(objectUrl);
    });
  } finally {
    renderer.dispose();
  }
}

class ThreeFrameRenderer {
  private blurCanvas: HTMLCanvasElement;
  private blurContext: CanvasRenderingContext2D;
  private camera: THREE.PerspectiveCamera;
  private material: THREE.MeshBasicMaterial;
  private outputCanvas: HTMLCanvasElement;
  private outputContext: CanvasRenderingContext2D;
  private plane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private renderer: THREE.WebGLRenderer;
  private root: THREE.Group;
  private scene: THREE.Scene;
  private renderToken = 0;

  constructor(outputCanvas: HTMLCanvasElement, preserveDrawingBuffer: boolean) {
    this.outputCanvas = outputCanvas;

    const outputContext = outputCanvas.getContext("2d", {
      alpha: true,
      desynchronized: true,
    });
    if (!outputContext) {
      throw new Error("Unable to create frame output context.");
    }

    const blurCanvas = document.createElement("canvas");
    const blurContext = blurCanvas.getContext("2d", {
      alpha: true,
      desynchronized: true,
    });
    if (!blurContext) {
      throw new Error("Unable to create frame blur context.");
    }

    this.outputContext = outputContext;
    this.blurCanvas = blurCanvas;
    this.blurContext = blurContext;

    this.renderer = new THREE.WebGLRenderer({
      alpha: false,
      antialias: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor("#000000", 1);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEGREES, 1, 0.1, 10000);
    this.root = new THREE.Group();
    this.root.rotation.order = "YXZ";
    this.scene.add(this.root);

    this.material = new THREE.MeshBasicMaterial({
      toneMapped: false,
    });
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1), this.material);
    this.root.add(this.plane);
  }

  async render({
    editorState,
    overflowPadding = 0,
    pixelRatio = window.devicePixelRatio || 1,
    quality = "full",
    scene,
  }: RendererParams) {
    const renderToken = this.renderToken + 1;
    this.renderToken = renderToken;

    if (!editorState.imageUrl) {
      return;
    }

    const texture = await getTexture(editorState.imageUrl);
    if (renderToken !== this.renderToken) {
      return;
    }

    const dpr = quality === "interactive" ? 1 : Math.min(pixelRatio, 1.5);
    const cssWidth = Math.max(1, Math.round(scene.fittedFrame.width));
    const cssHeight = Math.max(1, Math.round(scene.fittedFrame.height));
    const overflowPixels = Math.max(0, Math.round(overflowPadding * dpr));
    const frameWidth = Math.max(1, Math.round(cssWidth * dpr));
    const frameHeight = Math.max(1, Math.round(cssHeight * dpr));
    const outputWidth = frameWidth + overflowPixels * 2;
    const outputHeight = frameHeight + overflowPixels * 2;
    const frameCssHeight = Math.max(frameHeight / dpr, 1);

    this.resizeCanvases(outputWidth, outputHeight);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(frameWidth, frameHeight, false);
    this.renderer.setClearColor(editorState.frameColor, 1);

    this.camera.aspect = frameWidth / frameHeight;
    this.camera.fov =
      (Math.atan((frameCssHeight * 0.5) / scene.camera.distance) * 360) / Math.PI;
    this.camera.position.set(0, 0, scene.camera.distance);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();

    this.root.position.set(scene.camera.offsetX, -scene.camera.offsetY, 0);
    this.root.rotation.x = THREE.MathUtils.degToRad(editorState.rotateX);
    this.root.rotation.y = THREE.MathUtils.degToRad(editorState.rotateY);
    this.plane.scale.set(scene.imagePlane.width, scene.imagePlane.height, 1);

    if (this.material.map !== texture) {
      this.material.map = texture;
      this.material.needsUpdate = true;
    }

    this.renderer.render(this.scene, this.camera);
    this.compositeFrame(scene, quality, dpr, overflowPixels, frameWidth, frameHeight);
  }

  dispose() {
    this.material.dispose();
    this.plane.geometry.dispose();
    this.renderer.dispose();
  }

  private compositeFrame(
    scene: SceneMetrics,
    quality: RendererQuality,
    dpr: number,
    overflowPixels: number,
    frameWidth: number,
    frameHeight: number,
  ) {
    const width = this.outputCanvas.width;
    const height = this.outputCanvas.height;
    const sourceCanvas = this.renderer.domElement;
    const frameX = Math.max(0, Math.round((width - frameWidth) * 0.5));
    const frameY = Math.max(0, Math.round((height - frameHeight) * 0.5));

    this.outputContext.save();
    this.outputContext.setTransform(1, 0, 0, 1, 0, 0);
    this.outputContext.globalCompositeOperation = "source-over";
    this.outputContext.globalAlpha = 1;
    this.outputContext.filter = "none";
    this.outputContext.imageSmoothingEnabled = true;
    this.outputContext.imageSmoothingQuality = "high";
    this.outputContext.clearRect(0, 0, width, height);
    this.outputContext.drawImage(sourceCanvas, frameX, frameY, frameWidth, frameHeight);
    this.outputContext.restore();

    const blurLayers = getCompositeBlurLayers(scene.progressiveBlur.layers, quality);
    if (blurLayers.length === 0) {
      return;
    }

    for (const layer of blurLayers) {
      const blurRadius = layer.blur * dpr;
      if (blurRadius < 0.5) {
        continue;
      }

      this.blurContext.save();
      this.blurContext.setTransform(1, 0, 0, 1, 0, 0);
      this.blurContext.globalCompositeOperation = "source-over";
      this.blurContext.globalAlpha = 1;
      this.blurContext.filter = "none";
      this.blurContext.clearRect(0, 0, width, height);
      this.blurContext.imageSmoothingEnabled = true;
      this.blurContext.imageSmoothingQuality = "high";
      this.blurContext.filter = `blur(${blurRadius}px)`;
      this.blurContext.drawImage(sourceCanvas, frameX, frameY, frameWidth, frameHeight);
      this.blurContext.filter = "none";
      this.blurContext.globalCompositeOperation = "destination-in";
      fillDirectionalMask(this.blurContext, width, height, scene.progressiveBlur.angle, layer);
      this.blurContext.restore();

      this.outputContext.save();
      this.outputContext.setTransform(1, 0, 0, 1, 0, 0);
      this.outputContext.globalCompositeOperation = "source-over";
      this.outputContext.globalAlpha = 1;
      this.outputContext.drawImage(this.blurCanvas, 0, 0, width, height);
      this.outputContext.restore();
    }
  }

  private resizeCanvases(width: number, height: number) {
    if (this.outputCanvas.width !== width || this.outputCanvas.height !== height) {
      this.outputCanvas.width = width;
      this.outputCanvas.height = height;
    }

    if (this.blurCanvas.width !== width || this.blurCanvas.height !== height) {
      this.blurCanvas.width = width;
      this.blurCanvas.height = height;
    }

  }
}

async function getTexture(url: string) {
  const cachedTexture = TEXTURE_CACHE.get(url);
  if (cachedTexture) {
    return await cachedTexture;
  }

  const texturePromise = new Promise<THREE.Texture>((resolve, reject) => {
    const loader = new THREE.TextureLoader();

    loader.load(
      url,
      (texture: THREE.Texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.generateMipmaps = true;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        resolve(texture);
      },
      undefined,
      () => {
        reject(new Error("Unable to load image texture."));
      },
    );
  });

  TEXTURE_CACHE.set(url, texturePromise);
  return await texturePromise;
}

function getCompositeBlurLayers(
  layers: SceneMetrics["progressiveBlur"]["layers"],
  quality: RendererQuality,
) {
  if (layers.length === 0) {
    return [];
  }

  if (quality === "full" || layers.length <= 2) {
    return layers;
  }

  const desiredCount = 2;
  const sampledLayers: BlurLayer[] = [];

  for (let index = 0; index < desiredCount; index += 1) {
    const layerIndex = Math.round((index / (desiredCount - 1)) * (layers.length - 1));
    sampledLayers.push(layers[layerIndex]);
  }

  return sampledLayers;
}

export function getPreviewOverflow(scene: SceneMetrics) {
  const blurMax = scene.progressiveBlur.layers.at(-1)?.blur ?? 0;
  return Math.max(56, Math.ceil(blurMax * 1.8 + 32));
}

function fillDirectionalMask(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  angle: number,
  layer: BlurLayer,
) {
  const radians = (angle * Math.PI) / 180;
  const axisX = Math.sin(radians);
  const axisY = -Math.cos(radians);
  const halfSpan = Math.hypot(width, height) * 0.5;
  const centerX = width * 0.5;
  const centerY = height * 0.5;
  const startX = centerX - axisX * halfSpan;
  const startY = centerY - axisY * halfSpan;
  const endX = centerX + axisX * halfSpan;
  const endY = centerY + axisY * halfSpan;
  const gradient = ctx.createLinearGradient(startX, startY, endX, endY);

  addGradientStop(gradient, 0, 0);
  addGradientStop(gradient, layer.from / 100, 0);
  addGradientStop(gradient, layer.solidStart / 100, 1);
  addGradientStop(gradient, layer.solidEnd / 100, 1);
  addGradientStop(gradient, layer.to / 100, 0);
  addGradientStop(gradient, 1, 0);

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

function addGradientStop(
  gradient: CanvasGradient,
  offset: number,
  alpha: number,
) {
  const clampedOffset = Math.min(Math.max(offset, 0), 1);
  gradient.addColorStop(clampedOffset, `rgba(0, 0, 0, ${alpha})`);
}

async function buildExportBlob(sourceCanvas: HTMLCanvasElement, scene: SceneMetrics) {
  const canvas = document.createElement("canvas");
  const width = Math.max(1, Math.round(scene.fittedFrame.width));
  const height = Math.max(1, Math.round(scene.fittedFrame.height));
  const sourceX = Math.max(0, Math.round((sourceCanvas.width - width) * 0.5));
  const sourceY = Math.max(0, Math.round((sourceCanvas.height - height) * 0.5));

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to compose export image.");
  }

  ctx.save();
  roundedRectPath(ctx, 0, 0, width, height, FRAME_RADIUS);
  ctx.clip();
  ctx.drawImage(sourceCanvas, sourceX, sourceY, width, height, 0, 0, width, height);
  ctx.restore();

  ctx.save();
  roundedRectPath(ctx, 0.5, 0.5, width - 1, height - 1, FRAME_RADIUS);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.stroke();
  ctx.restore();

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
        return;
      }

      reject(new Error("Unable to create export PNG."));
    }, "image/png");
  });
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const safeRadius = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + safeRadius, y);
  ctx.arcTo(x + width, y, x + width, y + height, safeRadius);
  ctx.arcTo(x + width, y + height, x, y + height, safeRadius);
  ctx.arcTo(x, y + height, x, y, safeRadius);
  ctx.arcTo(x, y, x + width, y, safeRadius);
  ctx.closePath();
}
