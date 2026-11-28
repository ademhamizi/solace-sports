type PgError = { code?: string; cause?: PgError };

const codeOf = (error: unknown): string | undefined => {
  const e = error as PgError | undefined;
  return e?.code ?? e?.cause?.code;
};

export const isUniqueViolation = (error: unknown) => codeOf(error) === "23505";
export const isCheckViolation = (error: unknown) => codeOf(error) === "23514";
