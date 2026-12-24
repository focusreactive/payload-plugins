export const modulePathPrefix = (name: string, isBuiltIn: boolean): string => {
  return isBuiltIn ? "" : `/${name}`;
};
