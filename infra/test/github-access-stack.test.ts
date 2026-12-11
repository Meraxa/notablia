import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { beforeAll, describe, expect, it } from "vitest";
import { GitHubAccessStack } from "../lib/github-access-stack.ts";

let template: Template;

beforeAll(() => {
  const app = new App();
  const stack = new GitHubAccessStack(app, "GitHubAccess", {
    env: { account: "111111111111", region: "eu-west-1" },
    subjectPrefix: "repo:owner@1/notablia@2",
    amplifyApp: "notablia",
  });
  template = Template.fromStack(stack);
}, 60_000);

/** The statements of the policies attached to the role with this logical ID prefix. */
function statementsOf(role: string) {
  return Object.values(template.findResources("AWS::IAM::Policy"))
    .filter((policy) => JSON.stringify(policy.Properties.Roles).includes(role))
    .flatMap((policy) => policy.Properties.PolicyDocument.Statement);
}

describe("NotabliaGitHubAccess", () => {
  it.each(["notablia-github-preview-cleanup", "notablia-github-sources-deploy"])(
    "lets only workflows on main of the repository assume %s",
    (roleName) => {
      template.hasResourceProperties("AWS::IAM::Role", {
        RoleName: roleName,
        AssumeRolePolicyDocument: {
          Statement: [
            {
              Action: "sts:AssumeRoleWithWebIdentity",
              Condition: {
                StringEquals: {
                  "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
                  "token.actions.githubusercontent.com:sub":
                    "repo:owner@1/notablia@2:ref:refs/heads/main",
                },
              },
              Effect: "Allow",
              Principal: { Federated: Match.anyValue() },
            },
          ],
        },
      });
    },
  );

  it("lets the cleanup role remove preview URLs and backend branches, in the preview environment only", () => {
    const statements = statementsOf("PreviewCleanupRole");
    expect(statements).toHaveLength(1);
    expect(statements[0].Action).toEqual([
      "amplifygen3:ListBranches",
      "amplifygen3:DeleteBranch",
      "amplifygen3:ListAliases",
      "amplifygen3:GetAlias",
      "amplifygen3:GetDeployment",
      "amplifygen3:ListDeploymentsForEnvironment",
      "amplifygen3:DeleteAlias",
    ]);
    const resources = JSON.stringify(statements[0].Resource);
    expect(resources).toContain(":app/notablia/environment/preview");
    expect(resources).not.toContain("production");
  });

  it("lets the deploy role only use the CDK bootstrap's deploy, file-publishing and lookup roles", () => {
    const statements = statementsOf("SourcesDeployRole");
    expect(statements).toHaveLength(1);
    expect(statements[0].Action).toEqual(["sts:AssumeRole", "sts:TagSession"]);
    const resources = JSON.stringify(statements[0].Resource);
    for (const role of ["deploy", "file-publishing", "lookup"]) {
      expect(resources).toContain(`:role/cdk-hnb659fds-${role}-role-111111111111-eu-west-1`);
    }
    expect(resources).not.toContain("cfn-exec");
    expect(statements[0].Resource).toHaveLength(3);
  });
});
