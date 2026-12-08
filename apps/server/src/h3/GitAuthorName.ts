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
    /** The repo's own `user.name`, else the global one; none outside a repo. Never fails. */
    readonly forProject: (projectId: ProjectId) => Effect.Effect<string | undefined>;
  }
>()("t3/h3/GitAuthorName") {}

const make = Effect.gen(function* () {
  const projects = yield* ProjectService.ProjectService;
  const git = yield* GitVcsDriver.GitVcsDriver;
  // Outside a repo `git config` still reads the global name, which a non-repo folder must not get.
  const readRepoUserName = (cwd: string) =>
    git
      .execute({
        operation: "GitAuthorName.isRepo",
        cwd,
        args: ["rev-parse", "--is-inside-work-tree"],
        allowNonZeroExit: true,
      })
      .pipe(
        Effect.flatMap((result) =>
          result.exitCode === 0 && result.stdout.trim() === "true"
            ? // Git's own precedence gives repo-local config before global.
              git.readConfigValue(cwd, "user.name")
            : Effect.succeed(null),
        ),
      );
  const names = yield* Cache.makeWith(
    (projectId: ProjectId) =>
      projects.getById(projectId).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.succeed(null),
            onSome: (project) => readRepoUserName(project.workspaceRoot),
          }),
        ),
        Effect.map((name) => name ?? undefined),
        // Without a name the client shows "You", so a failed read must not fail the request.
        Effect.catch((error) =>
          Effect.logDebug("Could not read the git author name", error).pipe(Effect.as(undefined)),
        ),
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
