import { resolveCanvasSize } from "@/features/poster/infrastructure/renderer/canvas";
import {
  assessDpi,
  designDimensionsForSize,
  CM_PER_INCH,
  type DpiAssessment,
  type PosterSize,
} from "@/features/store/domain/catalog";

/**
 * Predicts the print quality for a size WITHOUT generating the image, by
 * running postcity's own canvas-sizing clamp on the design dimensions we would
 * lock in for that size. Used to preview DPI/quality in the size picker.
 */
export function predictDpiForSize(size: PosterSize): DpiAssessment {
  const design = designDimensionsForSize(size);
  const px = resolveCanvasSize(
    design.widthCm / CM_PER_INCH,
    design.heightCm / CM_PER_INCH,
  );
  return assessDpi(px.width, px.height, size);
}
