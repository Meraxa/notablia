import { App } from "aws-cdk-lib";
import { GitHubAccessStack } from "../lib/github-access-stack.ts";

const app = new App();

// The account comes from the AWS profile cdk runs with (CDK_DEFAULT_ACCOUNT),
// so self-hosters deploy the same code into their own account.
const account = process.env.CDK_DEFAULT_ACCOUNT;
if (!account) throw new Error("Run cdk with an AWS profile, for example AWS_PROFILE=notablia.");
const env = { account, region: "eu-west-1" };

new GitHubAccessStack(app, "NotabliaGitHubAccess", {
  env,
  repository: "Meraxa/notablia",
  amplifyApp: "notablia",
  description: "notablia: GitHub Actions access to AWS through OpenID Connect",
});
