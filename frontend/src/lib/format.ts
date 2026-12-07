import type { ModalidadCarga } from "@api/index";

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
});

const kgIntFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const kgDecFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
});

export function formatUsd(amount: number): string {
  return usdFormatter.format(amount);
}

export function formatKg(kg: number, decimals = false): string {
  return decimals ? kgDecFormatter.format(kg) : kgIntFormatter.format(kg);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("es-BO", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

export function formatShortDateTime(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  return new Intl.DateTimeFormat("es-BO", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(safe);
}

export function openDatePicker(input: HTMLInputElement | undefined): void {
  if (!input || input.disabled) return;
  if (typeof input.showPicker === "function") {
    try {
      input.showPicker();
      return;
    } catch {
      // Fallback a focus en navegadores sin showPicker
    }
  }
  input.focus();
}

export function suggestTariff(
  tarifaBaseUsd: number,
  modalidad: ModalidadCarga,
  pesoKg: number,
): { ppi: number; pi: number } {
  const safeWeight = Number.isFinite(pesoKg) && pesoKg > 0 ? pesoKg : 1000;
  const ppi =
    modalidad === "FCL"
      ? Math.round(tarifaBaseUsd)
      : Math.round(
          Math.max(
            450,
            tarifaBaseUsd * Math.min(0.85, Math.max(0.35, safeWeight / 18000)),
          ),
        );
  const pi = Math.round(ppi * 0.72);
  return { ppi, pi };
}
