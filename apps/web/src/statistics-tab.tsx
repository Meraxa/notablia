import { useStatistics } from "@/lib/use-device-data";
import { Statistics } from "@/screens/statistics";

/**
 * The Statistics destination (docs/architecture/statistics.md). The numbers
 * are read only while it is open, and follow the device's data (STAT-1).
 */
export function StatisticsTab() {
  const statistics = useStatistics();
  return statistics === undefined ? null : <Statistics statistics={statistics} />;
}
