import { toast } from "@payloadcms/ui";
import type { UseFormReturn } from "react-hook-form";

import { NextApiError } from "../errors/handleApiError.js";

export function handleFormError<D extends object>(
  error: unknown,
  form: UseFormReturn<D, unknown, any>
) {
  if (error instanceof NextApiError && error.details) {
    error.details.forEach((issue) => {
      form.setError(issue.path.join(".") as `root.${string}`, { message: issue.message });
    });
  } else {
    toast.error(error instanceof Error ? error.message : "Unknown error");
  }
}
