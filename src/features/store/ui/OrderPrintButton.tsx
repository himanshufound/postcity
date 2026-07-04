import { lazy, Suspense, useState } from "react";
import { CartIcon } from "@/features/store/ui/CartIcon";

const ProductPickerModal = lazy(
  () => import("@/features/store/ui/ProductPickerModal"),
);

interface OrderPrintButtonProps {
  isMobile: boolean;
}

/**
 * Primary storefront CTA. Sits next to the download control and opens the
 * size/frame picker → checkout flow.
 */
export default function OrderPrintButton({ isMobile }: OrderPrintButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={
          isMobile ? "order-print-trigger-mobile" : "order-print-trigger-desktop"
        }
        aria-label="Order a printed poster"
        title="Order a printed poster"
        onClick={() => setOpen(true)}
      >
        <CartIcon />
        {!isMobile && <span>Order print</span>}
      </button>

      {open ? (
        <Suspense fallback={null}>
          <ProductPickerModal onClose={() => setOpen(false)} />
        </Suspense>
      ) : null}
    </>
  );
}
