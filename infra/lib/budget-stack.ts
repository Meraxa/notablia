import { Stack, type StackProps } from "aws-cdk-lib";
import * as budgets from "aws-cdk-lib/aws-budgets";
import type { Construct } from "constructs";

export interface BudgetStackProps extends StackProps {
  /** Monthly limit in USD. */
  readonly limitUsd: number;
  /** Who gets the alerts; passed in at deploy time, never committed. */
  readonly email: string;
}

/**
 * Emails the owner when the account's costs rise: half the monthly limit
 * spent, or the whole limit forecast. It only warns; nothing is stopped.
 * The yearly domain registration and taxes are left out, so a renewal
 * doesn't alert every December (docs/architecture/infrastructure.md).
 */
export class BudgetStack extends Stack {
  constructor(scope: Construct, id: string, props: BudgetStackProps) {
    super(scope, id, props);

    const alert = (
      notificationType: "ACTUAL" | "FORECASTED",
      threshold: number,
    ): budgets.CfnBudget.NotificationWithSubscribersProperty => ({
      notification: {
        notificationType,
        comparisonOperator: "GREATER_THAN",
        threshold,
        thresholdType: "PERCENTAGE",
      },
      subscribers: [{ subscriptionType: "EMAIL", address: props.email }],
    });

    new budgets.CfnBudget(this, "MonthlyBudget", {
      budget: {
        budgetName: "notablia-monthly",
        budgetType: "COST",
        timeUnit: "MONTHLY",
        budgetLimit: { amount: props.limitUsd, unit: "USD" },
        filterExpression: {
          not: {
            dimensions: {
              key: "SERVICE",
              values: ["Amazon Registrar", "Tax"],
              matchOptions: ["EQUALS"],
            },
          },
        },
      },
      notificationsWithSubscribers: [alert("ACTUAL", 50), alert("FORECASTED", 100)],
    });
  }
}
