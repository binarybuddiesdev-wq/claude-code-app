/** Anthropic's skills, as the window shows them (F40). */
export interface SkillGroup {
  /** As Claude Code names it: "document-skills@anthropic-agent-skills". */
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly isInstalled: boolean;
  /** Declares skills only, so it may be updated without asking (S48). */
  readonly isPlain: boolean;
}

export type SkillsChoice = "unasked" | "declined" | "on";

export interface SkillsStatus {
  readonly choice: SkillsChoice;
  /** Claude Code fetches the skills with Git. */
  readonly hasGit: boolean;
  /** Empty unless the choice is "on". */
  readonly groups: readonly (SkillGroup & {
    /** Published since the user was last asked. */
    readonly isNew: boolean;
  })[];
  readonly updatedAt?: string;
  /** The choice is "on" and Claude Code could not say what there is. */
  readonly isUnreadable?: boolean;
  /** The choice is "on" and the source is gone, removed in a terminal perhaps. */
  readonly isMissing?: boolean;
}
