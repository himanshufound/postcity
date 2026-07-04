/**
 * Loads Razorpay's Checkout widget script on demand and opens it. Isolated
 * here (rather than in a hook) because it talks to `window`/the DOM directly.
 */

const SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

let loadPromise: Promise<void> | null = null;

function loadCheckoutScript(): Promise<void> {
  if (typeof window !== "undefined" && (window as any).Razorpay) {
    return Promise.resolve();
  }
  if (!loadPromise) {
    loadPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        loadPromise = null;
        reject(new Error("Could not load the payment widget. Check your connection."));
      };
      document.body.appendChild(script);
    });
  }
  return loadPromise;
}

export interface OpenCheckoutInput {
  keyId: string;
  razorpayOrderId: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill: { name: string; email: string; contact: string };
}

export interface CheckoutResult {
  razorpayPaymentId: string;
}

/**
 * Opens the Razorpay Checkout overlay and resolves once the customer
 * completes payment client-side. This result is a UX signal only — the
 * server treats the webhook (`payment.captured`) as the source of truth and
 * performs fulfilment there, not here.
 */
export async function openRazorpayCheckout(
  input: OpenCheckoutInput,
): Promise<CheckoutResult> {
  await loadCheckoutScript();

  return new Promise((resolve, reject) => {
    const RazorpayCtor = (window as any).Razorpay;
    const rzp = new RazorpayCtor({
      key: input.keyId,
      order_id: input.razorpayOrderId,
      amount: input.amount,
      currency: input.currency,
      name: input.name,
      description: input.description,
      prefill: input.prefill,
      handler: (response: { razorpay_payment_id: string }) => {
        resolve({ razorpayPaymentId: response.razorpay_payment_id });
      },
      modal: {
        ondismiss: () => reject(new Error("Payment cancelled.")),
      },
    });
    rzp.on("payment.failed", (response: { error?: { description?: string } }) => {
      reject(new Error(response.error?.description || "Payment failed."));
    });
    rzp.open();
  });
}
