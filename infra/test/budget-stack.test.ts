import { App } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { describe, expect, it } from "vitest";
import { BudgetStack } from "../lib/budget-stack.ts";

describe("NotabliaBudget", () => {
  const app = new App();
  const template = Template.fromStack(
    new BudgetStack(app, "Budget", {
      env: { account: "111111111111", region: "eu-west-1" },
      limitUsd: 10,
      email: "owner@example.com",
    }),
  );
  const [budget] = Object.values(template.findResources("AWS::Budgets::Budget"));

  it("sets a monthly cost limit without the domain registration and taxes", () => {
    expect(budget?.Properties.Budget).toMatchObject({
      BudgetType: "COST",
      TimeUnit: "MONTHLY",
      BudgetLimit: { Amount: 10, Unit: "USD" },
      FilterExpression: {
        Not: { Dimensions: { Key: "SERVICE", Values: ["Amazon Registrar", "Tax"] } },
      },
    });
  });

  it("emails at half the limit spent and at the whole limit forecast", () => {
    const alerts = budget?.Properties.NotificationsWithSubscribers.map(
      (n: { Notification: { NotificationType: string; Threshold: number } }) => [
        n.Notification.NotificationType,
        n.Notification.Threshold,
      ],
    );
    expect(alerts).toEqual([
      ["ACTUAL", 50],
      ["FORECASTED", 100],
    ]);
  });
});
