import { Stat } from "./stat";

export default { title: "Components / Stat" };

export const Pair = () => (
  <div className="flex gap-6">
    <Stat value={12} label="to review" />
    <Stat value={10} label="new" />
  </div>
);

export const Large = () => (
  <div className="flex gap-6">
    <Stat value={1284} label="to review" />
    <Stat value={0} label="new" />
  </div>
);
