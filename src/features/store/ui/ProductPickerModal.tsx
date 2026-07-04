import { useMemo, useState } from "react";
import { usePosterDispatch } from "@/features/poster/ui/PosterContext";
import { CloseIcon, LoaderIcon } from "@/shared/ui/Icons";
import {
  SIZES,
  FRAMES,
  SHIPPING_COUNTRIES,
  getVariant,
  getSize,
  designDimensionsForSize,
  formatPrice,
  type FrameId,
  type ShippingAddress,
} from "@/features/store/domain/catalog";
import { predictDpiForSize } from "@/features/store/application/predictDpi";
import { useCheckout } from "@/features/store/application/useCheckout";

interface ProductPickerModalProps {
  onClose: () => void;
}

const PHASE_LABEL: Record<string, string> = {
  rendering: "Rendering your poster…",
  uploading: "Uploading print file…",
  paying: "Opening secure payment…",
};

const EMPTY_ADDRESS: ShippingAddress = {
  name: "",
  email: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  postalCode: "",
  country: SHIPPING_COUNTRIES[0].code,
};

export default function ProductPickerModal({ onClose }: ProductPickerModalProps) {
  const { dispatch } = usePosterDispatch();
  const { phase, error, startCheckout } = useCheckout();

  const [sizeId, setSizeId] = useState(SIZES[0].id);
  const [frame, setFrame] = useState<FrameId>("none");
  const [address, setAddress] = useState<ShippingAddress>(EMPTY_ADDRESS);

  const size = getSize(sizeId)!;
  const variant = getVariant(sizeId, frame);
  const quality = useMemo(() => predictDpiForSize(size), [size]);

  const busy = phase === "rendering" || phase === "uploading" || phase === "paying";

  const selectSize = (id: string) => {
    setSizeId(id);
    const next = getSize(id);
    if (!next) return;
    // Lock the live preview to the print's exact aspect ratio (WYSIWYG).
    const design = designDimensionsForSize(next);
    dispatch({
      type: "SET_FORM_FIELDS",
      fields: {
        width: String(design.widthCm),
        height: String(design.heightCm),
      },
    });
  };

  const setField = (field: keyof ShippingAddress) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => setAddress((prev) => ({ ...prev, [field]: e.target.value }));

  return (
    <div
      className="store-modal-backdrop"
      role="presentation"
      onClick={() => !busy && onClose()}
    >
      <div
        className="store-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="store-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="store-modal-header">
          <h3 id="store-modal-title">Order a printed poster</h3>
          <button
            type="button"
            className="store-modal-close"
            onClick={() => !busy && onClose()}
            aria-label="Close"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="store-field">
          <span className="store-field-label">Size</span>
          <div className="store-options">
            {SIZES.map((s) => {
              const q = predictDpiForSize(s);
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`store-option${s.id === sizeId ? " is-selected" : ""}`}
                  onClick={() => selectSize(s.id)}
                  disabled={busy}
                >
                  <span className="store-option-title">{s.label}</span>
                  <span className={`store-quality store-quality--${q.tier}`}>
                    {q.tier === "poor" ? "low-res" : `${q.dpi} DPI`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="store-field">
          <span className="store-field-label">Frame</span>
          <div className="store-options">
            {FRAMES.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`store-option${f.id === frame ? " is-selected" : ""}`}
                onClick={() => setFrame(f.id)}
                disabled={busy}
              >
                <span className="store-option-title">{f.label}</span>
              </button>
            ))}
          </div>
        </div>

        <p className={`store-quality-note store-quality-note--${quality.tier}`}>
          {quality.message}
        </p>

        <div className="store-field">
          <span className="store-field-label">Shipping address</span>
          <div className="store-address-grid">
            <input
              className="store-input"
              placeholder="Full name"
              value={address.name}
              onChange={setField("name")}
              disabled={busy}
            />
            <input
              className="store-input"
              type="email"
              placeholder="Email"
              value={address.email}
              onChange={setField("email")}
              disabled={busy}
            />
            <input
              className="store-input"
              type="tel"
              placeholder="Phone"
              value={address.phone}
              onChange={setField("phone")}
              disabled={busy}
            />
            <input
              className="store-input store-input--wide"
              placeholder="Address line 1"
              value={address.line1}
              onChange={setField("line1")}
              disabled={busy}
            />
            <input
              className="store-input store-input--wide"
              placeholder="Address line 2 (optional)"
              value={address.line2}
              onChange={setField("line2")}
              disabled={busy}
            />
            <input
              className="store-input"
              placeholder="City"
              value={address.city}
              onChange={setField("city")}
              disabled={busy}
            />
            <input
              className="store-input"
              placeholder="State / region"
              value={address.state}
              onChange={setField("state")}
              disabled={busy}
            />
            <input
              className="store-input"
              placeholder="Postal code"
              value={address.postalCode}
              onChange={setField("postalCode")}
              disabled={busy}
            />
            <select
              className="store-input"
              value={address.country}
              onChange={setField("country")}
              disabled={busy}
            >
              {SHIPPING_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error ? <p className="store-error">{error}</p> : null}

        <div className="store-modal-footer">
          <span className="store-price">
            {variant ? formatPrice(variant.priceCents) : "—"}
          </span>
          <button
            type="button"
            className="store-buy-button"
            disabled={busy || !variant || !quality.printable}
            onClick={() => startCheckout(sizeId, frame, address)}
          >
            {busy ? (
              <>
                <LoaderIcon className="is-spinning" />
                <span>{PHASE_LABEL[phase] ?? "Working…"}</span>
              </>
            ) : (
              <span>Pay &amp; order</span>
            )}
          </button>
        </div>
        <p className="store-fineprint">
          Printed &amp; shipped by Gelato. Payment via Razorpay.
        </p>
      </div>
    </div>
  );
}
