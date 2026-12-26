import { App, Fn } from "aws-cdk-lib";
import { AlarmsStack } from "../lib/alarms-stack.ts";
import { BudgetStack } from "../lib/budget-stack.ts";
import { GitHubAccessStack } from "../lib/github-access-stack.ts";
import { McpStack } from "../lib/mcp-stack.ts";
import { FUNCTION_NAME_OUTPUT, SourcesStack } from "../lib/sources-stack.ts";

const app = new App();

// The account comes from the AWS profile cdk runs with (CDK_DEFAULT_ACCOUNT),
// so the code holds no account ID.
const account = process.env.CDK_DEFAULT_ACCOUNT;
if (!account) throw new Error("Run cdk with an AWS profile, for example AWS_PROFILE=notablia.");
const env = { account, region: "eu-west-1" };

new GitHubAccessStack(app, "NotabliaGitHubAccess", {
  env,
  // Meraxa/notablia, with GitHub's immutable owner and repository IDs.
  subjectPrefix: "repo:Meraxa@60232880/notablia@1467863961",
  amplifyApp: "notablia",
  description: "notablia: GitHub Actions access to AWS through OpenID Connect",
});

const sources = new SourcesStack(app, "NotabliaSources", {
  env,
  amplifyApp: "notablia",
  environments: ["production", "preview"],
  // Every backend branch of the app has a host <branch>--notablia on
  // backend.amplify.app: prod--notablia for production, pr-<n>-<id>--notablia
  // for previews (`aws amplifygen3 branch get`).
  backends: ["https://*--notablia.backend.amplify.app"],
  // The MCP server's /mcp writes to production's backend; /mcp/<branch> to
  // a preview's (MCP-9).
  mcpBackend: "https://prod--notablia.backend.amplify.app",
  // The production site, its Amplify host, and the preview environment's and
  // each deployment's hosts (<name>--notablia.amplify.app). The local app
  // calls the local server, not this function.
  origins: [
    "https://notablia.dev",
    "https://notablia.amplify.app",
    "https://*--notablia.amplify.app",
  ],
  description: "notablia: the source function, which previews feeds and checks sources for updates",
});

new McpStack(app, "NotabliaMcp", {
  // CloudFront takes certificates only from us-east-1.
  env: { account, region: "us-east-1" },
  domainName: "mcp.notablia.dev",
  functionUrl: sources.functionUrl,
  description: "notablia: the MCP server's address, mcp.notablia.dev",
});

// The repository is public, so the alert address comes from the environment at
// deploy time: NOTABLIA_ALERT_EMAIL=... pnpm exec cdk deploy NotabliaBudget NotabliaAlarms.
// Without it these stacks aren't defined, so other stacks synthesize and
// deploy without it.
const alertEmail = process.env.NOTABLIA_ALERT_EMAIL;
if (alertEmail) {
  new BudgetStack(app, "NotabliaBudget", {
    env,
    limitUsd: 10,
    email: alertEmail,
    description: "notablia: emails the owner when the monthly AWS costs rise",
  });
  new AlarmsStack(app, "NotabliaAlarms", {
    env,
    // Read from the deployed stack by name, not passed as a reference: CI
    // deploys NotabliaSources without this stack, and this one without that.
    functionName: Fn.getStackOutput(sources.stackName, FUNCTION_NAME_OUTPUT),
    email: alertEmail,
    description: "notablia: emails the owner when the source function fails",
  });
}
