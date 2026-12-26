import {
  CfnOutput,
  CrossStackReferences,
  ReferenceStrength,
  Stack,
  type StackProps,
} from "aws-cdk-lib";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import type * as lambda from "aws-cdk-lib/aws-lambda";
import type { Construct } from "constructs";

export interface McpStackProps extends StackProps {
  /** The MCP server's stable host, such as mcp.notablia.dev. */
  readonly domainName: string;
  /** The source function's URL, which serves `/mcp` (MCP-9) and `/upload` (UP-5). */
  readonly functionUrl: lambda.IFunctionUrl;
}

/**
 * The MCP server's stable address: a CloudFront distribution that forwards
 * `/mcp`, `/upload` and the paths below it, and nothing else, to the source
 * function (docs/architecture/mcp-server.md, "Infrastructure"). It must be in
 * us-east-1, where CloudFront takes its certificates. The domain's DNS is not
 * managed here: the deployment waits until the owner has added the
 * certificate's validation record.
 */
export class McpStack extends Stack {
  constructor(scope: Construct, id: string, props: McpStackProps) {
    super(scope, id, props);
    // CloudFormation reads the function URL from the other stack's output on
    // each deployment (Fn::GetStackOutput). A strong reference across regions
    // would add a custom resource with a Lambda function to both stacks.
    CrossStackReferences.of(this).consume(ReferenceStrength.WEAK);

    const certificate = new acm.Certificate(this, "Certificate", {
      domainName: props.domainName,
      validation: acm.CertificateValidation.fromDns(),
    });

    // Every other path ends at CloudFront, so the function's other paths
    // don't get a second address.
    const notFound = new cloudfront.Function(this, "NotFound", {
      comment: "notablia: 404 for every path but /mcp and /upload",
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(
        'function handler() { return { statusCode: 404, statusDescription: "Not Found" }; }',
      ),
    });

    const forward: cloudfront.BehaviorOptions = {
      origin: new origins.FunctionUrlOrigin(props.functionUrl),
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
      allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
      // Every answer belongs to one token's user (MCP-10): nothing is cached.
      cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
      // Includes Authorization. A function URL refuses another host's Host header.
      originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
      // CloudFront compresses only what it may cache.
      compress: false,
    };

    const distribution = new cloudfront.Distribution(this, "Distribution", {
      comment: "notablia: the MCP server's address",
      domainNames: [props.domainName],
      certificate,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      defaultBehavior: {
        ...forward,
        functionAssociations: [
          { function: notFound, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST },
        ],
      },
      additionalBehaviors: { "/mcp": forward, "/upload": forward, "/upload/*": forward },
    });

    new CfnOutput(this, "McpDistributionDomain", {
      value: distribution.distributionDomainName,
      description: `The target of the CNAME record ${props.domainName}`,
    });
  }
}
