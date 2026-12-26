import { Duration, Stack, type StackProps } from "aws-cdk-lib";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import * as sns from "aws-cdk-lib/aws-sns";
import { EmailSubscription } from "aws-cdk-lib/aws-sns-subscriptions";
import type { Construct } from "constructs";

export interface AlarmsStackProps extends StackProps {
  /** The source function's name. */
  readonly functionName: string;
  /** Who gets the emails; passed in at deploy time, never committed. */
  readonly email: string;
}

/**
 * Emails the owner when the source function fails or turns requests away, and
 * again when that is over (docs/architecture/infrastructure.md, "Alarms").
 */
export class AlarmsStack extends Stack {
  constructor(scope: Construct, id: string, props: AlarmsStackProps) {
    super(scope, id, props);

    const topic = new sns.Topic(this, "Topic", { displayName: "notablia" });
    topic.addSubscription(new EmailSubscription(props.email));
    const email = new SnsAction(topic);

    const alarm = (id: string, metricName: string, alarmDescription: string) => {
      const metric = new cloudwatch.Metric({
        namespace: "AWS/Lambda",
        metricName,
        dimensionsMap: { FunctionName: props.functionName },
        statistic: cloudwatch.Stats.SUM,
        period: Duration.hours(1),
      });
      const created = metric.createAlarm(this, id, {
        alarmDescription,
        // With one user, the first failure is worth a look.
        threshold: 1,
        comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
        evaluationPeriods: 1,
        // An hour without requests counts as good.
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      });
      created.addAlarmAction(email);
      created.addOkAction(email);
    };

    // Not Lambda's own Errors: the function catches its errors and answers
    // 500, which Lambda counts as a success.
    alarm(
      "FailedRequests",
      "Url5xxCount",
      "notablia: the source function failed to answer a request. Its logs say why.",
    );
    alarm(
      "RefusedRequests",
      "Throttles",
      "notablia: Lambda turned a request to the source function away, because too many ran at once.",
    );
  }
}
