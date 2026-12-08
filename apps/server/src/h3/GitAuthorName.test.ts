import { assert, it } from "@effect/vitest";
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { type GitCommandError, type Project, ProjectId } from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import * as ServerConfig from "../config.ts";
import * as ProjectService from "../project/ProjectService.ts";
import * as GitVcsDriver from "../vcs/GitVcsDriver.ts";
import * as VcsProcess from "../vcs/VcsProcess.ts";
import * as GitAuthorName from "./GitAuthorName.ts";

const platform = Layer.mergeAll(NodeServices.layer, NodeCrypto.layer);
const projectId = ProjectId.make("project-1");

/** Runs `body` with an isolated global git config and a project rooted at a fresh folder. */
const withProject = <A, E>(
  body: (input: {
    readonly root: string;
    readonly git: (
      cwd: string,
      args: ReadonlyArray<string>,
    ) => Effect.Effect<void, GitCommandError>;
    readonly globalConfig: string;
  }) => Effect.Effect<A, E, GitAuthorName.GitAuthorName>,
) =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const base = yield* fileSystem.makeTempDirectoryScoped({ prefix: "h3-git-author-" });
    const root = path.join(base, "project");
    yield* fileSystem.makeDirectory(root);
    const globalConfig = path.join(base, "global.gitconfig");
    yield* fileSystem.writeFileString(globalConfig, "");
    const hostEnv: NodeJS.ProcessEnv = { ...(yield* HostProcess.Environment) };
    for (const key of ["GIT_AUTHOR_NAME", "GIT_COMMITTER_NAME", "GIT_DIR", "GIT_WORK_TREE"]) {
      delete hostEnv[key];
    }
    const env = { ...hostEnv, GIT_CONFIG_GLOBAL: globalConfig, GIT_CONFIG_NOSYSTEM: "1" };
    const driver = yield* GitVcsDriver.GitVcsDriver;
    const git = (cwd: string, args: ReadonlyArray<string>) =>
      driver.execute({ operation: "test.git", cwd, args: [...args] }).pipe(Effect.asVoid);
    return yield* body({ root, git, globalConfig }).pipe(
      Effect.provide(
        GitAuthorName.layer.pipe(
          Layer.provide(
            Layer.mock(ProjectService.ProjectService)({
              getById: (id) =>
                Effect.succeed(
                  id === projectId
                    ? Option.some({ id, workspaceRoot: root } as unknown as Project)
                    : Option.none(),
                ),
            }),
          ),
          Layer.provide(Layer.succeed(GitVcsDriver.GitVcsDriver, driver)),
        ),
      ),
      Effect.provideService(HostProcess.Environment, env),
    );
  }).pipe(
    Effect.scoped,
    Effect.provide(
      GitVcsDriver.layer.pipe(
        Layer.provideMerge(VcsProcess.layer),
        Layer.provideMerge(
          ServerConfig.layerTest(process.cwd(), { prefix: "h3-git-author-" }).pipe(
            Layer.provide(platform),
          ),
        ),
        Layer.provideMerge(platform),
      ),
    ),
  );

it.layer(platform)("GitAuthorName", (it) => {
  it.effect("prefers the repo's own user.name over the global one", () =>
    withProject(({ root, git, globalConfig }) =>
      Effect.gen(function* () {
        yield* git(root, ["config", "--file", globalConfig, "user.name", "Global Name"]);
        yield* git(root, ["init"]);
        yield* git(root, ["config", "user.name", "Repo Name"]);
        const names = yield* GitAuthorName.GitAuthorName;
        assert.equal(yield* names.forProject(projectId), "Repo Name");
      }),
    ),
  );

  it.effect("uses the global user.name when the repo has none", () =>
    withProject(({ root, git, globalConfig }) =>
      Effect.gen(function* () {
        yield* git(root, ["config", "--file", globalConfig, "user.name", "Global Name"]);
        yield* git(root, ["init"]);
        const names = yield* GitAuthorName.GitAuthorName;
        assert.equal(yield* names.forProject(projectId), "Global Name");
      }),
    ),
  );

  it.effect(
    "gives no name for a non-repo folder or an unknown project, even with a global name",
    () =>
      withProject(({ root, git, globalConfig }) =>
        Effect.gen(function* () {
          yield* git(root, ["config", "--file", globalConfig, "user.name", "Global Name"]);
          const names = yield* GitAuthorName.GitAuthorName;
          assert.isUndefined(yield* names.forProject(projectId));
          assert.isUndefined(yield* names.forProject(ProjectId.make("missing")));
        }),
      ),
  );
});
