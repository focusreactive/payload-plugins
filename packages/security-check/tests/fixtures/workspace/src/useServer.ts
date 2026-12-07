"use server";

export async function caughtInFunction() {
  "use server";
  return 1;
}

export const notADirective = () => {
  const text = "use server";
  return text;
};
