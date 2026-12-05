/** Every API error body (BE-02 section 5.1). `fields` only on validation failures, keyed by camelCase field name. */
export interface ApiError {
  error: string;
  fields?: Record<string, string[]>;
}
