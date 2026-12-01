export const DEFAULT_BRAND_LOGO = "Not available";
export const BRAND_LOGO_OPTIONS = ["Changeable", "Non Changeable", DEFAULT_BRAND_LOGO] as const;

export type BrandLogoOption = (typeof BRAND_LOGO_OPTIONS)[number];

export function getBrandLogoOption(value: unknown): BrandLogoOption {
  if (value === true) return "Changeable";
  if (value === false) return "Non Changeable";
  return BRAND_LOGO_OPTIONS.find((option) => option === value) ?? DEFAULT_BRAND_LOGO;
}
