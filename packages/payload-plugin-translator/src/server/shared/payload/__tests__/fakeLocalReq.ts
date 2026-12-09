export const fakeLocalReq = async (
  options: { req?: object; user?: unknown; locale?: string },
  payload: unknown
) => ({ ...options.req, user: options.user ?? null, locale: options.locale, payload, context: {} });
