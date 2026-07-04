import { useCallback, useState } from "react";
import { usePosterContext } from "@/features/poster/ui/PosterContext";
import { usePosterImage } from "@/features/store/application/usePosterImage";
import {
  uploadPosterImage,
  createOrder,
} from "@/features/store/infrastructure/storeApiAdapter";
import { openRazorpayCheckout } from "@/features/store/infrastructure/razorpayCheckout";
import {
  assessDpi,
  getSize,
  getVariant,
  isPlaceholderUid,
  validateShippingAddress,
  type FrameId,
  type ShippingAddress,
} from "@/features/store/domain/catalog";
import { trackEvent } from "@/core/services";

export type CheckoutPhase =
  | "idle"
  | "rendering"
  | "uploading"
  | "paying"
  | "success"
  | "error";

/**
 * Orchestrates the buy flow:
 *   1. render the poster to a print-ready PNG (same pipeline as download)
 *   2. enforce the DPI quality gate for the chosen size
 *   3. upload → public URL
 *   4. create our order row + a Razorpay Order, then open Razorpay Checkout
 *
 * Fulfilment (Gelato submission, email) happens server-side off the
 * `payment.captured` webhook — the client's job ends at a successful payment.
 */
export function useCheckout() {
  const { state } = usePosterContext();
  const { generate } = usePosterImage();
  const [phase, setPhase] = useState<CheckoutPhase>("idle");
  const [error, setError] = useState<string | null>(null);

  const startCheckout = useCallback(
    async (sizeId: string, frame: FrameId, shipping: ShippingAddress) => {
      setError(null);
      const size = getSize(sizeId);
      const variant = getVariant(sizeId, frame);
      if (!size || !variant) {
        setPhase("error");
        setError("That product is not available.");
        return;
      }
      if (isPlaceholderUid(variant.gelatoProductUid)) {
        setPhase("error");
        setError(
          "This product isn't connected to Gelato yet. Set a real productUid in the catalog before selling.",
        );
        return;
      }
      const addressError = validateShippingAddress(shipping);
      if (addressError) {
        setPhase("error");
        setError(addressError);
        return;
      }

      try {
        setPhase("rendering");
        const image = await generate();

        const quality = assessDpi(image.width, image.height, size);
        if (!quality.printable) {
          setPhase("error");
          setError(quality.message);
          return;
        }

        setPhase("uploading");
        const { url } = await uploadPosterImage(image.blob);

        const order = await createOrder({
          imageUrl: url,
          sizeId,
          frame,
          poster: {
            city: state.form.displayCity || state.form.location || "",
            country: state.form.displayCountry || "",
            theme: state.form.theme,
          },
          shipping,
        });

        setPhase("paying");
        trackEvent("checkout_started", { size: sizeId, frame, dpi: quality.dpi });

        await openRazorpayCheckout({
          keyId: order.razorpayKeyId,
          razorpayOrderId: order.razorpayOrderId,
          amount: order.amount,
          currency: order.currency,
          name: "PostCity Poster Store",
          description: `${size.label}${frame === "none" ? "" : " · framed"} map poster`,
          prefill: {
            name: shipping.name,
            email: shipping.email,
            contact: shipping.phone,
          },
        });

        setPhase("success");
        window.location.href = `/success.html?order_id=${order.orderId}`;
      } catch (err) {
        setPhase("error");
        setError(err instanceof Error ? err.message : "Checkout failed.");
        trackEvent("checkout_failed", { size: sizeId, frame });
      }
    },
    [generate, state.form],
  );

  const reset = useCallback(() => {
    setPhase("idle");
    setError(null);
  }, []);

  return { phase, error, startCheckout, reset };
}
