/** What a server action hands back to the form that called it. */
export type FormState = {
  error?: string;
  notice?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
  lockedUntil?: string;
  done?: boolean;
};

export const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");
