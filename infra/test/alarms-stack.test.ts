import { App } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { describe, expect, it } from "vitest";
import { AlarmsStack } from "../lib/alarms-stack.ts";

describe("NotabliaAlarms", () => {
  const template = Template.fromStack(
    new AlarmsStack(new App(), "Alarms", {
      env: { account: "111111111111", region: "eu-west-1" },
      functionName: "source-function",
      email: "owner@example.com",
    }),
  );
  const [topic] = Object.keys(template.findResources("AWS::SNS::Topic"));
  const alarms = Object.values(template.findResources("AWS::CloudWatch::Alarm"));

  it("goes off at the first failed or refused request within an hour, and is quiet without requests", () => {
    expect(alarms.map((alarm) => alarm.Properties.MetricName).sort()).toEqual([
      "Throttles",
      "Url5xxCount",
    ]);
    for (const alarm of alarms) {
      expect(alarm.Properties).toMatchObject({
        Namespace: "AWS/Lambda",
        Dimensions: [{ Name: "FunctionName", Value: "source-function" }],
        Statistic: "Sum",
        Period: 3600,
        EvaluationPeriods: 1,
        Threshold: 1,
        ComparisonOperator: "GreaterThanOrEqualToThreshold",
        TreatMissingData: "notBreaching",
      });
    }
  });

  it("emails the owner when an alarm goes off and when it is over", () => {
    template.hasResourceProperties("AWS::SNS::Subscription", {
      Protocol: "email",
      Endpoint: "owner@example.com",
      TopicArn: { Ref: topic },
    });
    for (const alarm of alarms) {
      expect(alarm.Properties.AlarmActions).toEqual([{ Ref: topic }]);
      expect(alarm.Properties.OKActions).toEqual([{ Ref: topic }]);
    }
  });
});
