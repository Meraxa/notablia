import { Library, Sun } from "lucide-react";
import { NavItem } from "./nav-item";

export default { title: "Primitives / Nav item" };

const noop = () => {};

export const States = () => (
  <ul className="flex max-w-xs gap-2 bg-surface">
    <li className="flex-1">
      <NavItem icon={Sun} label="Today" current onClick={noop} />
    </li>
    <li className="flex-1">
      <NavItem icon={Library} label="Sources" current={false} onClick={noop} />
    </li>
  </ul>
);
