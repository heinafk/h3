import { AuthorName } from "../../h3/AuthorName"; // [fork] H3 Author Names

/** Bubble classes for a guest's message. A pending one has a dashed edge and no fill. */
export function guestBubbleClassName(pending: boolean): string {
  return pending ? "border border-dashed border-guest/50 bg-transparent" : "bg-guest-surface";
}

/** The guest's name above their message, where "Sent by T3 Code" sits for server messages. */
export function GuestMessageName({ name }: { readonly name: string }) {
  // [fork] H3 Author Names: one element renders every name
  return <AuthorName as="p" side="end" author={{ kind: "guest", name, startsRun: true }} />;
  // [/fork]
}
