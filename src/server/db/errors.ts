type PgError = { code?: string; constraint?: string; constraint_name?: string; cause?: PgError };

const codeOf = (error: unknown): string | undefined => {
  const e = error as PgError | undefined;
  return e?.code ?? e?.cause?.code;
};

export function isUniqueViolation(error: unknown, constraint?: string) {
  if (codeOf(error) !== "23505") return false;
  if (!constraint) return true;

  const e = error as PgError;
  return (e.constraint ?? e.constraint_name ?? e.cause?.constraint ?? e.cause?.constraint_name) === constraint;
}
export const isCheckViolation = (error: unknown) => codeOf(error) === "23514";
