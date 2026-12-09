// next.config.mjs rewrites the routes that need Payload here on the Website contour.
const closed = () => new Response(null, { status: 404 });

export { closed as DELETE, closed as GET, closed as PATCH, closed as POST, closed as PUT };
