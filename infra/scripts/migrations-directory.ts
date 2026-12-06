// Sets the folder Amplify reads migrations from when it deploys from git
// (docs/architecture/infrastructure.md). Amplify takes it relative to the
// repository root, and the CLI has no flag for it, so scripts/setup-amplify.sh
// calls this with the API.
//
// Usage: node scripts/migrations-directory.ts <app> <folder>
// Uses AWS_PROFILE (default notablia) and AWS_REGION (default eu-west-1).
import { AmplifyGen3Client, GetAppCommand, UpdateAppCommand } from "@aws-sdk/client-amplifygen3";
import { fromIni } from "@aws-sdk/credential-providers";

const [app, folder] = process.argv.slice(2);
if (!app || !folder) {
  console.error("Usage: node scripts/migrations-directory.ts <app> <folder>");
  process.exit(2);
}

const client = new AmplifyGen3Client({
  region: process.env.AWS_REGION ?? "eu-west-1",
  credentials: fromIni({ profile: process.env.AWS_PROFILE ?? "notablia" }),
});

const current = (await client.send(new GetAppCommand({ AppName: app }))).Backend
  ?.MigrationsDirectory;
if (current === folder) {
  console.log(`migrations folder: ${folder}`);
} else {
  await client.send(
    new UpdateAppCommand({ AppName: app, Backend: { MigrationsDirectory: folder } }),
  );
  const updated = (await client.send(new GetAppCommand({ AppName: app }))).Backend
    ?.MigrationsDirectory;
  if (updated !== folder) throw new Error(`the migrations folder is still ${updated}`);
  console.log(`migrations folder: ${current ?? "(default)"} -> ${folder}`);
}
