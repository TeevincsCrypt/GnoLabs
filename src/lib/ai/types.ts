import type { ProjectFile, SecurityFinding } from "../types";
import type { AiTask } from "./prompts";

export type { AiTask };

export interface AiRequest {
  task: AiTask;
  pkgPath?: string;
  files?: ProjectFile[];
  /** file the developer is focused on */
  activeFile?: string;
  /** selected code, when the action applies to a selection */
  selection?: string;
  prompt?: string;
  /** real data the model must reason about: toolchain output, tx data, static findings */
  context?: string;
}

export type AiResponse =
  | { kind: "files"; summary: string; files: ProjectFile[]; notes: string[]; rejected: { path: string; reason: string }[]; model: string }
  | { kind: "markdown"; markdown: string; model: string }
  | { kind: "diagnosis"; explanation: string; probableCauses: string[]; suggestedFixes: string[]; model: string }
  | { kind: "findings"; findings: SecurityFinding[]; discarded: number; model: string };

