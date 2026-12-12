import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { beforeAll, describe, expect, it } from "vitest";
import { SourcesStack } from "../lib/sources-stack.ts";

let template: Template;

beforeAll(() => {
  const app = new App();
  const stack = new SourcesStack(app, "Sources", {
    env: { account: "111111111111", region: "eu-west-1" },
    amplifyApp: "notablia",
    environments: ["production", "preview"],
    backends: ["https://prod.backend.example", "https://*.preview.example"],
    origins: ["https://notablia.dev"],
    maxInstances: 5,
  });
  template = Template.fromStack(stack);
}, 60_000);

describe("NotabliaSources", () => {
  it("runs the function on Node.js 24 with the backends and origins it serves", () => {
    template.hasResourceProperties("AWS::Lambda::Function", {
      Runtime: "nodejs24.x",
      Architectures: ["arm64"],
      Timeout: 30,
      // At most five at once, whatever reaches the public URL.
      ReservedConcurrentExecutions: 5,
      Environment: {
        Variables: {
          SOURCES_BACKENDS: "https://prod.backend.example,https://*.preview.example",
          SOURCES_ALLOWED_ORIGINS: "https://notablia.dev",
        },
      },
    });
  });

  it("lets the role connect only to the app's backend branches", () => {
    const policies = template.findResources("AWS::IAM::Policy");
    const statements = Object.values(policies).flatMap(
      (policy) => policy.Properties.PolicyDocument.Statement,
    );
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
