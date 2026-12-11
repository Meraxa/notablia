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

describe("NotabliaGitHubAccess", () => {
  it("lets only workflows on main of the repository assume the cleanup role", () => {
    template.hasResourceProperties("AWS::IAM::Role", {
      RoleName: "notablia-github-preview-cleanup",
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
  });

  it("lets the cleanup role remove preview URLs and backend branches, in the preview environment only", () => {
    const policies = Object.values(template.findResources("AWS::IAM::Policy"));
    const statements = policies.flatMap((policy) => policy.Properties.PolicyDocument.Statement);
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
});
