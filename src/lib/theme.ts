export type Theme = "system" | "light" | "dark";

/** A copy of the saved preference, so the server renders the right theme with no flash. */
export const THEME_COOKIE = "tripit_theme";

export const parseTheme = (value: string | undefined): Theme => (value === "light" || value === "dark" ? value : "system");
