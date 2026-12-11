import { CfnOutput, Stack, type StackProps } from "aws-cdk-lib";
import * as iam from "aws-cdk-lib/aws-iam";
import type { Construct } from "constructs";

export interface GitHubAccessStackProps extends StackProps {
  /**
   * Prefix of the `sub` claim in the repository's GitHub OIDC tokens. With
   * GitHub's immutable subjects it contains the owner and repository IDs, for
   * example `repo:owner@123/name@456`. Look it up with
   * `gh api repos/<owner>/<name>/actions/oidc/customization/sub`
   * (`sub_claim_prefix`).
   */
  readonly subjectPrefix: string;
  /** Name of the Amplify Gen 3 app. */
  readonly amplifyApp: string;
}

/**
 * Lets GitHub Actions workflows on the default branch reach AWS through
 * OpenID Connect, so CI holds no long-lived AWS keys: one role removes
 * previews, one deploys the source function.
 */
export class GitHubAccessStack extends Stack {
  constructor(scope: Construct, id: string, props: GitHubAccessStackProps) {
    super(scope, id, props);

    const provider = new iam.OidcProviderNative(this, "GitHubOidc", {
      url: "https://token.actions.githubusercontent.com",
      clientIds: ["sts.amazonaws.com"],
    });

    // Only workflows on `main` of this repository may assume the roles:
    // workflows triggered by a branch deletion run on the default branch, and
    // only reviewed code is deployed.
    const fromMain = () =>
      new iam.OpenIdConnectPrincipal(provider, {
        StringEquals: {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": `${props.subjectPrefix}:ref:refs/heads/main`,
        },
      });

    const cleanupRole = new iam.Role(this, "PreviewCleanupRole", {
      roleName: `${props.amplifyApp}-github-preview-cleanup`,
      description:
        "Removes the preview URLs and backend branches of gone git branches and pull requests",
      assumedBy: fromMain(),
    });

    // Exactly the operations scripts/preview-cleanup.sh calls through
    // `aws amplifygen3 branch list|delete` and `deployment list|get|disable`,
    // on the preview environment only.
    const preview = `arn:${this.partition}:amplifygen3:${this.region}:${this.account}:app/${props.amplifyApp}/environment/preview`;
    cleanupRole.addToPolicy(
      new iam.PolicyStatement({
        actions: [
          "amplifygen3:ListBranches",
          "amplifygen3:DeleteBranch",
          "amplifygen3:ListAliases",
          "amplifygen3:GetAlias",
          "amplifygen3:GetDeployment",
          "amplifygen3:ListDeploymentsForEnvironment",
          "amplifygen3:DeleteAlias",
        ],
        resources: [preview, `${preview}/*`],
      }),
    );

    new CfnOutput(this, "PreviewCleanupRoleArn", { value: cleanupRole.roleArn });

    // `cdk deploy NotabliaSources` from .github/workflows/deploy-sources.yml.
    // The role may only use the roles of the CDK bootstrap (default qualifier)
    // in this account and region, as the CDK CLI does: reading the deployed
    // stack, uploading the function's code and deploying through
    // CloudFormation. It can't change IAM or any resource itself.
    const deployRole = new iam.Role(this, "SourcesDeployRole", {
      roleName: `${props.amplifyApp}-github-sources-deploy`,
      description: "Deploys the source function (NotabliaSources) from main",
      assumedBy: fromMain(),
    });
    deployRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ["sts:AssumeRole", "sts:TagSession"],
        resources: ["deploy", "file-publishing", "lookup"].map(
          (role) =>
            `arn:${this.partition}:iam::${this.account}:role/cdk-hnb659fds-${role}-role-${this.account}-${this.region}`,
        ),
      }),
    );

    new CfnOutput(this, "SourcesDeployRoleArn", { value: deployRole.roleArn });
  }
}
