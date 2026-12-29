export interface TemplateField {
  key: string;
  label: string;
  sample: string;
}

const FIELD = /\{([^{}]*)\}/g;

/** The text with every known field filled in from its sample. Unknown ones stay as they are. */
export function fillTemplate(text: string, fields: readonly TemplateField[]): string {
  const samples = new Map(fields.map(({ key, sample }) => [key, sample]));
  return text.replace(FIELD, (whole, key: string) => samples.get(key) ?? whole);
}

/**
 * What stops a template from being saved, or null. A field nobody can fill would reach a family
 * as "{travler_name}", and so would a bracket that was never closed.
 */
export function templateProblem(text: string, fields: readonly Pick<TemplateField, "key">[]): string | null {
  const known = new Set(fields.map(({ key }) => key));
  const unknown = [...new Set([...text.matchAll(FIELD)].map((match) => match[1]).filter((key) => !known.has(key)))];
  if (unknown.length) return `${unknown.map((key) => `{${key}}`).join(", ")} ${unknown.length === 1 ? "is not a field" : "are not fields"} of this message`;
  if (/[{}]/.test(text.replace(FIELD, ""))) return "A { or } is missing its other half";
  return null;
}
