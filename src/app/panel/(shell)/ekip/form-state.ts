export type StaffFormState =
  | {
      ok?: boolean;
      message?: string;
      error?: string;
      fieldErrors?: { fullName?: string; email?: string; role?: string };
      values?: { fullName: string; email: string; role: string };
    }
  | undefined;
