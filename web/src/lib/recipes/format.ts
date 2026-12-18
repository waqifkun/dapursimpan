export function formatScaledAmount(
  amount: number | null,
  baseServings: number,
  targetServings: number,
): string {
  if (amount === null || !Number.isFinite(amount)) {
    return "Secukupnya";
  }

  const safeBase = baseServings > 0 ? baseServings : 1;
  const scaled = (amount * targetServings) / safeBase;

  if (scaled === 0) return "0";

  const rounded = Math.round(scaled * 100) / 100;
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }

  const oneDecimal = Math.round(rounded * 10) / 10;
  const display =
    Math.abs(rounded - oneDecimal) < 0.04 ? oneDecimal : rounded;

  return display.toString().replace(".", ",");
}

export function formatDurationMinutes(minutes: number | null): string {
  if (minutes === null || minutes <= 0) {
    return "Waktu fleksibel";
  }

  if (minutes < 60) {
    return `${minutes} menit`;
  }

  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (remainder === 0) {
    return `${hours} jam`;
  }

  return `${hours} jam ${remainder} menit`;
}

export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  const pad = (n: number) => String(n).padStart(2, "0");

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }

  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatSourceTypeLabel(
  sourceType: "extracted" | "ai_reconstructed" | "manual",
): string {
  switch (sourceType) {
    case "extracted":
      return "Dari Kreator";
    case "ai_reconstructed":
      return "Estimasi AI";
    case "manual":
      return "Catatan Manual";
  }
}

export function formatRecipeStatusLabel(
  status: "saved" | "cooked" | "favorite",
): string {
  switch (status) {
    case "saved":
      return "Belum Dicoba";
    case "cooked":
      return "Sudah Masak";
    case "favorite":
      return "Favorit";
  }
}

export function formatIndonesianDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatSimilarityPercent(similarity: number): string {
  const percent = Math.round(Math.min(1, Math.max(0, similarity)) * 100);
  return `${percent}% mirip`;
}
