import { useCallback, useMemo } from "react";
import { usePosterContext } from "@/features/poster/ui/PosterContext";
import { captureMapAsCanvas } from "@/features/export/infrastructure/mapExporter";
import { compositeExport } from "@/features/poster/infrastructure/renderer";
import { resolveCanvasSize } from "@/features/poster/infrastructure/renderer/canvas";
import { getAllMarkerIcons } from "@/features/markers/infrastructure/iconRegistry";
import { ensureGoogleFont, createPngBlob } from "@/core/services";
import {
  CM_PER_INCH,
  DEFAULT_POSTER_WIDTH_CM,
  DEFAULT_POSTER_HEIGHT_CM,
} from "@/core/config";

export interface GeneratedPosterImage {
  blob: Blob;
  /** Actual exported pixel dimensions (after postcity's resolution clamp). */
  width: number;
  height: number;
}

/**
 * Produces a print-ready PNG Blob of the current poster using the *exact* same
 * pipeline as the download feature (`useExport`), but returns the Blob + its
 * real pixel dimensions instead of downloading. Those dimensions drive the DPI
 * quality gate before checkout, and the Blob is uploaded to storage so Gelato
 * can fetch it.
 */
export function usePosterImage() {
  const { state, effectiveTheme, mapRef } = usePosterContext();
  const { form } = state;

  const hasVisibleMarkers = form.showMarkers && state.markers.length > 0;
  const visibleRoutes = useMemo(
    () => (form.showRoutes ? state.routes.filter((r) => r.visible) : []),
    [form.showRoutes, state.routes],
  );
  const hasVisibleOverlays = hasVisibleMarkers || visibleRoutes.length > 0;

  const generate = useCallback(async (): Promise<GeneratedPosterImage> => {
    const map = mapRef.current;
    if (!map) throw new Error("Map is not ready.");

    if (form.showPosterText && form.fontFamily.trim()) {
      await ensureGoogleFont(form.fontFamily.trim());
    }

    const widthCm = Number(form.width) || DEFAULT_POSTER_WIDTH_CM;
    const heightCm = Number(form.height) || DEFAULT_POSTER_HEIGHT_CM;
    const widthInches = widthCm / CM_PER_INCH;
    const heightInches = heightCm / CM_PER_INCH;

    const size = resolveCanvasSize(widthInches, heightInches);
    const lat = Number(form.latitude) || 0;
    const lon = Number(form.longitude) || 0;

    const {
      canvas: mapCanvas,
      markerProjection,
      markerScaleX,
      markerScaleY,
      markerSizeScale,
    } = await captureMapAsCanvas(map, size.width, size.height);

    const { canvas } = await compositeExport(mapCanvas, {
      theme: effectiveTheme,
      center: { lat, lon },
      widthInches,
      heightInches,
      displayCity: form.displayCity || form.location || "",
      displayCountry: form.displayCountry || "",
      fontFamily: form.fontFamily.trim(),
      showPosterText: form.showPosterText,
      showOverlay: form.showMarkers,
      includeCredits: form.includeCredits,
      markers: hasVisibleMarkers ? state.markers : [],
      markerIcons: hasVisibleOverlays
        ? getAllMarkerIcons(state.customMarkerIcons)
        : [],
      markerProjection: hasVisibleOverlays ? markerProjection : undefined,
      markerScaleX: hasVisibleOverlays ? markerScaleX : undefined,
      markerScaleY: hasVisibleOverlays ? markerScaleY : undefined,
      markerSizeScale: hasVisibleOverlays ? markerSizeScale : undefined,
      routes: visibleRoutes,
    });

    const blob = await createPngBlob(canvas, 300);
    return { blob, width: canvas.width, height: canvas.height };
  }, [
    mapRef,
    form,
    effectiveTheme,
    hasVisibleMarkers,
    hasVisibleOverlays,
    visibleRoutes,
    state.markers,
    state.customMarkerIcons,
  ]);

  return { generate };
}
