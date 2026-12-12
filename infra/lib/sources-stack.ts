import { fileURLToPath } from "node:url";
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as nodejs from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import type { Construct } from "constructs";

export interface SourcesStackProps extends StackProps {
  /** Name of the Amplify Gen 3 app whose backends the function writes to. */
  readonly amplifyApp: string;
  /** Environments of that app whose backend branches the function may call as service_role. */
  readonly environments: readonly string[];
  /** Backend URL patterns whose users may call the function (SRC-1). */
  readonly backends: readonly string[];
  /** App origin patterns the function answers from a browser (CORS). */
  readonly origins: readonly string[];
  /**
   * How many instances of the function may run at once (reserved
   * concurrency). Its URL is public, so this bounds its bill however many
   * requests reach it; requests beyond it get 429 from Lambda.
   */
  readonly maxInstances: number;
}

/**
 * The source function: fetches and checks a feed when a user adds a source,
 * and stores it in the backend that issued the user's token
 * (docs/architecture/sources.md).
 */
export class SourcesStack extends Stack {
  constructor(scope: Construct, id: string, props: SourcesStackProps) {
    super(scope, id, props);

    const logGroup = new logs.LogGroup(this, "SourceFunctionLogs", {
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const fn = new nodejs.NodejsFunction(this, "SourceFunction", {
      description: "notablia: previews feeds and checks sources for updates",
      entry: fileURLToPath(new URL("../functions/sources/lambda.ts", import.meta.url)),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 512,
      // A fetch takes at most 10 seconds (SRC-4); the rest is the token check and the writes.
      timeout: Duration.seconds(30),
      reservedConcurrentExecutions: props.maxInstances,
      logGroup,
      environment: {
        SOURCES_BACKENDS: props.backends.join(","),
        SOURCES_ALLOWED_ORIGINS: props.origins.join(","),
      },
      bundling: {
        format: nodejs.OutputFormat.ESM,
        target: "node24",
        minify: true,
        sourceMap: true,
        // Some dependencies still call require(); ESM bundles need it defined.
        banner:
          "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
      },
    });

    // SigV4-signed requests from this role are service_role on the app's
    // backend branches (infrastructure.md, "Security in the database").
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["amplifygen3:Connect"],
        resources: props.environments.map(
          (env) =>
            `arn:${this.partition}:amplifygen3:${this.region}:${this.account}:app/${props.amplifyApp}/environment/${env}/branch/*`,
        ),
      }),
    );

    // The function checks the user's JWT itself (SRC-1) and answers CORS
    // itself, with the origin patterns the local server uses too.
    const url = fn.addFunctionUrl({ authType: lambda.FunctionUrlAuthType.NONE });

    new CfnOutput(this, "SourcesUrl", {
      value: url.url,
      description: "VITE_SOURCES_URL for the app (scripts/setup-amplify.sh sources)",
    });
  }
}
