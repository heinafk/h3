// H3 Author Names: the one element that shows who wrote a message.
import { useGT } from "gt-react";

import { cn } from "~/lib/utils";

import { APP_BASE_NAME } from "../branding";
import { MessageAuthorHeading } from "../components/chat/TimelineRowParts";
import type { RowAuthor } from "./authorNames";

/** An agent row's heading: its Author Name, else the app's screen-reader heading. */
export function AgentRowHeading({ author }: { readonly author: RowAuthor | undefined }) {
  return author ? (
    <AuthorName author={author} side="start" />
  ) : (
    <MessageAuthorHeading>{APP_BASE_NAME}</MessageAuthorHeading>
  );
}

/**
 * The message's heading. The first row of an Author's run shows it, above the message on the
 * bubble's side; a follow-up row keeps it for screen readers only. `p` is for a name outside the
 * timeline, which is no heading.
 */
export function AuthorName({
  author,
  side,
  as: Element = "h3",
}: {
  readonly author: RowAuthor;
  readonly side: "start" | "end";
  readonly as?: "h3" | "p";
}) {
  const gt = useGT();
  return (
    <Element
      data-author-name=""
      data-author-kind={author.kind}
      data-author-follow-up={author.startsRun ? undefined : ""}
      className={cn(
        author.startsRun ? "max-w-[80%] select-none truncate text-2xs" : "sr-only select-none",
        side === "end" ? "me-1 self-end" : "self-start",
        author.kind === "guest" ? "text-guest-foreground" : "font-medium text-muted-foreground",
      )}
    >
      {author.name}
      {author.kind === "guest" ? (
        <span className="sr-only">
          {" "}
          {gt({ context: "marks the sender of a message as a guest" })`(guest)`}
        </span>
      ) : null}
    </Element>
  );
}
