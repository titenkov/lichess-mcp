/** Builds a URL path, encoding every interpolated value: path`/api/user/${name}`. */
export function path(strings: TemplateStringsArray, ...values: string[]): string {
  return String.raw({ raw: strings }, ...values.map(encodeURIComponent));
}
