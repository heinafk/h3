// H3 Author Names: the user's git `user.name` for a project, read on the machine hosting it.
import type { ProjectId } from "@t3tools/contracts";
import * as Cache from "effect/Cache";
import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import * as ProjectService from "../project/ProjectService.ts";
import * as GitVcsDriver from "../vcs/GitVcsDriver.ts";

export class GitAuthorName extends Context.Service<
  GitAuthorName,
  {
    /** The repo's own `user.name`, else the global one, else none. Never fails. */
    readonly forProject: (projectId: ProjectId) => Effect.Effect<string | undefined>;
  }
>()("t3/h3/GitAuthorName") {}

const make = Effect.gen(function* () {
  const projects = yield* ProjectService.ProjectService;
  const git = yield* GitVcsDriver.GitVcsDriver;
  const names = yield* Cache.makeWith(
    (projectId: ProjectId) =>
      projects.getById(projectId).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.succeed(null),
            // Git's own precedence gives repo-local config before global.
            onSome: (project) => git.readConfigValue(project.workspaceRoot, "user.name"),
          }),
        ),
        Effect.map((name) => name ?? undefined),
        Effect.orElseSucceed(() => undefined),
      ),
    // Short enough that a changed name shows up on later renders.
    { capacity: 256, timeToLive: () => Duration.seconds(30) },
  );
  return GitAuthorName.of({
    forProject: Effect.fn("GitAuthorName.forProject")(function* (projectId) {
      return yield* Cache.get(names, projectId);
    }),
  });
});

export const layer = Layer.effect(GitAuthorName, make);
