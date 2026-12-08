// H3 Author Names: the user's git name for a project, read on the machine hosting it.
import * as Schema from "effect/Schema";

import { ProjectId } from "../baseSchemas.ts";

export const ProjectGitAuthorNameInput = Schema.Struct({ projectId: ProjectId });
export type ProjectGitAuthorNameInput = typeof ProjectGitAuthorNameInput.Type;

/** `name` is absent when the project has no git `user.name`. */
export const ProjectGitAuthorNameResult = Schema.Struct({
  name: Schema.optionalKey(Schema.String),
});
export type ProjectGitAuthorNameResult = typeof ProjectGitAuthorNameResult.Type;
