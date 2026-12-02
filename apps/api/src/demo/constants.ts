/**
 * The demo's one account. `example.com` is reserved for documentation
 * (RFC 2606), so the address can belong to nobody and receives no mail. The
 * name is what the overview greets ("Good morning, Demo"), and says plainly
 * that this is not a person.
 */
export const DEMO_EMAIL = "demo@example.com";
export const DEMO_NAME = "Demo";

/** The error code every refused demo request carries, so the web app can tell
 *  "the demo is read-only" apart from a real failure. */
export const DEMO_READ_ONLY = "demo_read_only";
