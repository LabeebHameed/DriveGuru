/** Result of an admin server action used with <ActionForm>. */
export type FormState = {
  ok?: boolean;
  error?: string;
  message?: string;
  /** Optional follow-up link shown next to the message. */
  href?: string;
  hrefLabel?: string;
  /** Set when a learner was created, so the form can show the login once. */
  studentId?: string;
  instructorId?: string;
  password?: string;
};

export type FormAction = (prev: FormState, formData: FormData) => Promise<FormState>;
