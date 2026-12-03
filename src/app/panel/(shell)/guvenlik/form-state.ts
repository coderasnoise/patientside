export type EnrollState =
  | { error?: string; enroll?: { factorId: string; qrSrc: string | null; secret: string } }
  | undefined;

export type CodeFormState = { error?: string; fieldError?: string } | undefined;
