declare const asked: unique symbol;

/**
 * Minted only by `approveWrite`, which asks the document's rules about exactly this data, or asks
 * nothing when there is no requester.
 */
export type ApprovedWrite = Record<string, unknown> & { readonly [asked]: true };
