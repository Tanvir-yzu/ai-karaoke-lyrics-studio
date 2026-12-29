import { readFileSync, writeFileSync } from "node:fs";
import { NtExecutable, NtExecutableResource } from "pe-library";
import { Resource } from "resedit";
// Operate only on the fresh, unsigned application before Tauri patches its bundle type.
const path = process.argv[2];
const exe = NtExecutable.from(readFileSync(path));
const resources = NtExecutableResource.from(exe);
const [version] = Resource.VersionInfo.fromEntries(resources.entries);
for (const lang of version.getAllLanguagesForStringValues()) {
  version.setStringValues(lang, {
    FileDescription: "KaraFlow AI Karaoke Lyrics Studio",
  });
}
version.outputToResourceEntries(resources.entries);
resources.outputResource(exe);
writeFileSync(path, new Uint8Array(exe.generate()));
