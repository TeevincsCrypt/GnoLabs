export interface TemplateFile {
  path: string;
  content: string;
}

export interface GnoTemplate {
  id: string;
  title: string;
  description: string;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  concepts: string[];
  /** module path declared in the template's gnomod.toml */
  modulePath: string;
  /** package name; must equal the last element of the package path */
  packageName: string;
  files: TemplateFile[];
}
