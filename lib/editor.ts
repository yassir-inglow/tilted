export type EditorState = {
  imageUrl: string | null;
  sourceWidth: number;
  sourceHeight: number;
  frameWidth: number;
  frameHeight: number;
  frameColor: string;
  rotateX: number;
  rotateY: number;
  panX: number;
  panY: number;
  zoom: number;
  imageZoom: number;
  blurStrength: number;
};

export type StageSize = {
  width: number;
  height: number;
};

type SceneMetricOptions = {
  allowScaleUp?: boolean;
};

export const CAMERA_FOV_DEGREES = 34;

export type SceneMetrics = {
  fittedFrame: {
    width: number;
    height: number;
    scale: number;
  };
  imagePlane: {
    width: number;
    height: number;
  };
  camera: {
    distance: number;
    offsetX: number;
    offsetY: number;
    origin: string;
  };
  floorField: {
    angle: number;
    width: number;
    height: number;
    blur: number;
    opacity: number;
    offsetX: number;
    offsetY: number;
  };
  contactShadow: {
    angle: number;
    width: number;
    height: number;
    blur: number;
    opacity: number;
    offsetX: number;
    offsetY: number;
  };
  progressiveBlur: {
    angle: number;
    layers: Array<{
      blur: number;
      from: number;
      solidStart: number;
      solidEnd: number;
      to: number;
    }>;
  };
  ambientLight: {
    opacity: number;
    blur: number;
    scale: number;
  };
};

type Range = {
  min: number;
  max: number;
  step: number;
};

export const CONTROL_LIMITS = {
  rotateX: { min: -40, max: 40, step: 0.1 },
  rotateY: { min: -52, max: 52, step: 0.1 },
  panX: { min: -35, max: 35, step: 0.1 },
  panY: { min: -35, max: 35, step: 0.1 },
  zoom: { min: 0.75, max: 1.8, step: 0.01 },
  imageZoom: { min: 0.1, max: 3, step: 0.01 },
  blurStrength: { min: 0, max: 180, step: 1 },
} satisfies Record<
  "rotateX" | "rotateY" | "panX" | "panY" | "zoom" | "imageZoom" | "blurStrength",
  Range
>;

export const FRAME_LIMITS = {
  width: { min: 1, max: 6000, step: 1 },
  height: { min: 1, max: 6000, step: 1 },
} satisfies Record<"width" | "height", Range>;

export const DEFAULT_EDITOR_STATE: EditorState = {
  imageUrl: null,
  sourceWidth: 1280,
  sourceHeight: 800,
  frameWidth: 1280,
  frameHeight: 800,
  frameColor: "#ffffff",
  rotateX: -9,
  rotateY: 13,
  panX: 0,
  panY: 0,
  zoom: 1,
  imageZoom: 1,
  blurStrength: 42,
};

export function clampValue(value: number, key: keyof typeof CONTROL_LIMITS) {
  const { min, max } = CONTROL_LIMITS[key];
  return Math.min(Math.max(value, min), max);
}

export function clampFrameDimension(value: number, key: keyof typeof FRAME_LIMITS) {
  const { min, max } = FRAME_LIMITS[key];
  return Math.min(Math.max(Math.round(value), min), max);
}

export function formatControlValue(key: keyof typeof CONTROL_LIMITS, value: number) {
  if (key === "zoom" || key === "imageZoom") {
    return `${Math.round(value * 100)}%`;
  }

  if (key === "panX" || key === "panY") {
    const roundedValue = Math.round(value);
    return `${roundedValue > 0 ? "+" : ""}${roundedValue}%`;
  }

  if (key === "blurStrength") {
    return `${Math.round(value)}%`;
  }

  return `${value.toFixed(1)}deg`;
}

export function normalizeHexColor(value: string) {
  const normalizedValue = value.trim();
  return /^#([0-9a-fA-F]{6})$/.test(normalizedValue) ? normalizedValue : null;
}

export function getDragAngles(
  deltaX: number,
  deltaY: number,
  currentRotateX: number,
  currentRotateY: number,
) {
  return {
    rotateX: clampValue(currentRotateX - deltaY * 0.28, "rotateX"),
    rotateY: clampValue(currentRotateY + deltaX * 0.28, "rotateY"),
  };
}

export function getDragPan(
  deltaX: number,
  deltaY: number,
  currentPanX: number,
  currentPanY: number,
  frameWidth: number,
  frameHeight: number,
) {
  return {
    panX: clampValue(currentPanX + (deltaX / Math.max(frameWidth, 1)) * 100, "panX"),
    panY: clampValue(currentPanY + (deltaY / Math.max(frameHeight, 1)) * 100, "panY"),
  };
}

function roundMetric(value: number) {
  return Number(value.toFixed(2));
}

export function deriveSceneMetrics(
  editorState: EditorState,
  stageSize: StageSize,
  options: SceneMetricOptions = {},
): SceneMetrics {
  const frameWidth = Math.max(editorState.frameWidth, 1);
  const frameHeight = Math.max(editorState.frameHeight, 1);
  const allowScaleUp = options.allowScaleUp ?? false;
  const availableWidth = Math.max(stageSize.width, 0);
  const availableHeight = Math.max(stageSize.height, 0);

  const scale =
    availableWidth > 0 && availableHeight > 0
      ? Math.min(
          Math.min(availableWidth / frameWidth, availableHeight / frameHeight),
          allowScaleUp ? Number.POSITIVE_INFINITY : 1,
        )
      : 1;

  const fittedFrameWidth = Math.max(frameWidth * scale, 1);
  const fittedFrameHeight = Math.max(frameHeight * scale, 1);
  const coverScale = Math.max(
    fittedFrameWidth / Math.max(editorState.sourceWidth, 1),
    fittedFrameHeight / Math.max(editorState.sourceHeight, 1),
  );
  const rotateXRatio = editorState.rotateX / CONTROL_LIMITS.rotateX.max;
  const rotateYRatio = editorState.rotateY / CONTROL_LIMITS.rotateY.max;
  const tiltMagnitude = Math.min(1, Math.hypot(rotateXRatio, rotateYRatio));
  const rotateXRadians = (Math.abs(editorState.rotateX) * Math.PI) / 180;
  const rotateYRadians = (Math.abs(editorState.rotateY) * Math.PI) / 180;
  const projectedHeightScale = Math.max(0.42, Math.cos(rotateXRadians));
  const projectedWidthScale = Math.max(0.42, Math.cos(rotateYRadians));
  const autoCoverScale = Math.max(1, 1 / projectedHeightScale, 1 / projectedWidthScale);
  const imageScale = autoCoverScale * editorState.imageZoom;
  const imagePlaneWidth = Math.max(editorState.sourceWidth * coverScale * imageScale, 1);
  const imagePlaneHeight = Math.max(editorState.sourceHeight * coverScale * imageScale, 1);
  const vectorX = Math.abs(editorState.rotateY) < 0.001 ? 0.001 : editorState.rotateY;
  const vectorY = Math.abs(editorState.rotateX) < 0.001 ? -0.001 : -editorState.rotateX;
  const axisAngle = ((Math.atan2(vectorX, -vectorY) * 180) / Math.PI + 360) % 360;
  const blurAngle = roundMetric(axisAngle);
  const blurLayersCount = 8;
  const blurRegionStart = Math.max(0.46, 0.62 - tiltMagnitude * 0.12);
  const segmentSize = (1 - blurRegionStart) / (blurLayersCount + 2);
  const blurMax = roundMetric((editorState.blurStrength / 180) * 68);
  const cameraFovRadians = (CAMERA_FOV_DEGREES * Math.PI) / 180;
  const baseCameraDistance =
    (fittedFrameHeight * 0.5) / Math.tan(cameraFovRadians * 0.5);
  const progressiveBlurLayers =
    editorState.blurStrength <= 0
      ? []
      : Array.from({ length: blurLayersCount }, (_, index) => {
          const progress = (index + 1) / blurLayersCount;
          const from = roundMetric((blurRegionStart + index * segmentSize) * 100);
          const solidStart = roundMetric((blurRegionStart + (index + 1) * segmentSize) * 100);
          const solidEnd = roundMetric((blurRegionStart + (index + 2) * segmentSize) * 100);
          const to = roundMetric((blurRegionStart + (index + 3) * segmentSize) * 100);

          return {
            blur: roundMetric(blurMax * Math.pow(progress, 1.55)),
            from,
            solidStart,
            solidEnd,
            to,
          };
        });

  return {
    fittedFrame: {
      width: roundMetric(fittedFrameWidth),
      height: roundMetric(fittedFrameHeight),
      scale: roundMetric(scale),
    },
    imagePlane: {
      width: roundMetric(imagePlaneWidth),
      height: roundMetric(imagePlaneHeight),
    },
    camera: {
      distance: Math.round((baseCameraDistance * 1.02) / editorState.zoom),
      offsetX: roundMetric((editorState.panX / 100) * fittedFrameWidth),
      offsetY: roundMetric((editorState.panY / 100) * fittedFrameHeight),
      origin: `${roundMetric(50 - rotateYRatio * 10 + editorState.panX * 0.35)}% ${roundMetric(
        50 + rotateXRatio * 8 + editorState.panY * 0.35,
      )}%`,
    },
    floorField: {
      angle: roundMetric(axisAngle),
      width: roundMetric(fittedFrameWidth * (0.92 + Math.abs(rotateYRatio) * 0.52)),
      height: roundMetric(
        Math.max(64, fittedFrameHeight * (0.18 + Math.abs(rotateXRatio) * 0.08)),
      ),
      blur: roundMetric(34 + editorState.blurStrength * 0.18 + tiltMagnitude * 30),
      opacity: roundMetric(0.14 + tiltMagnitude * 0.08 + (editorState.blurStrength / 180) * 0.04),
      offsetX: roundMetric(-rotateYRatio * fittedFrameWidth * 0.16),
      offsetY: roundMetric(fittedFrameHeight * 0.34 + Math.abs(rotateXRatio) * fittedFrameHeight * 0.1),
    },
    contactShadow: {
      angle: roundMetric(axisAngle),
      width: roundMetric(imagePlaneWidth * (0.78 + Math.abs(rotateYRatio) * 0.14)),
      height: roundMetric(
        Math.max(20, imagePlaneHeight * (0.08 + Math.abs(rotateXRatio) * 0.03)),
      ),
      blur: roundMetric(14 + tiltMagnitude * 18),
      opacity: roundMetric(0.24 + tiltMagnitude * 0.1),
      offsetX: roundMetric(-rotateYRatio * fittedFrameWidth * 0.06),
      offsetY: roundMetric(fittedFrameHeight * 0.42 + Math.abs(rotateXRatio) * 10),
    },
    progressiveBlur: {
      angle: blurAngle,
      layers: progressiveBlurLayers,
    },
    ambientLight: {
      opacity: roundMetric(0.03 + tiltMagnitude * 0.03),
      blur: roundMetric(56 + tiltMagnitude * 26),
      scale: roundMetric(1.02 + tiltMagnitude * 0.1),
    },
  };
}
