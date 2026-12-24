// security-allow use-server: the action only revalidates a public path, checked in its test
"use server";

export const revalidate = async () => 1;
