import { App, Stack } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { beforeAll, describe, expect, it } from "vitest";
import { McpStack } from "../lib/mcp-stack.ts";

// CloudFront's IDs of the managed policies CachingDisabled and AllViewerExceptHostHeader.
const CACHING_DISABLED = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad";
const ALL_VIEWER_EXCEPT_HOST = "b689b0a8-53d0-40ab-baf2-68738e2966ac";

let template: Template;

beforeAll(() => {
  const app = new App();
  const account = "111111111111";
  const sources = new Stack(app, "Sources", { env: { account, region: "eu-west-1" } });
  const fn = new lambda.Function(sources, "Function", {
    runtime: lambda.Runtime.NODEJS_24_X,
    handler: "index.handler",
    code: lambda.Code.fromInline("exports.handler = async () => {};"),
  });
  const stack = new McpStack(app, "Mcp", {
    env: { account, region: "us-east-1" },
    domainName: "mcp.example.com",
    functionUrl: fn.addFunctionUrl({ authType: lambda.FunctionUrlAuthType.NONE }),
  });
  template = Template.fromStack(stack);
});

/** The distribution's behavior for /mcp and the one for every other path. */
function behaviors() {
  const [distribution] = Object.values(template.findResources("AWS::CloudFront::Distribution"));
  const { CacheBehaviors, DefaultCacheBehavior } =
    distribution?.Properties.DistributionConfig ?? {};
  return { paths: CacheBehaviors, other: DefaultCacheBehavior };
}

describe("NotabliaMcp", () => {
  it("MCP-9, UP-5: forwards only /mcp and /upload, over HTTPS, uncached, with every header but Host", () => {
    const { paths } = behaviors();
    expect(paths.map((path: { PathPattern: string }) => path.PathPattern)).toEqual([
      "/mcp",
      "/upload",
      "/upload/*",
    ]);
    for (const path of paths) {
      expect(path).toMatchObject({
        ViewerProtocolPolicy: "https-only",
        CachePolicyId: CACHING_DISABLED,
        OriginRequestPolicyId: ALL_VIEWER_EXCEPT_HOST,
      });
      expect(path.AllowedMethods).toEqual(expect.arrayContaining(["POST", "PUT"]));
      expect(path.FunctionAssociations).toBeUndefined();
    }
  });

  it("reads the function's URL from the other region's stack, without a custom resource", () => {
    template.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: Match.objectLike({
        Origins: [
          Match.objectLike({
            DomainName: {
              "Fn::Select": [
                2,
                {
                  "Fn::Split": [
                    "/",
                    {
                      "Fn::GetStackOutput": Match.objectLike({
                        StackName: "Sources",
                        Region: "eu-west-1",
                      }),
                    },
                  ],
                },
              ],
            },
          }),
        ],
      }),
    });
    template.resourceCountIs("AWS::Lambda::Function", 0);
  });

  it("answers every other path with 404 at CloudFront", () => {
    const { other } = behaviors();
    expect(other.FunctionAssociations).toHaveLength(1);
    expect(other.FunctionAssociations[0].EventType).toBe("viewer-request");
    const [notFound] = Object.values(template.findResources("AWS::CloudFront::Function"));
    const handler = new Function(`${notFound?.Properties.FunctionCode}; return handler;`)();
    expect(handler()).toMatchObject({ statusCode: 404 });
  });

  it("has the domain with a certificate that DNS validates", () => {
    template.hasResourceProperties("AWS::CertificateManager::Certificate", {
      DomainName: "mcp.example.com",
      ValidationMethod: "DNS",
    });
    template.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: Match.objectLike({
        Aliases: ["mcp.example.com"],
        ViewerCertificate: Match.objectLike({ MinimumProtocolVersion: "TLSv1.2_2021" }),
      }),
    });
    template.hasOutput("McpDistributionDomain", {});
  });
});
