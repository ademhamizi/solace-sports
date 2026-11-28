export type Failure = {
  ok: false;
  error?: string;
  fieldErrors?: Record<string, string>;
};

export type Result<T extends object = object> = ({ ok: true } & T) | Failure;
