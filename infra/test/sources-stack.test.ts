import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { beforeAll, describe, expect, it } from "vitest";
import { FUNCTION_NAME_OUTPUT, SourcesStack } from "../lib/sources-stack.ts";

let template: Template;

beforeAll(() => {
  const app = new App();
  const stack = new SourcesStack(app, "Sources", {
    env: { account: "111111111111", region: "eu-west-1" },
    amplifyApp: "notablia",
    environments: ["production", "preview"],
    backends: ["https://prod.backend.example", "https://*.preview.example"],
    origins: ["https://notablia.dev"],
    mcpBackend: "https://prod.backend.example",
  });
  template = Template.fromStack(stack);
}, 60_000);

describe("NotabliaSources", () => {
  it("names the function in an output, which NotabliaAlarms reads", () => {
    const [name] = Object.keys(template.findResources("AWS::Lambda::Function"));
    template.hasOutput(FUNCTION_NAME_OUTPUT, { Value: { Ref: name } });
  });

  it("runs the function on Node.js 24 with the backends and origins it serves", () => {
    template.hasResourceProperties("AWS::Lambda::Function", {
      Runtime: "nodejs24.x",
      Architectures: ["arm64"],
      Timeout: 30,
      Environment: {
        Variables: {
          SOURCES_BACKENDS: "https://prod.backend.example,https://*.preview.example",
          SOURCES_ALLOWED_ORIGINS: "https://notablia.dev",
          SOURCES_MCP_BACKEND: "https://prod.backend.example",
          SOURCES_MEDIA_PRODUCTION: { Ref: Match.stringLikeRegexp("^Media") },
          SOURCES_MEDIA_PREVIEW: { Ref: Match.stringLikeRegexp("^PreviewMedia") },
        },
      },
    });
  });

  it("lets the role connect only to the app's backend branches, and use only media files", () => {
    const policies = template.findResources("AWS::IAM::Policy");
    const statements = Object.values(policies).flatMap(
      (policy) => policy.Properties.PolicyDocument.Statement,
    );
    const objects = (bucket: string) => ({
      "Fn::Join": [
        "",
        [{ "Fn::GetAtt": [expect.stringMatching(`^${bucket}[0-9A-F]+$`), "Arn"] }, "/*"],
      ],
    });
    expect(statements).toEqual([
      {
        Action: "amplifygen3:Connect",
        Effect: "Allow",
        Resource: ["production", "preview"].map((env) => ({
          "Fn::Join": [
            "",
            [
              "arn:",
              { Ref: "AWS::Partition" },
              `:amplifygen3:eu-west-1:111111111111:app/notablia/environment/${env}/branch/*`,
            ],
          ],
        })),
      },
      {
        Action: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
        Effect: "Allow",
        Resource: [objects("Media"), objects("PreviewMedia")],
      },
    ]);
  });

  it("keeps media in two private buckets, a preview's for 30 days", () => {
    const buckets = Object.values(template.findResources("AWS::S3::Bucket"));
    expect(buckets).toHaveLength(2);
    for (const { Properties } of buckets) {
      expect(Properties.PublicAccessBlockConfiguration).toEqual({
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      });
    }
    // Production's bucket never deletes a file by itself, nor goes with the stack.
    const [production, preview] = buckets;
    expect(production?.DeletionPolicy).toBe("Retain");
    expect(production?.Properties.LifecycleConfiguration).toBeUndefined();
    expect(preview?.Properties.LifecycleConfiguration.Rules).toEqual([
      { ExpirationInDays: 30, Status: "Enabled" },
    ]);
  });

  it("serves a public function URL: the function checks the token itself (SRC-1)", () => {
    template.hasResourceProperties("AWS::Lambda::Url", {
      AuthType: "NONE",
      Cors: Match.absent(),
    });
    // Anyone may invoke it, but only through the function URL.
    template.hasResourceProperties("AWS::Lambda::Permission", {
      Action: "lambda:InvokeFunction",
      Principal: "*",
      InvokedViaFunctionUrl: true,
    });
    template.hasOutput("SourcesUrl", {});
  });

  it("keeps the function's logs for a month", () => {
    template.hasResourceProperties("AWS::Logs::LogGroup", { RetentionInDays: 30 });
  });
});
