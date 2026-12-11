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
 * OpenID Connect, so CI holds no long-lived AWS keys.
 */
export class GitHubAccessStack extends Stack {
  constructor(scope: Construct, id: string, props: GitHubAccessStackProps) {
    super(scope, id, props);

    const provider = new iam.OidcProviderNative(this, "GitHubOidc", {
      url: "https://token.actions.githubusercontent.com",
      clientIds: ["sts.amazonaws.com"],
    });

    // Workflows triggered by a branch deletion run on the default branch, so
    // only `main` of this repository may assume the role.
    const cleanupRole = new iam.Role(this, "PreviewCleanupRole", {
      roleName: `${props.amplifyApp}-github-preview-cleanup`,
      description:
        "Removes the preview URLs and backend branches of gone git branches and pull requests",
      assumedBy: new iam.OpenIdConnectPrincipal(provider, {
        StringEquals: {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": `${props.subjectPrefix}:ref:refs/heads/main`,
        },
      }),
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
  }
}
