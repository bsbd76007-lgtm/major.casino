import type { FastifyReply } from 'fastify';

/** Sends an admin's uploaded JPEG. Its URL is versioned, so it is cached for good. */
export function sendPicture(reply: FastifyReply, image: Uint8Array) {
  return (
    reply
      .header('content-type', 'image/jpeg')
      // The site and the API are different origins in production.
      .header('cross-origin-resource-policy', 'cross-origin')
      .header('cache-control', 'public, max-age=31536000, immutable')
      .send(Buffer.from(image))
  );
}
