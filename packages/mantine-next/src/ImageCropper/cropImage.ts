const DEGREES_PER_RADIAN = 180 / Math.PI;
const DEFAULT_QUALITY = 0.92;

/** The part of an image to keep. The area is in pixels of the image after its rotation. */
export interface ImageCrop {
  area: { height: number; width: number; x: number; y: number };
  /** Clockwise, in degrees. */
  rotation: number;
}

export interface CropImageOptions {
  /** Longest edge of the result in pixels. A smaller crop keeps its size. */
  maxEdge: number;
  quality?: number;
}

/** Size of the box that holds an image after it turns by `rotation` degrees. */
export function getRotatedSize(
  width: number,
  height: number,
  rotation: number,
): { height: number; width: number } {
  const angle = rotation / DEGREES_PER_RADIAN;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  return { height: sin * width + cos * height, width: cos * width + sin * height };
}

/** Size of the result: the crop, made smaller when an edge is longer than `maxEdge`. */
export function getOutputSize(
  area: ImageCrop["area"],
  maxEdge: number,
): { height: number; scale: number; width: number } {
  const scale = Math.min(1, maxEdge / Math.max(area.width, area.height));
  return {
    height: Math.max(1, Math.round(area.height * scale)),
    scale,
    width: Math.max(1, Math.round(area.width * scale)),
  };
}

/**
 * Loads an image so a canvas can read it. Rejects when the browser cannot decode it.
 * An image from another origin needs CORS headers.
 */
export async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  return image;
}

/**
 * Cuts `crop` out of an image and returns it as a JPEG.
 *
 * The canvas has the size of the result, not of the image, because iOS gives an empty canvas for a
 * large photo. Transparent parts become white.
 */
export async function cropImage(
  url: string,
  crop: ImageCrop,
  { maxEdge, quality = DEFAULT_QUALITY }: CropImageOptions,
): Promise<Blob> {
  const image = await loadImage(url);
  const { naturalHeight, naturalWidth } = image;
  const output = getOutputSize(crop.area, maxEdge);
  const rotated = getRotatedSize(naturalWidth, naturalHeight, crop.rotation);

  const canvas = document.createElement("canvas");
  canvas.width = output.width;
  canvas.height = output.height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("The browser has no 2D canvas");
  }

  context.fillStyle = "white";
  context.fillRect(0, 0, output.width, output.height);
  context.imageSmoothingQuality = "high";
  context.scale(output.scale, output.scale);
  context.translate(rotated.width / 2 - crop.area.x, rotated.height / 2 - crop.area.y);
  context.rotate(crop.rotation / DEGREES_PER_RADIAN);
  context.drawImage(image, -naturalWidth / 2, -naturalHeight / 2);

  return await new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The browser could not save the crop"))),
      "image/jpeg",
      quality,
    );
  });
}
