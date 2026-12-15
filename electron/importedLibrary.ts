import fs from "node:fs";
import path from "node:path";
import { applyImported, checkAdditions, emptyImportedLibrary, normalizeImported, type ImportedAdditions, type ImportedLibrary, type ImportedRemovals } from "../shared/importedLibrary";

const FILE_NAME = "imported-library.json";

/** The template admin's imported elements, patterns and templates, in their own file next to the app database. */
export class ImportedLibraryStore {
  readonly filePath: string;
  private data: ImportedLibrary;

  constructor(userDataDir: string) {
    this.filePath = path.join(userDataDir, FILE_NAME);
    this.data = this.load();
  }

  private load(): ImportedLibrary {
    if (!fs.existsSync(this.filePath)) return emptyImportedLibrary();
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8")) as Partial<ImportedLibrary>;
      return normalizeImported(parsed);
    } catch {
      // Keep the unreadable file for recovery and start empty rather than failing the app.
      fs.copyFileSync(this.filePath, `${this.filePath}.corrupt-${Date.now()}.bak`);
      return emptyImportedLibrary();
    }
  }

  private write(): void {
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.filePath);
  }

  get(): ImportedLibrary {
    return this.data;
  }

  add(additions: ImportedAdditions): ImportedLibrary {
    checkAdditions(additions);
    this.data = applyImported(this.data, additions);
    this.write();
    return this.data;
  }

  remove(removals: ImportedRemovals): ImportedLibrary {
    this.data = applyImported(this.data, {}, removals);
    this.write();
    return this.data;
  }
}
