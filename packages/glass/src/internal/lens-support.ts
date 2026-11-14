type Brands = { brands?: { brand: string }[] };

export function lensSupported(): boolean {
  if (typeof navigator === "undefined") return false;
  const data = (navigator as Navigator & { userAgentData?: Brands }).userAgentData;
  return !!data?.brands?.some(({ brand }) => brand === "Chromium");
}
