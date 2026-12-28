/** Accepts 01001234567, +201001234567 and 00201001234567, with spaces or dashes. Returns +20..., or null. */
export function parseEgyptianMobile(text: string): string | null {
  const match = /^(?:\+20|0020|0)(1[0125]\d{8})$/.exec(text.replace(/[\s()-]/g, ""));
  return match ? `+20${match[1]}` : null;
}

/** "+201001234567" → "0100 123 4567" */
export function formatPhone(phone: string): string {
  const match = /^\+20(\d{3})(\d{3})(\d{4})$/.exec(phone);
  return match ? `0${match[1]} ${match[2]} ${match[3]}` : phone;
}
